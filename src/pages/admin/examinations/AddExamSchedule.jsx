import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import { Alert, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import {
  fetchTeacherClassesApi,
  fetchTeacherAcademicYearsApi,
} from '../../../api/teacherAcademic.api';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import {
  sortAcademicYearsDesc,
  sortExamsDesc,
  sortClassesDesc,
  sortSubjectsDesc,
} from '../../../utils/dropdownSort.util';

const AddExamSchedule = () => {
  const { teacher, isAuthenticated: isTeacherAuth } = useSelector((state) => state.teacherAuth || {});
  const isAdminPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
  const isTeacherPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const isTeacher = !isAdminPath && Boolean(isTeacherPath || (isTeacherAuth && teacher));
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

  const decodeParamId = (val) => {
    if (!val) return '';
    try {
      const unescaped = decodeURIComponent(val);
      const decoded = atob(unescaped);
      if (/^\d+$/.test(decoded)) return decoded;
    } catch (e) {}
    return val;
  };

  const queryExamId = decodeParamId(searchParams.get('exam_id'));
  const queryClassId = decodeParamId(searchParams.get('class_id'));
  const queryYearId = decodeParamId(searchParams.get('academic_year_id'));

  const [academicYears, setAcademicYears] = useState([]);
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState(queryYearId);

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState(queryExamId);
  const [selectedClassId, setSelectedClassId] = useState(queryClassId);

  const [subjects, setSubjects] = useState([]);
  const [scheduleEntries, setScheduleEntries] = useState({});
  const [existingScheduleCount, setExistingScheduleCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [examsLoading, setExamsLoading] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchInitialData();
    if (isTeacher) return undefined;
    const handleBranchChange = () => {
      fetchInitialData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, [isTeacher, teacherBranchId]);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const branchParam = getEffectiveBranchParam();
      const fetchYears = isTeacher ? fetchTeacherAcademicYearsApi : adminAcademicApi.getAllAcademicYears;
      const fetchClasses = isTeacher ? fetchTeacherClassesApi : adminAcademicApi.getAllClasses;
      const [ayRes, clsRes] = await Promise.all([
        fetchYears().catch(() => ({ data: [] })),
        fetchClasses({ status: 1, ...branchParam }).catch(() => ({ data: [] })),
      ]);

      const ayList = Array.isArray(ayRes?.data)
        ? ayRes.data
        : Array.isArray(ayRes?.data?.academic_years)
        ? ayRes.data.academic_years
        : Array.isArray(ayRes)
        ? ayRes
        : [];

      const classesList = Array.isArray(clsRes?.data)
        ? clsRes.data
        : Array.isArray(clsRes?.data?.classes)
        ? clsRes.data.classes
        : Array.isArray(clsRes)
        ? clsRes
        : [];

      const sortedYears = sortAcademicYearsDesc(ayList);
      const sortedClasses = sortClassesDesc(classesList);

      setAcademicYears(sortedYears);
      setClasses(sortedClasses);

      const currentYr =
        sortedYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
        sortedYears[0];
      const targetYear = queryYearId || (currentYr ? String(currentYr.id) : '');
      setSelectedAcademicYearId(targetYear);

      const exRes = await adminExaminationApi.getAllExams({
        academic_year: targetYear,
        status: 1,
        ...branchParam,
      }).catch(() => ({ data: [] }));

      const examsList = Array.isArray(exRes?.data?.exams)
        ? exRes.data.exams
        : Array.isArray(exRes?.data)
        ? exRes.data
        : [];

      const sortedExams = sortExamsDesc(examsList);
      setExams(sortedExams);

      const targetExam = selectedExamId || (sortedExams.length > 0 ? String(sortedExams[0].id) : '');
      const targetClass = selectedClassId || (sortedClasses.length > 0 ? String(sortedClasses[0].id) : '');

      setSelectedExamId(targetExam);
      setSelectedClassId(targetClass);

      if (targetExam && targetClass) {
        loadScheduleMatrix(targetExam, targetClass, targetYear);
      }
    } catch (err) {
      console.error('Failed to load initial data:', err);
      toast.error('Failed to load exams and classes');
    } finally {
      setLoading(false);
    }
  };

  const loadScheduleMatrix = async (examId, classId, yearId = selectedAcademicYearId) => {
    if (!examId || !classId) {
      setSubjects([]);
      setScheduleEntries({});
      return;
    }

    try {
      setTableLoading(true);
      const branchParam = getEffectiveBranchParam();
      const [configRes, schRes] = await Promise.all([
        adminExaminationApi.getExamSubjectConfig({
          exam_id: examId,
          class_id: classId,
          configured_only: 1,
          ...branchParam,
        }),
        adminExaminationApi.getExamSchedules({ exam_id: examId, class_id: classId, academic_year_id: yearId, ...branchParam }),
      ]);

      const subs = sortSubjectsDesc(configRes?.data?.subjects || []);
      setSubjects(subs);

      const existingSchedules = schRes?.data?.schedules || [];
      setExistingScheduleCount(existingSchedules.length);

      const todayStr = new Date().toISOString().split('T')[0];
      const initialMap = {};

      subs.forEach((sub) => {
        const matched = existingSchedules.find((s) => `${s.subject_id}` === `${sub.subject_id}`);
        if (matched) {
          initialMap[sub.subject_id] = {
            date: matched.date ? String(matched.date).split('T')[0] : todayStr,
            start_time: matched.start_time ? String(matched.start_time).substring(0, 5) : '08:00',
            end_time: matched.end_time ? String(matched.end_time).substring(0, 5) : '10:00',
          };
        } else {
          initialMap[sub.subject_id] = {
            date: todayStr,
            start_time: '08:00',
            end_time: '10:00',
          };
        }
      });

      setScheduleEntries(initialMap);
    } catch (err) {
      console.error('Failed to load subjects schedule:', err);
      toast.error('Failed to load subjects for selected class');
    } finally {
      setTableLoading(false);
    }
  };

  const handleAcademicYearChange = async (selectedOpt) => {
    const yearId = selectedOpt ? selectedOpt.value : '';
    setSelectedAcademicYearId(yearId);

    try {
      setExamsLoading(true);
      setTableLoading(true);
      const branchParam = getEffectiveBranchParam();
      const exRes = await adminExaminationApi.getAllExams({
        academic_year: yearId,
        status: 1,
        ...branchParam,
      }).catch(() => ({ data: [] }));

      const examsList = Array.isArray(exRes?.data?.exams)
        ? exRes.data.exams
        : Array.isArray(exRes?.data)
        ? exRes.data
        : [];

      const sortedExams = sortExamsDesc(examsList);
      setExams(sortedExams);

      const nextExamId = sortedExams.length > 0 ? String(sortedExams[0].id) : '';
      setSelectedExamId(nextExamId);

      if (nextExamId && selectedClassId) {
        loadScheduleMatrix(nextExamId, selectedClassId, yearId);
      } else {
        setSubjects([]);
        setScheduleEntries({});
      }
    } catch (err) {
      console.error('Failed to reload exams for academic year:', err);
    } finally {
      setExamsLoading(false);
      setTableLoading(false);
    }
  };

  const handleExamChange = (selectedOpt) => {
    const val = selectedOpt ? selectedOpt.value : '';
    setSelectedExamId(val);
    if (val && selectedClassId) {
      loadScheduleMatrix(val, selectedClassId, selectedAcademicYearId);
    } else {
      setSubjects([]);
      setScheduleEntries({});
      setExistingScheduleCount(0);
    }
  };

  const handleClassChange = (selectedOpt) => {
    const val = selectedOpt ? selectedOpt.value : '';
    setSelectedClassId(val);
    if (selectedExamId && val) {
      loadScheduleMatrix(selectedExamId, val, selectedAcademicYearId);
    } else {
      setSubjects([]);
      setScheduleEntries({});
      setExistingScheduleCount(0);
    }
  };

  const handleFieldChange = (subjectId, field, val) => {
    setScheduleEntries((prev) => ({
      ...prev,
      [subjectId]: {
        ...prev[subjectId],
        [field]: val,
      },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedExamId || !selectedClassId) {
      toast.warning('Please select Exam and Class.');
      return;
    }

    if (subjects.length === 0) {
      toast.warning('No subjects available for the selected class.');
      return;
    }

    try {
      setSaving(true);
      const branchParam = getEffectiveBranchParam();
      const items = subjects.map((sub) => {
        const entry = scheduleEntries[sub.subject_id] || {};
        return {
          subject_id: sub.subject_id,
          date: entry.date || new Date().toISOString().split('T')[0],
          start_time: entry.start_time || '08:00',
          end_time: entry.end_time || '10:00',
          status: 1,
        };
      });

      await adminExaminationApi.createExamSchedule({
        exam_id: selectedExamId,
        class_id: selectedClassId,
        academic_year_id: selectedAcademicYearId,
        ...branchParam,
        items,
      });

      toast.success('Exam schedule saved successfully!');
      navigate(`${basePath}/examinations/schedules`);
    } catch (err) {
      console.error('Failed to save exam schedule:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save exam schedule.');
    } finally {
      setSaving(false);
    }
  };

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.name || ay.academic_year || ay.academic_year_name || ay.year || `Year ${ay.id}`,
      })),
    [academicYears]
  );

  const examOptions = useMemo(
    () =>
      exams.map((exam) => ({
        value: String(exam.id),
        label: exam.exam_name,
      })),
    [exams]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name,
      })),
    [classes]
  );

  const selectedAcademicYearOption = useMemo(
    () => academicYearOptions.find((o) => String(o.value) === String(selectedAcademicYearId)) || null,
    [academicYearOptions, selectedAcademicYearId]
  );

  const selectedExamOption = useMemo(
    () => examOptions.find((o) => String(o.value) === String(selectedExamId)) || null,
    [examOptions, selectedExamId]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => String(o.value) === String(selectedClassId)) || null,
    [classOptions, selectedClassId]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            {existingScheduleCount > 0 ? 'Edit Exam Schedule' : 'Add Exam Schedule'}
          </h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to={`${basePath}/examinations/schedules`}>Exam Schedule</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {existingScheduleCount > 0 ? 'Edit Exam Schedule' : 'Add Exam Schedule'}
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row>
        <Col md={12}>
          <Form onSubmit={handleSubmit}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Exam Schedule
                </Card.Title>
              </Card.Header>

              {/* Filters Box */}
              <Card.Body className="border-bottom">
                <Row className="g-3">
                  <Col md={3}>
                    <Form.Group controlId="academic_year_id">
                      <Form.Label className="fw-semibold">
                        Academic Year <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        inputId="academic_year_id"
                        options={academicYearOptions}
                        value={selectedAcademicYearOption}
                        onChange={handleAcademicYearChange}
                        isLoading={loading}
                        isDisabled={loading || saving}
                        placeholder="Select Academic Year"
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
                        isLoading={loading || examsLoading}
                        isDisabled={loading || examsLoading || saving}
                        placeholder="Select Exam"
                        isClearable
                      />
                    </Form.Group>
                  </Col>
                  <Col md={3}>
                    <Form.Group controlId="class_id">
                      <Form.Label className="fw-semibold">
                        Class <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        inputId="class_id"
                        options={classOptions}
                        value={selectedClassOption}
                        onChange={handleClassChange}
                        isLoading={loading}
                        isDisabled={loading || saving}
                        placeholder="Select Class"
                        isClearable
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </Card.Body>

              {/* Card Body */}
              <Card.Body>
                {existingScheduleCount > 0 && (
                  <Alert variant="info" className="d-flex align-items-center gap-2 mb-3">
                    <i className="ti ti-info-circle fs-5"></i>
                    <div>
                      Exam schedule is already created. Updating the fields below will modify existing timetable entries.
                    </div>
                  </Alert>
                )}

                <div id="examScheduleDiv">
                  {loading || tableLoading ? (
                    <div className="text-center py-5">
                      <Spinner animation="border" variant="primary" role="status">
                        <span className="visually-hidden">Loading...</span>
                      </Spinner>
                      <p className="mt-2 mb-0 text-muted">Loading subjects and timetable...</p>
                    </div>
                  ) : subjects.length === 0 ? (
                    <div className="text-center py-5 text-muted">
                      <i className="ti ti-calendar-event fs-1 mb-2 d-block"></i>
                      <p className="mb-0">
                        {selectedExamId && selectedClassId
                          ? 'No exam subjects or marks have been configured for this class and exam yet.'
                          : 'Please select an Exam and Class to view the schedule timetable.'}
                      </p>
                    </div>
                  ) : (
                    <Table striped bordered hover responsive className="align-middle mb-0">
                      <thead className="table-light text-center">
                        <tr>
                          <th rowSpan={2} className="text-center" style={{ width: '80px' }}>
                            Sl No.
                          </th>
                          <th rowSpan={2} className="text-center">
                            Subject
                          </th>
                          <th rowSpan={2} className="text-center" style={{ width: '220px' }}>
                            Date
                          </th>
                          <th colSpan={2} className="text-center">
                            Time
                          </th>
                        </tr>
                        <tr>
                          <th className="text-center" style={{ width: '180px' }}>
                            Start
                          </th>
                          <th className="text-center" style={{ width: '180px' }}>
                            End
                          </th>
                        </tr>
                      </thead>
                      <tbody id="examScheduleTbody">
                        {subjects.map((sub, idx) => {
                          const entry = scheduleEntries[sub.subject_id] || {
                            date: new Date().toISOString().split('T')[0],
                            start_time: '08:00',
                            end_time: '10:00',
                          };
                          return (
                            <tr key={sub.subject_id}>
                              <td className="text-center">{idx + 1}</td>
                              <td className="text-center fw-medium">{sub.subject_name}</td>
                              <td className="text-center">
                                <Form.Control
                                  type="date"
                                  className="text-center"
                                  value={entry.date || ''}
                                  onChange={(e) =>
                                    handleFieldChange(sub.subject_id, 'date', e.target.value)
                                  }
                                  required
                                />
                              </td>
                              <td className="text-center">
                                <Form.Control
                                  type="time"
                                  className="text-center"
                                  value={entry.start_time || ''}
                                  onChange={(e) =>
                                    handleFieldChange(sub.subject_id, 'start_time', e.target.value)
                                  }
                                  required
                                />
                              </td>
                              <td className="text-center">
                                <Form.Control
                                  type="time"
                                  className="text-center"
                                  value={entry.end_time || ''}
                                  onChange={(e) =>
                                    handleFieldChange(sub.subject_id, 'end_time', e.target.value)
                                  }
                                  required
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </Table>
                  )}
                </div>
              </Card.Body>

              <Card.Footer className="bg-white d-flex justify-content-end gap-2">
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={() => navigate(`${basePath}/examinations/schedules`)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={saving || tableLoading || subjects.length === 0}
                >
                  {saving ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Saving...
                    </>
                  ) : (
                    'Submit'
                  )}
                </Button>
              </Card.Footer>
            </Card>
          </Form>
        </Col>
      </Row>
    </div>
  );
};

export default AddExamSchedule;
