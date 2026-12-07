import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Col, Row, Spinner, Tab, Tabs } from 'react-bootstrap';
import { getAdminFullProfileApi } from '../../../api/adminAuth.api';
import { updateUserState } from '../../../store/slices/authSlice';
import { getServerBaseUrl, resolveImageUrl } from '../../../utils/url.util';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';

const SERVER_BASE_URL = getServerBaseUrl();

const AdminProfile = () => {
  const dispatch = useDispatch();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('details');
  const [sidebarTab, setSidebarTab] = useState('hostel');

  useEffect(() => {
    const loadProfile = async () => {
      try {
        setLoading(true);
        const res = await getAdminFullProfileApi();
        const data = res?.data?.profile || res?.profile || res?.data || null;
        if (!data) {
          toast.error('Unable to load profile details.');
          return;
        }
        setProfile(data);
        dispatch(
          updateUserState({
            firstName: data.first_name,
            lastName: data.last_name,
            email: data.email,
            phone: data.phone,
            picture: data.picture,
          })
        );
      } catch (err) {
        console.error('Failed to load admin profile:', err);
        toast.error(err.response?.data?.message || 'Failed to load profile details.');
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [dispatch]);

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
      a.download = fileName || 'document.pdf';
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
        <Spinner animation="border" variant="primary" />
        <p className="mt-2 text-muted">Loading profile details...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="content py-5 text-center">
        <h5>Profile not found</h5>
        <Button as={Link} to="/admin/dashboard" variant="primary" className="mt-3">
          Back to Dashboard
        </Button>
      </div>
    );
  }

  const roleName = Number(profile.admin_type) === 1 ? 'Super Admin' : (profile.role_name || 'Administrator');
  const isActive = Number(profile.status) === 1;
  const fullName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Admin';
  const bank = profile.bank_details || null;
  const transport = profile.transport_details || null;
  const hostel = profile.hostel_details || null;
  const documents = Array.isArray(profile.documents) ? profile.documents : [];

  const locationText = [profile.city_name || profile.city, profile.state_name, profile.country_name]
    .filter(Boolean)
    .join(', ');

  const hasBankData = bank && (bank.account_name || bank.account_number || bank.bank_name || bank.ifsc_code || bank.branch_name);
  const hasTransportData = transport && (transport.route_name || transport.vehicle_name || transport.pickup_point || transport.drop_point);
  const hasHostelData = hostel && (hostel.hostel_label || hostel.room_label || hostel.hostel_name);
  const effectiveSidebarTab =
    hasHostelData && hasTransportData ? sidebarTab : hasHostelData ? 'hostel' : 'transport';

  return (
    <div className="content" style={{ transform: 'none' }}>
      <Row style={{ transform: 'none' }}>
        {/* Page Header */}
        <Col md={12}>
          <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
            <div className="my-auto mb-2">
              <h3 className="mb-1 fw-bold">My Profile</h3>
              <nav aria-label="breadcrumb">
                <ol className="breadcrumb mb-0">
                  <li className="breadcrumb-item">
                    <Link to="/admin/dashboard">Dashboard</Link>
                  </li>
                  <li className="breadcrumb-item active" aria-current="page">
                    My Profile
                  </li>
                </ol>
              </nav>
            </div>
            <div className="d-flex my-xl-auto align-items-center flex-wrap">
              <Button
                as={Link}
                to="/admin/profile/edit"
                variant="primary"
                className="d-flex align-items-center mb-2"
              >
                <i className="ti ti-edit-circle me-1"></i>Edit Profile
              </Button>
            </div>
          </div>
        </Col>
        {/* /Page Header */}

        {/* Left Profile Card */}
        <Col xxl={3} xl={4} className="mb-4">
          <Card className="border-0 shadow-sm mb-3">
            <Card.Header className="bg-white pb-3 border-bottom">
              <div className="d-flex align-items-center flex-wrap row-gap-3">
                <Avatar
                  src={profile.picture}
                  name={fullName}
                  size={76}
                  rounded={false}
                  className="me-3 flex-shrink-0 border"
                  style={{ borderRadius: '12px' }}
                />
                <div className="overflow-hidden">
                  <h5 className="mb-1 text-truncate fw-bold text-dark">{fullName}</h5>
                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle fw-semibold mb-1 me-1">
                    {roleName}
                  </Badge>
                  <p className="text-muted small mb-0">
                    ID: <strong className="text-dark">U-{profile.id}</strong>
                  </p>
                </div>
              </div>
            </Card.Header>
            <Card.Body>
              <h6 className="mb-3 fw-bold text-dark">Basic Information</h6>
              <div className="small">
                <Row className="mb-2 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">Status</Col>
                  <Col xs={7}>
                    <Badge
                      bg={isActive ? 'success-subtle' : 'danger-subtle'}
                      text={isActive ? 'success-emphasis' : 'danger-emphasis'}
                      className={`border ${isActive ? 'border-success-subtle' : 'border-danger-subtle'} d-inline-flex align-items-center px-2 py-1`}
                    >
                      <i className={`ti ${isActive ? 'ti-circle-check' : 'ti-circle-x'} me-1`}></i>
                      {isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </Col>
                </Row>

                <Row className="mb-2 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">Role</Col>
                  <Col xs={7} className="text-dark fw-semibold text-break">{roleName}</Col>
                </Row>

                {profile.school_name && (
                  <Row className="mb-2 align-items-start">
                    <Col xs={5} className="fw-medium text-muted">School</Col>
                    <Col xs={7} className="text-dark fw-medium text-break">{profile.school_name}</Col>
                  </Row>
                )}

                <Row className="mb-2 align-items-start">
                  <Col xs={5} className="fw-medium text-muted">Campus</Col>
                  <Col xs={7} className="text-dark">
                    {profile.branch_name ? (
                      <Badge
                        bg="primary-subtle"
                        text="primary-emphasis"
                        className="text-wrap text-break d-inline-flex align-items-start text-start py-1 px-2 border border-primary-subtle"
                        style={{
                          maxWidth: '100%',
                          whiteSpace: 'normal',
                          wordBreak: 'break-word',
                          lineHeight: '1.35',
                        }}
                        title={profile.branch_name}
                      >
                        <i className="ti ti-building me-1 flex-shrink-0"></i>
                        <span className="text-break">{profile.branch_name}</span>
                      </Badge>
                    ) : (
                      <span className="text-muted">Main Campus</span>
                    )}
                    {profile.branch_code && (
                      <span className="text-muted small d-block mt-1">
                        Code: {profile.branch_code}
                      </span>
                    )}
                  </Col>
                </Row>

                <Row className="mb-2 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">Gender</Col>
                  <Col xs={7} className="text-dark">{profile.gender_name || 'N/A'}</Col>
                </Row>

                <Row className="mb-2 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">Blood Group</Col>
                  <Col xs={7} className="text-dark">
                    {profile.blood_group_name ? (
                      <Badge bg="danger-subtle" text="danger-emphasis" className="border border-danger-subtle px-2 py-1 fw-semibold">
                        {profile.blood_group_name}
                      </Badge>
                    ) : (
                      <span className="text-muted">N/A</span>
                    )}
                  </Col>
                </Row>

                <Row className="mb-0 align-items-center">
                  <Col xs={5} className="fw-medium text-muted">Joined Date</Col>
                  <Col xs={7} className="text-dark">{formatDate(profile.created_on)}</Col>
                </Row>
              </div>
            </Card.Body>
          </Card>

          {/* Contact Information */}
          <Card className="border-0 shadow-sm mb-3">
            <Card.Body>
              <h6 className="mb-3 fw-bold text-dark">Contact Information</h6>
              <div className="d-flex align-items-center mb-3">
                <span
                  className="d-inline-flex align-items-center justify-content-center bg-light rounded me-3 flex-shrink-0 text-primary border"
                  style={{ width: '40px', height: '40px' }}
                >
                  <i className="ti ti-phone fs-5"></i>
                </span>
                <div className="overflow-hidden">
                  <span className="text-muted small mb-0 d-block">Phone Number</span>
                  <span className="text-dark fw-semibold small">{profile.phone || 'N/A'}</span>
                </div>
              </div>
              <div className="d-flex align-items-center mb-3">
                <span
                  className="d-inline-flex align-items-center justify-content-center bg-light rounded me-3 flex-shrink-0 text-primary border"
                  style={{ width: '40px', height: '40px' }}
                >
                  <i className="ti ti-mail fs-5"></i>
                </span>
                <div className="overflow-hidden">
                  <span className="text-muted small mb-0 d-block">Email Address</span>
                  <span className="text-dark fw-semibold small text-truncate d-block" title={profile.email}>
                    {profile.email || 'N/A'}
                  </span>
                </div>
              </div>
              <div className="d-flex align-items-start">
                <span
                  className="d-inline-flex align-items-center justify-content-center bg-light rounded me-3 flex-shrink-0 text-primary border mt-1"
                  style={{ width: '40px', height: '40px' }}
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

          {/* Quick Transport & Hostel Widget */}
          {(hasTransportData || hasHostelData) && (
            <Card className="border-0 shadow-sm mb-3">
              <Card.Body className="pb-3">
                <Tabs
                  id="admin-profile-sidebar-tabs"
                  activeKey={effectiveSidebarTab}
                  onSelect={(k) => k && setSidebarTab(k)}
                  className="mb-3"
                >
                  {hasHostelData && (
                    <Tab eventKey="hostel" title="Hostel">
                      <div className="d-flex align-items-center">
                        <span
                          className="d-inline-flex align-items-center justify-content-center bg-light rounded me-2 flex-shrink-0 text-primary border"
                          style={{ width: '40px', height: '40px' }}
                        >
                          <i className="ti ti-building-community fs-5"></i>
                        </span>
                        <div>
                          <h6 className="mb-1 fw-bold small">{hostel?.hostel_label || 'Hostel Assigned'}</h6>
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
                          className="d-inline-flex align-items-center justify-content-center bg-light rounded me-2 flex-shrink-0 text-primary border"
                          style={{ width: '40px', height: '40px' }}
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
                          className="d-inline-flex align-items-center justify-content-center bg-light rounded me-2 flex-shrink-0 text-muted border"
                          style={{ width: '32px', height: '32px' }}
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

        {/* Right Content Area */}
        <Col xxl={9} xl={8} className="mb-4">
          <Tabs
            id="admin-profile-main-tabs"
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
              <Card className="border-0 shadow-sm mb-4">
                <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    <i className="ti ti-id-badge-2 text-primary me-2"></i>Profile Information
                  </Card.Title>
                  <Button as={Link} to="/admin/profile/edit" size="sm" variant="outline-primary">
                    <i className="ti ti-edit me-1"></i>Edit Profile
                  </Button>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">First Name</span>
                        <span className="fw-semibold text-dark">{profile.first_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Last Name</span>
                        <span className="fw-semibold text-dark">{profile.last_name || '—'}</span>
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
                        <span className="fw-semibold text-dark text-break">{profile.email || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Mobile Phone</span>
                        <span className="fw-semibold text-dark">{profile.phone || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Status</span>
                        <Badge
                          bg={isActive ? 'success-subtle' : 'danger-subtle'}
                          text={isActive ? 'success-emphasis' : 'danger-emphasis'}
                          className={`border ${isActive ? 'border-success-subtle' : 'border-danger-subtle'} fw-semibold px-2 py-1`}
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
                              {profile.branch_name || 'Main Campus'}
                            </span>
                            {profile.branch_code && (
                              <span className="text-muted small d-block">
                                Code: {profile.branch_code}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Gender</span>
                        <span className="fw-semibold text-dark">{profile.gender_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">Blood Group</span>
                        <span className="fw-semibold text-dark">
                          {profile.blood_group_name ? (
                            <Badge bg="danger-subtle" text="danger-emphasis" className="border border-danger-subtle px-2 py-1">
                              {profile.blood_group_name}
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
                        <span className="fw-semibold text-dark">{profile.country_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">State / Province</span>
                        <span className="fw-semibold text-dark">{profile.state_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={6} lg={4}>
                      <div className="p-3 bg-light rounded border">
                        <span className="text-muted small d-block mb-1">City</span>
                        <span className="fw-semibold text-dark">{profile.city_name || profile.city || '—'}</span>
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
              <Card className="border-0 shadow-sm mb-4">
                <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    <i className="ti ti-building-bank text-primary me-2"></i>Bank Account Information
                  </Card.Title>
                  <Button as={Link} to="/admin/profile/edit" size="sm" variant="outline-primary">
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
                      <Col md={4}>
                        <div className="p-3 bg-light rounded border">
                          <span className="text-muted small d-block mb-1">Bank Name</span>
                          <span className="fw-semibold text-dark">{bank.bank_name || '—'}</span>
                        </div>
                      </Col>
                      <Col md={4}>
                        <div className="p-3 bg-light rounded border">
                          <span className="text-muted small d-block mb-1">IFSC Code</span>
                          <span className="fw-semibold text-dark font-monospace">
                            {bank.ifsc_code || '—'}
                          </span>
                        </div>
                      </Col>
                      <Col md={4}>
                        <div className="p-3 bg-light rounded border">
                          <span className="text-muted small d-block mb-1">Branch Name</span>
                          <span className="fw-semibold text-dark">{bank.branch_name || '—'}</span>
                        </div>
                      </Col>
                    </Row>
                  ) : (
                    <NoData
                      title="No Bank Account Details"
                      message="No bank account details have been added to your profile yet."
                      minHeight="220px"
                    />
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
              <Row className="g-4">
                <Col md={6}>
                  <Card className="border-0 shadow-sm h-100">
                    <Card.Header className="bg-white border-bottom py-3">
                      <Card.Title as="h6" className="mb-0 fw-bold text-dark">
                        <i className="ti ti-bus text-primary me-2"></i>Transport Information
                      </Card.Title>
                    </Card.Header>
                    <Card.Body>
                      {hasTransportData ? (
                        <Row className="g-3">
                          <Col xs={12}>
                            <div className="p-3 bg-light rounded border">
                              <span className="text-muted small d-block mb-1">Route Name</span>
                              <span className="fw-semibold text-dark">
                                {transport.route_name || '—'}
                              </span>
                            </div>
                          </Col>
                          <Col xs={12}>
                            <div className="p-3 bg-light rounded border">
                              <span className="text-muted small d-block mb-1">Vehicle Number</span>
                              <span className="fw-semibold text-dark">
                                {transport.vehicle_name || '—'}
                              </span>
                            </div>
                          </Col>
                          <Col xs={6}>
                            <div className="p-3 bg-light rounded border">
                              <span className="text-muted small d-block mb-1">Pickup Point</span>
                              <span className="fw-semibold text-dark">
                                {transport.pickup_point || '—'}
                              </span>
                            </div>
                          </Col>
                          <Col xs={6}>
                            <div className="p-3 bg-light rounded border">
                              <span className="text-muted small d-block mb-1">Drop Point</span>
                              <span className="fw-semibold text-dark">
                                {transport.drop_point || '—'}
                              </span>
                            </div>
                          </Col>
                        </Row>
                      ) : (
                        <NoData
                          title="No Transport Assigned"
                          message="You are not currently assigned to any school transport route."
                          minHeight="200px"
                        />
                      )}
                    </Card.Body>
                  </Card>
                </Col>

                <Col md={6}>
                  <Card className="border-0 shadow-sm h-100">
                    <Card.Header className="bg-white border-bottom py-3">
                      <Card.Title as="h6" className="mb-0 fw-bold text-dark">
                        <i className="ti ti-building-community text-primary me-2"></i>Hostel Information
                      </Card.Title>
                    </Card.Header>
                    <Card.Body>
                      {hasHostelData ? (
                        <Row className="g-3">
                          <Col xs={12}>
                            <div className="p-3 bg-light rounded border">
                              <span className="text-muted small d-block mb-1">Hostel Name</span>
                              <span className="fw-semibold text-dark">
                                {hostel.hostel_label || '—'}
                              </span>
                            </div>
                          </Col>
                          <Col xs={12}>
                            <div className="p-3 bg-light rounded border">
                              <span className="text-muted small d-block mb-1">Room Number</span>
                              <span className="fw-semibold text-dark">
                                {hostel.room_label || '—'}
                              </span>
                            </div>
                          </Col>
                        </Row>
                      ) : (
                        <NoData
                          title="No Hostel Assigned"
                          message="You are not currently assigned to any hostel room."
                          minHeight="200px"
                        />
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
              <Card className="border-0 shadow-sm mb-4">
                <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    <i className="ti ti-files text-primary me-2"></i>Uploaded Documents
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  {documents.length > 0 ? (
                    <Row className="g-3">
                      {documents.map((doc, idx) => {
                        const fileUrl = getDocumentFileUrl(doc);
                        const docTitle = doc.document_type_name || `Document #${idx + 1}`;
                        const rawName = String(doc.attachments || doc.file_name || '')
                          .split('/')
                          .pop();

                        return (
                          <Col md={6} key={doc.id || idx}>
                            <div className="d-flex align-items-center justify-content-between p-3 border rounded bg-light">
                              <div className="d-flex align-items-center overflow-hidden me-2">
                                <span
                                  className="d-inline-flex align-items-center justify-content-center bg-white rounded border me-3 flex-shrink-0 text-primary"
                                  style={{ width: '40px', height: '40px' }}
                                >
                                  <i className="ti ti-file-text fs-5"></i>
                                </span>
                                <div className="overflow-hidden">
                                  <h6 className="mb-1 fw-bold text-dark text-truncate">
                                    {docTitle}
                                  </h6>
                                  <span className="text-muted small text-truncate d-block">
                                    {rawName || 'Attached Document'}
                                  </span>
                                </div>
                              </div>
                              <div className="d-flex align-items-center flex-shrink-0 gap-1">
                                {fileUrl !== '#' && (
                                  <>
                                    <Button
                                      as="a"
                                      href={fileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      size="sm"
                                      variant="light"
                                      className="border"
                                      title="View Document"
                                    >
                                      <i className="ti ti-eye"></i>
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="primary"
                                      onClick={() => handleDownloadFile(fileUrl, rawName || `${docTitle}.pdf`)}
                                      title="Download Document"
                                    >
                                      <i className="ti ti-download"></i>
                                    </Button>
                                  </>
                                )}
                              </div>
                            </div>
                          </Col>
                        );
                      })}
                    </Row>
                  ) : (
                    <NoData
                      title="No Documents Uploaded"
                      message="No documents have been uploaded for your profile yet."
                      minHeight="220px"
                    />
                  )}
                </Card.Body>
              </Card>
            </Tab>
          </Tabs>
        </Col>
      </Row>
    </div>
  );
};

export default AdminProfile;
