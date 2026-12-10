import { getServerBaseUrl, resolveImageUrl, maleUserDefault, femaleUserDefault } from '../../../utils/url.util';
import { confirmAction } from '../../../utils/confirmModal';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import {
  fetchParentsApi,
  fetchParentByIdApi,
  createParentApi,
  updateParentApi,
  deleteParentApi,
  checkParentEmailApi,
  checkParentPhoneApi,
  checkParentDuplicateApi,
} from '../../../api/adminParent.api';
import { fetchClassesApi, fetchSectionsApi } from '../../../api/adminAcademic.api';
import { toast } from 'react-toastify';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';
import { encodeParam } from '../../../utils/idHelper';

const SERVER_BASE_URL = getServerBaseUrl();

const ParentList = () => {
  const [parents, setParents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, limit: 12, totalPages: 1, total: 0 });
  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [sections, setSections] = useState([]);
  const [sectionsLoading, setSectionsLoading] = useState(false);

  // Search Filter State
  const [filters, setFilters] = useState({
    email: '',
    name: '',
    classId: '',
    sectionId: '',
    status: '',
  });

  // Modal States
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingParentId, setEditingParentId] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedParentDetails, setSelectedParentDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Form State
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    occupation: '',
    relation: 'Father',
    parent_type: 1,
    picture: '',
    status: '1',
  });

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 4 * 1024 * 1024) {
        toast.error('Upload image size must be less than 4MB');
        return;
      }
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
        setFormData((prev) => ({ ...prev, picture: reader.result }));
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = () => {
    setImageFile(null);
    setImagePreview('');
    setFormData((prev) => ({ ...prev, picture: '' }));
  };

  // Load Classes on mount
  useEffect(() => {
    const loadAcademicOptions = async () => {
      try {
        setClassesLoading(true);
        const res = await fetchClassesApi();
        if (res.success) {
          setClasses(res.data || []);
        }
      } catch (err) {
        console.error('Failed to load classes:', err);
      } finally {
        setClassesLoading(false);
      }
    };
    loadAcademicOptions();
  }, []);

  // Fetch sections when class filter changes
  const handleClassChange = async (classId) => {
    setFilters((prev) => ({ ...prev, classId, sectionId: '' }));
    if (!classId) {
      setSections([]);
      return;
    }
    try {
      setSectionsLoading(true);
      const res = await fetchSectionsApi(classId);
      if (res.success) {
        setSections(res.data || []);
      }
    } catch (err) {
      console.error('Failed to load sections:', err);
    } finally {
      setSectionsLoading(false);
    }
  };

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: c.class_name,
      })),
    [classes]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((opt) => opt.value === String(filters.classId)) || null,
    [classOptions, filters.classId]
  );

  const sectionOptions = useMemo(
    () =>
      sections.map((s) => ({
        value: String(s.id),
        label: s.section_name,
      })),
    [sections]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((opt) => opt.value === String(filters.sectionId)) || null,
    [sectionOptions, filters.sectionId]
  );

  const statusOptions = useMemo(
    () => [
      { value: '1', label: 'Active' },
      { value: '2', label: 'Inactive' },
    ],
    []
  );

  // Fetch Parent List (Server-Level Pagination)
  const fetchParents = async (pageNumber = 1, overrideFilters = null) => {
    try {
      setLoading(true);
      const activeFilters = overrideFilters || filters;
      const params = {
        page: pageNumber,
        limit: pagination.limit || 12,
      };
      if (activeFilters.email?.trim()) params.email = activeFilters.email.trim();
      if (activeFilters.name?.trim()) params.name = activeFilters.name.trim();
      if (activeFilters.classId) params.classId = activeFilters.classId;
      if (activeFilters.sectionId) params.sectionId = activeFilters.sectionId;
      if (activeFilters.status) params.status = activeFilters.status;

      const res = await fetchParentsApi(params);
      if (res?.success && res.data) {
        setParents(res.data.parents || []);
        setPagination(res.data.pagination || { page: pageNumber, limit: 12, totalPages: 1, total: 0 });
      }
    } catch (err) {
      console.error('Failed to load parents:', err);
      toast.error(err.message || 'Failed to load parents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParents(1);
  }, []);

  const handleSearchSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    fetchParents(1);
  };

  const handleResetFilters = () => {
    const defaultFilters = { email: '', name: '', classId: '', sectionId: '', status: '' };
    setFilters(defaultFilters);
    setSections([]);
    fetchParents(1, defaultFilters);
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages && newPage !== pagination.page) {
      fetchParents(newPage);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Live Phone & Email Checks
  const handlePhoneBlur = async (phone) => {
    const trimmed = String(phone || '').trim();
    if (!trimmed) return;
    try {
      const res = await checkParentPhoneApi(trimmed, editingParentId || null);
      if (res?.data?.exists) {
        setFormErrors((prev) => ({ ...prev, phone: 'Mobile number already registered.' }));
      } else {
        setFormErrors((prev) => {
          const next = { ...prev };
          delete next.phone;
          return next;
        });
      }
    } catch {
      // Ignore network errors on blur
    }
  };

  const handleEmailBlur = async (email) => {
    const trimmed = String(email || '').trim();
    if (!trimmed || !trimmed.includes('@')) return;
    try {
      const res = await checkParentEmailApi(trimmed, editingParentId || null);
      if (res?.data?.exists) {
        setFormErrors((prev) => ({ ...prev, email: 'Email address already registered.' }));
      } else {
        setFormErrors((prev) => {
          const next = { ...prev };
          delete next.email;
          return next;
        });
      }
    } catch {
      // Ignore network errors on blur
    }
  };

  // Save (Create / Update) Parent
  const handleSaveParent = async (e) => {
    e.preventDefault();
    if (!formData.first_name.trim()) {
      return toast.warning('Please enter First Name.');
    }

    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(formData.email).trim())) {
      setFormErrors((prev) => ({ ...prev, email: 'Please enter a valid email address.' }));
      return toast.warning('Please enter a valid email address.');
    }

    try {
      // Pre-submission duplicate check
      try {
        const dupRes = await checkParentDuplicateApi(
          {
            email: String(formData.email || '').trim(),
            phone: String(formData.phone || '').trim(),
          },
          editingParentId || null
        );

        if (dupRes?.data?.isEmailDuplicate || dupRes?.data?.isPhoneDuplicate) {
          const errors = {};
          if (dupRes.data.isEmailDuplicate) {
            errors.email = 'Email address already registered.';
          }
          if (dupRes.data.isPhoneDuplicate) {
            errors.phone = 'Mobile number already registered.';
          }
          setFormErrors((prev) => ({ ...prev, ...errors }));
          toast.error(dupRes.data.message || 'Duplicate email or mobile number detected.');
          return;
        }
      } catch (checkErr) {
        console.warn('Pre-submit parent duplicate check warning:', checkErr);
      }

      if (editingParentId) {
        await updateParentApi(editingParentId, formData);
        toast.success('Parent profile updated successfully!');
      } else {
        await createParentApi(formData);
        toast.success('Parent registered successfully!');
      }
      setShowAddModal(false);
      resetForm();
      fetchParents(pagination.page);
    } catch (err) {
      const serverMsg = err.message || 'Operation failed.';
      const msgLower = serverMsg.toLowerCase();
      if (msgLower.includes('email')) {
        setFormErrors((prev) => ({ ...prev, email: serverMsg }));
      } else if (msgLower.includes('mobile') || msgLower.includes('phone')) {
        setFormErrors((prev) => ({ ...prev, phone: serverMsg }));
      }
      toast.error(serverMsg);
    }
  };

  // Open Edit Modal
  const handleEditParent = (parent) => {
    setEditingParentId(parent.id);
    setFormErrors({});
    setFormData({
      first_name: parent.first_name || '',
      last_name: parent.last_name || '',
      email: parent.email || '',
      phone: parent.phone || '',
      occupation: parent.occupation || '',
      relation: parent.relation || 'Father',
      parent_type: parent.parent_type || 1,
      picture: parent.picture || '',
      status: String(Number(parent.status) === 2 ? 2 : 1),
    });
    setImageFile(null);
    setImagePreview(getParentAvatar(parent));
    setShowAddModal(true);
  };

  // Delete Parent
  const handleDeleteParent = async (id) => {
    if (!(await confirmAction({ title: 'Delete Parent Record', message: 'Are you sure you want to delete this parent record?', confirmText: 'Yes, Delete', variant: 'danger' }))) return;
    try {
      await deleteParentApi(id);
      toast.success('Parent record deleted.');
      fetchParents(1);
    } catch (err) {
      toast.error(err.message);
    }
  };

  // View Parent & Children Details
  const handleViewDetails = async (parentId) => {
    setShowDetailsModal(true);
    setDetailsLoading(true);
    try {
      const res = await fetchParentByIdApi(parentId);
      if (res.success && res.data) {
        setSelectedParentDetails(res.data.parent);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to fetch details.');
    } finally {
      setDetailsLoading(false);
    }
  };

  const resetForm = () => {
    setEditingParentId(null);
    setFormErrors({});
    setImageFile(null);
    setImagePreview('');
    setFormData({
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      occupation: '',
      relation: 'Father',
      parent_type: 1,
      picture: '',
      status: '1',
    });
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return 'N/A';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  // Construct image URL with Base URL formatting
  const getDefaultFallbackAvatar = (p) => {
    return p?.parent_type === 2 || p?.relation === 'Mother'
      ? femaleUserDefault
      : maleUserDefault;
  };

  const getParentAvatar = (p) => {
    const fallback = getDefaultFallbackAvatar(p);
    return resolveImageUrl(p?.picture, fallback);
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Parents</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span">Peoples</Breadcrumb.Item>
            <Breadcrumb.Item active>Parents</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Filter */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleSearchSubmit}>
            <Row className="g-3 align-items-end">
              <Col md={2}>
                <Form.Group controlId="filter_parent_email">
                  <Form.Label className="fw-semibold">Email</Form.Label>
                  <Form.Control
                    type="email"
                    name="email"
                    placeholder="Parent Email"
                    value={filters.email}
                    onChange={(e) => setFilters({ ...filters, email: e.target.value })}
                  />
                </Form.Group>
              </Col>
              <Col md={2}>
                <Form.Group controlId="filter_parent_name">
                  <Form.Label className="fw-semibold">Name</Form.Label>
                  <Form.Control
                    type="text"
                    name="name"
                    placeholder="Parent name"
                    value={filters.name}
                    onChange={(e) => setFilters({ ...filters, name: e.target.value })}
                  />
                </Form.Group>
              </Col>
              <Col md={2}>
                <Form.Group controlId="filter_student_class">
                  <Form.Label className="fw-semibold">Student Class</Form.Label>
                  <AppSelect
                    id="filter_student_class"
                    options={classOptions}
                    value={selectedClassOption}
                    isLoading={classesLoading}
                    isClearable
                    placeholder="Select class..."
                    noOptionsMessage="No classes found"
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                  />
                </Form.Group>
              </Col>
              <Col md={2}>
                <Form.Group controlId="filter_student_section">
                  <Form.Label className="fw-semibold">Student Section</Form.Label>
                  <AppSelect
                    id="filter_student_section"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    isLoading={sectionsLoading}
                    isDisabled={!filters.classId}
                    isClearable
                    placeholder="Select section..."
                    noOptionsMessage="No sections found"
                    onChange={(opt) =>
                      setFilters((prev) => ({ ...prev, sectionId: opt ? opt.value : '' }))
                    }
                  />
                </Form.Group>
              </Col>
              <Col md={2}>
                <Form.Group controlId="filter_parent_status">
                  <Form.Label className="fw-semibold">Status</Form.Label>
                  <AppSelect
                    id="filter_parent_status"
                    name="status"
                    options={statusOptions}
                    value={
                      statusOptions.find((opt) => String(opt.value) === String(filters.status)) ||
                      null
                    }
                    placeholder="All Status"
                    isSearchable={false}
                    isClearable
                    onChange={(opt) =>
                      setFilters((prev) => ({ ...prev, status: opt ? opt.value : '' }))
                    }
                  />
                </Form.Group>
              </Col>
              <Col md={2} className="d-flex gap-2">
                <Button type="submit" variant="outline-primary" className="flex-fill">
                  Search
                </Button>
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={handleResetFilters}
                  title="Reset all filters"
                >
                  <i className="ti ti-rotate-clockwise"></i>
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>
      {/* /Filter */}

      {/* Parent Cards Grid */}
      <Row className="g-3" id="parentCardDiv">
        {loading ? (
          <Col xs={12} className="text-center py-5">
            <Spinner animation="border" variant="primary" />
            <p className="mt-2 text-muted mb-0">Loading parents...</p>
          </Col>
        ) : parents.length === 0 ? (
          <Col xs={12} className="py-5">
            <NoData
              title="No Parents Found"
              message="No parent records found matching your filters."
            />
          </Col>
        ) : (
          parents.map((p, idx) => (
            <Col
              key={`parent-card-${p.id || idx}-${idx}`}
              xxl={3}
              xl={4}
              md={6}
              className="d-flex"
            >
              <input type="hidden" name="parent" className="parentId" value={p.id} />
              <Card className="flex-fill shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between gap-2">
                  <div className="overflow-hidden">
                    <div
                      className="text-uppercase fw-semibold text-muted lh-1 mb-1"
                      style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                    >
                      RELATION
                    </div>
                    <a
                      href="#"
                      className="text-dark fw-semibold text-decoration-none text-truncate d-block"
                      onClick={(e) => {
                        e.preventDefault();
                        handleViewDetails(p.id);
                      }}
                    >
                      {p.relation ||
                        (p.parent_type === 2 ? 'Mother' : p.parent_type === 1 ? 'Father' : 'Guardian')}
                    </a>
                  </div>
                  <div className="d-flex align-items-center gap-2 flex-shrink-0">
                    <Badge
                      pill
                      bg={Number(p.status) === 1 ? 'success-subtle' : 'danger-subtle'}
                      text={Number(p.status) === 1 ? 'success' : 'danger'}
                      className={`border ${
                        Number(p.status) === 1
                          ? 'border-success-subtle'
                          : 'border-danger-subtle'
                      } d-inline-flex align-items-center px-2 py-1`}
                    >
                      <i
                        className="ti ti-circle-filled me-1"
                        style={{ fontSize: '0.45rem' }}
                      ></i>
                      {Number(p.status) === 1 ? 'Active' : 'Inactive'}
                    </Badge>
                    <TableActionMenu
                      inline={false}
                      items={[
                        {
                          label: 'Edit',
                          icon: 'ti ti-edit-circle',
                          onClick: () => handleEditParent(p),
                        },
                        {
                          label: 'Delete',
                          icon: 'ti ti-trash-x',
                          variant: 'danger',
                          onClick: () => handleDeleteParent(p.id),
                        },
                      ]}
                    />
                  </div>
                </Card.Header>
                <Card.Body className="py-3">
                  <div className="d-flex align-items-center mb-3 pb-1">
                    <a
                      href="#"
                      className="text-decoration-none flex-shrink-0 me-3"
                      onClick={(e) => {
                        e.preventDefault();
                        handleViewDetails(p.id);
                      }}
                    >
                      <Avatar
                        src={p.picture}
                        name={p.full_name || `${p.first_name || ''} ${p.last_name || ''}`.trim()}
                        size={50}
                        rounded={true}
                        alt="parent picture"
                      />
                    </a>
                    <div className="overflow-hidden">
                      <h5 className="mb-1 fs-6 fw-bold text-truncate">
                        <a
                          href="#"
                          className="text-dark text-decoration-none"
                          onClick={(e) => {
                            e.preventDefault();
                            handleViewDetails(p.id);
                          }}
                        >
                          {p.full_name || 'N/A'}
                        </a>
                      </h5>
                      <p className="mb-0 text-muted small text-truncate d-flex align-items-center">
                        <i className="ti ti-calendar me-1 flex-shrink-0" style={{ fontSize: '0.85rem' }}></i>
                        <span className="text-truncate">Added on {formatDate(p.created_at)}</span>
                      </p>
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
                        title={p.email || 'N/A'}
                      >
                        {p.email || 'N/A'}
                      </span>
                    </div>
                    <div className="d-flex align-items-center gap-1">
                      <span
                        className="text-muted text-uppercase fw-semibold flex-shrink-0"
                        style={{ fontSize: '0.68rem', letterSpacing: '0.04em' }}
                      >
                        PHONE:
                      </span>
                      <span className="text-dark fw-semibold">{p.phone || 'N/A'}</span>
                    </div>
                  </div>
                </Card.Body>
                <Card.Footer className="bg-white d-flex align-items-center justify-content-between gap-2">
                  {p.branch_name ? (
                    <span
                      className="text-muted small text-truncate d-inline-flex align-items-center flex-grow-1"
                      style={{ minWidth: 0 }}
                      title={`Campus: ${p.branch_name}`}
                    >
                      <i className="ti ti-building me-1 text-primary flex-shrink-0"></i>
                      <span className="text-truncate">{p.branch_name}</span>
                    </span>
                  ) : (
                    <span></span>
                  )}
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="p-0 text-decoration-none fw-semibold flex-shrink-0 d-inline-flex align-items-center gap-1"
                    onClick={() => handleViewDetails(p.id)}
                  >
                    View Profile
                    <i className="ti ti-arrow-right" style={{ fontSize: '0.9rem' }}></i>
                  </Button>
                </Card.Footer>
              </Card>
            </Col>
          ))
        )}
      </Row>

      {/* Pagination Footer */}
      {!loading && parents.length > 0 && (
        <TablePaginationFooter
          asCardFooter={false}
          className="my-4 px-2"
          page={pagination.page}
          limit={pagination.limit}
          total={pagination.total}
          totalPages={pagination.totalPages}
          onPageChange={handlePageChange}
          itemLabel="parents"
          loading={loading}
        />
      )}

      {/* Add / Edit Parent Modal */}
      <Modal
        show={showAddModal}
        onHide={() => {
          setShowAddModal(false);
          resetForm();
        }}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5">{editingParentId ? 'Edit Parent' : 'Add Parent'}</Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSaveParent} method="post" encType="multipart/form-data">
          <Modal.Body>
            <div className="d-flex align-items-center flex-wrap gap-3 mb-3">
              <div
                id="profile_picture"
                className="d-flex align-items-center justify-content-center border border-2 rounded-2 flex-shrink-0 text-dark bg-light overflow-hidden"
                style={{ width: '100px', height: '100px', borderStyle: 'dashed' }}
              >
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Profile"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <i id="picture-icon" className="ti ti-photo-plus fs-4 text-muted"></i>
                )}
              </div>
              <div>
                <div className="d-flex align-items-center gap-2 mb-2">
                  <Form.Label
                    className="btn btn-primary mb-0 d-inline-flex align-items-center"
                    style={{ cursor: 'pointer' }}
                  >
                    Upload
                    <input
                      type="file"
                      className="d-none"
                      name="parent_image"
                      accept="image/*"
                      onChange={handleImageChange}
                    />
                  </Form.Label>
                  <Button type="button" variant="outline-secondary" onClick={removeImage}>
                    Remove
                  </Button>
                </div>
                <p className="mb-0 text-muted small">
                  Upload image size 4MB, Format JPG, PNG, SVG
                </p>
              </div>
            </div>

            {editingParentId && (
              <input type="hidden" name="parent_id" id="parent_id" value={editingParentId} />
            )}

            <Form.Group className="mb-3" controlId="first_name">
              <Form.Label className="fw-semibold">First Name</Form.Label>
              <Form.Control
                type="text"
                placeholder="Enter Name"
                name="first_name"
                value={formData.first_name}
                onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="last_name">
              <Form.Label className="fw-semibold">Last Name</Form.Label>
              <Form.Control
                type="text"
                placeholder="Enter Name"
                name="last_name"
                value={formData.last_name}
                onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="phone">
              <Form.Label className="fw-semibold">Phone Number</Form.Label>
              <Form.Control
                type="text"
                placeholder="Enter Phone Number"
                name="phone"
                value={formData.phone}
                isInvalid={Boolean(formErrors.phone)}
                onChange={(e) => {
                  setFormData({ ...formData, phone: e.target.value });
                  if (formErrors.phone) {
                    setFormErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.phone;
                      return copy;
                    });
                  }
                }}
                onBlur={(e) => handlePhoneBlur(e.target.value)}
              />
              <Form.Control.Feedback type="invalid">{formErrors.phone}</Form.Control.Feedback>
              <Form.Text className="text-muted d-block mt-1">
                <i className="ti ti-info-circle me-1 text-primary"></i>
                Default login password will be their phone number.
              </Form.Text>
            </Form.Group>

            <Form.Group className="mb-3" controlId="email">
              <Form.Label className="fw-semibold">Email Address</Form.Label>
              <Form.Control
                type="email"
                placeholder="Enter Email Address"
                name="email"
                value={formData.email}
                isInvalid={Boolean(formErrors.email)}
                onChange={(e) => {
                  setFormData({ ...formData, email: e.target.value });
                  if (formErrors.email) {
                    setFormErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.email;
                      return copy;
                    });
                  }
                }}
                onBlur={(e) => handleEmailBlur(e.target.value)}
              />
              <Form.Control.Feedback type="invalid">{formErrors.email}</Form.Control.Feedback>
            </Form.Group>

            <Form.Group className="mb-0" controlId="parent_modal_status">
              <Form.Label className="fw-semibold">Status</Form.Label>
              <AppSelect
                id="parent_modal_status"
                name="status"
                options={statusOptions}
                value={
                  statusOptions.find((opt) => String(opt.value) === String(formData.status)) || null
                }
                isSearchable={false}
                isClearable={false}
                onChange={(opt) =>
                  setFormData({ ...formData, status: opt ? opt.value : '1' })
                }
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => {
                setShowAddModal(false);
                resetForm();
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Update
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* View Parent Details Modal */}
      <Modal
        show={showDetailsModal}
        onHide={() => setShowDetailsModal(false)}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5">View Details</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {detailsLoading ? (
            <div className="text-center py-4">
              <Spinner animation="border" variant="primary" />
              <p className="mt-2 text-muted mb-0">Loading parent details...</p>
            </div>
          ) : selectedParentDetails ? (
            <>
              <div className="mb-4">
                <Row className="align-items-center g-3">
                  <Col lg={6}>
                    <div className="d-flex align-items-center">
                      <Avatar
                        src={selectedParentDetails.picture}
                        name={selectedParentDetails.full_name}
                        size={64}
                        className="me-3"
                        alt="parent picture"
                      />
                      <div>
                        <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                          <h5 className="mb-0 text-dark fw-bold" id="parent_name">
                            {selectedParentDetails.full_name}
                          </h5>
                          <Badge
                            bg={
                              Number(selectedParentDetails.status) === 1
                                ? 'success-subtle'
                                : 'danger-subtle'
                            }
                            text={
                              Number(selectedParentDetails.status) === 1 ? 'success' : 'danger'
                            }
                            className="d-inline-flex align-items-center"
                          >
                            <i
                              className="ti ti-circle-filled me-1"
                              style={{ fontSize: '6px' }}
                            ></i>
                            {Number(selectedParentDetails.status) === 1 ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>
                        <p className="mb-0 text-muted small">
                          Added on{' '}
                          <span id="parent_created_on">
                            {formatDate(selectedParentDetails.created_at)}
                          </span>
                        </p>
                      </div>
                    </div>
                  </Col>
                  <Col lg={6}>
                    <ul className="d-flex align-items-center flex-wrap gap-4 list-unstyled mb-0">
                      <li>
                        <p className="mb-1 text-muted small">Email</p>
                        <h6 className="fw-normal text-dark mb-0" id="parent_email">
                          {selectedParentDetails.email || 'N/A'}
                        </h6>
                      </li>
                      <li>
                        <p className="mb-1 text-muted small">Phone</p>
                        <h6 className="fw-normal text-dark mb-0" id="parent_phone">
                          {selectedParentDetails.phone || 'N/A'}
                        </h6>
                      </li>
                    </ul>
                  </Col>
                </Row>
              </div>

              <h5 className="mb-3 fw-bold">Children Details</h5>
              <div id="studentDiv">
                {selectedParentDetails.children && selectedParentDetails.children.length > 0 ? (
                  Array.from(
                    new Map(
                      selectedParentDetails.children.map((c) => [
                        c.admission_number
                          ? String(c.admission_number).trim().toLowerCase()
                          : c.student_id || c.id,
                        c,
                      ])
                    ).values()
                  ).map((child, idx) => (
                    <div
                      key={`admin-child-${child.student_id || child.id || idx}-${idx}`}
                      className="border rounded p-3 mb-3"
                    >
                      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 pb-2 mb-3 border-bottom">
                        <Link
                          to={`/admin/students/${encodeParam(child.student_id)}`}
                          className="link-primary fw-semibold text-decoration-none"
                          onClick={() => setShowDetailsModal(false)}
                        >
                          {child.admission_number || 'N/A'}
                        </Link>
                        <Badge
                          bg={
                            Number(child.student_status ?? child.status) === 1
                              ? 'success-subtle'
                              : 'danger-subtle'
                          }
                          text={
                            Number(child.student_status ?? child.status) === 1
                              ? 'success'
                              : 'danger'
                          }
                          className="d-inline-flex align-items-center"
                        >
                          <i
                            className="ti ti-circle-filled me-1"
                            style={{ fontSize: '6px' }}
                          ></i>
                          {Number(child.student_status ?? child.status) === 1
                            ? 'Active'
                            : 'Inactive'}
                        </Badge>
                      </div>
                      <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
                        <div className="d-flex align-items-center">
                          <Link
                            to={`/admin/students/${encodeParam(child.student_id)}`}
                            className="text-decoration-none flex-shrink-0"
                            onClick={() => setShowDetailsModal(false)}
                          >
                            <Avatar
                              src={child.picture}
                              name={child.full_name}
                              size={40}
                              alt={child.full_name || 'student'}
                            />
                          </Link>
                          <div className="ms-2">
                            <p className="mb-0 fw-semibold">
                              <Link
                                to={`/admin/students/${encodeParam(child.student_id)}`}
                                className="text-dark text-decoration-none"
                                onClick={() => setShowDetailsModal(false)}
                              >
                                {child.full_name}
                              </Link>
                            </p>
                            <span className="text-muted small">
                              {child.class_name || 'N/A'}
                              {child.section_name ? `, ${child.section_name}` : ''}
                            </span>
                          </div>
                        </div>
                        <ul className="d-flex align-items-center flex-wrap gap-4 list-unstyled mb-0">
                          <li>
                            <p className="mb-1 text-muted small">Roll No</p>
                            <h6 className="fw-normal mb-0">{child.roll_number || 'N/A'}</h6>
                          </li>
                          <li>
                            <p className="mb-1 text-muted small">Gender</p>
                            <h6 className="fw-normal mb-0">{child.gender || 'N/A'}</h6>
                          </li>
                          <li>
                            <p className="mb-1 text-muted small">Date of Joined</p>
                            <h6 className="fw-normal mb-0">
                              {formatDate(child.admission_date || child.created_at)}
                            </h6>
                          </li>
                        </ul>
                        <div>
                          <Button
                            as={Link}
                            to={`/admin/students/${encodeParam(child.student_id)}`}
                            variant="primary"
                            size="sm"
                            onClick={() => setShowDetailsModal(false)}
                          >
                            View Details
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <Alert variant="info" className="small mb-0">
                    No student wards currently linked to this parent profile.
                  </Alert>
                )}
              </div>
            </>
          ) : (
            <NoData title="No Details Found" message="No details found for this parent." />
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setShowDetailsModal(false)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ParentList;
