import { getServerBaseUrl, resolveImageUrl } from '../../../utils/url.util';
import { confirmAction } from '../../../utils/confirmModal';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import apiClient from '../../../api/axios.config';
import {
  downloadStudentTemplateApi,
  uploadStudentsCsvApi,
  downloadFailedStudentsCsvApi,
} from '../../../api/adminStudent.api';
import maleUser from '../../../assets/male-user.png';
import femaleUser from '../../../assets/female-user.png';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';
import { encodeParam } from '../../../utils/idHelper';

const StudentList = () => {
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Search and Filter States
  const [search, setSearch] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [status, setStatus] = useState('1');
  const [admissionDate, setAdmissionDate] = useState('');
  
  const [pagination, setPagination] = useState({ page: 1, limit: 12, totalPages: 1, total: 0 });

  // Academic Masters for dropdowns
  const [academicYearList, setAcademicYearList] = useState([]);
  const [classList, setClassList] = useState([]);
  const [sectionList, setSectionList] = useState([]);
  const [filteredSections, setFilteredSections] = useState([]);
  const [loadingSections, setLoadingSections] = useState(false);

  // Active Dropdown for Cards
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [copiedStudentId, setCopiedStudentId] = useState(null);

  const handleCopyAdmissionNo = async (studentId, admissionNo) => {
    const text = String(admissionNo || '').trim();
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedStudentId(studentId);
      toast.success('Student ID copied!');
      setTimeout(() => {
        setCopiedStudentId((prev) => (prev === studentId ? null : prev));
      }, 1800);
    } catch {
      toast.error('Failed to copy Student ID.');
    }
  };

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);

  // Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [downloadingFailed, setDownloadingFailed] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    admission_number: '',
    roll_number: '',
    class_id: '',
    section_id: '',
    gender: 'Male',
    date_of_birth: '',
    primary_contact_number: '',
    email_address: '',
    blood_group: '',
  });

  const SERVER_BASE_URL = getServerBaseUrl();

  const getStudentImageUrl = (student) => {
    const pic = typeof student === 'object' ? student?.picture : student;
    const gender = typeof student === 'object' ? (student?.gender || student?.gender_name) : null;
    const fallbackImage = (gender === 'Female' || gender === '2')
      ? femaleUser
      : maleUser;

    return resolveImageUrl(pic, fallbackImage);
  };

  const fetchStudents = async (pageNumber = 1, overrideSearch = search, overrideStatus = status, overrideClass = classId, overrideSection = sectionId, overrideDate = admissionDate, overrideAcademicYear = academicYear) => {
    try {
      setLoading(true);
      const res = await apiClient.get('/admin/students', {
        params: {
          search: overrideSearch,
          academic_year: overrideAcademicYear,
          classId: overrideClass,
          sectionId: overrideSection,
          status: overrideStatus,
          admissionDate: overrideDate,
          page: pageNumber,
          limit: pagination.limit,
        },
      });

      if (res.data?.success) {
        setStudents(res.data.data.students || []);
        setPagination(res.data.data.pagination || { page: 1, limit: 12, totalPages: 1, total: 0 });
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to fetch student records.');
    } finally {
      setLoading(false);
    }
  };

  const fetchAcademicMasters = async () => {
    try {
      const [yearsRes, classesRes] = await Promise.all([
        apiClient.get('/admin/academics/years'),
        apiClient.get('/admin/academics/classes'),
      ]);
      const years = Array.isArray(yearsRes.data?.data) ? yearsRes.data.data : [];
      const classes = Array.isArray(classesRes.data?.data) ? classesRes.data.data : [];
      setAcademicYearList(years);
      setClassList(classes);
      setFilteredSections([]); // Sections remain empty until a class is selected
    } catch (error) {
      console.error('Failed to load academic classes:', error);
    }
  };

  useEffect(() => {
    fetchAcademicMasters();
  }, []);

  useEffect(() => {
    const handleBranchChange = () => {
      fetchAcademicMasters();
      fetchStudents(1);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, []);

  // Debounced search on name/search input
  useEffect(() => {
    const handler = setTimeout(() => {
      fetchStudents(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [search, academicYear, status, classId, sectionId, admissionDate]);

  const handleClassChange = async (selectedClassId) => {
    setClassId(selectedClassId);
    setSectionId('');
    if (selectedClassId) {
      try {
        setLoadingSections(true);
        const res = await apiClient.get('/admin/academics/sections', {
          params: { classId: selectedClassId },
        });
        const sections = Array.isArray(res.data?.data) ? res.data.data : [];
        setFilteredSections(sections);
      } catch (err) {
        console.error('Failed to fetch sections for selected class:', err);
        setFilteredSections([]);
      } finally {
        setLoadingSections(false);
      }
    } else {
      setFilteredSections([]);
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setAcademicYear('');
    setClassId('');
    setSectionId('');
    setStatus('');
    setAdmissionDate('');
    setFilteredSections([]);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchStudents(1);
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      fetchStudents(newPage);
    }
  };

  const toggleDropdown = (id, e) => {
    e.stopPropagation();
    setActiveDropdown(activeDropdown === id ? null : id);
  };

  useEffect(() => {
    const handleOutsideClick = () => setActiveDropdown(null);
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, []);

  const handleOpenAddModal = () => {
    setEditingStudent(null);
    setFormData({
      first_name: '',
      last_name: '',
      admission_number: `ADM${Date.now().toString().slice(-6)}`,
      roll_number: '',
      class_id: classList[0]?.id || '',
      section_id: sectionList[0]?.id || '',
      gender: 'Male',
      date_of_birth: '',
      primary_contact_number: '',
      email_address: '',
      blood_group: '',
    });
    setShowModal(true);
  };

  const handleOpenEditModal = (student) => {
    setEditingStudent(student);
    setFormData({
      first_name: student.first_name || '',
      last_name: student.last_name || '',
      admission_number: student.admission_number || '',
      roll_number: student.roll_number || '',
      class_id: student.class_id || '',
      section_id: student.section_id || '',
      gender: student.gender || 'Male',
      date_of_birth: student.date_of_birth ? student.date_of_birth.slice(0, 10) : '',
      primary_contact_number: student.primary_contact_number || '',
      email_address: student.email_address || '',
      blood_group: student.blood_group || '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.first_name || !formData.class_id) {
      toast.error('First Name and Class selection are required.');
      return;
    }

    try {
      if (editingStudent) {
        const res = await apiClient.put(`/admin/students/${editingStudent.id}`, formData);
        if (res.data?.success) {
          toast.success('Student record updated successfully!');
          setShowModal(false);
          fetchStudents(pagination.page);
        }
      } else {
        const res = await apiClient.post('/admin/students', formData);
        if (res.data?.success) {
          toast.success('Student added successfully!');
          setShowModal(false);
          fetchStudents(1);
        }
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Operation failed. Please try again.');
    }
  };

  const handleDelete = async (studentId) => {
    if (!(await confirmAction({ title: 'Delete Student', message: 'Are you sure you want to delete this student?', confirmText: 'Yes, Delete', variant: 'danger' }))) return;
    try {
      const res = await apiClient.delete(`/admin/students/${studentId}`);
      if (res.data?.success) {
        toast.success('Student record deleted successfully.');
        fetchStudents(pagination.page);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete student.');
    }
  };

  const handleOpenImportModal = () => {
    setImportFile(null);
    setImportResult(null);
    setShowImportModal(true);
  };

  const handleDownloadTemplate = async () => {
    try {
      setDownloadingTemplate(true);
      const blob = await downloadStudentTemplateApi();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'student_bulk_upload_template.xlsx';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Template downloaded successfully');
    } catch (err) {
      console.error('Failed to download template:', err);
      toast.error('Failed to download template');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleUploadCsv = async (e) => {
    e.preventDefault();
    if (!importFile) {
      return toast.warning('Please select an Excel or CSV file to upload');
    }

    try {
      setImporting(true);
      setImportResult(null);
      const formData = new FormData();
      formData.append('file', importFile);

      const activeBranchId = localStorage.getItem('active_branch_id') || localStorage.getItem('selected_branch_id');
      if (activeBranchId && activeBranchId !== 'all' && activeBranchId !== 'null') {
        formData.append('branch_id', activeBranchId);
      }

      const res = await uploadStudentsCsvApi(formData);
      const data = res?.data || {};
      setImportResult(data);

      if (Number(data.successfully_uploaded) > 0) {
        toast.success(res?.message || `${data.successfully_uploaded} student(s) imported successfully`);
        fetchStudents(1);
      } else {
        toast.warning(res?.message || 'Upload completed with failed records');
      }
    } catch (err) {
      console.error('Failed to upload students file:', err);
      toast.error(err.response?.data?.message || 'Failed to upload file');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadFailedCsv = async () => {
    try {
      setDownloadingFailed(true);
      const blob = await downloadFailedStudentsCsvApi(importResult?.failed_batch_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'failed_students_records.csv';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Failed records CSV downloaded');
    } catch (err) {
      console.error('Failed to download failed records CSV:', err);
      toast.error('Failed to download failed records CSV');
    } finally {
      setDownloadingFailed(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  const academicYearOptions = useMemo(
    () =>
      academicYearList.map((y) => ({
        value: String(y.id),
        label: y.academic_year || y.name,
      })),
    [academicYearList]
  );

  const classOptions = useMemo(
    () =>
      classList.map((c) => ({
        value: String(c.id),
        label: c.class_name,
      })),
    [classList]
  );

  const sectionOptions = useMemo(
    () =>
      filteredSections.map((s) => ({
        value: String(s.id),
        label: s.section_name,
      })),
    [filteredSections]
  );

  const statusOptions = useMemo(
    () => [
      { value: '1', label: 'Active' },
      { value: '2', label: 'Inactive' },
      { value: '3', label: 'Promoted' },
      { value: '5', label: 'Graduated' },
    ],
    []
  );

  const formatGradeLabel = (className) => {
    const raw = String(className || '').trim();
    if (!raw) return 'N/A';
    if (/^grade\b/i.test(raw)) return raw;
    if (/^class\s+/i.test(raw)) return `Grade ${raw.replace(/^class\s+/i, '')}`;
    return `Grade ${raw}`;
  };

  const formatSectionLabel = (sectionName) => {
    const raw = String(sectionName || '').trim();
    if (!raw) return '';
    if (/^sec(tion)?\b/i.test(raw)) return raw.replace(/^section\b/i, 'Sec');
    return `Sec ${raw}`;
  };

  const getStudentStatusMeta = (statusCode) => {
    const code = Number(statusCode);
    if (code === 1) {
      return { label: 'Active', bg: 'success-subtle', text: 'success', border: 'border-success-subtle' };
    }
    if (code === 3) {
      return { label: 'Promoted', bg: 'primary-subtle', text: 'primary', border: 'border-primary-subtle' };
    }
    if (code === 5) {
      return { label: 'Graduated', bg: 'info-subtle', text: 'info', border: 'border-info-subtle' };
    }
    return { label: 'Inactive', bg: 'danger-subtle', text: 'danger', border: 'border-danger-subtle' };
  };

  const genderOptions = useMemo(
    () => [
      { value: 'Male', label: 'Male' },
      { value: 'Female', label: 'Female' },
      { value: 'Other', label: 'Other' },
    ],
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Students</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span">Ward</Breadcrumb.Item>
            <Breadcrumb.Item active>Students</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            as={Link}
            to="/admin/students/promote"
            variant="outline-success"
            className="bg-white d-inline-flex align-items-center fw-semibold"
          >
            <i className="ti ti-arrows-up-right me-2"></i>Promote Students
          </Button>
          <Button
            as={Link}
            to="/admin/students/activities"
            variant="outline-primary"
            className="bg-white d-inline-flex align-items-center fw-semibold"
          >
            <i className="ti ti-activity-heartbeat me-2"></i>Student Activities
          </Button>
          <Button
            type="button"
            variant="outline-secondary"
            className="bg-white fw-medium d-inline-flex align-items-center"
            onClick={handleOpenImportModal}
          >
            <i className="ti ti-file-import me-2"></i>Import
          </Button>
          <Button
            type="button"
            variant="primary"
            className="d-inline-flex align-items-center"
            onClick={() => navigate('/admin/students/add')}
          >
            <i className="ti ti-plus me-1"></i>Add
          </Button>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Filter */}
      <Card className="shadow-sm mb-4 ">
        <Card.Body>
          <Form onSubmit={handleSearchSubmit}>
            <Row className="g-3 align-items-end">
              <Col xs={12} md={6} lg={4}>
                <Form.Group controlId="student-filter-search">
                  <Form.Label className="fw-semibold">Search</Form.Label>
                  <InputGroup>
                    <InputGroup.Text className="bg-white border-end-0">
                      <i className="ti ti-search text-muted"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="text"
                      name="name"
                      className="border-start-0 ps-0"
                      placeholder="Search by Full Name, ID, Phone..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    {search && (
                      <Button
                        type="button"
                        variant="outline-secondary"
                        className="border-start-0"
                        onClick={() => setSearch('')}
                        title="Clear search"
                      >
                        <i className="ti ti-x"></i>
                      </Button>
                    )}
                  </InputGroup>
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={6} lg={4}>
                <Form.Group controlId="academic_year">
                  <Form.Label className="fw-semibold">Academic Year</Form.Label>
                  <AppSelect
                    inputId="academic_year"
                    name="academic_year"
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find((opt) => String(opt.value) === String(academicYear)) ||
                      null
                    }
                    onChange={(opt) => setAcademicYear(opt ? opt.value : '')}
                    placeholder="All Academic Years"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={4} lg={4}>
                <Form.Group controlId="class">
                  <Form.Label className="fw-semibold">Class</Form.Label>
                  <AppSelect
                    inputId="class"
                    name="class"
                    options={classOptions}
                    value={
                      classOptions.find((opt) => String(opt.value) === String(classId)) || null
                    }
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    placeholder="All Classes"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={4} lg={4}>
                <Form.Group controlId="section">
                  <Form.Label className="fw-semibold">Section</Form.Label>
                  <AppSelect
                    inputId="section"
                    name="section"
                    options={sectionOptions}
                    value={
                      sectionOptions.find((opt) => String(opt.value) === String(sectionId)) || null
                    }
                    onChange={(opt) => setSectionId(opt ? opt.value : '')}
                    placeholder="All Sections"
                    isDisabled={!classId}
                    isLoading={loadingSections}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={4} lg={3}>
                <Form.Group controlId="student-filter-status">
                  <Form.Label className="fw-semibold">Status</Form.Label>
                  <AppSelect
                    inputId="student-filter-status"
                    name="status"
                    options={statusOptions}
                    value={
                      statusOptions.find((opt) => String(opt.value) === String(status)) || null
                    }
                    onChange={(opt) => setStatus(opt ? opt.value : '')}
                    placeholder="All"
                    isSearchable={false}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={6} lg={3}>
                <Form.Group controlId="date">
                  <Form.Label className="fw-semibold">Admission Date</Form.Label>
                  <Form.Control
                    type="date"
                    name="date"
                    value={admissionDate}
                    onChange={(e) => setAdmissionDate(e.target.value)}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={6} lg={2}>
                <Button
                  type="button"
                  variant="outline-secondary"
                  className="w-100 d-inline-flex align-items-center justify-content-center"
                  onClick={handleResetFilters}
                  title="Reset all filters"
                >
                  <i className="ti ti-rotate-clockwise me-1"></i>Reset
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>
      {/* /Filter */}

      {/* Student Cards Grid */}
      <Row className="g-3" id="studentCardDiv">
        {loading ? (
          <Col xs={12} className="text-center py-5">
            <Spinner animation="border" variant="primary" role="status">
              <span className="visually-hidden">Loading students...</span>
            </Spinner>
          </Col>
        ) : students.length === 0 ? (
          <Col xs={12}>
            <NoData
              title="No Students Found"
              message="No student records found matching your filters."
              imageHeight={120}
              py={4}
            />
          </Col>
        ) : (
          students.map((student) => {
            const statusCode = Number(student.status);
            const isArchived = statusCode === 3 || statusCode === 5;
            const statusMeta = getStudentStatusMeta(statusCode);
            const actionItems = isArchived
              ? student.promoted_to_student_id
                ? [
                    {
                      label: 'View Active Profile',
                      icon: 'ti ti-arrow-up-right',
                      to: `/admin/students/${encodeParam(student.promoted_to_student_id)}`,
                    },
                  ]
                : []
              : [
                  {
                    label: 'Edit',
                    icon: 'ti ti-edit-circle',
                    to: `/admin/students/edit/${encodeParam(student.id)}`,
                  },
                  {
                    label: 'Delete',
                    icon: 'ti ti-trash-x',
                    variant: 'danger',
                    onClick: () => handleDelete(student.id),
                  },
                ];

            return (
              <Col xxl={3} xl={4} md={6} className="d-flex" key={student.id}>
                <input type="hidden" name="student" className="studentId" value={student.id} />
                <Card className="shadow-sm flex-fill">
                  <Card.Header className="bg-white d-flex align-items-center justify-content-between gap-2">
                    <div className="overflow-hidden">
                      <div
                        className="text-uppercase fw-semibold text-muted lh-1 mb-1"
                        style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                      >
                        STUDENT ID
                      </div>
                      <div className="d-flex align-items-center gap-1">
                        <Link
                          to={`/admin/students/${encodeParam(student.id)}`}
                          className="text-dark fw-semibold text-decoration-none text-truncate"
                          title={student.admission_number || 'N/A'}
                        >
                          {student.admission_number || 'N/A'}
                        </Link>
                        {student.admission_number && (
                          <button
                            type="button"
                            className="btn btn-link p-0 border-0 text-muted d-inline-flex align-items-center flex-shrink-0"
                            onClick={() => handleCopyAdmissionNo(student.id, student.admission_number)}
                            title="Copy Student ID"
                            aria-label="Copy Student ID"
                          >
                            <i
                              className={
                                copiedStudentId === student.id
                                  ? 'ti ti-check text-success'
                                  : 'ti ti-copy'
                              }
                              style={{ fontSize: '0.9rem' }}
                            ></i>
                          </button>
                        )}
                      </div>
                    </div>
                    <Stack direction="horizontal" gap={2} className="flex-shrink-0">
                      <Badge
                        pill
                        bg={statusMeta.bg}
                        text={statusMeta.text}
                        className={`border ${statusMeta.border} d-inline-flex align-items-center px-2 py-1`}
                      >
                        <i
                          className="ti ti-circle-filled me-1"
                          style={{ fontSize: '0.45rem' }}
                        ></i>
                        {statusMeta.label}
                      </Badge>
                      {actionItems.length > 0 && (
                        <TableActionMenu inline={false} items={actionItems} />
                      )}
                    </Stack>
                  </Card.Header>
                  <Card.Body className="py-3">
                    <div className="d-flex align-items-center mb-3 pb-1">
                      <Avatar
                        src={student.picture}
                        name={student.full_name}
                        size={50}
                        rounded={true}
                        className="me-3 shrink-0"
                      />
                      <div className="overflow-hidden">
                        <h5 className="mb-1 fs-6 fw-bold text-truncate">
                          <Link
                            to={`/admin/students/${encodeParam(student.id)}`}
                            className="text-dark text-decoration-none"
                          >
                            {student.full_name}
                          </Link>
                        </h5>
                        <p className="text-muted mb-0 small text-truncate d-flex align-items-center">
                          <i className="ti ti-calendar me-1 flex-shrink-0" style={{ fontSize: '0.85rem' }}></i>
                          <span className="text-truncate">
                            {formatGradeLabel(student.class_name)}
                            {student.section_name ? ` • ${formatSectionLabel(student.section_name)}` : ''}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="d-flex align-items-stretch justify-content-between gap-2 pt-1">
                      <div className="text-start">
                        <p
                          className="mb-1 text-muted text-uppercase fw-semibold lh-1"
                          style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                        >
                          ROLL NO
                        </p>
                        <p className="text-dark fw-semibold mb-0 small">
                          {student.roll_number || 'N/A'}
                        </p>
                      </div>
                      <div
                        className="align-self-stretch my-1 flex-shrink-0"
                        style={{ width: '1px', backgroundColor: '#e5e7eb' }}
                      ></div>
                      <div className="text-start">
                        <p
                          className="mb-1 text-muted text-uppercase fw-semibold lh-1"
                          style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                        >
                          GENDER
                        </p>
                        <p className="text-dark fw-semibold mb-0 small">
                          {student.gender || 'N/A'}
                        </p>
                      </div>
                      <div
                        className="align-self-stretch my-1 flex-shrink-0"
                        style={{ width: '1px', backgroundColor: '#e5e7eb' }}
                      ></div>
                      <div className="text-start">
                        <p
                          className="mb-1 text-muted text-uppercase fw-semibold lh-1"
                          style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                        >
                          JOINED ON
                        </p>
                        <p className="text-dark fw-semibold mb-0 small text-nowrap">
                          {formatDate(student.admission_date)}
                        </p>
                      </div>
                    </div>
                    {statusCode === 3 &&
                      (student.promoted_to_class_name ||
                        student.promoted_to_academic_year ||
                        student.promoted_to_student_id) && (
                        <div className="mt-3 pt-2 border-top d-flex align-items-center justify-content-between gap-2 small">
                          <span className="text-primary fw-medium text-truncate">
                            <i className="ti ti-arrow-up-right me-1"></i>
                            {student.promoted_to_class_name
                              ? `Moved to ${student.promoted_to_class_name}${
                                  student.promoted_to_academic_year
                                    ? ` (${student.promoted_to_academic_year})`
                                    : ''
                                }`
                              : student.promoted_to_academic_year
                                ? `Moved to ${student.promoted_to_academic_year}`
                                : 'Promoted to newer session'}
                          </span>
                          {student.promoted_to_student_id && (
                            <Link
                              to={`/admin/students/${encodeParam(student.promoted_to_student_id)}`}
                              className="link-primary fw-semibold text-decoration-none flex-shrink-0"
                            >
                              Active Profile
                            </Link>
                          )}
                        </div>
                      )}
                  </Card.Body>
                  <Card.Footer className="bg-white d-flex align-items-center justify-content-between gap-2">
                    {student.branch_name ? (
                      <span
                        className="text-muted small text-truncate d-inline-flex align-items-center flex-grow-1"
                        style={{ minWidth: 0 }}
                        title={`Campus: ${student.branch_name}`}
                      >
                        <i className="ti ti-building me-1 text-primary flex-shrink-0"></i>
                        <span className="text-truncate">{student.branch_name}</span>
                      </span>
                    ) : (
                      <span></span>
                    )}
                    <Button
                      as={Link}
                      to={`/admin/students/${encodeParam(student.id)}`}
                      variant="link"
                      size="sm"
                      className="p-0 text-decoration-none fw-semibold flex-shrink-0 d-inline-flex align-items-center gap-1"
                    >
                      View Profile
                      <i className="ti ti-arrow-right" style={{ fontSize: '0.9rem' }}></i>
                    </Button>
                  </Card.Footer>
                </Card>
              </Col>
            );
          })
        )}
      </Row>

      {/* Pagination Footer */}
      {!loading && students.length > 0 && (
        <TablePaginationFooter
          asCardFooter={false}
          className="my-4 px-2"
          page={pagination.page}
          limit={pagination.limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          onPageChange={handlePageChange}
          itemLabel="students"
          loading={loading}
        />
      )}

      {/* Add / Edit Student Modal */}
      <Modal show={showModal} onHide={() => setShowModal(false)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            {editingStudent ? 'Edit Student Record' : 'Add New Student'}
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSubmit}>
          <Modal.Body className="p-4">
            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="modal-first-name">
                  <Form.Label className="fw-semibold">
                    First Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    required
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    placeholder="Enter first name"
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modal-last-name">
                  <Form.Label className="fw-semibold">Last Name</Form.Label>
                  <Form.Control
                    type="text"
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    placeholder="Enter last name"
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="modal-admission-number">
                  <Form.Label className="fw-semibold">Admission Number</Form.Label>
                  <Form.Control
                    type="text"
                    value={formData.admission_number}
                    onChange={(e) => setFormData({ ...formData, admission_number: e.target.value })}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modal-roll-number">
                  <Form.Label className="fw-semibold">Roll Number</Form.Label>
                  <Form.Control
                    type="text"
                    value={formData.roll_number}
                    onChange={(e) => setFormData({ ...formData, roll_number: e.target.value })}
                    placeholder="e.g. 101"
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="modal-class">
                  <Form.Label className="fw-semibold">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="modal-class"
                    options={classOptions}
                    value={
                      classOptions.find((opt) => String(opt.value) === String(formData.class_id)) ||
                      null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, class_id: opt ? opt.value : '' })
                    }
                    placeholder="Select Class"
                    isClearable
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modal-section">
                  <Form.Label className="fw-semibold">Section</Form.Label>
                  <AppSelect
                    inputId="modal-section"
                    options={sectionOptions}
                    value={
                      sectionOptions.find(
                        (opt) => String(opt.value) === String(formData.section_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, section_id: opt ? opt.value : '' })
                    }
                    placeholder="Select Section"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="modal-gender">
                  <Form.Label className="fw-semibold">Gender</Form.Label>
                  <AppSelect
                    inputId="modal-gender"
                    options={genderOptions}
                    value={genderOptions.find((opt) => opt.value === formData.gender) || null}
                    onChange={(opt) =>
                      setFormData({ ...formData, gender: opt ? opt.value : 'Male' })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group controlId="modal-dob">
                  <Form.Label className="fw-semibold">Date of Birth</Form.Label>
                  <Form.Control
                    type="date"
                    value={formData.date_of_birth}
                    onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })}
                  />
                </Form.Group>
              </Col>
              <Col md={4}>
                <Form.Group controlId="modal-blood-group">
                  <Form.Label className="fw-semibold">Blood Group</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. O+, A+"
                    value={formData.blood_group}
                    onChange={(e) => setFormData({ ...formData, blood_group: e.target.value })}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="modal-phone">
                  <Form.Label className="fw-semibold">Primary Contact Phone</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Enter phone number"
                    value={formData.primary_contact_number}
                    onChange={(e) =>
                      setFormData({ ...formData, primary_contact_number: e.target.value })
                    }
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modal-email">
                  <Form.Label className="fw-semibold">Email Address</Form.Label>
                  <Form.Control
                    type="email"
                    placeholder="Enter email address"
                    value={formData.email_address}
                    onChange={(e) => setFormData({ ...formData, email_address: e.target.value })}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button type="button" variant="outline-secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="px-4">
              {editingStudent ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Import Students Modal */}
      <Modal
        show={showImportModal}
        onHide={() => !importing && setShowImportModal(false)}
        centered
      >
        <Modal.Header closeButton={!importing}>
          <Modal.Title as="h5" className="fw-bold">
            Import Students
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleUploadCsv}>
          <Modal.Body className="p-4">
            <div className="d-flex align-items-center justify-content-between gap-3 bg-light border p-3 rounded-2 mb-3">
              <div>
                <h6 className="mb-1 fw-semibold">Download Sample Template</h6>
                <p className="text-muted small mb-0">
                  Download the Excel template to see required columns.
                </p>
              </div>
              <Button
                type="button"
                variant="outline-primary"
                size="sm"
                className="d-inline-flex align-items-center flex-shrink-0 text-nowrap"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
              >
                <i className="ti ti-download me-1"></i>
                {downloadingTemplate ? 'Downloading...' : 'Download Template'}
              </Button>
            </div>

            <div className="mb-2">
              <Form.Label className="fw-semibold">
                Upload Excel / CSV File <span className="text-danger">*</span>
              </Form.Label>
              <label
                htmlFor="import-students-file-input"
                className="d-flex flex-column align-items-center justify-content-center border rounded-2 p-4 text-center bg-light w-100 mb-0"
                style={{ borderStyle: 'dashed', cursor: 'pointer' }}
              >
                <i className="ti ti-cloud-upload fs-2 text-primary mb-2"></i>
                {importFile ? (
                  <div>
                    <span className="fw-semibold text-dark d-block">{importFile.name}</span>
                    <span className="text-muted small">
                      {(importFile.size / 1024).toFixed(1)} KB — Click to change file
                    </span>
                  </div>
                ) : (
                  <div>
                    <span className="fw-semibold text-dark d-block">Click to choose a file</span>
                    <span className="text-muted small">
                      Supports .xlsx, .xls, or .csv files
                    </span>
                  </div>
                )}
                <input
                  id="import-students-file-input"
                  type="file"
                  className="d-none"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            {importResult && (
              <div className="border rounded-2 p-3 bg-light mt-3">
                <div className="d-flex justify-content-around text-center">
                  <div>
                    <span className="text-muted small d-block">Total</span>
                    <strong className="fs-6">{importResult.total_students ?? 0}</strong>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Uploaded</span>
                    <strong className="text-success fs-6">
                      {importResult.successfully_uploaded ?? 0}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Failed</span>
                    <strong className="text-danger fs-6">
                      {importResult.remaining_failed ?? 0}
                    </strong>
                  </div>
                </div>

                {Number(importResult.remaining_failed) > 0 && (
                  <div className="text-end mt-3 pt-2 border-top">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline-danger"
                      className="d-inline-flex align-items-center text-nowrap"
                      onClick={handleDownloadFailedCsv}
                      disabled={downloadingFailed}
                    >
                      <i className="ti ti-file-alert me-1"></i>
                      {downloadingFailed ? 'Downloading...' : 'Download Failed CSV'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Modal.Body>
          <Modal.Footer className="gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowImportModal(false)}
              disabled={importing}
            >
              Close
            </Button>
            <Button type="submit" variant="primary" disabled={importing || !importFile}>
              {importing && <Spinner animation="border" size="sm" className="me-2" />}
              {importing ? 'Uploading...' : 'Upload & Import'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default StudentList;
