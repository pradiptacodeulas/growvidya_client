import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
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
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import { fetchStaffByIdApi, updateStaffApi } from '../../../api/adminStaff.api';
import { getServerBaseUrl, resolveImageUrl } from '../../../utils/url.util';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

const SERVER_BASE_URL = getServerBaseUrl();

const UserDetails = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Tabs: 'details', 'bank', 'transport_hostel', 'documents'
  const [activeTab, setActiveTab] = useState('details');

  // Sidebar widget sub-tab: 'hostel' or 'transport'
  const [sidebarTab, setSidebarTab] = useState('hostel');

  // Login Details & Change Password Modal State
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const openLoginModal = () => {
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setShowLoginModal(true);
  };

  const closeLoginModal = () => {
    if (updatingPassword) return;
    setShowLoginModal(false);
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (!newPassword.trim()) {
      toast.error('Please enter a new password');
      return;
    }
    if (newPassword.trim().length < 4) {
      toast.error('Password must be at least 4 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Password and Confirm Password do not match');
      return;
    }
    try {
      setUpdatingPassword(true);
      await updateStaffApi(user.id, { password: newPassword.trim() });
      toast.success('Password updated successfully');
      setShowLoginModal(false);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      console.error('Failed to update password:', err);
      toast.error(err?.response?.data?.message || 'Failed to update password');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const loadUserDetails = async () => {
    try {
      setLoading(true);
      const res = await fetchStaffByIdApi(id);
      const data = res?.data?.staff || res?.data || null;
            
      if (!data) {
        toast.error('User record not found.');
        navigate('/admin/users');
        return;
      }
      setUser(data);
    } catch (err) {
      console.error('Failed to load user details:', err);
      toast.error('Failed to load user details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      loadUserDetails();
    }
  }, [id]);

  const formatDate = (dateStr) => {
    if (!dateStr || dateStr === '0000-00-00 00:00:00' || dateStr === '0000-00-00') return 'N/A';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr).split(' ')[0] || 'N/A';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return String(dateStr).split(' ')[0] || 'N/A';
    }
  };

  const getDocumentFileUrl = (doc) => {
    const raw = doc?.file_url || doc?.attachments || doc?.file_name || '';
    if (!raw || raw === '#' || String(raw).trim() === '') return '#';
    return resolveImageUrl(raw, '#');
  };

  const handleDownloadFile = async (fileUrl, fileName) => {
    if (!fileUrl || fileUrl === '#') {
      toast.warning('Document file path is not available.');
      return;
    }
    try {
      const res = await fetch(fileUrl);
      if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'user_document.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      window.open(fileUrl, '_blank', 'noopener,noreferrer');
    }
  };


  if (loading) {
    return (
      <div className="content py-5 text-center">
        <Spinner animation="border" variant="primary" role="status" />
        <p className="mt-2 text-muted">Loading user details...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="content py-5 text-center">
        <h5>User record not found</h5>
        <Button as={Link} to="/admin/users" variant="primary" className="mt-3">
          Back to Users List
        </Button>
      </div>
    );
  }

  const roleName = Number(user.admin_type) === 1 ? 'Super Admin' : (user.role_name || 'Staff');
  const isActive = Number(user.status) === 1;
  const fullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'N/A';
  const bank = user.bank_details || null;
  const transport = user.transport_details || null;
  const hostel = user.hostel_details || null;
  const documents = Array.isArray(user.documents) ? user.documents : [];

  const locationText = [user.city_name || user.city, user.state_name, user.country_name]
    .filter(Boolean)
    .join(', ');

  const hasBankData = bank && (bank.account_name || bank.account_number || bank.bank_name || bank.ifsc_code || bank.branch_name);
  const hasTransportData = transport && (transport.route_name || transport.vehicle_name || transport.pickup_point || transport.drop_point);
  const hasHostelData = hostel && (hostel.hostel_label || hostel.room_label || hostel.hostel_name);
  const effectiveSidebarTab =
    sidebarTab === 'hostel' && hasHostelData
      ? 'hostel'
      : hasTransportData
      ? 'transport'
      : 'hostel';

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">User Details</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/users' }}>
              User Management
            </Breadcrumb.Item>
            <Breadcrumb.Item active>User Details</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            as={Link}
            to="/admin/users"
            variant="outline-secondary"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to Users
          </Button>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={openLoginModal}
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-lock me-2"></i>Login Details
          </Button>
          <Button
            as={Link}
            to={`/admin/users/edit/${encodeParam(user.id)}`}
            variant="primary"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-edit-circle me-1"></i>Edit User
          </Button>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row>
        {/* Left Sidebar Profile Card */}
        <Col xxl={3} xl={4} className="mb-4">
          {/* Card 1: Avatar & Basic Information */}
          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white py-3 border-bottom">
              <div className="d-flex align-items-center flex-wrap gap-3">
                <Avatar
                  src={user.picture}
                  name={fullName}
                  size={76}
                  rounded={false}
                  className="flex-shrink-0 border"
                  style={{ borderRadius: '12px' }}
                />
                <div className="overflow-hidden">
                  <h5 className="mb-1 text-truncate fw-bold text-dark">{fullName}</h5>
                  <Badge
                    bg="primary-subtle"
                    className="text-primary border border-primary-subtle fw-semibold mb-1 me-1"
                  >
                    {roleName}
                  </Badge>
                  <p className="text-muted small mb-0">
                    ID: <strong className="text-dark">U-{user.id}</strong>
                  </p>
                </div>
              </div>
            </Card.Header>
            <Card.Body>
              <h6 className="mb-3 fw-bold text-dark">Basic Information</h6>
              <div className="small">
                <Row className="mb-2 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">
                    Status
                  </Col>
                  <Col xs={7}>
                    <Badge
                      bg={isActive ? 'success-subtle' : 'danger-subtle'}
                      className={`${
                        isActive
                          ? 'text-success border-success-subtle'
                          : 'text-danger border-danger-subtle'
                      } border d-inline-flex align-items-center px-2 py-1`}
                    >
                      <i className={`ti ${isActive ? 'ti-circle-check' : 'ti-circle-x'} me-1`}></i>
                      {isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </Col>
                </Row>

                <Row className="mb-2 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">
                    Role
                  </Col>
                  <Col xs={7} className="text-dark fw-semibold text-break">
                    {roleName}
                  </Col>
                </Row>

                <Row className="mb-2 align-items-start">
                  <Col xs={5} className="fw-medium text-muted pt-1">
                    Campus
                  </Col>
                  <Col xs={7} className="text-dark">
                    {user.branch_name ? (
                      <Badge
                        bg="primary-subtle"
                        className="text-primary border border-primary-subtle text-wrap text-break d-inline-flex align-items-start text-start py-1 px-2 fw-medium"
                        style={{
                          maxWidth: '100%',
                          whiteSpace: 'normal',
                          wordBreak: 'break-word',
                          lineHeight: '1.35',
                        }}
                        title={user.branch_name}
                      >
                        <i className="ti ti-building me-1 flex-shrink-0"></i>
                        <span className="text-break">{user.branch_name}</span>
                      </Badge>
                    ) : (
                      <span className="text-muted">Main Campus</span>
                    )}
                    {user.branch_code && (
                      <span className="text-muted small d-block mt-1">
                        Code: {user.branch_code}
                      </span>
                    )}
                  </Col>
                </Row>

                <Row className="mb-2 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">
                    Gender
                  </Col>
                  <Col xs={7} className="text-dark">
                    {user.gender_name || 'N/A'}
                  </Col>
                </Row>

                <Row className="mb-2 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">
                    Blood Group
                  </Col>
                  <Col xs={7} className="text-dark">
                    {user.blood_group_name ? (
                      <Badge
                        bg="danger-subtle"
                        className="text-danger border border-danger-subtle px-2 py-1 fw-semibold"
                      >
                        {user.blood_group_name}
                      </Badge>
                    ) : (
                      <span className="text-muted">N/A</span>
                    )}
                  </Col>
                </Row>

                <Row className="mb-0 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">
                    Joined Date
                  </Col>
                  <Col xs={7} className="text-dark">
                    {formatDate(user.created_on)}
                  </Col>
                </Row>
              </div>
            </Card.Body>
          </Card>

          {/* Card 2: Contact Information */}
          <Card className="shadow-sm mb-3">
            <Card.Body>
              <h6 className="mb-3 fw-bold text-dark">Contact Information</h6>
              <div className="d-flex align-items-center mb-3">
                <span
                  className="bg-light border rounded me-3 flex-shrink-0 text-primary d-inline-flex align-items-center justify-content-center"
                  style={{ width: 38, height: 38 }}
                >
                  <i className="ti ti-phone fs-5"></i>
                </span>
                <div className="overflow-hidden">
                  <span className="text-muted small mb-0 d-block">Phone Number</span>
                  <span className="text-dark fw-semibold small">{user.phone || 'N/A'}</span>
                </div>
              </div>
              <div className="d-flex align-items-center mb-3">
                <span
                  className="bg-light border rounded me-3 flex-shrink-0 text-primary d-inline-flex align-items-center justify-content-center"
                  style={{ width: 38, height: 38 }}
                >
                  <i className="ti ti-mail fs-5"></i>
                </span>
                <div className="overflow-hidden">
                  <span className="text-muted small mb-0 d-block">Email Address</span>
                  <span className="text-dark fw-semibold small text-truncate d-block" title={user.email}>
                    {user.email || 'N/A'}
                  </span>
                </div>
              </div>
              <div className="d-flex align-items-start">
                <span
                  className="bg-light border rounded me-3 flex-shrink-0 text-primary d-inline-flex align-items-center justify-content-center mt-1"
                  style={{ width: 38, height: 38 }}
                >
                  <i className="ti ti-map-pin fs-5"></i>
                </span>
                <div>
                  <span className="text-muted small mb-0 d-block">Location</span>
                  <span className="text-dark fw-semibold small">{locationText || 'N/A'}</span>
                </div>
              </div>
            </Card.Body>
          </Card>

          {/* Card 3: Quick Transport & Hostel Widget (if available) */}
          {(hasTransportData || hasHostelData) && (
            <Card className="shadow-sm mb-3">
              <Card.Body className="pb-3">
                <Tabs
                  id="user-sidebar-widget-tabs"
                  activeKey={effectiveSidebarTab}
                  onSelect={(k) => k && setSidebarTab(k)}
                  className="mb-3"
                >
                  {hasHostelData && (
                    <Tab eventKey="hostel" title="Hostel">
                      <div className="d-flex align-items-center">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-primary d-inline-flex align-items-center justify-content-center"
                          style={{ width: 38, height: 38 }}
                        >
                          <i className="ti ti-building-community fs-5"></i>
                        </span>
                        <div>
                          <h6 className="mb-1 fw-bold small">
                            {hostel?.hostel_label || 'Hostel Assigned'}
                          </h6>
                          <p className="text-primary mb-0 small fw-medium">
                            Room No: {hostel?.room_label || 'N/A'}
                          </p>
                        </div>
                      </div>
                    </Tab>
                  )}

                  {hasTransportData && (
                    <Tab eventKey="transport" title="Transport">
                      <div className="d-flex align-items-center mb-2">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-primary d-inline-flex align-items-center justify-content-center"
                          style={{ width: 38, height: 38 }}
                        >
                          <i className="ti ti-bus fs-5"></i>
                        </span>
                        <div>
                          <span className="small text-muted d-block">Route</span>
                          <p className="text-dark fw-semibold mb-0 small">
                            {transport?.route_name || 'N/A'}
                          </p>
                        </div>
                      </div>
                      <div className="d-flex align-items-center">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-muted d-inline-flex align-items-center justify-content-center"
                          style={{ width: 32, height: 32 }}
                        >
                          <i className="ti ti-steering-wheel"></i>
                        </span>
                        <div>
                          <span className="small text-muted d-block">Vehicle</span>
                          <p className="text-dark small fw-medium mb-0">
                            {transport?.vehicle_name || 'N/A'}
                          </p>
                        </div>
                      </div>
                    </Tab>
                  )}
                </Tabs>
              </Card.Body>
            </Card>
          )}
        </Col>
        {/* /Left Sidebar Profile Card */}

        {/* Right Content Area: Main Tabs */}
        <Col xxl={9} xl={8} className="mb-4">
          <Tabs
            id="user-details-tabs"
            activeKey={activeTab}
            onSelect={(k) => k && setActiveTab(k)}
            className="mb-3"
          >
            {/* Tab 1: Personal Details */}
            <Tab
              eventKey="details"
              title={
                <span>
                  <i className="ti ti-user me-2"></i>Personal Details
                </span>
              }
            >
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    <i className="ti ti-id-badge-2 text-primary me-2"></i>Profile Information
                  </Card.Title>
                  <Button
                    as={Link}
                    to={`/admin/users/edit/${encodeParam(user.id)}`}
                    variant="outline-primary"
                    size="sm"
                  >
                    <i className="ti ti-edit me-1"></i>Edit Profile
                  </Button>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">First Name</span>
                        <span className="fw-semibold text-dark">{user.first_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Last Name</span>
                        <span className="fw-semibold text-dark">{user.last_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Role</span>
                        <Badge bg="primary" className="fw-semibold px-2 py-1">
                          {roleName}
                        </Badge>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Email Address</span>
                        <span className="fw-semibold text-dark text-break">{user.email || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Mobile Phone</span>
                        <span className="fw-semibold text-dark">{user.phone || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Status</span>
                        <Badge
                          bg={isActive ? 'success-subtle' : 'danger-subtle'}
                          className={`${
                            isActive
                              ? 'text-success border-success-subtle'
                              : 'text-danger border-danger-subtle'
                          } border fw-semibold px-2 py-1 d-inline-flex align-items-center`}
                        >
                          <i className={`ti ${isActive ? 'ti-circle-check' : 'ti-circle-x'} me-1`}></i>
                          {isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border h-100">
                        <span className="text-muted small d-block mb-1">Campus / Branch</span>
                        <div className="d-flex align-items-start">
                          <i className="ti ti-building text-primary me-2 mt-1 flex-shrink-0"></i>
                          <div className="overflow-hidden">
                            <span className="fw-semibold text-dark d-block text-break">
                              {user.branch_name || 'Main Campus'}
                            </span>
                            {user.branch_code && (
                              <span className="text-muted small d-block">
                                Code: {user.branch_code}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Gender</span>
                        <span className="fw-semibold text-dark">{user.gender_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Blood Group</span>
                        <span className="fw-semibold text-dark">
                          {user.blood_group_name ? (
                            <Badge
                              bg="danger-subtle"
                              className="text-danger border border-danger-subtle px-2 py-1"
                            >
                              {user.blood_group_name}
                            </Badge>
                          ) : (
                            '—'
                          )}
                        </span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Country</span>
                        <span className="fw-semibold text-dark">{user.country_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">State / Province</span>
                        <span className="fw-semibold text-dark">{user.state_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">City</span>
                        <span className="fw-semibold text-dark">{user.city_name || user.city || '—'}</span>
                      </div>
                    </Col>
                  </Row>
                </Card.Body>
              </Card>
            </Tab>

            {/* Tab 2: Bank Account Details */}
            <Tab
              eventKey="bank"
              title={
                <span>
                  <i className="ti ti-building-bank me-2"></i>Bank Account
                </span>
              }
            >
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    <i className="ti ti-building-bank text-primary me-2"></i>Bank Account Information
                  </Card.Title>
                  <Button
                    as={Link}
                    to={`/admin/users/edit/${encodeParam(user.id)}`}
                    variant="outline-primary"
                    size="sm"
                  >
                    <i className="ti ti-edit me-1"></i>Update Bank Details
                  </Button>
                </Card.Header>
                <Card.Body>
                  {hasBankData ? (
                    <Row className="g-3">
                      <Col md={6}>
                        <div className="p-3 bg-light rounded border">
                          <span className="text-muted small d-block mb-1">Account Holder Name</span>
                          <span className="fw-semibold text-dark">{bank.account_name || '—'}</span>
                        </div>
                      </Col>
                      <Col md={6}>
                        <div className="p-3 bg-light rounded border">
                          <span className="text-muted small d-block mb-1">Account Number</span>
                          <span className="fw-semibold text-dark font-monospace">
                            {bank.account_number || '—'}
                          </span>
                        </div>
                      </Col>
                      <Col md={6}>
                        <div className="p-3 bg-light rounded border">
                          <span className="text-muted small d-block mb-1">Bank Name</span>
                          <span className="fw-semibold text-dark">{bank.bank_name || '—'}</span>
                        </div>
                      </Col>
                      <Col md={6}>
                        <div className="p-3 bg-light rounded border">
                          <span className="text-muted small d-block mb-1">IFSC / Routing Code</span>
                          <span className="fw-semibold text-dark font-monospace">
                            {bank.ifsc_code || '—'}
                          </span>
                        </div>
                      </Col>
                      <Col md={12}>
                        <div className="p-3 bg-light rounded border">
                          <span className="text-muted small d-block mb-1">Branch Name / Address</span>
                          <span className="fw-semibold text-dark">{bank.branch_name || '—'}</span>
                        </div>
                      </Col>
                    </Row>
                  ) : (
                    <div className="py-4 text-center">
                      <NoData
                        title="No Bank Details Recorded"
                        message="Bank account information has not been added for this user yet."
                        imageHeight={60}
                        py={2}
                      />
                      <Button
                        as={Link}
                        to={`/admin/users/edit/${encodeParam(user.id)}`}
                        variant="primary"
                        size="sm"
                        className="mt-2"
                      >
                        <i className="ti ti-plus me-1"></i>Add Bank Information
                      </Button>
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Tab>

            {/* Tab 3: Transport & Hostel */}
            <Tab
              eventKey="transport_hostel"
              title={
                <span>
                  <i className="ti ti-bus me-2"></i>Transport &amp; Hostel
                </span>
              }
            >
              <Row className="g-3">
                {/* Transport Card */}
                <Col lg={6}>
                  <Card className="shadow-sm h-100 mb-0">
                    <Card.Header className="bg-white border-bottom py-3">
                      <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                        <i className="ti ti-bus text-primary me-2"></i>Transportation Details
                      </Card.Title>
                    </Card.Header>
                    <Card.Body>
                      {hasTransportData ? (
                        <div className="d-flex flex-column gap-3">
                          <div className="p-3 bg-light rounded border">
                            <span className="text-muted small d-block mb-1">Route Name</span>
                            <span className="fw-semibold text-dark">
                              {transport.route_name || '—'}
                            </span>
                          </div>
                          <div className="p-3 bg-light rounded border">
                            <span className="text-muted small d-block mb-1">Vehicle / Bus Number</span>
                            <span className="fw-semibold text-dark">
                              {transport.vehicle_name || '—'}
                            </span>
                          </div>
                          <div className="p-3 bg-light rounded border">
                            <span className="text-muted small d-block mb-1">Pickup Point</span>
                            <span className="fw-semibold text-dark">
                              {transport.pickup_point || '—'}
                            </span>
                          </div>
                          <div className="p-3 bg-light rounded border">
                            <span className="text-muted small d-block mb-1">Drop Point</span>
                            <span className="fw-semibold text-dark">
                              {transport.drop_point || '—'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="py-4 text-center">
                          <NoData
                            title="No Transportation Assigned"
                            message="This user has not been assigned to any transport route."
                            imageHeight={55}
                            py={2}
                          />
                        </div>
                      )}
                    </Card.Body>
                  </Card>
                </Col>

                {/* Hostel Card */}
                <Col lg={6}>
                  <Card className="shadow-sm h-100 mb-0">
                    <Card.Header className="bg-white border-bottom py-3">
                      <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                        <i className="ti ti-building-community text-primary me-2"></i>Hostel Details
                      </Card.Title>
                    </Card.Header>
                    <Card.Body>
                      {hasHostelData ? (
                        <div className="d-flex flex-column gap-3">
                          <div className="p-3 bg-light rounded border">
                            <span className="text-muted small d-block mb-1">Hostel Name</span>
                            <span className="fw-semibold text-dark">
                              {hostel.hostel_label || hostel.hostel_name || '—'}
                            </span>
                          </div>
                          <div className="p-3 bg-light rounded border">
                            <span className="text-muted small d-block mb-1">Room Number</span>
                            <span className="fw-semibold text-dark">
                              {hostel.room_label || hostel.room_number || '—'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="py-4 text-center">
                          <NoData
                            title="No Hostel Assigned"
                            message="This user has not been assigned to any hostel or room."
                            imageHeight={55}
                            py={2}
                          />
                        </div>
                      )}
                    </Card.Body>
                  </Card>
                </Col>
              </Row>
            </Tab>

            {/* Tab 4: Documents */}
            <Tab
              eventKey="documents"
              title={
                <span>
                  <i className="ti ti-files me-2"></i>Documents ({documents.length})
                </span>
              }
            >
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    <i className="ti ti-files text-primary me-2"></i>Uploaded Documents
                  </Card.Title>
                  <Button
                    as={Link}
                    to={`/admin/users/edit/${encodeParam(user.id)}`}
                    variant="outline-primary"
                    size="sm"
                  >
                    <i className="ti ti-upload me-1"></i>Upload More
                  </Button>
                </Card.Header>
                <Card.Body>
                  {documents.length > 0 ? (
                    <Table striped bordered hover responsive className="align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th style={{ width: '60px' }}>#</th>
                          <th>Document Type</th>
                          <th>File Name</th>
                          <th style={{ width: '150px' }} className="text-end">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {documents.map((doc, idx) => {
                          const fileUrl = getDocumentFileUrl(doc);
                          const fileName =
                            doc.attachments || doc.file_name || `Document_${idx + 1}.pdf`;
                          return (
                            <tr key={doc.id || idx}>
                              <td className="text-muted fw-medium">{idx + 1}</td>
                              <td>
                                <span className="fw-semibold text-dark">
                                  {doc.document_type_name || 'Document'}
                                </span>
                              </td>
                              <td>
                                <span className="d-inline-flex align-items-center text-dark">
                                  <i className="ti ti-file-type-pdf text-danger fs-5 me-2"></i>
                                  <span className="text-truncate" style={{ maxWidth: '300px' }}>
                                    {fileName}
                                  </span>
                                </span>
                              </td>
                              <td className="text-end">
                                <div className="d-inline-flex gap-1">
                                  {fileUrl !== '#' && (
                                    <Button
                                      as="a"
                                      href={fileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      variant="outline-primary"
                                      size="sm"
                                      title="View Document"
                                    >
                                      <i className="ti ti-eye"></i>
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    onClick={() => handleDownloadFile(fileUrl, fileName)}
                                    variant="outline-secondary"
                                    size="sm"
                                    title="Download Document"
                                  >
                                    <i className="ti ti-download"></i>
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </Table>
                  ) : (
                    <div className="py-4 text-center">
                      <NoData
                        title="No Documents Uploaded"
                        message="No documents have been uploaded for this user yet."
                        imageHeight={60}
                        py={2}
                      />
                      <Button
                        as={Link}
                        to={`/admin/users/edit/${encodeParam(user.id)}`}
                        variant="primary"
                        size="sm"
                        className="mt-2"
                      >
                        <i className="ti ti-upload me-1"></i>Upload Document
                      </Button>
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Tab>
          </Tabs>
        </Col>
        {/* /Right Content Area */}
      </Row>

      {/* Login Details & Change Password Modal */}
      <Modal show={showLoginModal} onHide={closeLoginModal} centered>
        <Modal.Header closeButton={!updatingPassword}>
          <Modal.Title as="h5" className="d-flex align-items-center">
            <i className="ti ti-lock text-primary me-2"></i>Login Details
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleUpdatePassword}>
          <Modal.Body>
            {/* User Summary Header */}
            <div className="d-flex align-items-center p-3 bg-light rounded border mb-3">
              <Avatar
                src={user.picture}
                name={fullName}
                size={48}
                rounded={false}
                className="me-3 flex-shrink-0 border"
                style={{ borderRadius: '10px' }}
              />
              <div className="overflow-hidden">
                <h6 className="mb-1 fw-bold text-dark text-truncate">{fullName}</h6>
                <div className="d-flex align-items-center flex-wrap gap-2">
                  <Badge
                    bg="primary-subtle"
                    className="text-primary border border-primary-subtle fw-semibold"
                  >
                    {roleName}
                  </Badge>
                  <span className="text-muted small">ID: U-{user.id}</span>
                  <Badge
                    bg={isActive ? 'success-subtle' : 'danger-subtle'}
                    className={`${
                      isActive
                        ? 'text-success border-success-subtle'
                        : 'text-danger border-danger-subtle'
                    } border`}
                  >
                    {isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Login Credentials Info */}
            <div className="border rounded mb-4 overflow-hidden">
              <Table size="sm" responsive className="mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th className="py-2 px-3">Login Email</th>
                    <th className="py-2 px-3">Registered Phone</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-2 px-3 fw-semibold text-dark text-break">
                      {user.email || '—'}
                    </td>
                    <td className="py-2 px-3 fw-semibold text-dark">
                      {user.phone || '—'}
                    </td>
                  </tr>
                </tbody>
              </Table>
            </div>

            {/* Change Password Section */}
            <h6 className="fw-bold text-dark mb-3">
              <i className="ti ti-key text-primary me-2"></i>Change Password
            </h6>
            <Row className="g-3">
              <Col xs={12}>
                <Form.Group controlId="modalNewPassword">
                  <Form.Label className="fw-semibold">
                    New Password <span className="text-danger">*</span>
                  </Form.Label>
                  <InputGroup>
                    <Form.Control
                      type={showNewPassword ? 'text' : 'password'}
                      placeholder="Enter new password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      disabled={updatingPassword}
                    />
                    <Button
                      type="button"
                      variant="outline-secondary"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      tabIndex={-1}
                    >
                      <i className={`ti ${showNewPassword ? 'ti-eye' : 'ti-eye-off'}`}></i>
                    </Button>
                  </InputGroup>
                </Form.Group>
              </Col>
              <Col xs={12}>
                <Form.Group controlId="modalConfirmPassword">
                  <Form.Label className="fw-semibold">
                    Confirm Password <span className="text-danger">*</span>
                  </Form.Label>
                  <InputGroup>
                    <Form.Control
                      type={showConfirmPassword ? 'text' : 'password'}
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      disabled={updatingPassword}
                    />
                    <Button
                      type="button"
                      variant="outline-secondary"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      tabIndex={-1}
                    >
                      <i className={`ti ${showConfirmPassword ? 'ti-eye' : 'ti-eye-off'}`}></i>
                    </Button>
                  </InputGroup>
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeLoginModal}
              disabled={updatingPassword}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="d-inline-flex align-items-center"
              disabled={updatingPassword}
            >
              {updatingPassword ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Updating...
                </>
              ) : (
                <>
                  <i className="ti ti-device-floppy me-2"></i>Update Password
                </>
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default UserDetails;
