import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useSelector } from 'react-redux';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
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

// Helper to format academic year with month duration
const formatYearDuration = (yearObj) => {
  if (!yearObj) return '';
  if (yearObj.name && (yearObj.name.includes('-') || isNaN(Number(yearObj.name)))) {
    return yearObj.name;
  }
  const sDate = yearObj.start_date || yearObj.starting_date;
  const eDate = yearObj.end_date || yearObj.ending_date;
  if (sDate && eDate) {
    const parseMonthYear = (dateStr) => {
      if (!dateStr) return '';
      const match = String(dateStr).match(/^(\d{4})-(\d{1,2})/);
      if (match) {
        const y = match[1];
        const m = parseInt(match[2], 10) - 1;
        const monthNames = [
          'January', 'February', 'March', 'April', 'May', 'June',
          'July', 'August', 'September', 'October', 'November', 'December'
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

  return yearObj.academic_year || yearObj.name || yearObj.year || (yearObj.id ? `Academic Year ${yearObj.id}` : '');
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

const IdCard = () => {
  const { user } = useSelector((state) => state.auth);

  // Selected role / category: 'student' | 'teacher' | 'staff'
  const [idCardFor, setIdCardFor] = useState('student');
  const [selectedStaffRole, setSelectedStaffRole] = useState('');

  // Dropdown options
  const [roles, setRoles] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);

  // Selected filters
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
  const [selectedCandidatesMap, setSelectedCandidatesMap] = useState({});

  // Single and Batch PDF Generation state
  const [downloading, setDownloading] = useState(false);
  const [openingCandidateId, setOpeningCandidateId] = useState(null);
  const [dropdownsLoading, setDropdownsLoading] = useState(false);
  const [classesLoading, setClassesLoading] = useState(false);
  const [sectionsLoading, setSectionsLoading] = useState(false);

  // Role detection
  const selectedRole = roles.find((r) => String(r.id) === String(idCardFor));
  const isStudentRole = idCardFor === 'student' || idCardFor === '1' || (selectedRole && /student/i.test(selectedRole.role_name || ''));
  const isTeacherRole = idCardFor === 'teacher' || idCardFor === '2' || (selectedRole && /teacher/i.test(selectedRole.role_name || ''));
  const isStaffRole = idCardFor === 'staff' || (!isStudentRole && !isTeacherRole && Boolean(idCardFor));

  const getEffectiveType = () => {
    if (isStudentRole) return 'student';
    if (isTeacherRole) return 'teacher';
    return 'staff';
  };

  useEffect(() => {
    fetchInitialDropdowns();
  }, []);

  const fetchInitialDropdowns = async () => {
    try {
      setDropdownsLoading(true);
      const [yearRes, shiftRes, classRes, roleRes] = await Promise.all([
        apiClient.get('/admin/academics/years').catch(() => null),
        apiClient.get('/admin/academics/shifts').catch(() => null),
        apiClient.get('/admin/academics/classes').catch(() => null),
        apiClient.get('/admin/staff/roles').catch(() => null),
      ]);

      let yearsList = extractArray(yearRes, ['academicYears', 'years']);
      let shiftList = extractArray(shiftRes, ['shifts', 'shiftList']);
      let classesList = extractArray(classRes, ['classes', 'classList']);
      let rolesList = extractArray(roleRes, ['roles', 'roleList']);

      setAcademicYears(yearsList || []);
      setShifts(shiftList || []);
      setClasses(classesList || []);
      setRoles(rolesList || []);

      const defaultYear =
        yearsList.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent)?.id ||
        yearsList[0]?.id ||
        '';
      setSelectedYear(defaultYear);

      if (shiftList.length > 0) {
        setSelectedShift(shiftList[0].id);
      }
      if (classesList.length > 0) {
        setSelectedClass(classesList[0].id);
        loadSections(classesList[0].id);
      }
    } catch (err) {
      console.error('Failed to load initial dropdowns:', err);
    } finally {
      setDropdownsLoading(false);
    }
  };

  const loadSections = async (classId) => {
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
  };

  const switchMode = (val) => {
    setIdCardFor(val);
    setSelectedStaffRole('');
    setCandidates([]);
    setHasSearched(false);
    setSelectedCandidateIds([]);
    setSelectedCandidatesMap({});
    setSearchTerm('');
  };

  const handleShiftChange = async (shiftId) => {
    setSelectedShift(shiftId);
    setSelectedSection('');
    try {
      setClassesLoading(true);
      const res = await apiClient.get('/admin/academics/classes', { params: { shiftId } });
      const clsList = extractArray(res, ['classes', 'classList']);
      setClasses(clsList);
      if (clsList.length > 0) {
        setSelectedClass(clsList[0].id);
        loadSections(clsList[0].id);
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

    if (isStudentRole && !selectedClass) {
      toast.warning('Please select a Class.');
      return;
    }

    try {
      setLoading(true);
      setHasSearched(true);

      let endpoint = '/admin/staff';
      let params = { page, limit, search, status: '1' };

      if (isStudentRole) {
        endpoint = '/admin/students';
        params = {
          ...params,
          classId: selectedClass,
          sectionId: selectedSection || undefined,
          academicYearId: selectedYear || undefined,
          shiftId: selectedShift || undefined,
        };
      } else if (isTeacherRole) {
        endpoint = '/admin/teachers';
      } else {
        endpoint = '/admin/staff';
        const finalRole = selectedStaffRole || (!['student', 'teacher', 'staff'].includes(idCardFor) ? idCardFor : undefined);
        if (finalRole) params.role = finalRole;
      }

      const res = await apiClient.get(endpoint, { params });
      let list = [];
      let total = 0;
      let totalPages = 1;

      if (isStudentRole) {
        const d = res.data?.data || res.data;
        list = d?.students || (Array.isArray(d) ? d : []);
        total = d?.pagination?.total || d?.total || list.length;
        totalPages = d?.pagination?.totalPages || d?.totalPages || Math.ceil(total / limit) || 1;
      } else if (isTeacherRole) {
        const d = res.data?.data || res.data;
        list = d?.teachers || (Array.isArray(d) ? d : []);
        total = d?.total || list.length;
        totalPages = d?.totalPages || Math.ceil(total / limit) || 1;
      } else {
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

      if (list.length === 0) {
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

  // Debounced server-side search
  useEffect(() => {
    if (!hasSearched) return;
    const timer = setTimeout(() => {
      fetchCandidatesData(1, pagination.limit, searchTerm);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    fetchCandidatesData(1, pagination.limit, searchTerm);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > pagination.totalPages || newPage === pagination.page) return;
    fetchCandidatesData(newPage, pagination.limit, searchTerm);
  };

  const handleLimitChange = (newLimit) => {
    setPagination((prev) => ({ ...prev, limit: newLimit }));
    fetchCandidatesData(1, newLimit, searchTerm);
  };

  // Selection handlers
  const handleSelectAll = (e) => {
    const isChecked = e.target.checked;
    if (isChecked) {
      const newIds = candidates.map((c) => c.id);
      const newMap = { ...selectedCandidatesMap };
      candidates.forEach((c) => {
        newMap[c.id] = c;
      });
      setSelectedCandidateIds(Array.from(new Set([...selectedCandidateIds, ...newIds])));
      setSelectedCandidatesMap(newMap);
    } else {
      const pageIds = candidates.map((c) => c.id);
      setSelectedCandidateIds((prev) => prev.filter((id) => !pageIds.includes(id)));
      setSelectedCandidatesMap((prev) => {
        const next = { ...prev };
        pageIds.forEach((id) => delete next[id]);
        return next;
      });
    }
  };

  const handleSelectCandidate = (candidate) => {
    const id = candidate.id;
    setSelectedCandidateIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      } else {
        return [...prev, id];
      }
    });
    setSelectedCandidatesMap((prev) => {
      const next = { ...prev };
      if (next[id]) {
        delete next[id];
      } else {
        next[id] = candidate;
      }
      return next;
    });
  };

  const isAllCurrentPageSelected =
    candidates.length > 0 && candidates.every((c) => selectedCandidateIds.includes(c.id));

  // Open Single Candidate ID Card directly in browser tab
  const handleOpenSingleIdCard = async (candidate) => {
    if (!candidate || !candidate.id) return;
    const type = getEffectiveType();
    const candidateName = `${candidate.first_name || ''} ${candidate.last_name || ''}`.trim() || 'Candidate';

    // Pre-open new tab to avoid popup blockers
    const viewerTab = window.open('about:blank', '_blank');
    if (viewerTab) {
      viewerTab.document.title = `ID Card - ${candidateName}`;
      viewerTab.document.body.innerHTML = `
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: sans-serif; background: #f8f9fa;">
          <div style="border: 4px solid #e2e8f0; border-top: 4px solid #4f46e5; border-radius: 50%; width: 44px; height: 44px; animation: spin 1s linear infinite; margin-bottom: 16px;"></div>
          <h3 style="color: #1e293b; margin: 0 0 8px 0; font-size: 18px;">Generating ID Card PDF...</h3>
          <p style="color: #64748b; margin: 0; font-size: 14px;">Preparing high-resolution ID card badge for ${candidateName}</p>
          <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
        </div>
      `;
    }

    try {
      setOpeningCandidateId(candidate.id);
      const blob = await adminIdCardApi.downloadSingleIdCardPdf(type, candidate.id, {
        classId: selectedClass || candidate.class || candidate.class_id || undefined,
        sectionId: selectedSection || candidate.section || candidate.section_id || undefined,
        academicYearId: selectedYear || undefined,
      });

      const fileUrl = window.URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }
    } catch (err) {
      console.error('Failed to open ID Card PDF:', err);
      if (viewerTab && !viewerTab.closed) viewerTab.close();
      toast.error(err.response?.data?.message || 'Failed to generate ID Card PDF.');
    } finally {
      setOpeningCandidateId(null);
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

    // Pre-open new tab to avoid popup blockers
    const viewerTab = window.open('about:blank', '_blank');
    if (viewerTab) {
      viewerTab.document.title = `ID Cards Batch (${count})`;
      viewerTab.document.body.innerHTML = `
        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: sans-serif; background: #f8f9fa;">
          <div style="border: 4px solid #e2e8f0; border-top: 4px solid #4f46e5; border-radius: 50%; width: 44px; height: 44px; animation: spin 1s linear infinite; margin-bottom: 16px;"></div>
          <h3 style="color: #1e293b; margin: 0 0 8px 0; font-size: 18px;">Generating ID Cards PDF...</h3>
          <p style="color: #64748b; margin: 0; font-size: 14px;">Preparing ${count} ID card badges. Please wait...</p>
          <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
        </div>
      `;
    }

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
    } catch (err) {
      console.error('Batch ID Cards Error:', err);
      if (viewerTab && !viewerTab.closed) viewerTab.close();
      toast.error(err.response?.data?.message || 'Failed to generate batch ID Cards PDF.');
    } finally {
      setDownloading(false);
    }
  };

  // Helpers
  const getSelectedClassName = () => {
    const found = classes.find((c) => String(c.id) === String(selectedClass));
    return found ? found.class_name : 'Class';
  };

  const getSelectedSectionName = () => {
    const found = sections.find((s) => String(s.id) === String(selectedSection));
    return found ? found.section_name : 'A';
  };

  const roleOptions = useMemo(
    () => roles.map((r) => ({ value: String(r.id), label: r.role_name || r.name || '' })),
    [roles]
  );

  const yearOptions = useMemo(
    () => academicYears.map((ay) => ({ value: String(ay.id), label: formatYearDuration(ay) })),
    [academicYears]
  );

  const shiftOptions = useMemo(
    () => shifts.map((sh) => ({ value: String(sh.id), label: sh.shift_name || sh.name || '' })),
    [shifts]
  );

  const classOptions = useMemo(
    () => classes.map((cls) => ({ value: String(cls.id), label: cls.class_name })),
    [classes]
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

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleSearchSubmit}>
            <Row className="g-3 align-items-end">
              <Col md={isStudentRole ? 4 : 4} lg={isStudentRole ? 2 : 3}>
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
                        onChange={(opt) => setSelectedYear(opt ? opt.value : '')}
                        placeholder="Select Year"
                        isLoading={dropdownsLoading}
                        isDisabled={dropdownsLoading}
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4} lg={2}>
                    <Form.Group controlId="shift_id">
                      <Form.Label className="fw-semibold">
                        Shift <span className="text-danger">*</span>
                      </Form.Label>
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
                      <Form.Label className="fw-semibold">
                        Section <span className="text-danger">*</span>
                      </Form.Label>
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
                <InputGroup size="sm" style={{ width: '240px' }}>
                  <InputGroup.Text className="bg-white">
                    <i className="ti ti-search text-muted"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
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
                            <div className="text-dark fw-semibold">{fullName || '-'}</div>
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
    </div>
  );
};

export default IdCard;
