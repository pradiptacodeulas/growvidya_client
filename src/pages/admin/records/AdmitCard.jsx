import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Nav,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import apiClient from '../../../api/axios.config';
import adminExaminationApi from '../../../api/adminExamination.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';

// Helper to format academic year with month duration (e.g. "January 2026 - November 2026")
const formatYearDuration = (yearObj) => {
  if (!yearObj) return '';
  if (yearObj.name && (yearObj.name.includes('-') || isNaN(Number(yearObj.name)))) {
    return yearObj.name;
  }
  const sDate = yearObj.start_date || yearObj.starting_date || yearObj.academic_year_start_date;
  const eDate = yearObj.end_date || yearObj.ending_date || yearObj.academic_year_end_date;
  if (sDate && eDate) {
    const parseMonthYear = (dateStr) => {
      if (!dateStr) return '';
      const match = String(dateStr).match(/^(\d{4})-(\d{1,2})/);
      if (match) {
        const y = match[1];
        const m = parseInt(match[2], 10) - 1;
        const monthNames = [
          'January', 'February', 'March', 'April', 'May', 'June',
          'July', 'August', 'September', 'October', 'November', 'December',
        ];
        if (m >= 0 && m < 12) return `${monthNames[m]} ${y}`;
      }
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        return `${d.toLocaleString('en-US', { month: 'long' })} ${d.getFullYear()}`;
      }
      return dateStr;
    };
    const startFormatted = parseMonthYear(sDate);
    const endFormatted = parseMonthYear(eDate);
    if (startFormatted && endFormatted) {
      return `${startFormatted} - ${endFormatted}`;
    }
  }

  return (
    yearObj.academic_year ||
    yearObj.academic_year_name ||
    yearObj.name ||
    yearObj.year ||
    (yearObj.id ? `Academic Year ${yearObj.id}` : '')
  );
};

// Safe helper to extract arrays from various API response shapes
const extractArray = (res, keys = []) => {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.data?.data)) return res.data.data;
  for (const k of keys) {
    if (Array.isArray(res[k])) return res[k];
    if (Array.isArray(res.data?.[k])) return res.data[k];
    if (Array.isArray(res.data?.data?.[k])) return res.data.data[k];
  }
  return [];
};

const formatDateTime = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const renderStudentSessionBadge = (statusVal) => {
  const code = Number(statusVal);
  if (code === 3) {
    return (
      <Badge bg="info-subtle" text="info" className="ms-1">
        Promoted
      </Badge>
    );
  }
  if (code === 5) {
    return (
      <Badge bg="secondary-subtle" text="secondary" className="ms-1">
        Graduated
      </Badge>
    );
  }
  if (code === 2) {
    return (
      <Badge bg="warning-subtle" text="warning" className="ms-1">
        Inactive
      </Badge>
    );
  }
  return null;
};

