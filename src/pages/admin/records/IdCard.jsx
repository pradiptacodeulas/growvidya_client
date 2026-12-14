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
import adminIdCardApi from '../../../api/adminIdCard.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';

const ID_CARD_FOR_OPTIONS = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'staff', label: 'Staff' },
];

const HISTORY_TYPE_OPTIONS = [
  { value: '', label: 'All Types' },
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'staff', label: 'Staff' },
];

// Helper to format academic year with month duration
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

const renderCandidateStatusBadge = (type, statusVal) => {
  const code = Number(statusVal);
  if (type === 'student' && code === 3) {
    return (
      <Badge bg="info-subtle" text="info" className="ms-1">
        Promoted
      </Badge>
    );
  }
  if (type === 'student' && code === 5) {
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

const IdCard = () => {
  const [activeTab, setActiveTab] = useState('generate');

  // Selected role / category: 'student' | 'teacher' | 'staff'
  const [idCardFor, setIdCardFor] = useState('student');
  const [selectedStaffRole, setSelectedStaffRole] = useState('');

  // Dropdown options
  const [roles, setRoles] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);

  // Selected filters (Generate Tab)
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedShift, setSelectedShift] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');

  // Candidates Data & UI
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Pagination
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  // Persistent candidate selections across pages
  const [selectedCandidateIds, setSelectedCandidateIds] = useState([]);

  // Single and Batch PDF Generation state
  const [downloading, setDownloading] = useState(false);
  const [openingCandidateId, setOpeningCandidateId] = useState(null);
  const [dropdownsLoading, setDropdownsLoading] = useState(false);
  const [classesLoading, setClassesLoading] = useState(false);
  const [sectionsLoading, setSectionsLoading] = useState(false);

  // History Tab state
  const [historyType, setHistoryType] = useState('');
  const [historyYear, setHistoryYear] = useState('');
  const [historyClass, setHistoryClass] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [historyRecords, setHistoryRecords] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyPagination, setHistoryPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });
  const [openingHistoryRecordId, setOpeningHistoryRecordId] = useState(null);

  // Role detection
  const selectedRole = roles.find((r) => String(r.id) === String(idCardFor));
  const isStudentRole =
    idCardFor === 'student' ||
    idCardFor === '1' ||
    (selectedRole && /student/i.test(selectedRole.role_name || ''));
  const isTeacherRole =
    idCardFor === 'teacher' ||
    idCardFor === '2' ||
    (selectedRole && /teacher/i.test(selectedRole.role_name || ''));
  const isStaffRole =
    idCardFor === 'staff' || (!isStudentRole && !isTeacherRole && Boolean(idCardFor));

  const getEffectiveType = () => {
    if (isStudentRole) return 'student';
    if (isTeacherRole) return 'teacher';
    return 'staff';
  };

  const loadSections = useCallback(async (classId) => {
    if (!classId) {
      setSections([]);
      return;
    }
    try {
      setSectionsLoading(true);
      const res = await apiClient.get('/admin/academics/sections', { params: { classId } });
      const secList = extractArray(res, ['sections', 'sectionList']);
      setSections(secList);
    } catch (err) {
      console.error('Failed to load sections:', err);
      setSections([]);
    } finally {
      setSectionsLoading(false);
    }
  }, []);

  useEffect(() => {
    const fetchInitialDropdowns = async () => {
      try {
        setDropdownsLoading(true);
        const [yearRes, shiftRes, classRes, roleRes] = await Promise.all([
          apiClient.get('/admin/academics/years').catch(() => null),
          apiClient.get('/admin/academics/shifts').catch(() => null),
          apiClient.get('/admin/academics/classes').catch(() => null),
          apiClient.get('/admin/staff/roles').catch(() => null),
        ]);

        const yearsList = extractArray(yearRes, ['academicYears', 'years']);
        const shiftList = extractArray(shiftRes, ['shifts', 'shiftList']);
        const classesList = extractArray(classRes, ['classes', 'classList']);
        const rolesList = extractArray(roleRes, ['roles', 'roleList']);

        setAcademicYears(yearsList || []);
        setShifts(shiftList || []);
        setClasses(classesList || []);
        setRoles(rolesList || []);

        const defaultYearObj =
          yearsList.find(
            (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
          ) || yearsList[0];
        const defaultYear = defaultYearObj?.id ? String(defaultYearObj.id) : '';
        setSelectedYear(defaultYear);

        if (shiftList.length > 0) {
          setSelectedShift(String(shiftList[0].id));
        }
        if (classesList.length > 0) {
          const defaultClassId = String(classesList[0].id);
          setSelectedClass(defaultClassId);
          loadSections(defaultClassId);
        }
      } catch (err) {
        console.error('Failed to load initial dropdowns:', err);
      } finally {
        setDropdownsLoading(false);
      }
    };

    fetchInitialDropdowns();
  }, [loadSections]);

  const fetchHistoryData = useCallback(
    async ({
      pageNumber = 1,
      customLimit = 10,
      type = historyType,
      yearId = historyYear,
      classId = historyClass,
      search = historySearch,
    } = {}) => {
      try {
        setHistoryLoading(true);
        const res = await adminIdCardApi.getIdCardHistory({
          type: type || undefined,
          academicYearId: yearId || undefined,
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
        console.error('Failed to load ID card history:', err);
        toast.error('Failed to load ID card record history.');
      } finally {
        setHistoryLoading(false);
      }
    },
    [historyType, historyYear, historyClass, historySearch]
  );

  const handleTabChange = (nextTab) => {
    const resolvedTab = nextTab || 'generate';
    setActiveTab(resolvedTab);
    if (resolvedTab === 'history') {
      fetchHistoryData({
        pageNumber: 1,
        customLimit: historyPagination.limit,
        type: historyType,
        yearId: historyYear,
        classId: historyClass,
        search: historySearch,
      });
    }
  };

  const switchMode = (val) => {
    setIdCardFor(val);
    setSelectedStaffRole('');
    setCandidates([]);
    setHasSearched(false);
    setSelectedCandidateIds([]);
    setSearchTerm('');
  };

  const handleYearChange = (yearId) => {
    setSelectedYear(yearId);
    setCandidates([]);
    setSelectedCandidateIds([]);
    setHasSearched(false);
  };

  const handleShiftChange = async (shiftId) => {
    setSelectedShift(shiftId);
    setSelectedSection('');
    try {
      setClassesLoading(true);
      const res = await apiClient.get('/admin/academics/classes', {
        params: shiftId ? { shiftId } : undefined,
      });
      const clsList = extractArray(res, ['classes', 'classList']);
      setClasses(clsList);
      if (clsList.length > 0) {
        const nextClassId = String(clsList[0].id);
        setSelectedClass(nextClassId);
        loadSections(nextClassId);
      } else {
        setSelectedClass('');
        setSections([]);
      }
    } catch (err) {
      console.error('Failed to get classes for shift:', err);
    } finally {
      setClassesLoading(false);
    }
  };

  const handleClassChange = (classId) => {
    setSelectedClass(classId);
    setSelectedSection('');
    loadSections(classId);
  };

  // Fetch candidate list with server pagination
  const fetchCandidatesData = async (page = 1, limit = pagination.limit, search = searchTerm) => {
    if (!idCardFor) {
      toast.warning('Please select ID Card For.');
      return;
    }

    if (isStudentRole && !selectedYear) {
      toast.warning('Please select an Academic Year.');
      return;
    }

    if (isStudentRole && !selectedClass) {
      toast.warning('Please select a Class.');
      return;
    }

    try {
      setLoading(true);
      setHasSearched(true);

      let list = [];
      let total = 0;
      let totalPages = 1;

      if (isStudentRole) {
        // Dedicated endpoint includes previous academic year promoted (status=3) & graduated (status=5) students
        const res = await adminIdCardApi.getIdCardStudents({
          academicYearId: selectedYear,
          shiftId: selectedShift || undefined,
          classId: selectedClass,
          sectionId: selectedSection || undefined,
          page,
          limit,
          search: search?.trim() || undefined,
        });
        const d = res?.data || res;
        list = d?.students || [];
        total = d?.pagination?.total || list.length;
        totalPages = d?.pagination?.totalPages || Math.ceil(total / limit) || 1;
      } else if (isTeacherRole) {
        const res = await apiClient.get('/admin/teachers', {
          params: { page, limit, search, status: '1' },
        });
        const d = res.data?.data || res.data;
        list = d?.teachers || (Array.isArray(d) ? d : []);
        total = d?.total || list.length;
        totalPages = d?.totalPages || Math.ceil(total / limit) || 1;
      } else {
        const params = { page, limit, search, status: '1' };
        const finalRole =
          selectedStaffRole || (!['student', 'teacher', 'staff'].includes(idCardFor) ? idCardFor : undefined);
        if (finalRole) params.role = finalRole;
        const res = await apiClient.get('/admin/staff', { params });
        const d = res.data?.data || res.data;
        list = d?.staff || (Array.isArray(d) ? d : []);
        total = d?.pagination?.total || d?.total || list.length;
        totalPages = d?.pagination?.totalPages || d?.totalPages || Math.ceil(total / limit) || 1;
      }

      setCandidates(list);
      setPagination({
        page: Number(page),
        limit: Number(limit),
        total: Number(total),
        totalPages: Number(totalPages),
      });

      if (list.length === 0 && page === 1) {
        toast.info('No candidate records found.');
      }
    } catch (err) {
      console.error('Failed to load candidate records:', err);
      toast.error('Failed to load candidate records.');
      setCandidates([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    setSelectedCandidateIds([]);
    fetchCandidatesData(1, pagination.limit, searchTerm);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pagination.totalPages || newPage === pagination.page) return;
    fetchCandidatesData(newPage, pagination.limit, searchTerm);
  };

  const handleLimitChange = (newLimit) => {
    const lim = parseInt(newLimit, 10);
    setPagination((prev) => ({ ...prev, limit: lim }));
    fetchCandidatesData(1, lim, searchTerm);
  };

  // Selection handlers
  const handleSelectAll = (e) => {
    const isChecked = e.target.checked;
    if (isChecked) {
      const newIds = candidates.map((c) => c.id);
      setSelectedCandidateIds(Array.from(new Set([...selectedCandidateIds, ...newIds])));
    } else {
      const pageIds = new Set(candidates.map((c) => c.id));
      setSelectedCandidateIds((prev) => prev.filter((id) => !pageIds.has(id)));
    }
  };

  const handleSelectCandidate = (candidate) => {
    const id = candidate.id;
    setSelectedCandidateIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const isAllCurrentPageSelected =
    candidates.length > 0 && candidates.every((c) => selectedCandidateIds.includes(c.id));

  const openLoadingTab = (title, heading, subtitle) => {
    const viewerTab = window.open('about:blank', '_blank');
    if (viewerTab) {
      viewerTab.document.title = title;
      viewerTab.document.body.innerHTML = `
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: sans-serif; background: #f8f9fa;">
          <div style="border: 4px solid #e2e8f0; border-top: 4px solid #4f46e5; border-radius: 50%; width: 44px; height: 44px; animation: spin 1s linear infinite; margin-bottom: 16px;"></div>
          <h3 style="color: #1e293b; margin: 0 0 8px 0; font-size: 18px;">${heading}</h3>
          <p style="color: #64748b; margin: 0; font-size: 14px;">${subtitle}</p>
          <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
        </div>
      `;
    }
    return viewerTab;
  };

  // Open Single Candidate ID Card directly in browser tab
  const handleOpenSingleIdCard = async (candidate) => {
    if (!candidate || !candidate.id) return;
    const type = getEffectiveType();
    const candidateName =
      `${candidate.first_name || ''} ${candidate.last_name || ''}`.trim() || 'Candidate';

    const viewerTab = openLoadingTab(
      `ID Card - ${candidateName}`,
      'Generating ID Card PDF...',
      `Preparing high-resolution ID card badge for ${candidateName}`
    );

    try {
      setOpeningCandidateId(candidate.id);
      const blob = await adminIdCardApi.downloadSingleIdCardPdf(type, candidate.id, {
        classId: selectedClass || candidate.class || candidate.class_id || undefined,
        sectionId: selectedSection || candidate.section || candidate.section_id || undefined,
        academicYearId: selectedYear || candidate.academic_year || undefined,
      });

      const fileUrl = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }

      if (isStudentRole) {
        fetchCandidatesData(pagination.page, pagination.limit, searchTerm);
      }
    } catch (err) {
      console.error('Failed to open ID Card PDF:', err);
      if (viewerTab && !viewerTab.closed) viewerTab.close();
      toast.error(err.response?.data?.message || err.message || 'Failed to generate ID Card PDF.');
    } finally {
      setOpeningCandidateId(null);
    }
  };

  // Open Historical ID Card from ID Card Record History
  const handleOpenHistoryIdCard = async (record) => {
    if (!record || !record.candidate_id) return;
    const type = record.candidate_type || 'student';
    const candidateName =
      `${record.first_name || ''} ${record.last_name || ''}`.trim() || 'Candidate';

    const viewerTab = openLoadingTab(
      `ID Card - ${candidateName}`,
      'Opening Historical ID Card PDF...',
      `Loading ID card badge for ${candidateName}`
    );

    try {
      setOpeningHistoryRecordId(record.id);
      const blob = await adminIdCardApi.downloadSingleIdCardPdf(type, record.candidate_id, {
        classId: record.class_id || undefined,
        sectionId: record.section_id || undefined,
        academicYearId: record.academic_year_id || undefined,
      });

      const fileUrl = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }
    } catch (err) {
      console.error('Failed to open historical ID Card PDF:', err);
      if (viewerTab && !viewerTab.closed) viewerTab.close();
      toast.error(
        err.response?.data?.message || err.message || 'Failed to load historical ID Card PDF.'
      );
    } finally {
      setOpeningHistoryRecordId(null);
    }
  };

  // Batch ID Card PDF generation for selected candidates
  const handleDownloadBatchIdCards = async () => {
    if (selectedCandidateIds.length === 0) {
      toast.warning('Please select at least one candidate.');
      return;
    }

    const type = getEffectiveType();
    const count = selectedCandidateIds.length;

    const viewerTab = openLoadingTab(
      `ID Cards Batch (${count})`,
      'Generating ID Cards PDF...',
      `Preparing ${count} ID card badges. Please wait...`
    );

    try {
      setDownloading(true);
      const blob = await adminIdCardApi.downloadIdCardPdf({
        type,
        candidateIds: selectedCandidateIds,
        classId: selectedClass || undefined,
        sectionId: selectedSection || undefined,
        academicYearId: selectedYear || undefined,
        roleId: selectedStaffRole || undefined,
      });

      const fileUrl = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }
      toast.success('ID Cards opened in browser viewer!');
      if (isStudentRole) {
        fetchCandidatesData(pagination.page, pagination.limit, searchTerm);
      }
    } catch (err) {
      console.error('Batch ID Cards Error:', err);
      if (viewerTab && !viewerTab.closed) viewerTab.close();
      toast.error(
        err.response?.data?.message || err.message || 'Failed to generate batch ID Cards PDF.'
      );
    } finally {
      setDownloading(false);
    }
  };

  // Helpers
  const getSelectedClassName = () => {
    const found = classes.find((c) => String(c.id) === String(selectedClass));
    return found ? found.class_name : '-';
  };

  const getSelectedSectionName = () => {
    const found = sections.find((s) => String(s.id) === String(selectedSection));
    return found ? found.section_name : '-';
  };

  const roleOptions = useMemo(
    () => roles.map((r) => ({ value: String(r.id), label: r.role_name || r.name || '' })),
    [roles]
  );

  const yearOptions = useMemo(
    () => academicYears.map((ay) => ({ value: String(ay.id), label: formatYearDuration(ay) })),
    [academicYears]
  );

  const historyYearOptions = useMemo(
    () => [{ value: '', label: 'All Academic Years' }, ...yearOptions],
    [yearOptions]
  );

  const shiftOptions = useMemo(
    () => shifts.map((sh) => ({ value: String(sh.id), label: sh.shift_name || sh.name || '' })),
    [shifts]
  );

  const classOptions = useMemo(
    () => classes.map((cls) => ({ value: String(cls.id), label: cls.class_name })),
    [classes]
  );

  const historyClassOptions = useMemo(
    () => [{ value: '', label: 'All Classes' }, ...classOptions],
    [classOptions]
  );

  const sectionOptions = useMemo(
    () => sections.map((sec) => ({ value: String(sec.id), label: sec.section_name })),
    [sections]
  );

  const selectedStaffRoleOption = useMemo(
    () => roleOptions.find((o) => o.value === String(selectedStaffRole)) || null,
    [roleOptions, selectedStaffRole]
  );

  const selectedYearOption = useMemo(
    () => yearOptions.find((o) => o.value === String(selectedYear)) || null,
    [yearOptions, selectedYear]
  );

  const selectedShiftOption = useMemo(
    () => shiftOptions.find((o) => o.value === String(selectedShift)) || null,
    [shiftOptions, selectedShift]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => o.value === String(selectedClass)) || null,
    [classOptions, selectedClass]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((o) => o.value === String(selectedSection)) || null,
    [sectionOptions, selectedSection]
  );

  const selectedHistoryTypeOption = useMemo(
    () => HISTORY_TYPE_OPTIONS.find((o) => o.value === historyType) || HISTORY_TYPE_OPTIONS[0],
    [historyType]
  );

  const selectedHistoryYearOption = useMemo(
    () => historyYearOptions.find((o) => o.value === String(historyYear)) || historyYearOptions[0],
    [historyYearOptions, historyYear]
  );

  const selectedHistoryClassOption = useMemo(
    () => historyClassOptions.find((o) => o.value === String(historyClass)) || historyClassOptions[0],
    [historyClassOptions, historyClass]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">ID Card</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                ID Card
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
            <i className="ti ti-id me-1"></i>
            Generate ID Cards
          </Nav.Link>
        </Nav.Item>
        <Nav.Item>
          <Nav.Link eventKey="history" className="fw-semibold">
            <i className="ti ti-history me-1"></i>
            ID Card Record History
          </Nav.Link>
        </Nav.Item>
      </Nav>

      {activeTab === 'generate' ? (
        <>
          {/* Filter Card */}
          <Card className="shadow-sm mb-4">
            <Card.Body>
              <Form onSubmit={handleSearchSubmit}>
                <Row className="g-3 align-items-end">
                  <Col md={4} lg={isStudentRole ? 2 : 3}>
                    <Form.Group controlId="id_card_for">
                      <Form.Label className="fw-semibold">
                        ID Card For <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        inputId="id_card_for"
                        name="id_card_for"
                        options={ID_CARD_FOR_OPTIONS}
                        value={
                          ID_CARD_FOR_OPTIONS.find((o) => o.value === idCardFor) ||
                          ID_CARD_FOR_OPTIONS[0]
                        }
                        onChange={(opt) => opt && switchMode(opt.value)}
                        isClearable={false}
                        isSearchable={false}
                      />
                    </Form.Group>
                  </Col>

                  {isStaffRole && (
                    <Col md={4} lg={3}>
                      <Form.Group controlId="staff_role">
                        <Form.Label className="fw-semibold">Staff Role</Form.Label>
                        <AppSelect
                          inputId="staff_role"
                          options={roleOptions}
                          value={selectedStaffRoleOption}
                          onChange={(opt) => setSelectedStaffRole(opt ? opt.value : '')}
                          placeholder="All Roles"
                          isLoading={dropdownsLoading}
                          isDisabled={dropdownsLoading}
                          isClearable
                        />
                      </Form.Group>
                    </Col>
                  )}

                  {isStudentRole && (
                    <>
                      <Col md={4} lg={2}>
                        <Form.Group controlId="academic_year">
                          <Form.Label className="fw-semibold">
                            Academic Year <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            inputId="academic_year"
                            options={yearOptions}
                            value={selectedYearOption}
                            onChange={(opt) => handleYearChange(opt ? opt.value : '')}
                            placeholder="Select Year"
                            isLoading={dropdownsLoading}
                            isDisabled={dropdownsLoading}
                            isClearable
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4} lg={2}>
                        <Form.Group controlId="shift_id">
                          <Form.Label className="fw-semibold">Shift</Form.Label>
                          <AppSelect
                            inputId="shift_id"
                            options={shiftOptions}
                            value={selectedShiftOption}
                            onChange={(opt) => handleShiftChange(opt ? opt.value : '')}
                            placeholder="Select Shift"
                            isLoading={dropdownsLoading}
                            isDisabled={dropdownsLoading}
                            isClearable
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4} lg={2}>
                        <Form.Group controlId="class_id">
                          <Form.Label className="fw-semibold">
                            Class <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            inputId="class_id"
                            options={classOptions}
                            value={selectedClassOption}
                            onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                            placeholder="Select Class"
                            isLoading={dropdownsLoading || classesLoading}
                            isDisabled={dropdownsLoading || classesLoading}
                            isClearable
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4} lg={2}>
                        <Form.Group controlId="section_id">
                          <Form.Label className="fw-semibold">Section</Form.Label>
                          <AppSelect
                            inputId="section_id"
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
                    </>
                  )}

                  <Col md={4} lg={isStudentRole ? 2 : 3}>
                    <Button variant="primary" type="submit" className="w-100" disabled={loading}>
                      {loading && <Spinner animation="border" size="sm" className="me-2" />}
                      Show Report
                    </Button>
                  </Col>
                </Row>
              </Form>
            </Card.Body>
          </Card>

          {/* Candidate Results Card */}
          <Card id="candidateDiv" className="shadow-sm mb-4">
            <Card.Header className="bg-white">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs="auto" className="d-flex align-items-center gap-2 flex-wrap">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Candidate ID Cards
                  </Card.Title>
                  {selectedCandidateIds.length > 0 && (
                    <Badge bg="info-subtle" text="info">
                      {selectedCandidateIds.length} Selected
                    </Badge>
                  )}
                </Col>

                <Col xs={12} md="auto">
                  <Stack direction="horizontal" gap={2} className="flex-wrap justify-content-md-end">
                    <InputGroup className="datatable-search-input">
                      <Form.Control
                        type="search"
                        placeholder="Search records..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            fetchCandidatesData(1, pagination.limit, e.target.value);
                          }
                        }}
                      />
                      <Button
                        variant="outline-secondary"
                        type="button"
                        onClick={() => fetchCandidatesData(1, pagination.limit, searchTerm)}
                        title="Search"
                      >
                        <i className="ti ti-search"></i>
                      </Button>
                    </InputGroup>

                    <Button
                      id="getAdmitBtn"
                      type="button"
                      size="sm"
                      variant="primary"
                      className="d-inline-flex align-items-center gap-1"
                      disabled={selectedCandidateIds.length === 0 || downloading}
                      onClick={handleDownloadBatchIdCards}
                    >
                      {downloading ? (
                        <>
                          <Spinner animation="border" size="sm" className="me-1" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <i className="ti ti-printer"></i>
                          Get ID Card
                          {selectedCandidateIds.length > 0 ? ` (${selectedCandidateIds.length})` : ''}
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
                    <th className="text-center" style={{ width: '48px' }}>
                      <Form.Check
                        type="checkbox"
                        id="select-all"
                        aria-label="Select all candidates"
                        className="d-flex justify-content-center m-0"
                        checked={isAllCurrentPageSelected}
                        onChange={handleSelectAll}
                      />
                    </th>
                    <th>Sl No.</th>
                    {isStudentRole && <th>Admission No.</th>}
                    {isTeacherRole && <th>Teacher ID</th>}
                    {!isStudentRole && !isTeacherRole && <th>Staff ID</th>}
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Gender</th>
                    {isStudentRole && (
                      <>
                        <th>Class</th>
                        <th>Section</th>
                      </>
                    )}
                    {isTeacherRole && <th>Qualification</th>}
                    {!isStudentRole && !isTeacherRole && <th>Role</th>}
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={isStudentRole ? 10 : isTeacherRole ? 9 : 8}
                        className="text-center py-5 text-muted"
                      >
                        <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                        <span>Loading candidate records...</span>
                      </td>
                    </tr>
                  ) : !hasSearched ? (
                    <tr>
                      <td
                        colSpan={isStudentRole ? 10 : isTeacherRole ? 9 : 8}
                        className="text-center py-5 text-muted"
                      >
                        <i
                          className="ti ti-id mb-2 d-block opacity-50"
                          style={{ fontSize: '2.25rem' }}
                        ></i>
                        Select parameters above and click <strong>Show Report</strong> to view
                        candidates.
                      </td>
                    </tr>
                  ) : candidates.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isStudentRole ? 10 : isTeacherRole ? 9 : 8}
                        className="text-center py-4"
                      >
                        <NoData
                          title="No Records Found"
                          message="No records found matching the selected criteria."
                          imageHeight={100}
                          py={2}
                        />
                      </td>
                    </tr>
                  ) : (
                    candidates.map((candidate, idx) => {
                      const isSelected = selectedCandidateIds.includes(candidate.id);
                      const serialNo = (pagination.page - 1) * pagination.limit + idx + 1;
                      const candidateIdNumber =
                        candidate.admission_number ||
                        candidate.teacher_id ||
                        candidate.employee_id ||
                        candidate.id;
                      const fullName =
                        `${candidate.first_name || ''} ${candidate.last_name || ''}`.trim();

                      return (
                        <tr key={candidate.id || idx} className={isSelected ? 'table-primary' : ''}>
                          <td className="text-center">
                            <Form.Check
                              type="checkbox"
                              aria-label={`Select ${fullName || 'candidate'}`}
                              className="d-flex justify-content-center m-0"
                              checked={isSelected}
                              onChange={() => handleSelectCandidate(candidate)}
                            />
                          </td>
                          <td>{serialNo}</td>
                          {isStudentRole && (
                            <td>
                              <span className="fw-semibold">{candidateIdNumber}</span>
                            </td>
                          )}
                          {isTeacherRole && (
                            <td>
                              <span className="fw-semibold">{candidateIdNumber}</span>
                            </td>
                          )}
                          {!isStudentRole && !isTeacherRole && (
                            <td>
                              <span className="fw-semibold">
                                {candidate.staff_id || candidate.employee_id || candidateIdNumber}
                              </span>
                            </td>
                          )}
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <Avatar
                                src={
                                  candidate.picture ||
                                  candidate.avatar ||
                                  candidate.photo ||
                                  candidate.image
                                }
                                name={fullName}
                                size={36}
                                rounded={true}
                              />
                              <div>
                                <div className="text-dark fw-semibold d-flex align-items-center flex-wrap">
                                  <span>{fullName || '-'}</span>
                                  {renderCandidateStatusBadge(getEffectiveType(), candidate.status)}
                                  {Boolean(candidate.id_card_record_id) && (
                                    <Badge bg="success-subtle" text="success" className="ms-1">
                                      Generated
                                    </Badge>
                                  )}
                                </div>
                                {isStudentRole && (
                                  <small className="text-muted">
                                    Roll No : {candidate.roll_number || '-'}
                                  </small>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>{candidate.primary_contact_number || candidate.phone || '-'}</td>
                          <td>{candidate.email_address || candidate.email || '-'}</td>
                          <td>{candidate.gender_name || candidate.gender || '-'}</td>
                          {isStudentRole && (
                            <>
                              <td>{candidate.class_name || getSelectedClassName()}</td>
                              <td>{candidate.section_name || getSelectedSectionName()}</td>
                            </>
                          )}
                          {isTeacherRole && (
                            <td>
                              {candidate.qualification ||
                                candidate.degree ||
                                candidate.qualification_name ||
                                'N/A'}
                            </td>
                          )}
                          {!isStudentRole && !isTeacherRole && (
                            <td>{candidate.role_name || selectedRole?.role_name || 'Staff'}</td>
                          )}
                          <td>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-primary"
                              className="d-inline-flex align-items-center gap-1"
                              disabled={openingCandidateId === candidate.id}
                              onClick={() => handleOpenSingleIdCard(candidate)}
                            >
                              {openingCandidateId === candidate.id ? (
                                <>
                                  <Spinner animation="border" size="sm" />
                                  <span>Opening...</span>
                                </>
                              ) : (
                                <>
                                  <i className="ti ti-id"></i>
                                  <span>View ID Card</span>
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
                itemLabel="candidates"
                loading={loading}
              />
            )}
          </Card>
        </>
      ) : (
        /* ID Card Record History Tab */
        <>
          <Card className="shadow-sm mb-4">
            <Card.Body>
              <Form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchHistoryData({
                    pageNumber: 1,
                    customLimit: historyPagination.limit,
                    type: historyType,
                    yearId: historyYear,
                    classId: historyClass,
                    search: historySearch,
                  });
                }}
              >
                <Row className="g-3 align-items-end">
                  <Col md={6} lg={2}>
                    <Form.Group controlId="historyIdCardType">
                      <Form.Label className="fw-semibold">ID Card For</Form.Label>
                      <AppSelect
                        inputId="historyIdCardType"
                        options={HISTORY_TYPE_OPTIONS}
                        value={selectedHistoryTypeOption}
                        onChange={(opt) => {
                          const nextType = opt ? opt.value : '';
                          setHistoryType(nextType);
                          fetchHistoryData({
                            pageNumber: 1,
                            customLimit: historyPagination.limit,
                            type: nextType,
                            yearId: historyYear,
                            classId: historyClass,
                            search: historySearch,
                          });
                        }}
                        isSearchable={false}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={6} lg={3}>
                    <Form.Group controlId="historyAcademicYear">
                      <Form.Label className="fw-semibold">Academic Year</Form.Label>
                      <AppSelect
                        inputId="historyAcademicYear"
                        options={historyYearOptions}
                        value={selectedHistoryYearOption}
                        onChange={(opt) => {
                          const nextYear = opt ? opt.value : '';
                          setHistoryYear(nextYear);
                          fetchHistoryData({
                            pageNumber: 1,
                            customLimit: historyPagination.limit,
                            type: historyType,
                            yearId: nextYear,
                            classId: historyClass,
                            search: historySearch,
                          });
                        }}
                        placeholder="All Academic Years"
                        isLoading={dropdownsLoading}
                        isDisabled={dropdownsLoading}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={6} lg={3}>
                    <Form.Group controlId="historyClass">
                      <Form.Label className="fw-semibold">Class</Form.Label>
                      <AppSelect
                        inputId="historyClass"
                        options={historyClassOptions}
                        value={selectedHistoryClassOption}
                        onChange={(opt) => {
                          const nextClass = opt ? opt.value : '';
                          setHistoryClass(nextClass);
                          fetchHistoryData({
                            pageNumber: 1,
                            customLimit: historyPagination.limit,
                            type: historyType,
                            yearId: historyYear,
                            classId: nextClass,
                            search: historySearch,
                          });
                        }}
                        placeholder="All Classes"
                        isLoading={dropdownsLoading}
                        isDisabled={dropdownsLoading}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={6} lg={4}>
                    <Form.Group controlId="historySearch">
                      <Form.Label className="fw-semibold">Search Candidate</Form.Label>
                      <InputGroup>
                        <Form.Control
                          type="search"
                          placeholder="Name, admission no., roll no., ID..."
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
                ID Card Record History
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
                    <th>Type</th>
                    <th>Academic Year</th>
                    <th>ID / Admission No.</th>
                    <th>Candidate</th>
                    <th>Details</th>
                    <th>Generated On</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {historyLoading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                        <span>Loading ID card history...</span>
                      </td>
                    </tr>
                  ) : historyRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4">
                        <NoData
                          title="No ID Card History"
                          message="No generated ID card records found for the selected filters."
                          imageHeight={100}
                          py={2}
                        />
                      </td>
                    </tr>
                  ) : (
                    historyRecords.map((rec, idx) => {
                      const fullName = `${rec.first_name || ''} ${rec.last_name || ''}`.trim();
                      const isStudentRec = rec.candidate_type === 'student';
                      const detailText = isStudentRec
                        ? `${rec.class_name || '-'}${rec.section_name ? ` (${rec.section_name})` : ''}`
                        : rec.candidate_type === 'teacher'
                          ? rec.qualification || 'Teacher'
                          : rec.role_name || 'Staff';

                      return (
                        <tr key={rec.id}>
                          <td>{(historyPagination.page - 1) * historyPagination.limit + idx + 1}</td>
                          <td className="text-capitalize">
                            <Badge bg="primary-subtle" text="primary">
                              {rec.candidate_type}
                            </Badge>
                          </td>
                          <td>
                            {isStudentRec && rec.academic_year_id ? (
                              <Badge bg="light" text="dark" className="border fw-medium">
                                {formatYearDuration(rec) || '-'}
                              </Badge>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td className="fw-medium">{rec.identifier_code || rec.candidate_id || '-'}</td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <Avatar
                                src={rec.picture}
                                name={fullName}
                                size={34}
                                rounded={true}
                              />
                              <div>
                                <div className="text-dark fw-semibold d-flex align-items-center flex-wrap">
                                  <span>{fullName || '-'}</span>
                                  {renderCandidateStatusBadge(
                                    rec.candidate_type,
                                    rec.candidate_status
                                  )}
                                </div>
                                {isStudentRec && (
                                  <small className="text-muted">
                                    Roll No : {rec.roll_number || 'N/A'}
                                  </small>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>{detailText}</td>
                          <td className="text-muted small">{formatDateTime(rec.generated_at)}</td>
                          <td>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-primary"
                              className="d-inline-flex align-items-center gap-1"
                              disabled={openingHistoryRecordId === rec.id}
                              onClick={() => handleOpenHistoryIdCard(rec)}
                              title="View Historical ID Card"
                            >
                              {openingHistoryRecordId === rec.id ? (
                                <>
                                  <Spinner animation="border" size="sm" />
                                  Opening...
                                </>
                              ) : (
                                <>
                                  <i className="ti ti-id"></i>
                                  View ID Card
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

export default IdCard;
