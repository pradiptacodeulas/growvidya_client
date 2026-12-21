import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Button,
  Card,
  Col,
  Dropdown,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import {
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
  fetchTeacherAcademicYearsApi,
} from '../../../api/teacherAcademic.api';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import NoData from '../../../components/common/NoData';
import {
  sortAcademicYearsDesc,
  sortExamsDesc,
  sortClassesDesc,
  sortSectionsDesc,
  sortGradesDesc,
  sortSubjectsDesc,
  sortExamTypesDesc,
} from '../../../utils/dropdownSort.util';

const AddExamResult = () => {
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
  const querySectionId = decodeParamId(searchParams.get('section_id'));

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [grades, setGrades] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  // Selection
  const [selectedYear, setSelectedYear] = useState(queryYearId);
  const [selectedExam, setSelectedExam] = useState(queryExamId);
  const [selectedClass, setSelectedClass] = useState(queryClassId);
  const [selectedSection, setSelectedSection] = useState(querySectionId);

  // Student Search Results
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Datatable Search & Server-Side Pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const searchTimerRef = useRef(null);
  const requestIdRef = useRef(0);

  // Marks Modal State
  const [showModal, setShowModal] = useState(false);
  const [activeStudent, setActiveStudent] = useState(null);
  const [examTypes, setExamTypes] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [marksMatrix, setMarksMatrix] = useState({}); // { [subjectId]: { [examTypeId]: mark } }
  const [gradesMatrix, setGradesMatrix] = useState({}); // { [subjectId]: gradeId }
  const [existingMarksMap, setExistingMarksMap] = useState({}); // { [`${subId}_${typeId}`]: true }
  const [studentAttendanceMap, setStudentAttendanceMap] = useState({}); // { [subjectId]: attendance_status }
  const [configuredMarksMap, setConfiguredMarksMap] = useState({}); // { [`${subId}_${typeId}`]: maxMark }
  const [hasPatternConfig, setHasPatternConfig] = useState(false);
  const [isTeacherUser, setIsTeacherUser] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchInitialData();
    if (isTeacher) {
      return () => {
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      };
    }
    const handleBranchChange = () => {
      fetchInitialData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [isTeacher, teacherBranchId]);

  const fetchSectionsForClass = async (classId) => {
    if (!classId) {
      setSections([]);
      return;
    }
    try {
      setSectionsLoading(true);
      const branchParam = getEffectiveBranchParam();
      const fetchSections = isTeacher
        ? fetchTeacherSectionsApi
        : adminAcademicApi.fetchSectionsApi;
      const res = await fetchSections({ class_id: classId, status: 1, ...branchParam });
      const secList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.sections)
        ? res.data.sections
        : Array.isArray(res)
        ? res
        : [];
      setSections(sortSectionsDesc(secList));
    } catch (err) {
      console.error('Failed to load sections:', err);
      setSections([]);
    } finally {
      setSectionsLoading(false);
    }
  };

  const fetchInitialData = async () => {
    try {
      setInitialLoading(true);
      const branchParam = getEffectiveBranchParam();
      const fetchClasses = isTeacher ? fetchTeacherClassesApi : adminAcademicApi.getAllClasses;
      const fetchYears = isTeacher
        ? fetchTeacherAcademicYearsApi
        : adminAcademicApi.getAllAcademicYears;
      const [exRes, clsRes, grRes, yrRes] = await Promise.all([
        adminExaminationApi.getAllExams({ status: 1, ...branchParam }).catch(() => ({ data: [] })),
        fetchClasses({ status: 1, ...branchParam }).catch(() => ({ data: [] })),
        adminExaminationApi.getAllGrades({ status: 1, ...branchParam }).catch(() => ({ data: [] })),
        fetchYears().catch(() => ({ data: [] })),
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

      const gradesList = Array.isArray(grRes?.data?.grades)
        ? grRes.data.grades
        : Array.isArray(grRes?.data)
        ? grRes.data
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
      const sortedGrades = sortGradesDesc(gradesList);
      const sortedYears = sortAcademicYearsDesc(yearsList);

      setExams(sortedExams);
      setClasses(sortedClasses);
      setGrades(sortedGrades);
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
          sortedYears.find(
            (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
          ) || sortedYears[0];
        targetYear = currentYear ? String(currentYear.id) : '';
      }

      const yearExams = targetYear
        ? sortedExams.filter((ex) => String(ex.academic_year) === String(targetYear))
        : [];

      let targetExam = queryExamId;
      if (!targetExam || !yearExams.some((ex) => String(ex.id) === String(targetExam))) {
        targetExam = yearExams.length > 0 ? String(yearExams[0].id) : '';
      }
      const targetClass = queryClassId || (sortedClasses.length > 0 ? String(sortedClasses[0].id) : '');

      setSelectedYear(targetYear ? String(targetYear) : '');
      setSelectedExam(targetExam ? String(targetExam) : '');
      setSelectedClass(targetClass ? String(targetClass) : '');

      if (targetClass) {
        await fetchSectionsForClass(targetClass);
      }

      if (targetYear && targetExam && targetClass) {
        performSearch(targetExam, targetClass, targetYear, querySectionId, 1, pageSize, '');
      } else {
        setStudents([]);
        setTotalRecords(0);
        setTotalPages(1);
        setCurrentPage(1);
        setHasSearched(false);
      }
    } catch (err) {
      console.error('Failed to load initial data:', err);
      toast.error('Failed to load filter options');
    } finally {
      setInitialLoading(false);
    }
  };

  const filteredExams = useMemo(() => {
    if (!selectedYear) return [];
    return exams.filter((ex) => String(ex.academic_year) === String(selectedYear));
  }, [exams, selectedYear]);

  const handleYearChange = (yearId) => {
    setSelectedYear(yearId);
    const matchedExams = yearId
      ? exams.filter((ex) => String(ex.academic_year) === String(yearId))
      : [];
    const isCurrentValid = matchedExams.some((ex) => String(ex.id) === String(selectedExam));
    const nextExam = isCurrentValid
      ? selectedExam
      : matchedExams.length > 0
      ? String(matchedExams[0].id)
      : '';
    setSelectedExam(nextExam);

    if (yearId && nextExam && selectedClass) {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      performSearch(nextExam, selectedClass, yearId, selectedSection, 1, pageSize, searchTerm);
    } else {
      setStudents([]);
      setTotalRecords(0);
      setTotalPages(1);
      setCurrentPage(1);
      setHasSearched(false);
    }
  };

  const handleClassChange = async (classId) => {
    setSelectedClass(classId);
    setSelectedSection('');
    setStudents([]);
    setTotalRecords(0);
    setTotalPages(1);
    setCurrentPage(1);
    setSearchTerm('');
    setHasSearched(false);
    if (classId) {
      await fetchSectionsForClass(classId);
    } else {
      setSections([]);
    }
  };

  const performSearch = async (
    examId,
    classId,
    yearId = selectedYear,
    sectionId = selectedSection,
    page = currentPage,
    limit = pageSize,
    search = searchTerm
  ) => {
    if (!examId || !classId) {
      toast.warning('Please select Exam and Class.');
      return;
    }

    const reqId = ++requestIdRef.current;

    try {
      setLoading(true);
      setHasSearched(true);
      const targetPage = Math.max(1, Number(page) || 1);
      const targetLimit = Math.max(1, Number(limit) || 10);
      setCurrentPage(targetPage);

      const branchParam = getEffectiveBranchParam();
      const params = {
        exam_id: examId,
        class_id: classId,
        section_id: sectionId || undefined,
        academic_year_id: yearId || undefined,
        page: targetPage,
        limit: targetLimit,
        ...branchParam,
      };
      if (typeof search === 'string' && search.trim()) {
        params.search = search.trim();
      }

      const res = await adminExaminationApi.getStudentsForExamAttendance(params);
      if (reqId !== requestIdRef.current) return;

      const list = res?.data?.students || [];
      const total = typeof res?.data?.total === 'number' ? res.data.total : list.length;
      const resolvedTotalPages =
        typeof res?.data?.totalPages === 'number'
          ? Math.max(1, res.data.totalPages)
          : Math.max(1, Math.ceil(total / targetLimit));

      setStudents(list);
      setTotalRecords(total);
      setTotalPages(resolvedTotalPages);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      console.error('Failed to load students:', err);
      toast.error(err.message || 'Failed to load students');
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    performSearch(selectedExam, selectedClass, selectedYear, selectedSection, 1, pageSize, searchTerm);
  };

  const handleRefresh = () => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    performSearch(selectedExam, selectedClass, selectedYear, selectedSection, currentPage, pageSize, searchTerm);
  };

  const handleTableSearchChange = (e) => {
    const val = e?.target?.value ?? '';
    setSearchTerm(val);
    setCurrentPage(1);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!selectedExam || !selectedClass) return;
    searchTimerRef.current = setTimeout(() => {
      performSearch(selectedExam, selectedClass, selectedYear, selectedSection, 1, pageSize, val);
    }, 350);
  };

  const handleLimitChange = (newSize) => {
    const resolvedSize = Number(newSize) || 10;
    setPageSize(resolvedSize);
    setCurrentPage(1);
    if (selectedExam && selectedClass) {
      performSearch(selectedExam, selectedClass, selectedYear, selectedSection, 1, resolvedSize, searchTerm);
    }
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages || newPage === currentPage) return;
    setCurrentPage(newPage);
    if (selectedExam && selectedClass) {
      performSearch(selectedExam, selectedClass, selectedYear, selectedSection, newPage, pageSize, searchTerm);
    }
  };

  const handleExportExcel = async () => {
    if (!selectedExam || !selectedClass || totalRecords === 0) {
      toast.info('No exam result records to export.');
      return;
    }

    try {
      let exportList = students;
      if (totalRecords > students.length) {
        const branchParam = getEffectiveBranchParam();
        const params = {
          exam_id: selectedExam,
          class_id: selectedClass,
          section_id: selectedSection || undefined,
          academic_year_id: selectedYear || undefined,
          page: 1,
          limit: Math.max(totalRecords, 10000),
          ...branchParam,
        };
        if (searchTerm.trim()) {
          params.search = searchTerm.trim();
        }
        const res = await adminExaminationApi.getStudentsForExamAttendance(params);
        exportList = res?.data?.students || students;
      }

      if (!exportList || exportList.length === 0) {
        toast.info('No exam result records to export.');
        return;
      }

      let csv = 'Sl No,Admission No,Roll No,Student Name,Class,Section\n';
      exportList.forEach((s, i) => {
        const name = `${s.first_name || ''} ${s.last_name || ''}`.trim().replace(/"/g, '""');
        csv += `"${i + 1}","${s.admission_no || ''}","${s.roll_no || ''}","${name}","${s.class_name || ''}","${s.section_name || ''}"\n`;
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Exam_Result_Students_${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to export students:', err);
      toast.error(err.message || 'Failed to export exam result records.');
    }
  };

  const handleOpenMarksModal = async (student) => {
    try {
      const studentId = student.student_id || student.id || student.stu_id;
      setActiveStudent(student);
      setShowModal(true);
      setModalLoading(true);

      const branchParam = getEffectiveBranchParam();
      const [configRes, marksheetRes] = await Promise.all([
        adminExaminationApi.getExamSubjectConfig({
          exam_id: selectedExam,
          class_id: selectedClass,
          configured_only: 1,
          ...branchParam,
        }),
        adminExaminationApi
          .getStudentMarksheet(studentId, { exam_id: selectedExam, ...branchParam })
          .catch(() => ({ data: null })),
      ]);

      const subList = sortSubjectsDesc(configRes?.data?.subjects || []);
      const existingMarks = marksheetRes?.data?.marks || [];

      // Build map of configured marks for each subject and exam type
      const confMarks = configRes?.data?.configuredMarks || [];
      const confMap = {};
      const configuredTypeIds = new Set();
      confMarks.forEach((cm) => {
        const isChecked = Number(cm.is_check) === 1 || cm.is_check === true || cm.is_check === '1';
        const markVal = parseFloat(cm.mark ?? cm.full_mark ?? 0);
        if (isChecked && markVal > 0) {
          confMap[`${cm.subject_id}_${cm.exam_type_id}`] = markVal;
          configuredTypeIds.add(Number(cm.exam_type_id));
        }
      });

      const recordedTypeIds = new Set(
        existingMarks
          .map((m) => (m.exam_type_id != null ? Number(m.exam_type_id) : null))
          .filter((id) => id !== null)
      );

      let typesList = sortExamTypesDesc(configRes?.data?.examTypes || []);
      if (configuredTypeIds.size > 0) {
        typesList = typesList.filter((et) => {
          const id = Number(et.exam_type_id !== undefined ? et.exam_type_id : et.id);
          return configuredTypeIds.has(id) || recordedTypeIds.has(id);
        });
      }

      // Preserve any historical recorded exam types if not in current config
      existingMarks.forEach((m) => {
        if (m.exam_type_id == null) return;
        const mTypeId = Number(m.exam_type_id);
        const alreadyPresent = typesList.some(
          (et) => Number(et.exam_type_id !== undefined ? et.exam_type_id : et.id) === mTypeId
        );
        if (!alreadyPresent) {
          typesList.push({
            exam_type_id: mTypeId,
            exam_type: m.exam_type || m.exam_type_name || `Type #${mTypeId}`,
          });
        }
      });

      setSubjects(subList);
      setExamTypes(typesList);
      setIsTeacherUser(Boolean(configRes?.data?.isTeacherUser));
      setConfiguredMarksMap(confMap);
      setHasPatternConfig(confMarks.length > 0);

      // Pre-fill existing marks if already recorded and lock them
      const initialMarks = {};
      const initialGrades = {};
      const initialExistingMap = {};

      existingMarks.forEach((m) => {
        const sId = m.subject_id;
        const etId = m.exam_type_id;
        if (!initialMarks[sId]) {
          initialMarks[sId] = {};
        }
        initialMarks[sId][etId] = m.marks;
        if (m.grade_id) {
          initialGrades[sId] = m.grade_id;
        }
        initialExistingMap[`${sId}_${etId}`] = true;
      });

      setMarksMatrix(initialMarks);
      setGradesMatrix(initialGrades);
      setExistingMarksMap(initialExistingMap);

      const attMap = marksheetRes?.data?.attendance || marksheetRes?.attendance || {};
      setStudentAttendanceMap(attMap);
    } catch (err) {
      console.error('Failed to load marks entry matrix:', err);
      toast.error('Failed to load marks entry form.');
    } finally {
      setModalLoading(false);
    }
  };

  const handleMarkChange = (subjectId, examTypeId, val) => {
    // If subject is not editable for this user, do not allow change
    const targetSub = subjects.find((s) => s.subject_id === subjectId);
    if (targetSub && targetSub.isEditable === false) {
      return;
    }

    // Check attendance status
    const attendanceStatus = studentAttendanceMap[subjectId];
    const isAttendanceUnmarked = attendanceStatus === undefined || attendanceStatus === null || attendanceStatus === '';
    if (isAttendanceUnmarked) {
      toast.warning('Attendance has not been recorded for this subject. Please record attendance first.');
      return;
    }

    const targetType = examTypes.find((et) => (et.exam_type_id !== undefined ? et.exam_type_id : et.id) === examTypeId);
    const isTheoryType = /theory|written/i.test(String(targetType?.exam_type || targetType?.name || ''));
    const isStudentAbsent = Number(attendanceStatus) === 0 || Number(attendanceStatus) === 2 || String(attendanceStatus).toLowerCase() === 'absent';

    if (isStudentAbsent && isTheoryType) {
      toast.warning('Student is marked absent in theory exam attendance. Theory marks cannot be entered.');
      return;
    }

    // If subject has no assessment/marks configured for this exam type, disallow change
    const key = `${subjectId}_${examTypeId}`;
    if (hasPatternConfig && !configuredMarksMap[key]) {
      return;
    }

    // If already exists, do not allow change
    if (existingMarksMap[key]) {
      return;
    }

    let numericVal = val === '' ? '' : Math.max(0, parseFloat(val) || 0);
    const maxAllowed = configuredMarksMap[key];
    if (numericVal !== '' && maxAllowed !== undefined && numericVal > maxAllowed) {
      toast.warning(`Maximum marks allowed for this assessment is ${maxAllowed}`);
      numericVal = maxAllowed;
    }

    setMarksMatrix((prev) => {
      const subObj = { ...(prev[subjectId] || {}) };
      subObj[examTypeId] = numericVal;

      // Calculate row total and match grade
      const hasAnyVal = Object.entries(subObj).some(([eId, v]) => {
        const isConf = !hasPatternConfig || Boolean(configuredMarksMap[`${subjectId}_${eId}`]);
        return isConf && v !== undefined && v !== '' && v !== null;
      });
      const totalRowMarks = Object.entries(subObj).reduce((sum, [eId, v]) => {
        const isConf = !hasPatternConfig || Boolean(configuredMarksMap[`${subjectId}_${eId}`]);
        if (!isConf) return sum;
        return sum + (parseFloat(v) || 0);
      }, 0);

      if (grades.length > 0 && hasAnyVal) {
        const matchedGrade = grades.find(
          (g) =>
            totalRowMarks >= (g.percentage_from ?? g.min_percentage ?? 0) &&
            totalRowMarks <= (g.percentage_upto ?? g.max_percentage ?? 100)
        );
        setGradesMatrix((gPrev) => ({
          ...gPrev,
          [subjectId]: matchedGrade ? matchedGrade.id : '',
        }));
      } else if (!hasAnyVal) {
        setGradesMatrix((gPrev) => ({
          ...gPrev,
          [subjectId]: '',
        }));
      }

      return {
        ...prev,
        [subjectId]: subObj,
      };
    });
  };

  const calculateSubjectTotal = (subjectId) => {
    const subMarks = marksMatrix[subjectId] || {};
    return Object.entries(subMarks).reduce((acc, [typeId, val]) => {
      const isConfigured = !hasPatternConfig || Boolean(configuredMarksMap[`${subjectId}_${typeId}`]);
      if (!isConfigured) return acc;
      return acc + (parseFloat(val) || 0);
    }, 0);
  };

  const calculateSubjectGrade = (subjectId) => {
    const subMarks = marksMatrix[subjectId] || {};
    const hasAnyEnteredMark = Object.entries(subMarks).some(([typeId, val]) => {
      const isConfigured = !hasPatternConfig || Boolean(configuredMarksMap[`${subjectId}_${typeId}`]);
      return isConfigured && val !== undefined && val !== '' && val !== null;
    });

    if (hasAnyEnteredMark && grades.length > 0) {
      const totalRowMarks = calculateSubjectTotal(subjectId);
      const matchedGrade = grades.find(
        (g) =>
          totalRowMarks >= (g.percentage_from ?? g.min_percentage ?? 0) &&
          totalRowMarks <= (g.percentage_upto ?? g.max_percentage ?? 100)
      );
      if (matchedGrade) return matchedGrade;
    }

    const savedGradeId = gradesMatrix[subjectId];
    if (savedGradeId) {
      return grades.find((g) => String(g.id) === String(savedGradeId)) || null;
    }

    return null;
  };

  // Check if all configured marks are already submitted
  const hasNewMarksToSubmit = useMemo(() => {
    if (subjects.length === 0 || examTypes.length === 0) return false;
    for (const sub of subjects) {
      if (sub.isEditable === false) continue; // Skip view-only subjects

      const attendanceStatus = studentAttendanceMap[sub.subject_id];
      const isAttendanceUnmarked = attendanceStatus === undefined || attendanceStatus === null || attendanceStatus === '';
      if (isAttendanceUnmarked) continue;

      const isStudentAbsent = Number(attendanceStatus) === 0 || Number(attendanceStatus) === 2 || String(attendanceStatus).toLowerCase() === 'absent';

      for (const et of examTypes) {
        const typeId = et.exam_type_id !== undefined ? et.exam_type_id : et.id;
        const key = `${sub.subject_id}_${typeId}`;
        const isConfigured = !hasPatternConfig || Boolean(configuredMarksMap[key]);
        if (!isConfigured) continue; // Skip unconfigured assessments

        const isTheoryType = /theory|written/i.test(String(et.exam_type || et.name || ''));
        if (isStudentAbsent && isTheoryType) continue; // Skip theory for absent student

        const val = marksMatrix[sub.subject_id]?.[typeId];
        if (!existingMarksMap[key] && val !== undefined && val !== '' && val !== null) {
          return true;
        }
      }
    }
    return false;
  }, [subjects, examTypes, marksMatrix, existingMarksMap, configuredMarksMap, hasPatternConfig, studentAttendanceMap]);

  const handleSaveStudentMarks = async (e) => {
    e.preventDefault();

    if (!activeStudent) return;
    const studentId = activeStudent.student_id || activeStudent.id || activeStudent.stu_id;

    const items = [];
    const unrecordedSubjects = [];
    const absentTheoryAttemptSubjects = [];

    subjects.forEach((sub) => {
      if (sub.isEditable === false) return; // Unassigned subjects cannot be submitted

      const attendanceStatus = studentAttendanceMap[sub.subject_id];
      const isAttendanceUnmarked = attendanceStatus === undefined || attendanceStatus === null || attendanceStatus === '';
      const isStudentAbsent = Number(attendanceStatus) === 0 || Number(attendanceStatus) === 2 || String(attendanceStatus).toLowerCase() === 'absent';

      const subMarks = marksMatrix[sub.subject_id] || {};
      const calculatedGrade = calculateSubjectGrade(sub.subject_id);
      const gradeId = calculatedGrade?.id || gradesMatrix[sub.subject_id] || null;

      let hasAnyMarkForThisSub = false;

      examTypes.forEach((et) => {
        const typeId = et.exam_type_id !== undefined ? et.exam_type_id : et.id;
        const key = `${sub.subject_id}_${typeId}`;
        const isConfigured = !hasPatternConfig || Boolean(configuredMarksMap[key]);
        if (!isConfigured) return; // Do not submit non-assessed items

        // Only submit new marks that were NOT previously given
        if (!existingMarksMap[key]) {
          const mark = subMarks[typeId];
          const isTheoryType = /theory|written/i.test(String(et.exam_type || et.name || ''));

          if (mark !== undefined && mark !== '' && mark !== null) {
            if (isAttendanceUnmarked) {
              unrecordedSubjects.push(sub.subject_name);
              return;
            }

            if (isStudentAbsent && isTheoryType && parseFloat(mark) > 0) {
              absentTheoryAttemptSubjects.push(sub.subject_name);
              return;
            }

            items.push({
              subjectId: sub.subject_id,
              examTypeId: typeId,
              marks: isStudentAbsent && isTheoryType ? 0 : parseFloat(mark),
              gradeId: gradeId || null,
            });
            hasAnyMarkForThisSub = true;
          }
        }
      });

      // If marks were entered for practical/assessment for an absent student,
      // and Theory is configured but not yet recorded in DB, auto-submit Theory as 0
      if (hasAnyMarkForThisSub && isStudentAbsent) {
        examTypes.forEach((et) => {
          const typeId = et.exam_type_id !== undefined ? et.exam_type_id : et.id;
          const key = `${sub.subject_id}_${typeId}`;
          const isConfigured = !hasPatternConfig || Boolean(configuredMarksMap[key]);
          const isTheoryType = /theory|written/i.test(String(et.exam_type || et.name || ''));
          if (isConfigured && isTheoryType && !existingMarksMap[key]) {
            const alreadyInItems = items.some(
              (it) => it.subjectId === sub.subject_id && it.examTypeId === typeId
            );
            if (!alreadyInItems) {
              items.push({
                subjectId: sub.subject_id,
                examTypeId: typeId,
                marks: 0,
                gradeId: gradeId || null,
              });
            }
          }
        });
      }
    });

    if (unrecordedSubjects.length > 0) {
      toast.error(
        `Cannot submit marks: Exam attendance has not been recorded for ${[...new Set(unrecordedSubjects)].join(', ')}. Please record attendance first.`
      );
      return;
    }

    if (absentTheoryAttemptSubjects.length > 0) {
      toast.error(
        `Cannot submit theory marks: Student is marked absent in exam attendance for ${[...new Set(absentTheoryAttemptSubjects)].join(', ')}.`
      );
      return;
    }

    if (items.length === 0) {
      toast.info('No new marks to submit. Previously submitted marks or unassigned subjects cannot be modified.');
      return;
    }

    try {
      setSaving(true);
      const branchParam = getEffectiveBranchParam();
      await adminExaminationApi.saveStudentMarksBatch({
        academic_year_id: selectedYear || undefined,
        exam_id: selectedExam,
        class_id: selectedClass,
        student_id: studentId,
        ...branchParam,
        items,
      });

      toast.success(
        `Marks for ${activeStudent.first_name} ${activeStudent.last_name || ''} submitted successfully!`
      );
      setShowModal(false);
    } catch (err) {
      console.error('Failed to save student marks:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save marks.');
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

  const sectionOptions = useMemo(
    () =>
      sections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name,
      })),
    [sections]
  );

  const selectedYearOption = useMemo(
    () => yearOptions.find((o) => String(o.value) === String(selectedYear)) || null,
    [yearOptions, selectedYear]
  );

  const selectedExamOption = useMemo(
    () => examOptions.find((o) => String(o.value) === String(selectedExam)) || null,
    [examOptions, selectedExam]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => String(o.value) === String(selectedClass)) || null,
    [classOptions, selectedClass]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((o) => String(o.value) === String(selectedSection)) || null,
    [sectionOptions, selectedSection]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Add Exam Result</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examination</li>
              <li className="breadcrumb-item active" aria-current="page">
                Add Exam Result
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-primary"
              onClick={handleRefresh}
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
            <Dropdown align="end">
              <Dropdown.Toggle
                variant="outline-secondary"
                id="export-exam-result-dropdown"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-file-export me-2"></i>Export
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item onClick={handleExportExcel}>
                  <i className="ti ti-file-type-xls me-2"></i>Export as Excel
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Add Exam Result
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Form onSubmit={handleSearchSubmit}>
            <Row className="g-3 align-items-end">
              <Col md={3}>
                <Form.Group controlId="academic_year_id">
                  <Form.Label className="fw-semibold">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="academic_year_id"
                    options={yearOptions}
                    value={selectedYearOption}
                    onChange={(opt) => handleYearChange(opt ? opt.value : '')}
                    isLoading={initialLoading}
                    isDisabled={initialLoading}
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
                    onChange={(opt) => setSelectedExam(opt ? opt.value : '')}
                    isLoading={initialLoading}
                    isDisabled={!selectedYear || initialLoading}
                    placeholder={
                      !selectedYear
                        ? 'Select Academic Year First'
                        : filteredExams.length === 0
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
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    isLoading={initialLoading}
                    isDisabled={initialLoading}
                    placeholder="Select Class"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Form.Group controlId="section_id">
                  <Form.Label className="fw-semibold">Section</Form.Label>
                  <AppSelect
                    inputId="section_id"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={(opt) => {
                      const newSec = opt ? opt.value : '';
                      setSelectedSection(newSec);
                      if (selectedExam && selectedClass) {
                        performSearch(
                          selectedExam,
                          selectedClass,
                          selectedYear,
                          newSec,
                          1,
                          pageSize,
                          searchTerm
                        );
                      }
                    }}
                    isLoading={sectionsLoading}
                    isDisabled={!selectedClass || sectionsLoading}
                    placeholder="All Sections"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Button
                  variant="outline-primary"
                  type="submit"
                  className="w-100"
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

      {/* Main Student List Card */}
      <Card className="shadow-sm" id="studentTableWrapper">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Students List
              </Card.Title>
            </Col>
            <Col sm={5} md={4}>
              <InputGroup>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search students..."
                  value={searchTerm}
                  onChange={handleTableSearchChange}
                />
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th className="text-center" style={{ width: '70px' }}>Sl No.</th>
                <th className="text-center" style={{ width: '160px' }}>Admission Number</th>
                <th className="text-center">Student Name</th>
                <th className="text-center" style={{ width: '90px' }}>Class</th>
                <th className="text-center" style={{ width: '90px' }}>Section</th>
                <th className="text-center" style={{ width: '140px' }}>Action</th>
              </tr>
            </thead>

            <tbody id="studenttbody">
              {initialLoading || loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading students...
                  </td>
                </tr>
              ) : !hasSearched && students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4">
                    <NoData
                      title="Search Students"
                      message="Please select Exam and Class, then click Search."
                      imageHeight={80}
                      py={2}
                    />
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4">
                    <NoData
                      title="No Students Found"
                      message="No student records found for this exam and class."
                      imageHeight={80}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                students.map((student, idx) => {
                  const fullName = `${student.first_name || ''} ${student.last_name || ''}`.trim();
                  return (
                    <tr key={student.student_id || idx}>
                      <td className="text-center">
                        {(currentPage - 1) * pageSize + idx + 1}
                      </td>
                      <td className="text-center">{student.admission_no || '-'}</td>

                      <td className="text-center">
                        <div className="d-flex justify-content-center align-items-center gap-2">
                          <Avatar src={student.picture} name={fullName} size={36} rounded={true} />
                          <div className="text-start">
                            <p className="text-dark mb-0 fw-medium">{fullName}</p>
                            <small className="text-muted">
                              Roll No : {student.roll_no || '-'}
                            </small>
                          </div>
                        </div>
                      </td>

                      <td className="text-center">{student.class_name || '-'}</td>
                      <td className="text-center">{student.section_name || '-'}</td>

                      <td className="text-center">
                        <Button
                          type="button"
                          variant="outline-primary"
                          size="sm"
                          onClick={() => handleOpenMarksModal(student)}
                        >
                          Enter Marks
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>

        <TablePaginationFooter
          page={currentPage}
          limit={pageSize}
          total={totalRecords}
          totalPages={totalPages}
          onPageChange={handlePageChange}
          onLimitChange={handleLimitChange}
          pageSizeOptions={[10, 25, 50, 100]}
          itemLabel="students"
          loading={loading}
        />
      </Card>

      {/* Marks Entry Modal */}
      <Modal
        show={showModal}
        onHide={() => !saving && setShowModal(false)}
        centered
        size="xl"
        scrollable
      >
        <Modal.Header closeButton={!saving}>
          <Modal.Title as="h5">
            Exam Result - {activeStudent?.first_name} {activeStudent?.last_name || ''} (Roll: {activeStudent?.roll_no || '-'})
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="p-4">
          {modalLoading ? (
            <div className="text-center py-4">
              <Spinner animation="border" variant="primary" role="status" />
              <p className="mt-2 mb-0 text-muted">Loading subjects and previously given marks...</p>
            </div>
          ) : subjects.length === 0 ? (
            <div className="py-4">
              <NoData
                title="No Subjects Configured"
                message="No subjects configured for this class and exam."
                imageHeight={80}
                py={2}
              />
            </div>
          ) : (
            <Table bordered hover responsive className="text-center align-middle mb-0" id="examTable">
              <thead className="table-light">
                <tr>
                  <th rowSpan={2} className="align-middle text-center" style={{ width: '180px' }}>
                    Subject
                  </th>
                  <th colSpan={examTypes.length} className="text-center">
                    {exams.find((e) => `${e.id}` === `${selectedExam}`)?.exam_name || 'Exam'}
                  </th>
                  <th rowSpan={2} className="align-middle text-center" style={{ width: '130px' }}>
                    Marks Obt.
                  </th>
                  <th rowSpan={2} className="align-middle text-center" style={{ width: '150px' }}>
                    Grade
                  </th>
                </tr>
                <tr>
                  {examTypes.map((type) => {
                    const typeId = type.exam_type_id !== undefined ? type.exam_type_id : type.id;
                    return (
                      <th key={typeId} className="text-center align-middle">
                        {type.exam_type}
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {subjects.map((sub) => {
                  const attendanceStatus = studentAttendanceMap[sub.subject_id];
                  const isStudentPresent = Number(attendanceStatus) === 1 || String(attendanceStatus).toLowerCase() === 'present';
                  const isStudentAbsent = Number(attendanceStatus) === 0 || Number(attendanceStatus) === 2 || String(attendanceStatus).toLowerCase() === 'absent';
                  const isAttendanceUnmarked = attendanceStatus === undefined || attendanceStatus === null || attendanceStatus === '';
                  const isSubjectEditable = sub.isEditable !== false;

                  return (
                    <tr
                      key={sub.subject_id}
                      style={{
                        backgroundColor: !isSubjectEditable ? '#f8f9fa' : 'inherit',
                      }}
                    >
                      <td className="text-start fw-medium ps-3">
                        <div className="d-flex align-items-center justify-content-between flex-wrap gap-1">
                          <span>{sub.subject_name}</span>
                          {isStudentPresent ? (
                            <Badge
                              bg="success-subtle"
                              text="success"
                              className="border border-success-subtle"
                            >
                              <i className="ti ti-check me-1"></i>Present
                            </Badge>
                          ) : isStudentAbsent ? (
                            <Badge
                              bg="danger-subtle"
                              text="danger"
                              className="border border-danger-subtle"
                              title="Student marked absent on theory exam schedule. Theory is locked; assessment/practical marks can be entered."
                            >
                              <i className="ti ti-x me-1"></i>Exam Absent
                            </Badge>
                          ) : (
                            <Badge
                              bg="warning-subtle"
                              text="warning"
                              className="border border-warning-subtle"
                              title="Exam attendance has not been recorded yet. Please record attendance first."
                            >
                              <i className="ti ti-clock me-1"></i>No Attendance
                            </Badge>
                          )}
                        </div>
                      </td>

                      {examTypes.map((type) => {
                        const typeId = type.exam_type_id !== undefined ? type.exam_type_id : type.id;
                        const key = `${sub.subject_id}_${typeId}`;
                        const isExisting = Boolean(existingMarksMap[key]);
                        const isAssessmentConfigured = !hasPatternConfig || Boolean(configuredMarksMap[key]);
                        const maxAllowed = configuredMarksMap[key] ?? type.mark ?? null;
                        const typeName = String(type.exam_type || type.name || '').trim();
                        const isTheoryType = /theory|written/i.test(typeName);

                        const isFieldReadOnly =
                          !isSubjectEditable ||
                          isExisting ||
                          !isAssessmentConfigured ||
                          isAttendanceUnmarked ||
                          (isStudentAbsent && isTheoryType);

                        let tooltipText = '';
                        let placeholderText = '0';

                        if (!isAssessmentConfigured) {
                          tooltipText = 'No assessment or marks configured for this subject and exam type.';
                          placeholderText = 'N/A';
                        } else if (isExisting) {
                          tooltipText = 'Already submitted marks cannot be modified.';
                          placeholderText = '-';
                        } else if (!isSubjectEditable) {
                          tooltipText = 'You are not assigned to this subject. Marks can only be viewed.';
                          placeholderText = '-';
                        } else if (isAttendanceUnmarked) {
                          tooltipText = 'Attendance has not been recorded for this subject. Please record attendance first.';
                          placeholderText = 'No Attn';
                        } else if (isStudentAbsent && isTheoryType) {
                          tooltipText = 'Student marked absent in theory exam attendance. Theory marks locked to 0 / Absent.';
                          placeholderText = 'Absent';
                        } else if (isStudentAbsent && !isTheoryType) {
                          tooltipText = maxAllowed
                            ? `Student absent in theory, but ${typeName} marks can be entered. Max marks: ${maxAllowed}`
                            : `Student absent in theory, but ${typeName} marks can be entered.`;
                          placeholderText = '0';
                        } else if (maxAllowed) {
                          tooltipText = `Max marks: ${maxAllowed}`;
                          placeholderText = '0';
                        }

                        const rawVal = marksMatrix[sub.subject_id]?.[typeId];
                        const displayValue = !isAssessmentConfigured
                          ? ''
                          : isStudentAbsent && isTheoryType && !isExisting
                          ? ''
                          : rawVal ?? '';

                        return (
                          <td key={typeId} style={{ minWidth: '125px' }}>
                            <div className="d-flex align-items-center justify-content-center gap-1 mx-auto">
                              <Form.Control
                                type={isFieldReadOnly && (isAttendanceUnmarked || (isStudentAbsent && isTheoryType)) ? 'text' : 'number'}
                                min="0"
                                max={maxAllowed ?? undefined}
                                className={`text-center ${
                                  isFieldReadOnly ? 'bg-light text-muted fw-semibold' : ''
                                }`}
                                style={{
                                  width: '68px',
                                  backgroundColor: !isAssessmentConfigured
                                    ? '#f1f5f9'
                                    : isFieldReadOnly
                                    ? '#f8f9fa'
                                    : '#fff',
                                  cursor: isFieldReadOnly ? 'not-allowed' : 'text',
                                  borderStyle: !isAssessmentConfigured ? 'dashed' : 'solid',
                                  borderColor: !isAssessmentConfigured ? '#cbd5e1' : undefined,
                                }}
                                placeholder={placeholderText}
                                disabled={isFieldReadOnly}
                                readOnly={isFieldReadOnly}
                                title={tooltipText}
                                value={displayValue}
                                onChange={(e) => {
                                  if (isFieldReadOnly) return;
                                  handleMarkChange(sub.subject_id, typeId, e.target.value);
                                }}
                              />
                              {isAssessmentConfigured && maxAllowed !== null && maxAllowed !== undefined && (
                                <span
                                  className="text-muted fw-semibold small text-nowrap user-select-none"
                                  title={`Full Marks: ${maxAllowed}`}
                                >
                                  / {maxAllowed}
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}

                      <td className="fw-bold text-primary fs-6">
                        {calculateSubjectTotal(sub.subject_id)}
                      </td>

                      <td className="fw-bold text-dark fs-6">
                        {calculateSubjectGrade(sub.subject_id)?.grade_name || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Modal.Body>

        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setShowModal(false)}
            disabled={saving}
          >
            Close
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={handleSaveStudentMarks}
            disabled={saving || !hasNewMarksToSubmit}
          >
            {saving ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Saving...
              </>
            ) : (
              'Submit Result'
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default AddExamResult;