const AdmitCard = () => {
  const [activeTab, setActiveTab] = useState('generate');

  // Shared Dropdowns
  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);

  // Generate Tab State
  const [exams, setExams] = useState([]);
  const [sections, setSections] = useState([]);
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedExam, setSelectedExam] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    totalPages: 1,
    total: 0,
  });
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [downloading, setDownloading] = useState(false);
  const [openingStudentId, setOpeningStudentId] = useState(null);
  const [dropdownsLoading, setDropdownsLoading] = useState(false);
  const [examsLoading, setExamsLoading] = useState(false);
  const [sectionsLoading, setSectionsLoading] = useState(false);

  // History Tab State
  const [historyYear, setHistoryYear] = useState('');
  const [historyExam, setHistoryExam] = useState('');
  const [historyClass, setHistoryClass] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyExams, setHistoryExams] = useState([]);
  const [historyExamsLoading, setHistoryExamsLoading] = useState(false);
  const [historyRecords, setHistoryRecords] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyPagination, setHistoryPagination] = useState({
    page: 1,
    limit: 10,
    totalPages: 1,
    total: 0,
  });
  const [openingHistoryRecordId, setOpeningHistoryRecordId] = useState(null);

  const loadExamsForYear = useCallback(async (yearId) => {
    if (!yearId) {
      setExams([]);
      setSelectedExam('');
      return [];
    }
    try {
      setExamsLoading(true);
      const res = await apiClient.get('/admin/examinations/exams', {
        params: { academic_year: yearId, status: 1 },
      });
      const filteredExams = extractArray(res, ['exams', 'examList']).filter(
        (e) =>
          (e.status === 1 || e.status === '1' || e.status === undefined) &&
          String(e.academic_year) === String(yearId)
      );
      setExams(filteredExams);
      const nextExamId = filteredExams.length > 0 ? String(filteredExams[0].id) : '';
      setSelectedExam(nextExamId);
      return filteredExams;
    } catch (err) {
      console.error('Failed to load exams for academic year:', err);
      setExams([]);
      setSelectedExam('');
      return [];
    } finally {
      setExamsLoading(false);
    }
  }, []);

  const loadHistoryExamsForYear = useCallback(async (yearId) => {
    try {
      setHistoryExamsLoading(true);
      const params = { status: 1 };
      if (yearId) {
        params.academic_year = yearId;
      }
      const res = await apiClient.get('/admin/examinations/exams', { params });
      let list = extractArray(res, ['exams', 'examList']).filter(
        (e) => e.status === 1 || e.status === '1' || e.status === undefined
      );
      if (yearId) {
        list = list.filter((e) => String(e.academic_year) === String(yearId));
      }
      setHistoryExams(list);
      return list;
    } catch (err) {
      console.error('Failed to load history exams:', err);
      setHistoryExams([]);
      return [];
    } finally {
      setHistoryExamsLoading(false);
    }
  }, []);

  const loadSections = useCallback(async (classId) => {
    if (!classId) {
      setSections([]);
      setSelectedSection('');
      return;
    }
    try {
      setSectionsLoading(true);
      const res = await apiClient.get('/admin/academics/sections', { params: { classId } });
      const secList = extractArray(res, ['sections', 'sectionList']).filter(
        (s) => s.status === 1 || s.status === '1' || s.status === undefined
      );
      setSections(secList);
      setSelectedSection(secList.length > 0 ? String(secList[0].id) : '');
    } catch (err) {
      console.error('Failed to load sections:', err);
      setSections([]);
      setSelectedSection('');
    } finally {
      setSectionsLoading(false);
    }
  }, []);

  const fetchHistoryData = useCallback(
    async ({
      pageNumber = 1,
      customLimit = 10,
      yearId = historyYear,
      examId = historyExam,
      classId = historyClass,
      search = historySearch,
    } = {}) => {
      try {
        setHistoryLoading(true);
        const res = await adminExaminationApi.getAdmitCardHistory({
          academicYearId: yearId || undefined,
          examId: examId || undefined,
          classId: classId || undefined,
          search: search?.trim() || undefined,
          page: pageNumber,
          limit: customLimit,
        });

        const records = res?.data?.records || res?.records || [];
        const serverPagination = res?.data?.pagination || {
          page: pageNumber,
          limit: customLimit,
          total: records.length,
          totalPages: Math.ceil(records.length / customLimit) || 1,
        };
        setHistoryRecords(records);
        setHistoryPagination(serverPagination);
      } catch (err) {
        console.error('Failed to load admit card history:', err);
        toast.error('Failed to load admit card record history.');
      } finally {
        setHistoryLoading(false);
      }
    },
    [historyYear, historyExam, historyClass, historySearch]
  );

  useEffect(() => {
    const fetchInitialDropdowns = async () => {
      try {
        setDropdownsLoading(true);
        const [yearRes, classRes] = await Promise.all([
          apiClient.get('/admin/academics/years').catch(() => null),
          apiClient.get('/admin/academics/classes').catch(() => null),
        ]);

        const yearsList = extractArray(yearRes, ['academicYears', 'years']);
        const classesList = extractArray(classRes, ['classes', 'classList']);

        setAcademicYears(yearsList);
        setClasses(classesList);

        const defaultYearObj =
          yearsList.find(
            (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
          ) || yearsList[0];
        const defaultYear = defaultYearObj?.id ? String(defaultYearObj.id) : '';
        const defaultClass = classesList[0]?.id ? String(classesList[0].id) : '';

        setSelectedYear(defaultYear);
        setSelectedClass(defaultClass);

        await Promise.all([
          defaultYear ? loadExamsForYear(defaultYear) : Promise.resolve(),
          defaultClass ? loadSections(defaultClass) : Promise.resolve(),
          loadHistoryExamsForYear(''),
        ]);
      } catch (err) {
        console.error('Failed to load initial dropdowns:', err);
        toast.error('Failed to load filter dropdowns');
      } finally {
        setDropdownsLoading(false);
      }
    };

    fetchInitialDropdowns();
  }, [loadExamsForYear, loadSections, loadHistoryExamsForYear]);

  const handleTabChange = (nextTab) => {
    const resolvedTab = nextTab || 'generate';
    setActiveTab(resolvedTab);
    if (resolvedTab === 'history') {
      fetchHistoryData({
        pageNumber: 1,
        customLimit: historyPagination.limit,
        yearId: historyYear,
        examId: historyExam,
        classId: historyClass,
        search: historySearch,
      });
    }
  };

  const handleYearChange = async (yearId) => {
    setSelectedYear(yearId);
    setStudents([]);
    setSelectedStudentIds([]);
    setHasSearched(false);
    await loadExamsForYear(yearId);
  };

  const handleClassChange = (classId) => {
    setSelectedClass(classId);
    setSelectedSection('');
    loadSections(classId);
  };

  const handleHistoryYearChange = async (yearId) => {
    setHistoryYear(yearId);
    setHistoryExam('');
    await loadHistoryExamsForYear(yearId);
    fetchHistoryData({
      pageNumber: 1,
      customLimit: historyPagination.limit,
      yearId,
      examId: '',
      classId: historyClass,
      search: historySearch,
    });
  };

  const handleHistoryExamChange = (examId) => {
    setHistoryExam(examId);
    fetchHistoryData({
      pageNumber: 1,
      customLimit: historyPagination.limit,
      yearId: historyYear,
      examId,
      classId: historyClass,
      search: historySearch,
    });
  };

  const handleHistoryClassChange = (classId) => {
    setHistoryClass(classId);
    fetchHistoryData({
      pageNumber: 1,
      customLimit: historyPagination.limit,
      yearId: historyYear,
      examId: historyExam,
      classId,
      search: historySearch,
    });
  };

  // Server-level student query scoped to the selected academic year (including promoted/graduated historical rows)
  const fetchStudentsData = async (
    pageNumber = 1,
    customLimit = pagination.limit,
    customSearch = searchTerm
  ) => {
    if (!selectedYear) {
      toast.warning('Please select Academic Year.');
      return;
    }
    if (!selectedExam) {
      toast.warning('Please select Exam.');
      return;
    }
    if (!selectedClass) {
      toast.warning('Please select Class.');
      return;
    }

    try {
      setLoading(true);
      setHasSearched(true);

      const res = await adminExaminationApi.getAdmitCardStudents({
        academicYearId: selectedYear,
        examId: selectedExam,
        classId: selectedClass,
        sectionId: selectedSection || undefined,
        page: pageNumber,
        limit: customLimit,
        search: customSearch?.trim() || undefined,
      });

      const studentList = res?.data?.students || res?.students || [];
      const serverPagination = res?.data?.pagination || {
        page: pageNumber,
        limit: customLimit,
        total: studentList.length,
        totalPages: Math.ceil(studentList.length / customLimit) || 1,
      };

      setStudents(studentList);
      setPagination(serverPagination);

      if (studentList.length === 0 && pageNumber === 1) {
        toast.info('No students found for the selected academic year and class.');
      }
    } catch (err) {
      console.error('Failed to load students for admit card:', err);
      toast.error('Failed to load student records');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    setSelectedStudentIds([]);
    fetchStudentsData(1, pagination.limit, searchTerm);
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages && newPage !== pagination.page) {
      fetchStudentsData(newPage, pagination.limit, searchTerm);
    }
  };

  const handleLimitChange = (newLimit) => {
    const lim = parseInt(newLimit, 10);
    setPagination((prev) => ({ ...prev, limit: lim }));
    fetchStudentsData(1, lim, searchTerm);
  };

  // Checkbox Selection Handlers
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      const pageIds = students.map((s) => s.id);
      setSelectedStudentIds(Array.from(new Set([...selectedStudentIds, ...pageIds])));
    } else {
      const pageIds = new Set(students.map((s) => s.id));
      setSelectedStudentIds(selectedStudentIds.filter((id) => !pageIds.has(id)));
    }
  };

  const handleSelectStudent = (student) => {
    const id = student.id;
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openPdfLoadingWindow = (title, subtitle) => {
    const viewerTab = window.open('about:blank', '_blank');
    if (viewerTab) {
      viewerTab.document.title = title;
      viewerTab.document.body.innerHTML = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; background: #f8fafc; margin: 0;">
          <div style="text-align: center; padding: 24px 32px; border-radius: 8px; background: #ffffff; box-shadow: 0 4px 16px rgba(0,0,0,0.08);">
            <div style="font-size: 16px; font-weight: 600; color: #0c2340; margin-bottom: 6px;">${title}</div>
            <div style="font-size: 13px; color: #64748b;">${subtitle}</div>
          </div>
        </div>
      `;
    }
    return viewerTab;
  };

  const extractPdfErrorMessage = async (err, defaultMsg) => {
    if (err.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text();
        const json = JSON.parse(text);
        if (json?.message) return json.message;
      } catch {
        // Ignore non-JSON blob error
      }
    }
    return err.response?.data?.message || err.message || defaultMsg;
  };

  // Open single student admit card PDF directly in browser default PDF viewer
  const handleOpenSingleAdmitCard = async (student) => {
    if (!student || !student.id) return;
    const studentName = `${student.first_name || ''} ${student.last_name || ''}`.trim() || 'Student';
    const viewerTab = openPdfLoadingWindow(
      `Admit Card - ${studentName}`,
      'Loading into browser PDF viewer. Please wait...'
    );

    try {
      setOpeningStudentId(student.id);
      const blob = await adminExaminationApi.downloadStudentAdmitCardPdf(student.id, {
        academicYearId: selectedYear || student.academic_year || undefined,
        classId: selectedClass || student.class || undefined,
        sectionId: selectedSection || student.section || undefined,
        examId: selectedExam || undefined,
      });

      const pdfBlob = new Blob([blob], { type: 'application/pdf' });
      const fileUrl = window.URL.createObjectURL(pdfBlob);

      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }

      // Refresh current page silently so the Generated badge updates
      fetchStudentsData(pagination.page, pagination.limit, searchTerm);
    } catch (err) {
      console.error('Failed to open Admit Card PDF:', err);
      if (viewerTab && !viewerTab.closed) viewerTab.close();
      toast.error(await extractPdfErrorMessage(err, 'Failed to generate Admit Card PDF.'));
    } finally {
      setOpeningStudentId(null);
    }
  };

  // Open a historical admit card PDF from Admit Card Record History
  const handleOpenHistoryAdmitCard = async (record) => {
    if (!record || !record.student_id) return;
    const studentName = `${record.first_name || ''} ${record.last_name || ''}`.trim() || 'Student';
    const viewerTab = openPdfLoadingWindow(
      `Admit Card - ${studentName}`,
      'Loading historical admit card into browser PDF viewer...'
    );

    try {
      setOpeningHistoryRecordId(record.id);
      const blob = await adminExaminationApi.downloadStudentAdmitCardPdf(record.student_id, {
        academicYearId: record.academic_year_id || undefined,
        classId: record.class_id || undefined,
        sectionId: record.section_id || undefined,
        examId: record.exam_id || undefined,
      });

      const pdfBlob = new Blob([blob], { type: 'application/pdf' });
      const fileUrl = window.URL.createObjectURL(pdfBlob);

      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }
    } catch (err) {
      console.error('Failed to open historical Admit Card PDF:', err);
      if (viewerTab && !viewerTab.closed) viewerTab.close();
      toast.error(await extractPdfErrorMessage(err, 'Failed to load historical Admit Card PDF.'));
    } finally {
      setOpeningHistoryRecordId(null);
    }
  };

  // Direct PDF Download / View in Native Browser Viewer for selected students
  const handleDownloadBatchAdmitCards = async () => {
    if (selectedStudentIds.length === 0) {
      toast.warning('Please select at least one student.');
      return;
    }

    const viewerTab = openPdfLoadingWindow(
      `Admit Cards Batch (${selectedStudentIds.length})`,
      `Generating ${selectedStudentIds.length} Admit Cards. Please wait...`
    );

    try {
      setDownloading(true);
      const blob = await adminExaminationApi.downloadAdmitCardPdf({
        studentIds: selectedStudentIds,
        academicYearId: selectedYear || undefined,
        classId: selectedClass || undefined,
        sectionId: selectedSection || undefined,
        examId: selectedExam || undefined,
      });

      const pdfBlob = new Blob([blob], { type: 'application/pdf' });
      const fileUrl = window.URL.createObjectURL(pdfBlob);

      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }
      toast.success('Admit Cards opened in browser viewer!');
      fetchStudentsData(pagination.page, pagination.limit, searchTerm);
    } catch (err) {
      console.error('Batch Admit Card Export Error:', err);
      if (viewerTab && !viewerTab.closed) viewerTab.close();
      toast.error(await extractPdfErrorMessage(err, 'Failed to generate batch Admit Cards PDF.'));
    } finally {
      setDownloading(false);
    }
  };

  const getSelectedClassName = () => {
    const found = classes.find((c) => String(c.id) === String(selectedClass));
    return found ? found.class_name : '-';
  };

  const getSelectedSectionName = () => {
    const found = sections.find((s) => String(s.id) === String(selectedSection));
    return found ? found.section_name : '-';
  };

  const yearOptions = useMemo(
    () => academicYears.map((ay) => ({ value: String(ay.id), label: formatYearDuration(ay) })),
    [academicYears]
  );

  const historyYearOptions = useMemo(
    () => [{ value: '', label: 'All Academic Years' }, ...yearOptions],
    [yearOptions]
  );

  const examOptions = useMemo(
    () => exams.map((ex) => ({ value: String(ex.id), label: ex.exam || ex.exam_name || '' })),
    [exams]
  );

  const historyExamOptions = useMemo(
    () => [
      { value: '', label: 'All Exams' },
      ...historyExams.map((ex) => ({
        value: String(ex.id),
        label: ex.exam || ex.exam_name || '',
      })),
    ],
    [historyExams]
  );

  const classOptions = useMemo(
    () => classes.map((c) => ({ value: String(c.id), label: c.class_name })),
    [classes]
  );

  const historyClassOptions = useMemo(
    () => [{ value: '', label: 'All Classes' }, ...classOptions],
    [classOptions]
  );

  const sectionOptions = useMemo(
    () => sections.map((s) => ({ value: String(s.id), label: s.section_name })),
    [sections]
  );

  const selectedYearOption = useMemo(
    () => yearOptions.find((o) => o.value === String(selectedYear)) || null,
    [yearOptions, selectedYear]
  );

  const selectedExamOption = useMemo(
    () => examOptions.find((o) => o.value === String(selectedExam)) || null,
    [examOptions, selectedExam]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => o.value === String(selectedClass)) || null,
    [classOptions, selectedClass]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((o) => o.value === String(selectedSection)) || null,
    [sectionOptions, selectedSection]
  );

  const selectedHistoryYearOption = useMemo(
    () => historyYearOptions.find((o) => o.value === String(historyYear)) || historyYearOptions[0],
    [historyYearOptions, historyYear]
  );

  const selectedHistoryExamOption = useMemo(
    () => historyExamOptions.find((o) => o.value === String(historyExam)) || historyExamOptions[0],
    [historyExamOptions, historyExam]
  );

  const selectedHistoryClassOption = useMemo(
    () => historyClassOptions.find((o) => o.value === String(historyClass)) || historyClassOptions[0],
    [historyClassOptions, historyClass]
  );

  const isAllCurrentPageSelected =
    students.length > 0 && students.every((s) => selectedStudentIds.includes(s.id));

  const examPlaceholder = !selectedYear
    ? 'Select Academic Year first'
    : examsLoading
      ? 'Loading exams...'
      : exams.length === 0
        ? 'No exams for selected year'
        : 'Select Exam';

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Admit Card</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Admit Card
              </li>
            </ol>
          </nav>
        </Col>
      </Row>

      {/* Navigation Tabs */}
      <Nav
        variant="tabs"
        activeKey={activeTab}
        onSelect={handleTabChange}
        className="mb-4"
      >
        <Nav.Item>
          <Nav.Link eventKey="generate" className="fw-semibold">
            <i className="ti ti-id-badge-2 me-1"></i>
            Generate Admit Cards
          </Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="history" className="fw-semibold">
            <i className="ti ti-history me-1"></i>
            Admit Card Record History
          </Nav.Link>
        </Nav.Item>
      </Nav>

      {activeTab === 'generate' ? (
        <>
          {/* Filter Card */}
          <Card className="shadow-sm mb-4">
            <Card.Body>
              <Form onSubmit={handleSubmit}>
                <Row className="g-3 align-items-end">
                  <Col md={6} lg={3}>
                    <Form.Group controlId="admitAcademicYear">
                      <Form.Label className="fw-semibold">
                        Academic Year <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        inputId="admitAcademicYear"
                        options={yearOptions}
                        value={selectedYearOption}
                        onChange={(opt) => handleYearChange(opt ? opt.value : '')}
                        placeholder="Select Academic Year"
                        isLoading={dropdownsLoading}
                        isDisabled={dropdownsLoading}
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={6} lg={3}>
                    <Form.Group controlId="admitExam">
                      <Form.Label className="fw-semibold">
                        Exam <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        inputId="admitExam"
                        options={examOptions}
                        value={selectedExamOption}
                        onChange={(opt) => setSelectedExam(opt ? opt.value : '')}
                        placeholder={examPlaceholder}
                        isLoading={dropdownsLoading || examsLoading}
                        isDisabled={!selectedYear || dropdownsLoading || examsLoading}
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4} lg={2}>
                    <Form.Group controlId="admitClass">
                      <Form.Label className="fw-semibold">
                        Class <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        inputId="admitClass"
                        options={classOptions}
                        value={selectedClassOption}
                        onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                        placeholder="Select Class"
                        isLoading={dropdownsLoading}
                        isDisabled={dropdownsLoading}
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4} lg={2}>
                    <Form.Group controlId="admitSection">
                      <Form.Label className="fw-semibold">Section</Form.Label>
                      <AppSelect
                        inputId="admitSection"
                        options={sectionOptions}
                        value={selectedSectionOption}
                        onChange={(opt) => setSelectedSection(opt ? opt.value : '')}
                        placeholder="Select Section"
                        isLoading={sectionsLoading}
                        isDisabled={!selectedClass || sectionsLoading}
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4} lg={2}>
                    <Button type="submit" variant="primary" className="w-100" disabled={loading}>
                      {loading ? (
                        <>
                          <Spinner animation="border" size="sm" className="me-2" />
                          Loading...
                        </>
                      ) : (
                        'Show'
                      )}
                    </Button>
                  </Col>
                </Row>
              </Form>
            </Card.Body>
          </Card>

          {/* Students Table Card */}
          <Card className="shadow-sm mb-4">
            <Card.Header className="bg-white">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs="auto" className="d-flex align-items-center gap-2 flex-wrap">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Student Admit Cards
                  </Card.Title>
                  {selectedStudentIds.length > 0 && (
                    <Badge bg="primary-subtle" text="primary">
                      {selectedStudentIds.length} Selected
                    </Badge>
                  )}
                </Col>

                <Col xs={12} md="auto">
                  <Stack direction="horizontal" gap={2} className="flex-wrap justify-content-md-end">
                    {hasSearched && (
                      <InputGroup className="datatable-search-input">
                        <Form.Control
                          type="search"
                          placeholder="Search..."
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          onKeyDown={(e) =>
                            e.key === 'Enter' && fetchStudentsData(1, pagination.limit, searchTerm)
                          }
                        />
                        <Button
                          variant="outline-secondary"
                          type="button"
                          onClick={() => fetchStudentsData(1, pagination.limit, searchTerm)}
                          title="Search"
                        >
                          <i className="ti ti-search"></i>
                        </Button>
                      </InputGroup>
                    )}

                    <Button
                      id="getAdmitBtn"
                      type="button"
                      size="sm"
                      variant="primary"
                      className="d-inline-flex align-items-center gap-1"
                      disabled={selectedStudentIds.length === 0 || downloading}
                      onClick={handleDownloadBatchAdmitCards}
                    >
                      {downloading ? (
                        <>
                          <Spinner animation="border" size="sm" className="me-1" />
                          Generating Admit Cards...
                        </>
                      ) : (
                        <>
                          <i className="ti ti-printer"></i>
                          Print Selected Admit Cards
                          {selectedStudentIds.length > 0 ? ` (${selectedStudentIds.length})` : ''}
                        </>
                      )}
                    </Button>
                  </Stack>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="text-center" style={{ width: '50px' }}>
                      <Form.Check
                        type="checkbox"
                        id="select-all"
                        aria-label="Select all students"
                        className="d-flex justify-content-center m-0"
                        checked={isAllCurrentPageSelected}
                        onChange={handleSelectAll}
                      />
                    </th>
                    <th>Sl No.</th>
                    <th>Admission No.</th>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Gender</th>
                    <th>Class</th>
                    <th>Section</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                        <span>Loading students...</span>
                      </td>
                    </tr>
                  ) : !hasSearched ? (
                    <tr>
                      <td colSpan={10} className="text-center py-5 text-muted">
                        Please select Academic Year, Exam, Class, and Section above, then click{' '}
                        <strong>Show</strong>.
                      </td>
                    </tr>
                  ) : students.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="text-center py-4">
                        <NoData
                          title="No Students Found"
                          message="No students found matching the selected academic year and parameters."
                          imageHeight={100}
                          py={2}
                        />
                      </td>
                    </tr>
                  ) : (
                    students.map((student, idx) => {
                      const isChecked = selectedStudentIds.includes(student.id);
                      return (
                        <tr key={student.id} className={isChecked ? 'table-primary' : ''}>
                          <td className="text-center">
                            <Form.Check
                              type="checkbox"
                              aria-label={`Select ${student.first_name || 'student'}`}
                              className="d-flex justify-content-center m-0"
                              checked={isChecked}
                              onChange={() => handleSelectStudent(student)}
                            />
                          </td>
                          <td>{(pagination.page - 1) * pagination.limit + idx + 1}</td>
                          <td className="fw-semibold">{student.admission_number || '-'}</td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <Avatar
                                src={student.picture}
                                name={`${student.first_name || ''} ${student.last_name || ''}`}
                                size={36}
                                rounded={true}
                              />
                              <div>
                                <div className="text-dark fw-semibold d-flex align-items-center flex-wrap">
                                  <span>
                                    {student.first_name} {student.last_name || ''}
                                  </span>
                                  {renderStudentSessionBadge(student.status)}
                                  {Boolean(student.admit_card_record_id) && (
                                    <Badge bg="success-subtle" text="success" className="ms-1">
                                      Generated
                                    </Badge>
                                  )}
                                </div>
                                <small className="text-muted">
                                  Roll No : {student.roll_number || 'N/A'}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>{student.primary_contact_number || student.phone || 'N/A'}</td>
                          <td>{student.email_address || student.email || 'N/A'}</td>
                          <td>{student.gender || 'N/A'}</td>
                          <td>{student.class_name || getSelectedClassName()}</td>
                          <td>{student.section_name || getSelectedSectionName()}</td>
                          <td>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-primary"
                              className="d-inline-flex align-items-center gap-1"
                              disabled={openingStudentId === student.id}
                              onClick={() => handleOpenSingleAdmitCard(student)}
                              title="View Admit Card"
                            >
                              {openingStudentId === student.id ? (
                                <>
                                  <Spinner animation="border" size="sm" />
                                  Opening...
                                </>
                              ) : (
                                <>
                                  <i className="ti ti-eye"></i>
                                  View Admit Card
                                </>
                              )}
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            {hasSearched && (
              <TablePaginationFooter
                page={pagination.page}
                limit={pagination.limit}
                total={pagination.total}
                totalPages={pagination.totalPages}
                onPageChange={handlePageChange}
                onLimitChange={handleLimitChange}
                pageSizeOptions={[10, 25, 50, 100]}
                itemLabel="students"
                loading={loading}
              />
            )}
          </Card>
        </>
      ) : (
        /* Admit Card Record History Tab */
        <>
          <Card className="shadow-sm mb-4">
            <Card.Body>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchHistoryData({
                    pageNumber: 1,
                    customLimit: historyPagination.limit,
                    yearId: historyYear,
                    examId: historyExam,
                    classId: historyClass,
                    search: historySearch,
                  });
                }}
              >
                <Row className="g-3 align-items-end">
                  <Col md={6} lg={3}>
                    <Form.Group controlId="historyAcademicYear">
                      <Form.Label className="fw-semibold">Academic Year</Form.Label>
                      <AppSelect
                        inputId="historyAcademicYear"
                        options={historyYearOptions}
                        value={selectedHistoryYearOption}
                        onChange={(opt) => handleHistoryYearChange(opt ? opt.value : '')}
                        placeholder="All Academic Years"
                        isLoading={dropdownsLoading}
                        isDisabled={dropdownsLoading}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={6} lg={3}>
                    <Form.Group controlId="historyExam">
                      <Form.Label className="fw-semibold">Exam</Form.Label>
                      <AppSelect
                        inputId="historyExam"
                        options={historyExamOptions}
                        value={selectedHistoryExamOption}
                        onChange={(opt) => handleHistoryExamChange(opt ? opt.value : '')}
                        placeholder={historyExamsLoading ? 'Loading exams...' : 'All Exams'}
                        isLoading={historyExamsLoading}
                        isDisabled={historyExamsLoading}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4} lg={2}>
                    <Form.Group controlId="historyClass">
                      <Form.Label className="fw-semibold">Class</Form.Label>
                      <AppSelect
                        inputId="historyClass"
                        options={historyClassOptions}
                        value={selectedHistoryClassOption}
                        onChange={(opt) => handleHistoryClassChange(opt ? opt.value : '')}
                        placeholder="All Classes"
                        isLoading={dropdownsLoading}
                        isDisabled={dropdownsLoading}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={8} lg={4}>
                    <Form.Group controlId="historySearch">
                      <Form.Label className="fw-semibold">Search Student / Exam</Form.Label>
                      <InputGroup>
                        <Form.Control
                          type="search"
                          placeholder="Name, admission no., roll no., exam..."
                          value={historySearch}
                          onChange={(e) => setHistorySearch(e.target.value)}
                        />
                        <Button type="submit" variant="primary" disabled={historyLoading}>
                          <i className="ti ti-search"></i>
                        </Button>
                      </InputGroup>
                    </Form.Group>
                  </Col>
                </Row>
              </Form>
            </Card.Body>
          </Card>

          <Card className="shadow-sm mb-4">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Admit Card Record History
              </Card.Title>
              <Badge bg="secondary-subtle" text="secondary">
                {historyPagination.total} {historyPagination.total === 1 ? 'Record' : 'Records'}
              </Badge>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Sl No.</th>
                    <th>Academic Year</th>
                    <th>Exam</th>
                    <th>Admission No.</th>
                    <th>Student</th>
                    <th>Class &amp; Section</th>
                    <th>Generated On</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {historyLoading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                        <span>Loading admit card history...</span>
                      </td>
                    </tr>
                  ) : historyRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4">
                        <NoData
                          title="No Admit Card History"
                          message="No generated admit card records found for the selected filters."
                          imageHeight={100}
                          py={2}
                        />
                      </td>
                    </tr>
                  ) : (
                    historyRecords.map((rec, idx) => (
                      <tr key={rec.id}>
                        <td>{(historyPagination.page - 1) * historyPagination.limit + idx + 1}</td>
                        <td>
                          <Badge bg="light" text="dark" className="border fw-medium">
                            {formatYearDuration(rec) || '-'}
                          </Badge>
                        </td>
                        <td className="fw-semibold">{rec.exam_name || '-'}</td>
                        <td className="fw-medium">{rec.admission_number || '-'}</td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <Avatar
                              src={rec.picture}
                              name={`${rec.first_name || ''} ${rec.last_name || ''}`}
                              size={34}
                              rounded={true}
                            />
                            <div>
                              <div className="text-dark fw-semibold d-flex align-items-center flex-wrap">
                                <span>
                                  {rec.first_name} {rec.last_name || ''}
                                </span>
                                {renderStudentSessionBadge(rec.student_status)}
                              </div>
                              <small className="text-muted">
                                Roll No : {rec.roll_number || 'N/A'}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>
                          {rec.class_name || '-'}
                          {rec.section_name ? ` (${rec.section_name})` : ''}
                        </td>
                        <td className="text-muted small">{formatDateTime(rec.generated_at)}</td>
                        <td>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-primary"
                            className="d-inline-flex align-items-center gap-1"
                            disabled={openingHistoryRecordId === rec.id}
                            onClick={() => handleOpenHistoryAdmitCard(rec)}
                            title="View Historical Admit Card"
                          >
                            {openingHistoryRecordId === rec.id ? (
                              <>
                                <Spinner animation="border" size="sm" />
                                Opening...
                              </>
                            ) : (
                              <>
                                <i className="ti ti-eye"></i>
                                View Admit Card
                              </>
                            )}
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={historyPagination.page}
              limit={historyPagination.limit}
              total={historyPagination.total}
              totalPages={historyPagination.totalPages}
              onPageChange={(newPage) => {
                if (
                  newPage >= 1 &&
                  newPage <= historyPagination.totalPages &&
                  newPage !== historyPagination.page
                ) {
                  fetchHistoryData({
                    pageNumber: newPage,
                    customLimit: historyPagination.limit,
                  });
                }
              }}
              onLimitChange={(newLimit) => {
                const lim = parseInt(newLimit, 10);
                setHistoryPagination((prev) => ({ ...prev, limit: lim }));
                fetchHistoryData({
                  pageNumber: 1,
                  customLimit: lim,
                });
              }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemLabel="records"
              loading={historyLoading}
            />
          </Card>
        </>
      )}
    </div>
  );
};

export default AdmitCard;
