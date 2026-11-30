import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import NoData from '../../../components/common/NoData';
import { resolveImageUrl, maleUserDefault } from '../../../utils/url.util';
import {
  sortAcademicYearsDesc,
  sortExamsDesc,
  sortClassesDesc,
  sortSectionsDesc,
  sortGradesDesc,
  sortSubjectsDesc,
  sortExamTypesDesc,
} from '../../../utils/dropdownSort.util';

const getPageNumbers = (current, total) => {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, '...', total];
  }
  if (current >= total - 3) {
    return [1, '...', total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, '...', current - 1, current, current + 1, '...', total];
};

const AddExamResult = () => {
  const { teacher, isAuthenticated: isTeacherAuth } = useSelector((state) => state.teacherAuth);
  const isTeacher = Boolean(
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher')) ||
    (isTeacherAuth && teacher)
  );
  const basePath = isTeacher ? '/teacher' : '/admin';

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
    const handleBranchChange = () => {
      fetchInitialData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const fetchSectionsForClass = async (classId) => {
    if (!classId) {
      setSections([]);
      return;
    }
    try {
      const activeBranchId = localStorage.getItem('active_branch_id');
      const branchParam = activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {};
      const res = await adminAcademicApi.fetchSectionsApi({ class_id: classId, status: 1, ...branchParam });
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
    }
  };

  const fetchInitialData = async () => {
    try {
      setInitialLoading(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const branchParam = activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {};
      const [exRes, clsRes, grRes, yrRes] = await Promise.all([
        adminExaminationApi.getAllExams({ status: 1, ...branchParam }).catch(() => ({ data: [] })),
        adminAcademicApi.getAllClasses({ status: 1, ...branchParam }).catch(() => ({ data: [] })),
        adminExaminationApi.getAllGrades({ status: 1, ...branchParam }).catch(() => ({ data: [] })),
        adminAcademicApi.getAllAcademicYears().catch(() => ({ data: [] })),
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

  const handleClassChange = async (e) => {
    const classId = e.target.value;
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

      const activeBranchId = localStorage.getItem('active_branch_id');
      const branchParam = activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {};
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

  const handlePageSizeChange = (e) => {
    const newSize = Number(e.target.value) || 10;
    setPageSize(newSize);
    setCurrentPage(1);
    if (selectedExam && selectedClass) {
      performSearch(selectedExam, selectedClass, selectedYear, selectedSection, 1, newSize, searchTerm);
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
        const activeBranchId = localStorage.getItem('active_branch_id');
        const branchParam = activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {};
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

      const activeBranchId = localStorage.getItem('active_branch_id');
      const branchParam = activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {};
      const [configRes, marksheetRes] = await Promise.all([
        adminExaminationApi.getExamSubjectConfig({
          exam_id: selectedExam,
          class_id: selectedClass,
          ...branchParam,
        }),
        adminExaminationApi
          .getStudentMarksheet(studentId, { exam_id: selectedExam, ...branchParam })
          .catch(() => ({ data: null })),
      ]);

      const subList = sortSubjectsDesc(configRes?.data?.subjects || []);
      const typesList = sortExamTypesDesc(configRes?.data?.examTypes || []);

      setSubjects(subList);
      setExamTypes(typesList);
      setIsTeacherUser(Boolean(configRes?.data?.isTeacherUser));

      // Build map of configured marks for each subject and exam type
      const confMarks = configRes?.data?.configuredMarks || [];
      const confMap = {};
      confMarks.forEach((cm) => {
        const isChecked = Number(cm.is_check) === 1 || cm.is_check === true || cm.is_check === '1';
        const markVal = parseFloat(cm.mark ?? cm.full_mark ?? 0);
        if (isChecked && markVal > 0) {
          confMap[`${cm.subject_id}_${cm.exam_type_id}`] = markVal;
        }
      });
      setConfiguredMarksMap(confMap);
      setHasPatternConfig(confMarks.length > 0);

      // Pre-fill existing marks if already recorded and lock them
      const existingMarks = marksheetRes?.data?.marks || [];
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
      const activeBranchId = localStorage.getItem('active_branch_id');
      await adminExaminationApi.saveStudentMarksBatch({
        academic_year_id: selectedYear || undefined,
        exam_id: selectedExam,
        class_id: selectedClass,
        student_id: studentId,
        ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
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

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="page-title mb-1">Add Exam Result</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                Examination
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Add Exam Result
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto right-content align-items-center flex-wrap">
          <div className="pe-1 mb-2">
            <button
              type="button"
              onClick={handleRefresh}
              className="btn btn-outline-light bg-white btn-icon me-1"
              title="Refresh"
            >
              <i className="ti ti-refresh"></i>
            </button>
          </div>
          <div className="dropdown me-2 mb-2">
            <button
              type="button"
              className="dropdown-toggle btn btn-light fw-medium d-inline-flex align-items-center"
              data-bs-toggle="dropdown"
            >
              <i className="ti ti-file-export me-2"></i>Export
            </button>
            <ul className="dropdown-menu dropdown-menu-end p-3">
              <li>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="dropdown-item rounded-1"
                >
                  <i className="ti ti-file-type-xls me-2"></i>Export as Excel
                </button>
              </li>
            </ul>
          </div>
        </div>
      </div>
      {/* /Page Header */}

      {/* Main Student List Card */}
      <div className="card">
        <div className="card-header d-flex align-items-center justify-content-between flex-wrap pb-0">
          <h4 className="mb-3">Add Exam Result</h4>
        </div>

        <div className="bg-white p-3 border rounded-1 d-flex align-items-center justify-content-between flex-wrap mb-4 pb-0">
          <form onSubmit={handleSearchSubmit} className="w-100">
            <div className="row w-100">
              <div className="col-md-3">
                <div className="mb-3">
                  <label className="form-label" htmlFor="academic_year_id">
                    Academic Year <strong className="text-danger">*</strong>
                  </label>
                  <select
                    className="form-select select"
                    name="academic_year_id"
                    id="academic_year_id"
                    required
                    value={selectedYear}
                    onChange={(e) => handleYearChange(e.target.value)}
                  >
                    <option value="">Select Year</option>
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name || y.academic_year || `Year ${y.id}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="col-md-3">
                <div className="mb-3">
                  <label className="form-label" htmlFor="exam_id">
                    Exam <strong className="text-danger">*</strong>
                  </label>
                  <select
                    className="form-select select"
                    name="exam_id"
                    id="exam_id"
                    required
                    value={selectedExam}
                    onChange={(e) => setSelectedExam(e.target.value)}
                  >
                    <option value="">
                      {!selectedYear
                        ? 'Select Academic Year First'
                        : filteredExams.length === 0
                        ? 'No Exams for Selected Year'
                        : 'Select Exam'}
                    </option>
                    {filteredExams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.exam_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="col-md-2">
                <div className="mb-3">
                  <label className="form-label" htmlFor="class_id">
                    Class <strong className="text-danger">*</strong>
                  </label>
                  <select
                    className="form-select select section_class"
                    name="class_id"
                    id="class_id"
                    required
                    value={selectedClass}
                    onChange={handleClassChange}
                  >
                    <option value="">Select Class</option>
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.class_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="col-md-2">
                <div className="mb-3">
                  <label className="form-label" htmlFor="section_id">
                    Section
                  </label>
                  <select
                    className="form-select select"
                    name="section_id"
                    id="section_id"
                    value={selectedSection}
                    onChange={(e) => {
                      const newSec = e.target.value;
                      setSelectedSection(newSec);
                      if (selectedExam && selectedClass) {
                        performSearch(selectedExam, selectedClass, selectedYear, newSec, 1, pageSize, searchTerm);
                      }
                    }}
                  >
                    <option value="">All Sections</option>
                    {sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.section_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="col-md-2 d-flex align-items-center">
                <button
                  className="btn btn-outline-primary mt-2"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-1"></span>
                      Searching...
                    </>
                  ) : (
                    'Search'
                  )}
                </button>
              </div>
            </div>

            {/* Students Table */}
            <div className="col-md-12">
              <div className="mb-3" id="studentTableWrapper" style={{ display: 'block' }}>
                <div
                  id="DataTables_Table_0_wrapper"
                  className="dataTables_wrapper dt-bootstrap5 no-footer"
                >
                  <div className="row mb-3">
                    <div className="col-sm-12 col-md-6">
                      <div className="dataTables_length" id="DataTables_Table_0_length">
                        <label className="d-flex align-items-center gap-2">
                          Row Per Page
                          <select
                            name="DataTables_Table_0_length"
                            aria-controls="DataTables_Table_0"
                            className="form-select form-select-sm"
                            style={{ width: '80px' }}
                            value={pageSize}
                            onChange={handlePageSizeChange}
                          >
                            <option value="10">10</option>
                            <option value="25">25</option>
                            <option value="50">50</option>
                            <option value="100">100</option>
                          </select>
                          Entries
                        </label>
                      </div>
                    </div>
                    <div className="col-sm-12 col-md-6">
                      <div id="DataTables_Table_0_filter" className="dataTables_filter text-md-end">
                        <label className="d-inline-flex align-items-center gap-2">
                          <input
                            type="search"
                            className="form-control form-control-sm"
                            placeholder="Search"
                            aria-controls="DataTables_Table_0"
                            value={searchTerm}
                            onChange={handleTableSearchChange}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="row dt-row">
                    <div className="col-sm-12 table-responsive">
                      <table
                        className="table datatable dataTable no-footer"
                        id="DataTables_Table_0"
                      >
                        <thead className="thead-light">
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
                              <td colSpan="6" className="text-center py-4 text-muted">
                                <div className="spinner-border text-primary spinner-border-sm me-2" role="status"></div>
                                Loading students...
                              </td>
                            </tr>
                          ) : !hasSearched && students.length === 0 ? (
                            <tr>
                              <td colSpan="6" className="text-center py-4">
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
                              <td colSpan="6" className="text-center py-4">
                                <NoData
                                  title="No Students Found"
                                  message="No student records found for this exam and class."
                                  imageHeight={80}
                                  py={2}
                                />
                              </td>
                            </tr>
                          ) : (
                            students.map((student, idx) => (
                              <tr key={student.student_id || idx}>
                                <td className="text-center">
                                  {(currentPage - 1) * pageSize + idx + 1}
                                </td>
                                <td className="text-center">{student.admission_no || '-'}</td>

                                <td className="text-center align-middle">
                                  <div className="d-flex justify-content-center align-items-center">
                                    <span className="avatar avatar-md">
                                      <img
                                        src={resolveImageUrl(student.picture, maleUserDefault)}
                                        className="img-fluid rounded-circle"
                                        alt="img"
                                        onError={(e) => {
                                          e.target.onerror = null;
                                          e.target.src = maleUserDefault;
                                        }}
                                      />
                                    </span>
                                    <div className="ms-2 text-start">
                                      <p className="text-dark mb-0 fw-medium">
                                        {student.first_name} {student.last_name || ''}
                                      </p>
                                      <span className="fs-12 text-muted">
                                        Roll No : {student.roll_no || '-'}
                                      </span>
                                    </div>
                                  </div>
                                </td>

                                <td className="text-center">{student.class_name || '-'}</td>
                                <td className="text-center">{student.section_name || '-'}</td>

                                <td className="text-center">
                                  <div className="d-grid gap-2">
                                    <button
                                      type="button"
                                      className="btn btn-outline-primary btn-sm"
                                      onClick={() => handleOpenMarksModal(student)}
                                    >
                                      Enter Marks
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Datatable Footer */}
                  <div className="row mt-3">
                    <div className="col-sm-12 col-md-5">
                      {totalRecords > 0 && (
                        <p className="text-muted fs-13 mb-0">
                          Showing {(currentPage - 1) * pageSize + 1} to{' '}
                          {Math.min(currentPage * pageSize, totalRecords)} of{' '}
                          {totalRecords} entries
                        </p>
                      )}
                    </div>
                    <div className="col-sm-12 col-md-7">
                      <div
                        className="dataTables_paginate paging_simple_numbers float-md-end"
                        id="DataTables_Table_0_paginate"
                      >
                        <ul className="pagination mb-0">
                          <li
                            className={`paginate_button page-item previous ${
                              currentPage === 1 ? 'disabled' : ''
                            }`}
                            id="DataTables_Table_0_previous"
                          >
                            <button
                              type="button"
                              className="page-link"
                              disabled={currentPage === 1}
                              onClick={() => handlePageChange(currentPage - 1)}
                            >
                              Prev
                            </button>
                          </li>
                          {getPageNumbers(currentPage, totalPages).map(
                            (pageNum, pIdx) =>
                              pageNum === '...' ? (
                                <li key={`ellipsis-${pIdx}`} className="paginate_button page-item disabled">
                                  <span className="page-link">...</span>
                                </li>
                              ) : (
                                <li
                                  key={pageNum}
                                  className={`paginate_button page-item ${
                                    currentPage === pageNum ? 'active' : ''
                                  }`}
                                >
                                  <button
                                    type="button"
                                    className="page-link"
                                    onClick={() => handlePageChange(pageNum)}
                                  >
                                    {pageNum}
                                  </button>
                                </li>
                              )
                          )}
                          <li
                            className={`paginate_button page-item next ${
                              currentPage === totalPages || totalRecords === 0 ? 'disabled' : ''
                            }`}
                            id="DataTables_Table_0_next"
                          >
                            <button
                              type="button"
                              className="page-link"
                              disabled={currentPage === totalPages || totalRecords === 0}
                              onClick={() => handlePageChange(currentPage + 1)}
                            >
                              Next
                            </button>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Marks Entry Modal */}
      {showModal && (
        <div
          className="modal fade show d-block"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
          tabIndex="-1"
          role="dialog"
        >
          <div className="modal-dialog modal-xl modal-dialog-centered" role="document">
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title">
                  <i className="ti ti-notes me-2 text-primary"></i>
                  Exam Result - {activeStudent?.first_name} {activeStudent?.last_name || ''} (Roll: {activeStudent?.roll_no || '-'})
                </h5>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setShowModal(false)}
                ></button>
              </div>

              <div className="modal-body p-4">
                {modalLoading ? (
                  <div className="text-center py-4">
                    <div className="spinner-border text-primary" role="status"></div>
                    <p className="mt-2 text-muted">Loading subjects and previously given marks...</p>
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
                  <div className="table-responsive">
                      <table className="table table-bordered text-center align-middle" id="examTable">
                        <thead>
                          <tr className="table-light">
                            <th rowSpan="2" className="align-middle text-center" style={{ width: '180px' }}>
                              Subject
                            </th>
                            <th colSpan={examTypes.length} className="text-center">
                              {exams.find((e) => `${e.id}` === `${selectedExam}`)?.exam_name || 'Exam'}
                            </th>
                            <th rowSpan="2" className="align-middle text-center" style={{ width: '130px' }}>
                              Marks Obt.
                            </th>
                            <th rowSpan="2" className="align-middle text-center" style={{ width: '150px' }}>
                              Grade
                            </th>
                          </tr>
                          <tr className="table-light">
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
                            const hasSubjectAnyEditable =
                              isSubjectEditable &&
                              !isAttendanceUnmarked &&
                              examTypes.some((type) => {
                                const typeId = type.exam_type_id !== undefined ? type.exam_type_id : type.id;
                                const isConfigured = !hasPatternConfig || Boolean(configuredMarksMap[`${sub.subject_id}_${typeId}`]);
                                const isExisting = Boolean(existingMarksMap[`${sub.subject_id}_${typeId}`]);
                                const isTheory = /theory|written/i.test(String(type.exam_type || type.name || ''));
                                if (isStudentAbsent && isTheory) return false;
                                return isConfigured && !isExisting;
                              });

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
                                      <span className="badge bg-success-subtle text-success border border-success-subtle fs-11 px-2 py-1">
                                        <i className="ti ti-check me-1"></i>Present
                                      </span>
                                    ) : isStudentAbsent ? (
                                      <span
                                        className="badge bg-danger-subtle text-danger border border-danger-subtle fs-11 px-2 py-1"
                                        title="Student marked absent on theory exam schedule. Theory is locked; assessment/practical marks can be entered."
                                      >
                                        <i className="ti ti-x me-1"></i>Exam Absent
                                      </span>
                                    ) : (
                                      <span
                                        className="badge bg-warning-subtle text-warning border border-warning-subtle fs-11 px-2 py-1"
                                        title="Exam attendance has not been recorded yet. Please record attendance first."
                                      >
                                        <i className="ti ti-clock me-1"></i>No Attendance
                                      </span>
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
                                        <input
                                          type={isFieldReadOnly && (isAttendanceUnmarked || (isStudentAbsent && isTheoryType)) ? 'text' : 'number'}
                                          min="0"
                                          max={maxAllowed ?? undefined}
                                          className={`form-control form-control-sm text-center ${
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
                                            className="text-muted fw-semibold fs-12 text-nowrap user-select-none"
                                            title={`Full Marks: ${maxAllowed}`}
                                          >
                                            / {maxAllowed}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                  );
                                })}

                                <td className="fw-bold text-primary fs-15">
                                  {calculateSubjectTotal(sub.subject_id)}
                                </td>

                                <td className="fw-bold text-dark fs-15">
                                  {calculateSubjectGrade(sub.subject_id)?.grade_name || '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                )}
              </div>

              <div className="modal-footer d-flex justify-content-end align-items-center">
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => setShowModal(false)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleSaveStudentMarks}
                    disabled={saving || !hasNewMarksToSubmit}
                  >
                    {saving ? (
                      <>
                        <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                        Saving...
                      </>
                    ) : (
                      'Submit Result'
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AddExamResult;
