import { getServerBaseUrl, resolveImageUrl } from '../../../utils/url.util';
import { confirmAction } from '../../../utils/confirmModal';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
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
import {
  fetchTeachersApi,
  createTeacherApi,
  updateTeacherApi,
  deleteTeacherApi,
  downloadTeacherTemplateApi,
  uploadTeachersCsvApi,
  downloadFailedTeachersCsvApi,
} from '../../../api/adminTeacher.api';
import { fetchClassesApi, fetchSectionsApi, fetchSubjectsApi } from '../../../api/adminAcademic.api';
import maleUser from '../../../assets/male-user.png';
import femaleUser from '../../../assets/female-user.png';
import Avatar from '../../../components/common/Avatar';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';
import { encodeParam } from '../../../utils/idHelper';

const SERVER_BASE_URL = getServerBaseUrl();

const TeacherList = () => {
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Dropdown options
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);

  // Search & Filter Form State
  const [searchName, setSearchName] = useState('');
  const [searchEmail, setSearchEmail] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Active filter state used for API calls
  const [appliedFilters, setAppliedFilters] = useState({
    search: '',
    email: '',
    status: '',
  });

  // Dropdown state for card menus
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [copiedTeacherId, setCopiedTeacherId] = useState(null);

  const handleCopyTeacherId = async (teacherRowId, displayCode) => {
    const text = String(displayCode || '').trim();
    if (!text || text === 'N/A') return;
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
      setCopiedTeacherId(teacherRowId);
      toast.success('Teacher ID copied!');
      setTimeout(() => {
        setCopiedTeacherId((prev) => (prev === teacherRowId ? null : prev));
      }, 1800);
    } catch {
      toast.error('Failed to copy Teacher ID.');
    }
  };

  // Modal States
  const [showModal, setShowModal] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState(null);

  // Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [downloadingFailed, setDownloadingFailed] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Form State
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email_address: '',
    primary_contact_number: '',
    teacher_id: '',
    class_id: '',
    section_id: '',
    subject_id: '',
    qualification: '',
    gender: '1',
    status: 1,
  });

  const loadAcademicMasters = async () => {
    try {
      const [cRes, sRes, subRes] = await Promise.all([
        fetchClassesApi().catch(() => ({ data: [] })),
        fetchSectionsApi().catch(() => ({ data: [] })),
        fetchSubjectsApi().catch(() => ({ data: [] })),
      ]);
      setClasses(cRes?.data || []);
      setSections(sRes?.data || []);
      setSubjects(subRes?.data || []);
    } catch (err) {
      console.error('Failed to load academic masters:', err);
    }
  };

  const fetchTeacherBatch = async (pageNumber = 1, currentFilters = appliedFilters, currentLimit = limit) => {
    try {
      setLoading(true);
      const res = await fetchTeachersApi({
        page: pageNumber,
        limit: currentLimit,
        search: currentFilters.search || '',
        email: currentFilters.email || '',
        status: currentFilters.status !== undefined ? currentFilters.status : '',
      });

      const list = res?.data?.teachers || res?.data || [];
      const total = res?.data?.total !== undefined ? res?.data?.total : list.length;
      const pages = res?.data?.totalPages || Math.ceil(total / currentLimit) || 1;

      // Ensure unique teachers by ID to prevent repeating data
      const uniqueList = [];
      const seenIds = new Set();
      (Array.isArray(list) ? list : []).forEach((t) => {
        if (t && t.id && !seenIds.has(t.id)) {
          seenIds.add(t.id);
          uniqueList.push(t);
        }
      });

      setTeachers(uniqueList);
      setTotalCount(total);
      setTotalPages(pages);
      setPage(pageNumber);
    } catch (err) {
      console.error('Failed to fetch teachers:', err);
      toast.error('Failed to load teachers.');
    } finally {
      setLoading(false);
    }
  };

  // Initial load
  useEffect(() => {
    loadAcademicMasters();
    fetchTeacherBatch(1, appliedFilters, limit);

    const handleOutsideClick = () => setActiveDropdown(null);
    window.addEventListener('click', handleOutsideClick);

    const handleBranchChange = () => {
      loadAcademicMasters();
      fetchTeacherBatch(1, appliedFilters, limit);
    };
    window.addEventListener('branch_changed', handleBranchChange);

    return () => {
      window.removeEventListener('click', handleOutsideClick);
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, []);

  // Debounced auto-search when filters change
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const timer = setTimeout(() => {
      const newFilters = {
        search: searchName.trim(),
        email: searchEmail.trim(),
        status: statusFilter,
      };
      setAppliedFilters(newFilters);
      fetchTeacherBatch(1, newFilters, limit);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchName, searchEmail, statusFilter, limit]);

  const handleSearchSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const newFilters = {
      search: searchName.trim(),
      email: searchEmail.trim(),
      status: statusFilter,
    };
    setAppliedFilters(newFilters);
    fetchTeacherBatch(1, newFilters, limit);
  };

  const handleResetFilters = () => {
    setSearchName('');
    setSearchEmail('');
    setStatusFilter('');
    const resetFilters = {
      search: '',
      email: '',
      status: '',
    };
    setAppliedFilters(resetFilters);
    fetchTeacherBatch(1, resetFilters, limit);
  };

  const handleStatusChange = (newStatus) => {
    setStatusFilter(newStatus);
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages && newPage !== page) {
      fetchTeacherBatch(newPage, appliedFilters, limit);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLimitChange = (newLimit) => {
    setLimit(Number(newLimit));
    fetchTeacherBatch(1, appliedFilters, Number(newLimit));
  };

  const getTeacherAvatarUrl = (t) => {
    const pic = typeof t === 'object' ? t?.picture : t;
    const gender = typeof t === 'object' ? (t?.gender || t?.gender_name) : null;
    const fallbackImage =
      gender === 'Female' || gender === '2' || gender === 2
        ? femaleUser
        : maleUser;

    return resolveImageUrl(pic, fallbackImage);
  };

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 4 * 1024 * 1024) {
        toast.error('Image size must be less than 4MB');
        return;
      }
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleOpenAddModal = () => {
    setEditingTeacherId(null);
    setImageFile(null);
    setImagePreview('');
    setFormData({
      first_name: '',
      last_name: '',
      email_address: '',
      primary_contact_number: '',
      teacher_id: '',
      class_id: '',
      section_id: '',
      subject_id: '',
      qualification: '',
      gender: '1',
      status: 1,
    });
    setShowModal(true);
  };

  const handleOpenEditModal = (t) => {
    setEditingTeacherId(t.id);
    setImageFile(null);
    setImagePreview(t.picture ? getTeacherAvatarUrl(t) : '');

    setFormData({
      first_name: t.first_name || '',
      last_name: t.last_name || '',
      email_address: t.email_address || '',
      primary_contact_number: t.primary_contact_number || '',
      teacher_id: t.teacher_id || '',
      class_id: t.class ? String(t.class) : '',
      section_id: t.section ? String(t.section) : '',
      subject_id: t.subject ? String(t.subject) : '',
      qualification: t.qualification || '',
      gender: t.gender ? String(t.gender) : '',
      status: t.status !== undefined ? t.status : 1,
    });
    setShowModal(true);
  };

  const handleOpenDetails = (t) => {
    setSelectedTeacher(t);
    setShowDetailsModal(true);
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    if (!formData.first_name.trim() || !formData.last_name.trim()) {
      return toast.warning('Please enter First Name and Last Name.');
    }

    try {
      const selectedBranchId = localStorage.getItem('selected_branch_id');
      const payload = {
        ...formData,
        branch_id:
          selectedBranchId && selectedBranchId !== 'all' && selectedBranchId !== 'null'
            ? Number(selectedBranchId)
            : null,
      };
      if (imagePreview && imagePreview.startsWith('data:image')) {
        payload.picture = imagePreview;
      }

      if (editingTeacherId) {
        await updateTeacherApi(editingTeacherId, payload);
        toast.success('Teacher updated successfully!');
      } else {
        await createTeacherApi(payload);
        toast.success('Teacher registered successfully!');
      }

      setShowModal(false);
      fetchTeacherBatch(page, appliedFilters, limit);
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || err.message || 'Operation failed.');
    }
  };

  const toggleTeacherStatus = async (id, newStatus) => {
    try {
      await updateTeacherApi(id, {
        status: newStatus,
      });
      toast.success(newStatus === 1 ? 'Teacher marked Active.' : 'Teacher marked Inactive.');
      setTeachers((prev) =>
        prev.map((t) => (t.id === id ? { ...t, status: newStatus } : t))
      );
    } catch (err) {
      console.error(err);
      toast.error('Failed to update status.');
    }
  };

  const handleDeleteTeacher = async (id, name) => {
    if (!(await confirmAction({ title: 'Delete Teacher', message: `Are you sure you want to delete teacher ${name || ''}?`, confirmText: 'Yes, Delete', variant: 'danger' }))) return;
    try {
      await deleteTeacherApi(id);
      toast.success('Teacher record deleted.');
      fetchTeacherBatch(page, appliedFilters, limit);
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete teacher.');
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
      const blob = await downloadTeacherTemplateApi();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'teacher_bulk_upload_template.xlsx';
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

      const res = await uploadTeachersCsvApi(formData);
      const data = res?.data || {};
      setImportResult(data);

      if (Number(data.successfully_uploaded) > 0) {
        toast.success(res?.message || `${data.successfully_uploaded} teacher(s) imported successfully`);
        fetchTeacherBatch(1, appliedFilters, limit);
      } else {
        toast.warning(res?.message || 'Upload completed with failed records');
      }
    } catch (err) {
      console.error('Failed to upload teachers file:', err);
      toast.error(err.response?.data?.message || 'Failed to upload file');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadFailedCsv = async () => {
    try {
      setDownloadingFailed(true);
      const blob = await downloadFailedTeachersCsvApi(importResult?.failed_batch_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'failed_teachers_records.csv';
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

  const classOptions = useMemo(
    () => classes.map((c) => ({ value: String(c.id), label: c.class_name })),
    [classes]
  );

  const sectionOptions = useMemo(
    () => sections.map((s) => ({ value: String(s.id), label: s.section_name })),
    [sections]
  );

  const subjectOptions = useMemo(
    () => subjects.map((sub) => ({ value: String(sub.id), label: sub.subject_name })),
    [subjects]
  );

  const statusFilterOptions = useMemo(
    () => [
      { value: '1', label: 'Active' },
      { value: '2', label: 'Inactive' },
    ],
    []
  );

  const modalGenderOptions = useMemo(
    () => [
      { value: '1', label: 'Male' },
      { value: '2', label: 'Female' },
      { value: '3', label: 'Others' },
    ],
    []
  );

  const modalStatusOptions = useMemo(
    () => [
      { value: 1, label: 'Active' },
      { value: 2, label: 'Inactive' },
    ],
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Teachers</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span">Staff</Breadcrumb.Item>
            <Breadcrumb.Item active>Teachers</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={handleOpenImportModal}
            >
              <i className="ti ti-file-import me-2"></i>Import
            </Button>
            <Button
              as={Link}
              to="/admin/teachers/add"
              variant="primary"
            >
              <i className="ti ti-plus me-1"></i>Add
            </Button>
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Filter and Search Bar */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleSearchSubmit}>
            <Row className="g-3 align-items-end">
              <Col md={5} lg={4}>
                <Form.Group controlId="teacherSearchName">
                  <Form.Label className="fw-semibold">Search Teacher</Form.Label>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-search text-muted"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="text"
                      placeholder="Search by Name, ID, or Phone..."
                      value={searchName}
                      onChange={(e) => setSearchName(e.target.value)}
                    />
                    {searchName && (
                      <Button
                        type="button"
                        variant="outline-secondary"
                        onClick={() => setSearchName('')}
                        title="Clear search"
                      >
                        <i className="ti ti-x"></i>
                      </Button>
                    )}
                  </InputGroup>
                </Form.Group>
              </Col>

              <Col md={4} lg={3}>
                <Form.Group controlId="teacherSearchEmail">
                  <Form.Label className="fw-semibold">Email Address</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Search by Email..."
                    value={searchEmail}
                    onChange={(e) => setSearchEmail(e.target.value)}
                  />
                </Form.Group>
              </Col>

              <Col md={3} lg={2}>
                <Form.Group controlId="teacherStatusFilter">
                  <Form.Label className="fw-semibold">Status</Form.Label>
                  <AppSelect
                    inputId="teacherStatusFilter"
                    options={statusFilterOptions}
                    value={
                      statusFilterOptions.find(
                        (opt) => String(opt.value) === String(statusFilter)
                      ) || null
                    }
                    onChange={(opt) => handleStatusChange(opt ? opt.value : '')}
                    placeholder="All Status"
                    isSearchable={false}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={12} lg={3}>
                <Stack direction="horizontal" gap={2}>
                  <Button type="submit" variant="primary" className="flex-fill">
                    <i className="ti ti-search me-1"></i> Search
                  </Button>
                  <Button
                    type="button"
                    variant="outline-secondary"
                    onClick={handleResetFilters}
                    title="Reset all filters"
                  >
                    <i className="ti ti-refresh me-1"></i> Reset
                  </Button>
                </Stack>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Summary Info Banner */}
      <div className="d-flex align-items-center justify-content-between mb-3 px-1 flex-wrap gap-2">
        <div className="text-muted small">
          Showing <span className="fw-bold text-dark">{teachers.length}</span> of{' '}
          <span className="fw-bold text-dark">{totalCount}</span> Teachers
          {(appliedFilters.search || appliedFilters.email || appliedFilters.status) && (
            <Badge bg="primary-subtle" text="primary" className="ms-2 border border-primary-subtle">
              Filtered
            </Badge>
          )}
        </div>
        <Stack direction="horizontal" gap={2}>
          <Form.Label htmlFor="teacherLimitSelect" className="text-muted small mb-0">
            Per Page:
          </Form.Label>
          <Form.Select
            id="teacherLimitSelect"
            size="sm"
            style={{ width: 'auto' }}
            value={limit}
            onChange={(e) => handleLimitChange(e.target.value)}
          >
            <option value={12}>12</option>
            <option value={24}>24</option>
            <option value={48}>48</option>
            <option value={100}>100</option>
          </Form.Select>
        </Stack>
      </div>

      {/* Teacher Grid Container */}
      <Row id="teacherCardDiv" className="g-4">
        {loading ? (
          <Col xs={12} className="text-center py-5">
            <Spinner animation="border" variant="primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </Spinner>
            <p className="mt-2 text-muted fw-semibold mb-0">Loading teachers...</p>
          </Col>
        ) : teachers.length === 0 ? (
          <Col xs={12}>
            <Card className="text-center py-4 shadow-sm">
              <Card.Body>
                <NoData
                  title="No Teachers Found"
                  message={
                    appliedFilters.search || appliedFilters.email || appliedFilters.status
                      ? 'Try adjusting your search criteria or filters.'
                      : 'Get started by adding your first teacher.'
                  }
                  imageHeight={130}
                  action={
                    <Stack direction="horizontal" gap={2} className="justify-content-center">
                      {appliedFilters.search || appliedFilters.email || appliedFilters.status ? (
                        <Button variant="outline-secondary" size="sm" onClick={handleResetFilters}>
                          <i className="ti ti-refresh me-1"></i>Reset Filters
                        </Button>
                      ) : null}
                      <Button as={Link} to="/admin/teachers/add" variant="primary" size="sm">
                        <i className="ti ti-plus me-1"></i>Add
                      </Button>
                    </Stack>
                  }
                />
              </Card.Body>
            </Card>
          </Col>
        ) : (
          teachers.map((teacher) => {
            const teacherCode = teacher.teacher_id || (teacher.id ? `T-${teacher.id}` : 'N/A');
            return (
            <Col
              key={teacher.id}
              xxl={3}
              xl={4}
              md={6}
              className="d-flex"
              id={`teacher_card_${teacher.id}`}
            >
              <Card className="flex-fill shadow-sm">
                {/* Card Header */}
                <Card.Header className="bg-white d-flex align-items-center justify-content-between gap-2">
                  <div className="overflow-hidden">
                    <div
                      className="text-uppercase fw-semibold text-muted lh-1 mb-1"
                      style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                    >
                      TEACHER ID
                    </div>
                    <div className="d-flex align-items-center gap-1">
                      <Link
                        to={`/admin/teachers/${encodeParam(teacher.id)}`}
                        className="text-dark fw-semibold text-truncate text-decoration-none"
                        title={teacherCode}
                      >
                        {teacherCode}
                      </Link>
                      {teacherCode !== 'N/A' && (
                        <button
                          type="button"
                          className="btn btn-link p-0 border-0 text-muted d-inline-flex align-items-center flex-shrink-0"
                          onClick={() => handleCopyTeacherId(teacher.id, teacherCode)}
                          title="Copy Teacher ID"
                          aria-label="Copy Teacher ID"
                        >
                          <i
                            className={
                              copiedTeacherId === teacher.id
                                ? 'ti ti-check text-success'
                                : 'ti ti-copy'
                            }
                            style={{ fontSize: '0.9rem' }}
                          ></i>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="d-flex align-items-center gap-2 flex-shrink-0">
                    <Badge
                      pill
                      bg={teacher.status === 1 ? 'success-subtle' : 'danger-subtle'}
                      text={teacher.status === 1 ? 'success' : 'danger'}
                      className={`border ${
                        teacher.status === 1 ? 'border-success-subtle' : 'border-danger-subtle'
                      } d-inline-flex align-items-center px-2 py-1`}
                      style={{ cursor: 'pointer' }}
                      onClick={() =>
                        toggleTeacherStatus(
                          teacher.id,
                          teacher.status === 1 ? 2 : 1
                        )
                      }
                      title="Click to toggle status"
                    >
                      <i
                        className="ti ti-circle-filled me-1"
                        style={{ fontSize: '0.45rem' }}
                      ></i>
                      {teacher.status === 1 ? 'Active' : 'Inactive'}
                    </Badge>

                    <TableActionMenu
                      inline={false}
                      items={[
                        {
                          label: 'Edit',
                          icon: 'ti ti-edit-circle',
                          to: `/admin/teachers/edit/${encodeParam(teacher.id)}`,
                        },
                        {
                          label: 'Delete',
                          icon: 'ti ti-trash-x',
                          variant: 'danger',
                          onClick: () =>
                            handleDeleteTeacher(
                              teacher.id,
                              `${teacher.first_name} ${teacher.last_name || ''}`
                            ),
                        },
                      ]}
                    />
                  </div>
                </Card.Header>

                {/* Card Body */}
                <Card.Body className="py-3">
                  <div className="d-flex align-items-center mb-3 pb-1">
                    <Link
                      to={`/admin/teachers/${encodeParam(teacher.id)}`}
                      className="text-decoration-none flex-shrink-0 me-3"
                    >
                      <Avatar
                        src={teacher.picture}
                        name={`${teacher.first_name} ${teacher.last_name || ''}`}
                        size={50}
                        rounded={true}
                      />
                    </Link>
                    <div className="overflow-hidden">
                      <h5 className="mb-1 fs-6 fw-bold text-truncate">
                        <Link
                          to={`/admin/teachers/${encodeParam(teacher.id)}`}
                          className="text-dark text-decoration-none"
                        >
                          {teacher.first_name} {teacher.last_name}
                        </Link>
                      </h5>
                      <p
                        className="text-muted small mb-0 text-truncate d-flex align-items-center"
                        title={
                          teacher.subject_name
                            ? teacher.subject_name
                            : teacher.assigned_classes
                              ? `Classes: ${teacher.assigned_classes}`
                              : teacher.class_name
                                ? `Class: ${teacher.class_name}`
                                : 'Faculty'
                        }
                      >
                        <i className="ti ti-book me-1 flex-shrink-0" style={{ fontSize: '0.85rem' }}></i>
                        <span className="text-truncate">
                          {teacher.subject_name
                            ? teacher.subject_name
                            : teacher.assigned_classes
                              ? `Class: ${teacher.assigned_classes}`
                              : teacher.class_name
                                ? `${teacher.class_name}${
                                    teacher.section_name ? ` • Sec ${teacher.section_name}` : ''
                                  }`
                                : 'Faculty'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2">
                      <p
                        className="mb-1 text-muted text-uppercase fw-semibold lh-1"
                        style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                      >
                        CLASSES
                      </p>
                      <div className="d-flex flex-wrap gap-1 mt-1">
                        {teacher.assigned_classes_list && teacher.assigned_classes_list.length > 0 ? (
                          teacher.assigned_classes_list.map((cls, cIdx) => (
                            <Badge
                              key={cIdx}
                              bg="primary-subtle"
                              text="primary"
                              className="border border-primary-subtle"
                            >
                              Class {cls}
                            </Badge>
                          ))
                        ) : teacher.class_name ? (
                          <Badge
                            bg="primary-subtle"
                            text="primary"
                            className="border border-primary-subtle"
                          >
                            Class {teacher.class_name}
                            {teacher.section_name ? ` (${teacher.section_name})` : ''}
                          </Badge>
                        ) : (
                          <span className="text-muted small">Not Assigned</span>
                        )}
                      </div>
                    </div>
                    <div className="d-flex flex-column gap-1 pt-1 small">
                      <div className="d-flex align-items-center gap-1 overflow-hidden">
                        <span
                          className="text-muted text-uppercase fw-semibold flex-shrink-0"
                          style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                        >
                          EMAIL:
                        </span>
                        <span
                          className="text-dark fw-semibold text-truncate"
                          title={teacher.email_address || 'N/A'}
                        >
                          {teacher.email_address || 'N/A'}
                        </span>
                      </div>
                      <div className="d-flex align-items-center gap-1">
                        <span
                          className="text-muted text-uppercase fw-semibold flex-shrink-0"
                          style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                        >
                          PHONE:
                        </span>
                        <span className="text-dark fw-semibold">
                          {teacher.primary_contact_number || 'N/A'}
                        </span>
                      </div>
                    </div>
                  </div>
                </Card.Body>

                {/* Card Footer */}
                <Card.Footer className="bg-white d-flex align-items-center justify-content-between gap-2">
                  {teacher.branch_name ? (
                    <span
                      className="text-muted small text-truncate d-inline-flex align-items-center flex-grow-1"
                      style={{ minWidth: 0 }}
                      title={`Campus: ${teacher.branch_name}`}
                    >
                      <i className="ti ti-building me-1 text-primary flex-shrink-0"></i>
                      <span className="text-truncate">{teacher.branch_name}</span>
                    </span>
                  ) : (
                    <span></span>
                  )}
                  <Button
                    as={Link}
                    to={`/admin/teachers/${encodeParam(teacher.id)}`}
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

      {/* Pagination Controls */}
      {!loading && totalCount > 0 && (
        <TablePaginationFooter
          asCardFooter={false}
          className="my-4 px-2"
          page={page}
          limit={limit}
          total={totalCount}
          totalPages={totalPages}
          onPageChange={handlePageChange}
          onLimitChange={handleLimitChange}
          pageSizeOptions={[12, 24, 48, 100]}
          itemLabel="teachers"
          loading={loading}
        />
      )}

      {/* Add / Quick Edit Teacher Modal */}
      <Modal
        show={showModal}
        onHide={() => setShowModal(false)}
        size="lg"
        centered
        scrollable
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            {editingTeacherId ? 'Quick Edit Teacher Record' : 'Register New Teacher'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form id="teacher-quick-form" onSubmit={handleSubmitForm}>
            <Row className="g-3">
              {/* Avatar Upload */}
              <Col xs={12} className="text-center mb-2">
                <div className="d-inline-block position-relative">
                  <img
                    src={
                      imagePreview ||
                      (formData.gender === '2' ? femaleUser : maleUser)
                    }
                    alt="Teacher Preview"
                    className="rounded-circle border border-3 border-primary shadow-sm"
                    style={{ width: '85px', height: '85px', objectFit: 'cover' }}
                  />
                  <label
                    htmlFor="teacher-avatar-input"
                    className="btn btn-sm btn-primary rounded-circle position-absolute bottom-0 end-0 d-inline-flex align-items-center justify-content-center p-0"
                    style={{
                      width: '28px',
                      height: '28px',
                      cursor: 'pointer',
                      transform: 'translate(10%, 10%)',
                    }}
                    title="Upload Profile Picture"
                  >
                    <i className="ti ti-camera"></i>
                    <input
                      id="teacher-avatar-input"
                      type="file"
                      accept="image/*"
                      className="d-none"
                      onChange={handleImageChange}
                    />
                  </label>
                </div>
                <p className="text-muted small mt-1 mb-0">
                  Click the camera icon to upload photo
                </p>
              </Col>

              <Col md={6}>
                <Form.Group controlId="teacherFirstName">
                  <Form.Label className="fw-semibold">
                    First Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="First Name"
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="teacherLastName">
                  <Form.Label className="fw-semibold">
                    Last Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Last Name"
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="teacherEmailAddress">
                  <Form.Label className="fw-semibold">Email Address</Form.Label>
                  <Form.Control
                    type="email"
                    placeholder="teacher@school.com"
                    value={formData.email_address}
                    onChange={(e) => setFormData({ ...formData, email_address: e.target.value })}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="teacherPrimaryPhone">
                  <Form.Label className="fw-semibold">Primary Contact Phone</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. 9876543210"
                    value={formData.primary_contact_number}
                    onChange={(e) =>
                      setFormData({ ...formData, primary_contact_number: e.target.value })
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="teacherCodeId">
                  <Form.Label className="fw-semibold">Teacher ID</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Auto-generated if blank"
                    value={formData.teacher_id}
                    onChange={(e) => setFormData({ ...formData, teacher_id: e.target.value })}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="teacherAssignedClass">
                  <Form.Label className="fw-semibold">Assigned Class</Form.Label>
                  <AppSelect
                    inputId="teacherAssignedClass"
                    options={classOptions}
                    value={
                      classOptions.find((opt) => opt.value === String(formData.class_id)) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, class_id: opt ? opt.value : '' })
                    }
                    placeholder="Select Class"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="teacherAssignedSection">
                  <Form.Label className="fw-semibold">Assigned Section</Form.Label>
                  <AppSelect
                    inputId="teacherAssignedSection"
                    options={sectionOptions}
                    value={
                      sectionOptions.find((opt) => opt.value === String(formData.section_id)) ||
                      null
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
                <Form.Group controlId="teacherPrimarySubject">
                  <Form.Label className="fw-semibold">Primary Subject</Form.Label>
                  <AppSelect
                    inputId="teacherPrimarySubject"
                    options={subjectOptions}
                    value={
                      subjectOptions.find((opt) => opt.value === String(formData.subject_id)) ||
                      null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, subject_id: opt ? opt.value : '' })
                    }
                    placeholder="Select Subject"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="teacherQualification">
                  <Form.Label className="fw-semibold">Qualification</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. B.Ed, M.Sc"
                    value={formData.qualification}
                    onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Form.Group controlId="teacherGender">
                  <Form.Label className="fw-semibold">Gender</Form.Label>
                  <AppSelect
                    inputId="teacherGender"
                    options={modalGenderOptions}
                    value={
                      modalGenderOptions.find(
                        (opt) => String(opt.value) === String(formData.gender)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, gender: opt ? opt.value : '1' })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Form.Group controlId="teacherStatus">
                  <Form.Label className="fw-semibold">Status</Form.Label>
                  <AppSelect
                    inputId="teacherStatus"
                    options={modalStatusOptions}
                    value={
                      modalStatusOptions.find(
                        (opt) => Number(opt.value) === Number(formData.status)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, status: opt ? Number(opt.value) : 1 })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Form>
        </Modal.Body>
        <Modal.Footer className="d-flex justify-content-between">
          {editingTeacherId && (
            <Button
              as={Link}
              to={`/admin/teachers/edit/${encodeParam(editingTeacherId)}`}
              variant="outline-info"
              onClick={() => setShowModal(false)}
            >
              <i className="ti ti-edit me-1"></i>Open Full Edit Form
            </Button>
          )}
          <Stack direction="horizontal" gap={2} className="ms-auto">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="teacher-quick-form" variant="primary">
              {editingTeacherId ? 'Update' : 'Create'}
            </Button>
          </Stack>
        </Modal.Footer>
      </Modal>

      {/* Quick Details Modal */}
      <Modal
        show={showDetailsModal && Boolean(selectedTeacher)}
        onHide={() => setShowDetailsModal(false)}
        centered
        scrollable
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Teacher Profile Details
          </Modal.Title>
        </Modal.Header>
        {selectedTeacher && (
          <>
            <Modal.Body>
              <div className="d-flex align-items-center mb-4 p-3 bg-light border rounded">
                <Avatar
                  src={selectedTeacher.picture}
                  name={`${selectedTeacher.first_name} ${selectedTeacher.last_name || ''}`}
                  size={60}
                  rounded={true}
                  className="me-3"
                />
                <div>
                  <h5 className="mb-1 fw-bold text-dark">
                    {selectedTeacher.first_name} {selectedTeacher.last_name}
                  </h5>
                  <Badge
                    bg="primary-subtle"
                    text="primary"
                    className="border border-primary-subtle me-2"
                  >
                    {selectedTeacher.subject_name || 'Subject Teacher'}
                  </Badge>
                  <Badge
                    bg={selectedTeacher.status === 1 ? 'success-subtle' : 'danger-subtle'}
                    text={selectedTeacher.status === 1 ? 'success' : 'danger'}
                    className="border"
                  >
                    {selectedTeacher.status === 1 ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </div>

              <Row className="g-3">
                <Col xs={6}>
                  <small className="text-muted d-block">Teacher ID</small>
                  <p className="fw-semibold mb-0">
                    {selectedTeacher.teacher_id ||
                      (selectedTeacher.id ? `T-${selectedTeacher.id}` : 'N/A')}
                  </p>
                </Col>
                <Col xs={6}>
                  <small className="text-muted d-block">Assigned Classes</small>
                  <p className="fw-semibold mb-0">
                    {selectedTeacher.assigned_classes
                      ? selectedTeacher.assigned_classes
                      : selectedTeacher.class_name
                      ? `${selectedTeacher.class_name} (${selectedTeacher.section_name || 'All'})`
                      : 'Not Assigned'}
                  </p>
                </Col>
                <Col xs={6}>
                  <small className="text-muted d-block">Email Address</small>
                  <p className="fw-semibold mb-0 text-truncate">
                    {selectedTeacher.email_address || 'N/A'}
                  </p>
                </Col>
                <Col xs={6}>
                  <small className="text-muted d-block">Phone Number</small>
                  <p className="fw-semibold mb-0">
                    {selectedTeacher.primary_contact_number || 'N/A'}
                  </p>
                </Col>
                <Col xs={6}>
                  <small className="text-muted d-block">Qualification</small>
                  <p className="fw-semibold mb-0">{selectedTeacher.qualification || 'N/A'}</p>
                </Col>
                <Col xs={6}>
                  <small className="text-muted d-block">Gender</small>
                  <p className="fw-semibold mb-0">{selectedTeacher.gender_name || 'N/A'}</p>
                </Col>
              </Row>
            </Modal.Body>
            <Modal.Footer>
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => setShowDetailsModal(false)}
              >
                Close
              </Button>
              <Button
                as={Link}
                to={`/admin/teachers/${encodeParam(selectedTeacher.id)}`}
                variant="outline-primary"
                onClick={() => setShowDetailsModal(false)}
              >
                <i className="ti ti-eye me-1"></i>View Full Profile
              </Button>
              <Button
                as={Link}
                to={`/admin/teachers/edit/${encodeParam(selectedTeacher.id)}`}
                variant="primary"
                onClick={() => setShowDetailsModal(false)}
              >
                <i className="ti ti-edit me-1"></i>Edit Full Details
              </Button>
            </Modal.Footer>
          </>
        )}
      </Modal>

      {/* Import Teachers Modal */}
      <Modal
        show={showImportModal}
        onHide={() => setShowImportModal(false)}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Import Teachers
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-4">
          <Form id="import-teachers-form" onSubmit={handleUploadCsv}>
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

            <Form.Group className="mb-2">
              <Form.Label className="fw-semibold">
                Upload Excel / CSV File <span className="text-danger">*</span>
              </Form.Label>
              <label
                htmlFor="import-teachers-file-input"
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
                    <span className="fw-semibold text-dark d-block">
                      Click to choose a file
                    </span>
                    <span className="text-muted small">
                      Supports .xlsx, .xls, or .csv files
                    </span>
                  </div>
                )}
                <input
                  id="import-teachers-file-input"
                  type="file"
                  className="d-none"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                />
              </label>
            </Form.Group>

            {importResult && (
              <div className="border rounded-2 p-3 bg-light mt-3">
                <div className="d-flex justify-content-around text-center">
                  <div>
                    <span className="text-muted small d-block">Total</span>
                    <strong className="fs-6">{importResult.total_teachers ?? 0}</strong>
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
          </Form>
        </Modal.Body>
        <Modal.Footer className="gap-2">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setShowImportModal(false)}
          >
            Close
          </Button>
          <Button
            type="submit"
            form="import-teachers-form"
            variant="primary"
            disabled={importing || !importFile}
          >
            {importing && <Spinner animation="border" size="sm" className="me-2" />}
            {importing ? 'Uploading...' : 'Upload & Import'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default TeacherList;
