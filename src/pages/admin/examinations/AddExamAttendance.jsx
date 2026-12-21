import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import { Alert, Button, Card, Col, Form, Row, Spinner, Stack, Table } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import {
  fetchTeacherClassesApi,
  fetchTeacherAcademicYearsApi,
} from '../../../api/teacherAcademic.api';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import { encodeParam, decodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';
import {
  sortAcademicYearsDesc,
  sortExamsDesc,
  sortClassesDesc,
  sortSubjectsDesc,
} from '../../../utils/dropdownSort.util';

const AddExamAttendance = () => {
  const { user } = useSelector((state) => state.auth || {});
  const { teacher, isAuthenticated: isTeacherAuth } = useSelector((state) => state.teacherAuth || {});
  const userRole = String(user?.roleName || user?.role_name || user?.role || '').toLowerCase();
  const isAdminPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
  const isTeacherPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const isTeacher = !isAdminPath && Boolean(
    isTeacherPath ||
    (isTeacherAuth && teacher) ||
    userRole.includes('teacher')
  );
  const teacherBranchId = teacher?.branch_id || teacher?.branchId || null;
  const basePath = isTeacher ? '/teacher' : '/admin';

  const getEffectiveBranchParam = () => {
    if (isTeacher) {
      const parsed = parsePositiveBranchId(teacherBranchId);
      return parsed ? { branch_id: parsed } : {};
    }
    const parsed = parsePositiveBranchId(
      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null
    );
    return parsed ? { branch_id: parsed } : {};
  };

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const queryExamId = decodeParam(searchParams.get('exam_id'));
  const queryClassId = decodeParam(searchParams.get('class_id'));
  const querySubjectId = decodeParam(searchParams.get('subject_id'));
  const queryYearId = decodeParam(searchParams.get('academic_year_id'));
  const queryScheduleId = decodeParam(searchParams.get('exam_schedule_id') || searchParams.get('schedule_id'));

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  // Form State
  const [selectedYearId, setSelectedYearId] = useState(queryYearId);
  const [selectedExamId, setSelectedExamId] = useState(queryExamId);
  const [selectedClassId, setSelectedClassId] = useState(queryClassId);
  const [selectedSubjectId, setSelectedSubjectId] = useState(querySubjectId);
  const [currentScheduleId, setCurrentScheduleId] = useState(queryScheduleId || '');
  const [examScheduleDate, setExamScheduleDate] = useState('');

  // Student Attendance Rows
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [hasRecordedAttendance, setHasRecordedAttendance] = useState(false);
  const [scheduleNotFound, setScheduleNotFound] = useState(false);
  const [isSubjectEditable, setIsSubjectEditable] = useState(true);

  const getExamDateStatus = () => {
    if (!examScheduleDate) return { isPassed: false, isFuture: false, isToday: true, dateStr: '' };
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;

    const dateStr = String(examScheduleDate).slice(0, 10);
    return {
      isPassed: todayStr > dateStr,
      isFuture: todayStr < dateStr,
      isToday: todayStr === dateStr,
      dateStr,
    };
  };

  const { isPassed: isExamDatePassed, isFuture: isExamDateFuture, dateStr: examDateDisplay } = getExamDateStatus();
  const isTeacherLocked = Boolean(isExamDateFuture || (isTeacher && isExamDatePassed));

  useEffect(() => {
    fetchInitialOptions();
    if (isTeacher) return undefined;
    const handleBranchChange = () => {
      fetchInitialOptions();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, [isTeacher, teacherBranchId]);

  const fetchInitialOptions = async () => {
    try {
      setInitialLoading(true);
      const branchParam = getEffectiveBranchParam();
      const fetchClasses = isTeacher ? fetchTeacherClassesApi : adminAcademicApi.getAllClasses;
      const fetchYears = isTeacher
        ? fetchTeacherAcademicYearsApi
        : adminAcademicApi.getAllAcademicYears;
      const [exRes, clsRes, yrRes] = await Promise.all([
        adminExaminationApi.getAllExams({ status: 1, ...branchParam }),
        fetchClasses({ status: 1, ...branchParam }),
        fetchYears(),
      ]);

      const examsList = Array.isArray(exRes?.data?.exams)
        ? exRes.data.exams
        : Array.isArray(exRes?.data)
        ? exRes.data
        : [];

      const classesList = Array.isArray(clsRes?.data)
        ? clsRes.data
        : Array.isArray(clsRes?.data?.classes)
        ? clsRes.data.classes
        : Array.isArray(clsRes)
        ? clsRes
        : [];

      const yearsList = Array.isArray(yrRes?.data)
        ? yrRes.data
        : Array.isArray(yrRes?.data?.academicYears)
        ? yrRes.data.academicYears
        : Array.isArray(yrRes)
        ? yrRes
        : [];

      const sortedExams = sortExamsDesc(examsList);
      const sortedClasses = sortClassesDesc(classesList);
      const sortedYears = sortAcademicYearsDesc(yearsList);

      setExams(sortedExams);
      setClasses(sortedClasses);
      setAcademicYears(sortedYears);

      let targetYear = queryYearId;
      if (!targetYear && queryExamId) {
        const matchedExam = sortedExams.find((ex) => String(ex.id) === String(queryExamId));
        if (matchedExam && matchedExam.academic_year) {
          targetYear = String(matchedExam.academic_year);
        }
      }
      if (!targetYear && sortedYears.length > 0) {
        const currentYear =
          sortedYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
          sortedYears[0];
        targetYear = currentYear ? String(currentYear.id) : '';
      }

      const yearExams = targetYear
        ? sortedExams.filter((ex) => String(ex.academic_year) === String(targetYear))
        : sortedExams;

      let targetExam = queryExamId;
      if (!targetExam || !yearExams.some((ex) => String(ex.id) === String(targetExam))) {
        targetExam = yearExams.length > 0 ? String(yearExams[0].id) : (sortedExams.length > 0 ? String(sortedExams[0].id) : '');
      }
      const targetClass = queryClassId || (sortedClasses.length > 0 ? String(sortedClasses[0].id) : '');

      setSelectedYearId(targetYear ? String(targetYear) : '');
      setSelectedExamId(targetExam ? String(targetExam) : '');
      setSelectedClassId(targetClass ? String(targetClass) : '');

      if (targetClass && targetExam) {
        await loadSubjectsForClass(targetClass, querySubjectId, targetExam, targetYear);
      }
    } catch (err) {
      console.error('Failed to load initial options:', err);
      toast.error('Failed to load filter options');
    } finally {
      setInitialLoading(false);
    }
  };

  const loadSubjectsForClass = async (classId, preselectSubId = '', examId = '', yearId = '') => {
    if (!classId) {
      setSubjects([]);
      setSelectedSubjectId('');
      setCurrentScheduleId('');
      setScheduleNotFound(false);
      return;
    }

    try {
      setSubjectsLoading(true);
      const activeExam = examId || selectedExamId;
      if (!activeExam) {
        setSubjects([]);
        setSelectedSubjectId('');
        setCurrentScheduleId('');
        setScheduleNotFound(false);
        return;
      }

      const activeYear = yearId !== undefined ? yearId : selectedYearId;
      const branchParam = getEffectiveBranchParam();
      // Load scheduled subjects specifically for this exam, class, and academic year
      const schedRes = await adminExaminationApi.getExamSchedules({
        exam_id: activeExam,
        class_id: classId,
        academic_year_id: activeYear || undefined,
        assigned_only: isTeacher ? 1 : undefined,
        ...branchParam,
      });

      const schedList = (schedRes?.data?.schedules || schedRes?.data || []).filter(Boolean);
      // For teachers, strictly filter schedules to only those assigned to this teacher
      const allowedSchedules = isTeacher
        ? schedList.filter((s) => s.isEditable !== false)
        : schedList;

      const uniqueSubsMap = new Map();
      allowedSchedules.forEach((s) => {
        if (s.subject_id && !uniqueSubsMap.has(s.subject_id)) {
          uniqueSubsMap.set(s.subject_id, {
            subject_id: s.subject_id,
            subject_name: s.subject_name || `Subject #${s.subject_id}`,
            schedule_id: s.id,
            date: s.date,
            isEditable: s.isEditable !== false,
          });
        }
      });

      const subs = sortSubjectsDesc(Array.from(uniqueSubsMap.values()));
      setSubjects(subs);

      if (subs.length === 0) {
        setSelectedSubjectId('');
        setCurrentScheduleId('');
        setIsSubjectEditable(true);
        setStudents([]);
        setHasRecordedAttendance(false);
        setScheduleNotFound(true);
        setHasSearched(true);
        return;
      }

      setScheduleNotFound(false);
      const matchedSub = preselectSubId ? subs.find((s) => String(s.subject_id) === String(preselectSubId)) : null;
      const targetSubObj = matchedSub || subs[0];
      const targetSubject = targetSubObj ? String(targetSubObj.subject_id) : '';
      setSelectedSubjectId(targetSubject);
      setCurrentScheduleId(targetSubObj?.schedule_id ? String(targetSubObj.schedule_id) : '');
      setExamScheduleDate(targetSubObj?.date || '');
      setIsSubjectEditable(targetSubObj ? targetSubObj.isEditable !== false : true);

      if (activeExam && classId && targetSubject) {
        fetchStudentsList(
          activeExam,
          classId,
          targetSubject,
          targetSubObj?.schedule_id,
          activeYear
        );
      }
    } catch (err) {
      console.error('Failed to load scheduled subjects for class:', err);
      setSubjects([]);
      setScheduleNotFound(true);
    } finally {
      setSubjectsLoading(false);
    }
  };

  const handleYearChange = (selectedOpt) => {
    const yr = selectedOpt ? selectedOpt.value : '';
    setSelectedYearId(yr);
    const matchedExams = yr
      ? exams.filter((ex) => String(ex.academic_year) === String(yr))
      : exams;
    const isCurValid = matchedExams.some((ex) => String(ex.id) === String(selectedExamId));
    const nextExam = isCurValid
      ? selectedExamId
      : matchedExams.length > 0
      ? String(matchedExams[0].id)
      : '';
    setSelectedExamId(nextExam);

    if (nextExam && selectedClassId) {
      loadSubjectsForClass(selectedClassId, '', nextExam, yr);
    } else {
      setSubjects([]);
      setSelectedSubjectId('');
      setCurrentScheduleId('');
      setStudents([]);
      setScheduleNotFound(false);
    }
  };

  const handleExamChange = async (selectedOpt) => {
    const newExamId = selectedOpt ? selectedOpt.value : '';
    setSelectedExamId(newExamId);
    setSelectedSubjectId('');
    setCurrentScheduleId('');
    setIsSubjectEditable(true);
    setExamScheduleDate('');
    setStudents([]);
    setHasRecordedAttendance(false);
    setHasSearched(false);
    if (newExamId && selectedClassId) {
      await loadSubjectsForClass(selectedClassId, '', newExamId, selectedYearId);
    } else {
      setSubjects([]);
      setScheduleNotFound(false);
    }
  };

  const handleClassChange = async (selectedOpt) => {
    const classId = selectedOpt ? selectedOpt.value : '';
    setSelectedClassId(classId);
    setSelectedSubjectId('');
    setCurrentScheduleId('');
    setIsSubjectEditable(true);
    setExamScheduleDate('');
    setStudents([]);
    setHasRecordedAttendance(false);
    setHasSearched(false);
    if (classId) {
      if (selectedExamId) {
        await loadSubjectsForClass(classId, '', selectedExamId, selectedYearId);
      } else {
        setSubjects([]);
        setScheduleNotFound(false);
      }
    } else {
      setSubjects([]);
      setScheduleNotFound(false);
    }
  };

  const handleSubjectChange = (selectedOpt) => {
    const newSubId = selectedOpt ? selectedOpt.value : '';
    setSelectedSubjectId(newSubId);
    const matchedSub = subjects.find((s) => String(s.subject_id) === String(newSubId));
    const schedId = matchedSub ? matchedSub.schedule_id : '';
    const schedDate = matchedSub?.date || '';
    setCurrentScheduleId(schedId ? String(schedId) : '');
    setExamScheduleDate(schedDate);
    setIsSubjectEditable(matchedSub ? matchedSub.isEditable !== false : true);
    if (selectedExamId && selectedClassId && newSubId) {
      fetchStudentsList(selectedExamId, selectedClassId, newSubId, schedId);
    } else {
      setStudents([]);
      setHasRecordedAttendance(false);
    }
  };

  const fetchStudentsList = async (examId, classId, subjectId, scheduleId = '', yearId = undefined) => {
    if (!examId || !classId || !subjectId) {
      toast.warning('Please select Exam, Class, and Subject.');
      return;
    }

    try {
      setLoading(true);
      setHasSearched(true);
      const effectiveYearId = yearId !== undefined ? yearId : selectedYearId;
      const branchParam = getEffectiveBranchParam();
      const res = await adminExaminationApi.getStudentsForExamAttendance({
        exam_id: examId,
        class_id: classId,
        subject_id: subjectId,
        academic_year_id: effectiveYearId || undefined,
        exam_schedule_id: scheduleId || currentScheduleId || queryScheduleId || undefined,
        roster: 1,
        ...branchParam,
      });

      if (res?.data?.hasSchedule === false) {
        setStudents([]);
        setHasRecordedAttendance(false);
        setScheduleNotFound(true);
        setExamScheduleDate('');
        return;
      }

      setScheduleNotFound(false);
      setExamScheduleDate(res?.data?.examSchedule?.date || '');
      if (res?.data?.isSubjectEditable !== undefined) {
        setIsSubjectEditable(Boolean(res.data.isSubjectEditable));
      }
      const rawList = res?.data?.rawAttendance || [];
      // Check if attendance exists specifically for this subject
      const hasSubjectAttendance = Boolean(
        res?.data?.isLocked ||
        (res?.data?.hasAttendance && rawList.some((r) => String(r.subject_id) === String(subjectId)))
      );
      setHasRecordedAttendance(hasSubjectAttendance);

      const studentList = res?.data?.students || [];
      const formatted = studentList.map((st) => {
        const existingStatus = st.subjectAttendance?.[subjectId] ?? st.attendance_status;
        return {
          ...st,
          attendanceStatus:
            existingStatus !== undefined && existingStatus !== null
              ? Number(existingStatus)
              : 1, // Default to Present (1)
        };
      });

      setStudents(formatted);
    } catch (err) {
      console.error('Failed to fetch students:', err);
      toast.error(err.message || 'Failed to fetch students');
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!selectedExamId || !selectedClassId || !selectedSubjectId) {
      toast.warning('Please select Exam, Class, and Subject.');
      return;
    }
    fetchStudentsList(selectedExamId, selectedClassId, selectedSubjectId, currentScheduleId);
  };

  const handleStatusChange = (studentId, statusVal) => {
    if (!isSubjectEditable && isTeacher) {
      toast.warning('You are not assigned to this subject. Attendance can only be viewed.');
      return;
    }
    if (isTeacherLocked) return;
    setStudents((prev) =>
      prev.map((s) =>
        s.student_id === studentId ? { ...s, attendanceStatus: statusVal } : s
      )
    );
  };

  const handleMarkAll = (statusVal) => {
    if (!isSubjectEditable && isTeacher) {
      toast.warning('You are not assigned to this subject. Attendance can only be viewed.');
      return;
    }
    if (isTeacherLocked) return;
    setStudents((prev) =>
      prev.map((s) => ({
        ...s,
        attendanceStatus: statusVal,
      }))
    );
  };

  const handleSubmitAttendance = async (e) => {
    e.preventDefault();

    if (!selectedExamId || !selectedClassId || !selectedSubjectId) {
      toast.warning('Please select Exam, Class, and Subject.');
      return;
    }

    if (!isSubjectEditable && isTeacher) {
      toast.error('You are not assigned to this subject. Attendance can only be viewed.');
      return;
    }

    if (isExamDateFuture) {
      toast.error(`Attendance Locked: Exam attendance cannot be recorded before the scheduled exam date (${examDateDisplay}).`);
      return;
    }

    if (students.length === 0) {
      toast.warning('No student records to save.');
      return;
    }

    try {
      setSaving(true);
      const branchParam = getEffectiveBranchParam();
      const records = students.map((s) => ({
        studentId: s.student_id,
        attendanceStatus: s.attendanceStatus,
      }));

      await adminExaminationApi.saveExamAttendanceBatch({
        academic_year_id: selectedYearId || undefined,
        exam_id: selectedExamId,
        class_id: selectedClassId,
        subject_id: selectedSubjectId,
        exam_schedule_id: currentScheduleId || queryScheduleId || undefined,
        ...branchParam,
        records,
      });

      toast.success(
        hasRecordedAttendance
          ? 'Exam attendance updated successfully!'
          : 'Exam attendance saved successfully!'
      );
      navigate(
        `${basePath}/examinations/attendance?exam_id=${encodeParam(selectedExamId)}&class_id=${encodeParam(selectedClassId)}`
      );
    } catch (err) {
      console.error('Failed to save attendance:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  const yearOptions = useMemo(
    () =>
      academicYears.map((y) => ({
        value: String(y.id),
        label: y.name || y.academic_year || `Year ${y.id}`,
      })),
    [academicYears]
  );

  const filteredExams = useMemo(
    () => exams.filter((ex) => !selectedYearId || String(ex.academic_year) === String(selectedYearId)),
    [exams, selectedYearId]
  );

  const examOptions = useMemo(
    () =>
      filteredExams.map((ex) => ({
        value: String(ex.id),
        label: ex.exam_name,
      })),
    [filteredExams]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name,
      })),
    [classes]
  );

  const subjectOptions = useMemo(
    () =>
      subjects.map((sub) => ({
        value: String(sub.subject_id),
        label: `${sub.subject_name}${sub.date ? ` (${sub.date})` : ''}`,
      })),
    [subjects]
  );

  const selectedYearOption = useMemo(
    () => yearOptions.find((o) => String(o.value) === String(selectedYearId)) || null,
    [yearOptions, selectedYearId]
  );

  const selectedExamOption = useMemo(
    () => examOptions.find((o) => String(o.value) === String(selectedExamId)) || null,
    [examOptions, selectedExamId]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => String(o.value) === String(selectedClassId)) || null,
    [classOptions, selectedClassId]
  );

  const selectedSubjectOption = useMemo(
    () => subjectOptions.find((o) => String(o.value) === String(selectedSubjectId)) || null,
    [subjectOptions, selectedSubjectId]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Add Attendance</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to={`${basePath}/examinations/attendance`}>Exam Attendance</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Add Attendance
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Add Exam Attendance
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Form onSubmit={handleSearchSubmit}>
            <Row className="g-3 align-items-end">
              <Col md={2}>
                <Form.Group controlId="academic_year_id">
                  <Form.Label className="fw-semibold">Academic Year</Form.Label>
                  <AppSelect
                    inputId="academic_year_id"
                    options={yearOptions}
                    value={selectedYearOption}
                    onChange={handleYearChange}
                    isLoading={initialLoading}
                    isDisabled={initialLoading || saving}
                    placeholder="Select Year"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="exam_id">
                  <Form.Label className="fw-semibold">
                    Exam <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="exam_id"
                    options={examOptions}
                    value={selectedExamOption}
                    onChange={handleExamChange}
                    isLoading={initialLoading}
                    isDisabled={initialLoading || saving}
                    placeholder={
                      selectedYearId && filteredExams.length === 0
                        ? 'No Exams for Selected Year'
                        : 'Select Exam'
                    }
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Form.Group controlId="class_id">
                  <Form.Label className="fw-semibold">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="class_id"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={handleClassChange}
                    isLoading={initialLoading}
                    isDisabled={initialLoading || saving}
                    placeholder="Select Class"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="subject_id">
                  <Form.Label className="fw-semibold">
                    Subject <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="subject_id"
                    options={subjectOptions}
                    value={selectedSubjectOption}
                    onChange={handleSubjectChange}
                    isLoading={subjectsLoading}
                    isDisabled={!selectedExamId || !selectedClassId || subjectsLoading || saving}
                    placeholder={
                      selectedExamId && selectedClassId && subjects.length === 0
                        ? isTeacher
                          ? 'No Assigned Subjects'
                          : 'No Scheduled Subjects'
                        : 'Select Subject'
                    }
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Button
                  variant="outline-primary"
                  className="w-100"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-1" />
                      Searching...
                    </>
                  ) : (
                    'Search'
                  )}
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Status Alerts */}
      {isTeacher && isExamDatePassed && (
        <Alert variant="warning" className="d-flex align-items-center gap-2 mb-3">
          <i className="ti ti-lock fs-5 text-warning"></i>
          <div>
            <strong>Attendance Locked:</strong> The scheduled exam date ({examDateDisplay}) has passed. Staff and teachers cannot alter past exam attendance. Please contact the school administration for any corrections.
          </div>
        </Alert>
      )}

      {isExamDateFuture && (
        <Alert variant="warning" className="d-flex align-items-center gap-2 mb-3">
          <i className="ti ti-lock fs-5 text-warning"></i>
          <div>
            <strong>Attendance Locked:</strong> This exam is scheduled for {examDateDisplay}. Exam attendance cannot be recorded before the scheduled exam date.
          </div>
        </Alert>
      )}

      {!isTeacher && isExamDatePassed && (
        <Alert variant="warning" className="d-flex align-items-center gap-2 mb-3">
          <i className="ti ti-shield-check fs-5 text-warning"></i>
          <div>
            <strong>School Administration Mode:</strong> The scheduled exam date ({examDateDisplay}) has passed. As School Administration, you have authority to review or update past attendance records.
          </div>
        </Alert>
      )}

      {!isTeacherLocked && !isExamDatePassed && hasRecordedAttendance && (
        <Alert variant="info" className="d-flex align-items-center gap-2 mb-3">
          <i className="ti ti-info-circle fs-5 text-info"></i>
          <div>
            <strong>Attendance Already Recorded:</strong> Exam attendance for this Exam, Class, and Subject has already been saved. You can review or adjust statuses and click <strong>Update Attendance</strong> to save changes.
          </div>
        </Alert>
      )}

      {/* Student Attendance Table Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Students List{students.length > 0 ? ` (${students.length})` : ''}
          </Card.Title>
          {students.length > 0 && (
            <Stack direction="horizontal" gap={2} className="flex-wrap">
              <Button
                type="button"
                size="sm"
                variant="outline-success"
                onClick={() => handleMarkAll(1)}
                disabled={(!isSubjectEditable && isTeacher) || isTeacherLocked || saving}
              >
                <i className="ti ti-check me-1"></i> Mark All Present
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline-danger"
                onClick={() => handleMarkAll(0)}
                disabled={(!isSubjectEditable && isTeacher) || isTeacherLocked || saving}
              >
                <i className="ti ti-x me-1"></i> Mark All Absent
              </Button>
            </Stack>
          )}
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0" id="examTable">
            <thead className="table-light">
              <tr>
                <th className="text-center" style={{ width: '70px' }}>Sl No</th>
                <th className="text-center" style={{ width: '150px' }}>Admission No</th>
                <th className="text-center">Student Name</th>
                <th className="text-center" style={{ width: '100px' }}>Class</th>
                <th className="text-center" style={{ width: '110px' }}>Section</th>
                <th className="text-center" style={{ width: '220px' }}>Attendance</th>
              </tr>
            </thead>
            <tbody>
              {initialLoading || loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading students...
                  </td>
                </tr>
              ) : scheduleNotFound || (selectedExamId && selectedClassId && subjects.length === 0) ? (
                <tr>
                  <td colSpan={6} className="text-center py-4">
                    <NoData
                      title="No Exam Schedule Found"
                      message="No exam schedule has been created for this Exam and Class. Please schedule the exam before taking attendance."
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : !hasSearched && students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-muted py-4">
                    Please select Exam, Class, and Subject, then click Search.
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4">
                    <NoData
                      title="No Students Found"
                      message="No students found for this class."
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                students.map((st, idx) => {
                  const fullName = `${st.first_name || ''} ${st.last_name || ''}`.trim();
                  return (
                    <tr key={st.student_id}>
                      <td className="text-center">{idx + 1}</td>
                      <td className="text-center">{st.admission_no || '-'}</td>
                      <td className="text-center">
                        <div className="d-flex justify-content-center align-items-center gap-2">
                          <Avatar src={st.picture} name={fullName} size={36} rounded={true} />
                          <div className="text-start">
                            <p className="text-dark mb-0 fw-medium">{fullName}</p>
                            <small className="text-muted">
                              Roll No : {st.roll_no || '-'}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td className="text-center">{st.class_name || '-'}</td>
                      <td className="text-center">{st.section_name || '-'}</td>
                      <td className="text-center">
                        <div className="d-flex justify-content-center gap-3">
                          <Form.Check
                            inline
                            type="radio"
                            name={`attendance_${st.student_id}`}
                            id={`present_${st.student_id}`}
                            label={<span className="text-success fw-medium">Present</span>}
                            checked={st.attendanceStatus === 1}
                            disabled={(!isSubjectEditable && isTeacher) || isTeacherLocked || saving}
                            title={
                              !isSubjectEditable && isTeacher
                                ? 'You are not assigned to this subject. Attendance can only be viewed.'
                                : ''
                            }
                            onChange={() => handleStatusChange(st.student_id, 1)}
                          />
                          <Form.Check
                            inline
                            type="radio"
                            name={`attendance_${st.student_id}`}
                            id={`absent_${st.student_id}`}
                            label={<span className="text-danger fw-medium">Absent</span>}
                            checked={Number(st.attendanceStatus) === 0 || Number(st.attendanceStatus) === 2}
                            disabled={(!isSubjectEditable && isTeacher) || isTeacherLocked || saving}
                            title={
                              !isSubjectEditable && isTeacher
                                ? 'You are not assigned to this subject. Attendance can only be viewed.'
                                : ''
                            }
                            onChange={() => handleStatusChange(st.student_id, 0)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>

        {students.length > 0 && (
          <Card.Footer className="bg-white d-flex justify-content-end gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate(`${basePath}/examinations/attendance`)}
              disabled={saving}
            >
              {isTeacherLocked ? 'Back' : 'Cancel'}
            </Button>
            {!isSubjectEditable && isTeacher ? (
              <Button
                type="button"
                variant="secondary"
                disabled
                title="You are not assigned to this subject. Attendance can only be viewed."
              >
                <i className="ti ti-eye me-1"></i> View Only
              </Button>
            ) : isTeacherLocked ? (
              <Button
                type="button"
                variant="secondary"
                disabled
                title="Exam attendance is locked for staff and teachers"
              >
                <i className="ti ti-lock me-1"></i> Attendance Locked
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                onClick={handleSubmitAttendance}
                disabled={saving}
              >
                {saving ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Saving...
                  </>
                ) : hasRecordedAttendance ? (
                  'Update Attendance'
                ) : (
                  'Submit Attendance'
                )}
              </Button>
            )}
          </Card.Footer>
        )}
      </Card>
    </div>
  );
};

export default AddExamAttendance;
