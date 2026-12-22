import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { toast } from '../../../utils/toast';
import { Badge, Button, Card, Col, Row, Spinner, Tab, Tabs } from 'react-bootstrap';
import { getAdminFullProfileApi } from '../../../api/adminAuth.api';
import { updateUserState } from '../../../store/slices/authSlice';
import { resolveImageUrl } from '../../../utils/url.util';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';

const AdminProfile = () => {
  const dispatch = useDispatch();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('details');

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      try {
        setLoading(true);
        const res = await getAdminFullProfileApi();
        if (cancelled) return;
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
        if (cancelled) return;
        console.error('Failed to load admin profile:', err);
        toast.error(err.response?.data?.message || 'Failed to load profile details.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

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

  const hasBankData = bank && (bank.account_name || bank.account_number || bank.bank_name || bank.ifsc_code || bank.branch_name);
  const hasTransportData = transport && (transport.route_name || transport.vehicle_name || transport.pickup_point || transport.drop_point);
  const hasHostelData = hostel && (hostel.hostel_label || hostel.room_label || hostel.hostel_name);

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

        {/* Full-Width Tabs Content Area */}
        <Col md={12} className="mb-4">
          <Tabs
            id="admin-profile-main-tabs"
            activeKey={activeTab}
            onSelect={(k) => k && setActiveTab(k)}
            className="mb-3"
          >
            {/* Tab 1: Personal Information */}
            <Tab
              eventKey="details"
              title="Personal Information"
            >
              <Card className="border-0 shadow-sm mb-4">
                <Card.Body className="p-4">
                  <Row className="g-4 mb-3 align-items-stretch">
                    <Col xs={12} md="auto" className="d-flex">
                      <div
                        className="w-100 h-100 d-flex flex-column align-items-center justify-content-center text-center py-2 px-md-3"
                        style={{ minWidth: '200px', minHeight: '230px' }}
                      >
                        <Avatar
                          src={profile.picture}
                          name={fullName}
                          size={176}
                          fontSize="44px"
                          rounded={false}
                          className="border mb-3"
                          style={{ borderRadius: '14px' }}
                        />
                        <div className="d-flex align-items-center justify-content-center flex-wrap gap-1">
                          <Badge
                            bg="primary-subtle"
                            text="primary-emphasis"
                            className="border border-primary-subtle fw-semibold"
                          >
                            {roleName}
                          </Badge>
                          <Badge
                            bg={isActive ? 'success-subtle' : 'danger-subtle'}
                            text={isActive ? 'success-emphasis' : 'danger-emphasis'}
                            className={`border ${isActive ? 'border-success-subtle' : 'border-danger-subtle'}`}
                          >
                            {isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>
                      </div>
                    </Col>

                    <Col xs={12} md>
                      <Row className="g-3 h-100">
                        <Col md={6}>
                          <div className="p-3 bg-light rounded border h-100">
                            <span className="text-muted small d-block mb-1">First Name</span>
                            <span className="fw-semibold text-dark">{profile.first_name || '—'}</span>
                          </div>
                        </Col>
                        <Col md={6}>
                          <div className="p-3 bg-light rounded border h-100">
                            <span className="text-muted small d-block mb-1">Last Name</span>
                            <span className="fw-semibold text-dark">{profile.last_name || '—'}</span>
                          </div>
                        </Col>
                        <Col md={6}>
                          <div className="p-3 bg-light rounded border h-100">
                            <span className="text-muted small d-block mb-1">Email Address</span>
                            <span className="fw-semibold text-dark text-break">{profile.email || '—'}</span>
                          </div>
                        </Col>
                        <Col md={6}>
                          <div className="p-3 bg-light rounded border h-100">
                            <span className="text-muted small d-block mb-1">Mobile Phone</span>
                            <span className="fw-semibold text-dark">{profile.phone || '—'}</span>
                          </div>
                        </Col>
                        <Col md={6}>
                          <div className="p-3 bg-light rounded border h-100">
                            <span className="text-muted small d-block mb-1">Gender</span>
                            <span className="fw-semibold text-dark">{profile.gender_name || '—'}</span>
                          </div>
                        </Col>
                        <Col md={6}>
                          <div className="p-3 bg-light rounded border h-100">
                            <span className="text-muted small d-block mb-1">Blood Group</span>
                            <span className="fw-semibold text-dark">
                              {profile.blood_group_name || '—'}
                            </span>
                          </div>
                        </Col>
                      </Row>
                    </Col>
                  </Row>

                  <Row className="g-3">
                    <Col md={4}>
                      <div className="p-3 bg-light rounded border h-100">
                        <span className="text-muted small d-block mb-1">Country</span>
                        <span className="fw-semibold text-dark">{profile.country_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="p-3 bg-light rounded border h-100">
                        <span className="text-muted small d-block mb-1">State / Province</span>
                        <span className="fw-semibold text-dark">{profile.state_name || '—'}</span>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="p-3 bg-light rounded border h-100">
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
              title="Bank Account"
            >
              <Card className="border-0 shadow-sm mb-4">
                <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    Bank Account Information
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
              title="Transport & Hostel"
            >
              <Row className="g-4">
                <Col md={6}>
                  <Card className="border-0 shadow-sm h-100">
                    <Card.Header className="bg-white border-bottom py-3">
                      <Card.Title as="h6" className="mb-0 fw-bold text-dark">
                        Transport Information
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
                        Hostel Information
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
              title="Documents"
            >
              <Card className="border-0 shadow-sm mb-4">
                <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    Uploaded Documents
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
