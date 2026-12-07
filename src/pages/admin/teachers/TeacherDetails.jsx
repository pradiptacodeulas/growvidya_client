import { getServerBaseUrl, resolveImageUrl } from '../../../utils/url.util';
import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Dropdown,
  Modal,
  Nav,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import {
  fetchTeacherByIdApi,
  updateTeacherApi,
} from '../../../api/adminTeacher.api';
import maleUser from '../../../assets/male-user.png';
import femaleUser from '../../../assets/female-user.png';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

const SERVER_BASE_URL = getServerBaseUrl();

const TeacherDetails = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();

  const [teacher, setTeacher] = useState(null);
  const [loading, setLoading] = useState(true);

  // Tab State: 'details', 'payroll', 'bank', 'routine', 'leaves'
  const [activeTab, setActiveTab] = useState('details');

  // Leave & Attendance Inner Tab: 'leave' or 'attendance'
  const [innerLeaveTab, setInnerLeaveTab] = useState('leave');
  const currentCalendarYear = new Date().getFullYear();
  const [selectedAttYear, setSelectedAttYear] = useState(`${currentCalendarYear} / ${currentCalendarYear + 1}`);
  const [attendancePeriod, setAttendancePeriod] = useState('This Year');

  // Sidebar Sub-tab State: 'hostel' or 'transport'
  const [sidebarTab, setSidebarTab] = useState('hostel');

  // Login Details Modal
  const [showLoginModal, setShowLoginModal] = useState(false);

  const loadTeacherDetails = async () => {
    try {
      setLoading(true);
      const res = await fetchTeacherByIdApi(id);
      const data = res?.data?.teacher || res?.data || null;
      if (!data) {
        toast.error('Teacher record not found in the selected campus/branch.');
        navigate('/admin/teachers');
        return;
      }
      setTeacher(data);
      if (data.academic_year_start && data.academic_year_end) {
        const sy = new Date(data.academic_year_start).getFullYear();
        const ey = new Date(data.academic_year_end).getFullYear();
        if (!Number.isNaN(sy) && !Number.isNaN(ey)) {
          setSelectedAttYear(`${sy} / ${ey}`);
        }
      }
    } catch (err) {
      console.error('Failed to load teacher details:', err);
      toast.error(err.response?.data?.message || 'Teacher record not found in the selected campus/branch.');
      navigate('/admin/teachers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      loadTeacherDetails();
    }
    const handleBranchChange = () => {
      if (id) loadTeacherDetails();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [id]);

  const getTeacherAvatarUrl = (t) => {
    const pic = typeof t === 'object' ? t?.picture : t;
    const gender = typeof t === 'object' ? (t?.gender || t?.gender_name) : null;
    const fallbackImage =
      gender === 'Female' || gender === '2' || gender === 2
        ? femaleUser
        : maleUser;

    return resolveImageUrl(pic, fallbackImage);
  };

  const getDocumentFileUrl = (doc) => {
    const raw = doc?.file_url || doc?.attachments || '';
    if (!raw || raw === '#' || String(raw).trim() === '') return '#';
    const cleanPath = String(raw).trim().replace(/^\//, '');
    if (
      cleanPath.startsWith('http://') ||
      cleanPath.startsWith('https://') ||
      cleanPath.startsWith('data:') ||
      cleanPath.startsWith('upload/') ||
      cleanPath.startsWith('teacher/')
    ) {
      return resolveImageUrl(cleanPath, '#');
    }
    return resolveImageUrl(`upload/teacher/attachment/${cleanPath}`, '#');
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
      a.download = fileName || 'teacher_document.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      window.open(fileUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr || dateStr === '0000-00-00 00:00:00' || dateStr === '0000-00-00') return 'N/A';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr).split(' ')[0] || 'N/A';
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return 'N/A';
    }
  };

  const formatSlashDate = (dateStr) => {
    if (!dateStr || dateStr === '0000-00-00 00:00:00' || dateStr === '0000-00-00') return 'N/A';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return String(dateStr).split(' ')[0] || 'N/A';
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return 'N/A';
    }
  };

  if (loading) {
    return (
      <div className="content py-5 text-center">
        <Spinner animation="border" variant="primary" role="status">
          <span className="visually-hidden">Loading...</span>
        </Spinner>
        <p className="mt-2 text-muted mb-0">Loading teacher details...</p>
      </div>
    );
  }

  if (!teacher) {
    return (
      <div className="content py-5 text-center">
        <h5>Teacher not found</h5>
        <Button as={Link} to="/admin/teachers" variant="primary" className="mt-3">
          Back to Teachers
        </Button>
      </div>
    );
  }

  const languages = (teacher.language_known || '')
    .split(/[,/ ]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const address = teacher.address_info || {};
  const bank = teacher.bank_info || {};
  const payroll = teacher.payroll_info || {};
  const social = teacher.social_info || {};
  const transport = teacher.transport_info || {};
  const hostel = teacher.hostel_info || {};
  const documents = teacher.documents || [];

  const rawAssignments =
    Array.isArray(teacher.class_assignments) && teacher.class_assignments.length > 0
      ? teacher.class_assignments
      : teacher.class_name || teacher.subject_name
      ? [
          {
            id: 'default',
            class_id: teacher.class,
            class_name: teacher.class_name || 'N/A',
            subject_id: teacher.subject,
            subject_name: teacher.subject_name || 'N/A',
          },
        ]
      : [];

  const groupedByClass = [];
  const classMap = new Map();
  rawAssignments.forEach((item) => {
    const cName = item.class_name || 'Unassigned Class';
    if (!classMap.has(cName)) {
      const entry = { class_name: cName, subjects: [] };
      classMap.set(cName, entry);
      groupedByClass.push(entry);
    }
    if (item.subject_name && !classMap.get(cName).subjects.includes(item.subject_name)) {
      classMap.get(cName).subjects.push(item.subject_name);
    }
  });

  const iconBoxMdStyle = { width: '40px', height: '40px' };
  const iconBoxSmStyle = { width: '32px', height: '32px' };
  const iconBoxLgStyle = { width: '48px', height: '48px' };
  const iconBoxXsStyle = { width: '22px', height: '22px' };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Teacher Details</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/teachers' }}>
              Teachers
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Teacher Details</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowLoginModal(true)}
            >
              <i className="ti ti-lock me-2"></i>Login Details
            </Button>
            <Button
              as={Link}
              to={`/admin/teachers/edit/${encodeParam(teacher.id)}`}
              variant="primary"
            >
              <i className="ti ti-edit-circle me-2"></i>Edit Teacher
            </Button>
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row className="g-4">
        {/* Teacher Left Sidebar Info */}
        <Col xxl={3} xl={4}>
          {/* Card 1: Avatar & Basic Information */}
          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white">
              <div className="d-flex align-items-center flex-wrap row-gap-3">
                <Avatar
                  src={teacher?.picture}
                  name={`${teacher?.first_name || ''} ${teacher?.last_name || ''}`}
                  size={80}
                  rounded={false}
                  className="me-3 flex-shrink-0 border"
                  style={{ borderRadius: '10px' }}
                />
                <div className="overflow-hidden">
                  <h5 className="mb-1 text-truncate fw-bold">
                    {teacher.first_name} {teacher.last_name}
                  </h5>
                  <p className="text-primary mb-1 fw-semibold">
                    {teacher.teacher_id || (teacher.id ? `T-${teacher.id}` : 'N/A')}
                  </p>
                  <p className="text-muted small mb-0">
                    Joined: {formatDate(teacher.date_of_joining)}
                  </p>
                </div>
              </div>
            </Card.Header>
            <Card.Body>
              <h6 className="mb-3 fw-bold">Basic Information</h6>
              <dl className="row mb-0 small">
                <dt className="col-6 fw-medium text-dark mb-3">Status</dt>
                <dd className="col-6 mb-3">
                  <Badge
                    bg={teacher.status === 1 ? 'success-subtle' : 'danger-subtle'}
                    text={teacher.status === 1 ? 'success' : 'danger'}
                    className={`border ${
                      teacher.status === 1 ? 'border-success-subtle' : 'border-danger-subtle'
                    } d-inline-flex align-items-center mb-1`}
                  >
                    <i
                      className="ti ti-circle-filled me-1"
                      style={{ fontSize: '0.45rem' }}
                    ></i>
                    {teacher.status === 1 ? 'Active' : 'Inactive'}
                  </Badge>
                </dd>

                <dt className="col-6 fw-medium text-dark mb-3">Class Teacher Of</dt>
                <dd className="col-6 mb-3 text-dark">
                  {teacher.class_name
                    ? `${teacher.class_name}${teacher.section_name ? `, ${teacher.section_name}` : ''}`
                    : 'N/A'}
                </dd>

                <dt className="col-6 fw-medium text-dark mb-3">Gender</dt>
                <dd className="col-6 mb-3 text-dark">{teacher.gender_name || 'N/A'}</dd>

                <dt className="col-6 fw-medium text-dark mb-3">Blood Group</dt>
                <dd className="col-6 mb-3 text-dark">{teacher.blood_group_name || 'N/A'}</dd>

                <dt className="col-6 fw-medium text-dark mb-0">Language Known</dt>
                <dd className="col-6 mb-0">
                  {languages.length > 0 ? (
                    languages.map((lang, idx) => (
                      <Badge key={idx} bg="light" text="dark" className="me-1 mb-1 border">
                        {lang}
                      </Badge>
                    ))
                  ) : (
                    <span className="text-muted">N/A</span>
                  )}
                </dd>
              </dl>
            </Card.Body>
          </Card>

          {/* Card 2: Primary Contact Info */}
          <Card className="shadow-sm mb-3">
            <Card.Body>
              <h6 className="mb-3 fw-bold">Primary Contact Info</h6>
              <div className="d-flex align-items-center mb-3">
                <span
                  className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                  style={iconBoxMdStyle}
                >
                  <i className="ti ti-phone fs-6"></i>
                </span>
                <div>
                  <span className="text-dark fw-medium mb-1 d-block small">Phone Number</span>
                  <p className="mb-0 text-dark">{teacher.primary_contact_number || 'N/A'}</p>
                </div>
              </div>
              <div className="d-flex align-items-center">
                <span
                  className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                  style={iconBoxMdStyle}
                >
                  <i className="ti ti-mail fs-6"></i>
                </span>
                <div className="overflow-hidden">
                  <span className="text-dark fw-medium mb-1 d-block small">Email Address</span>
                  <p className="mb-0 text-dark text-truncate" title={teacher.email_address}>
                    {teacher.email_address || 'N/A'}
                  </p>
                </div>
              </div>
            </Card.Body>
          </Card>

          {/* Card 3: PAN Number / ID Number */}
          <Card className="shadow-sm mb-3">
            <Card.Body>
              <h6 className="mb-2 fw-bold">PAN Number / ID Number</h6>
              <div className="text-dark fw-semibold">{teacher.pan_number || 'N/A'}</div>
            </Card.Body>
          </Card>

          {/* Card 4: Hostel & Transportation Tabs */}
          <Card className="shadow-sm mb-3">
            <Card.Body>
              <Tabs
                id="teacher-sidebar-tabs"
                activeKey={sidebarTab}
                onSelect={(k) => k && setSidebarTab(k)}
                className="mb-3"
              >
                <Tab eventKey="hostel" title="Hostel">
                  <div className="d-flex align-items-center mb-2">
                    <span
                      className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                      style={iconBoxMdStyle}
                    >
                      <i className="ti ti-building-fortress fs-6"></i>
                    </span>
                    <div>
                      <h6 className="mb-1 fw-bold">{hostel.hostel_name_label || 'N/A'}</h6>
                      <p className="text-primary mb-0 small">
                        Room No : {hostel.room_number_name || 'N/A'}
                      </p>
                    </div>
                  </div>
                </Tab>

                <Tab eventKey="transport" title="Transportation">
                  <div className="d-flex align-items-center mb-3">
                    <span
                      className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                      style={iconBoxMdStyle}
                    >
                      <i className="ti ti-bus fs-6"></i>
                    </span>
                    <div>
                      <span className="small text-muted mb-1 d-block">Route</span>
                      <p className="text-dark fw-semibold mb-0">
                        {transport.transport_route || 'N/A'}
                      </p>
                    </div>
                  </div>
                  <Row className="g-2">
                    <Col sm={6}>
                      <div className="d-flex align-items-center mb-2">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                          style={iconBoxSmStyle}
                        >
                          <i className="ti ti-bus"></i>
                        </span>
                        <div>
                          <span className="small text-muted d-block">Bus Name</span>
                          <p className="text-dark small fw-semibold mb-0">
                            {transport.bus_name || 'N/A'}
                          </p>
                        </div>
                      </div>
                    </Col>
                    <Col sm={6}>
                      <div className="d-flex align-items-center mb-2">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                          style={iconBoxSmStyle}
                        >
                          <i className="ti ti-bus"></i>
                        </span>
                        <div>
                          <span className="small text-muted d-block">Bus Number</span>
                          <p className="text-dark small fw-semibold mb-0">
                            {transport.bus_number || 'N/A'}
                          </p>
                        </div>
                      </div>
                    </Col>
                    <Col sm={6}>
                      <div className="d-flex align-items-center mb-2">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                          style={iconBoxSmStyle}
                        >
                          <i className="ti ti-location-pin"></i>
                        </span>
                        <div>
                          <span className="small text-muted d-block">Pickup Point</span>
                          <p className="text-dark small fw-semibold mb-0">
                            {transport.pickup_point || 'N/A'}
                          </p>
                        </div>
                      </div>
                    </Col>
                    <Col sm={6}>
                      <div className="d-flex align-items-center mb-2">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                          style={iconBoxSmStyle}
                        >
                          <i className="ti ti-location-pin"></i>
                        </span>
                        <div>
                          <span className="small text-muted d-block">Drop Point</span>
                          <p className="text-dark small fw-semibold mb-0">
                            {transport.drop_point || 'N/A'}
                          </p>
                        </div>
                      </div>
                    </Col>
                  </Row>
                </Tab>
              </Tabs>
            </Card.Body>
          </Card>
        </Col>
        {/* /Teacher Left Sidebar Info */}

        {/* Right Content Area: Tabs and Details */}
        <Col xxl={9} xl={8}>
          <Tabs
            id="teacher-details-tabs"
            activeKey={activeTab}
            onSelect={(k) => k && setActiveTab(k)}
            className="mb-3"
          >
            {/* TAB 1: TEACHER DETAILS */}
            <Tab
              eventKey="details"
              title={
                <span>
                  <i className="ti ti-school me-2"></i>Teacher Details
                </span>
              }
            >
              <Row className="g-4">
                {/* Profile Details Card */}
                <Col xxl={12}>
                  <Card className="shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Profile Details
                      </Card.Title>
                    </Card.Header>
                    <Card.Body>
                      <div className="border rounded p-3 pb-0 bg-light">
                        <Row>
                          <Col sm={6} lg={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Father’s Name</p>
                              <p className="text-muted mb-0">{teacher.father_name || 'N/A'}</p>
                            </div>
                          </Col>
                          <Col sm={6} lg={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Mother Name</p>
                              <p className="text-muted mb-0">{teacher.mother_name || 'N/A'}</p>
                            </div>
                          </Col>
                          <Col sm={6} lg={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">DOB</p>
                              <p className="text-muted mb-0">{formatDate(teacher.date_of_birth)}</p>
                            </div>
                          </Col>
                          <Col sm={6} lg={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Marital Status</p>
                              <p className="text-muted mb-0">
                                {teacher.marital_status_name || 'N/A'}
                              </p>
                            </div>
                          </Col>
                          <Col sm={6} lg={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Qualification</p>
                              <p className="text-muted mb-0">{teacher.qualification || 'N/A'}</p>
                            </div>
                          </Col>
                          <Col sm={6} lg={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Experience</p>
                              <p className="text-muted mb-0">{teacher.work_experience || 'N/A'}</p>
                            </div>
                          </Col>
                        </Row>
                      </div>
                    </Card.Body>
                  </Card>
                </Col>

                {/* Documents Card */}
                <Col xxl={6} className="d-flex">
                  <Card className="flex-fill shadow-sm">
                    <Card.Header className="bg-white d-flex justify-content-between align-items-center">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Documents
                      </Card.Title>
                      <Badge bg="primary">{documents.length} Files</Badge>
                    </Card.Header>
                    <Card.Body>
                      {documents.length > 0 ? (
                        documents.map((doc, idx) => {
                          const docType = doc.document_type_name || 'Document';
                          const fileUrl = getDocumentFileUrl(doc);
                          const rawFileName = doc.file_name || doc.attachments || 'attachment.pdf';

                          return (
                            <div
                              key={doc.id || idx}
                              className="bg-light border rounded d-flex align-items-center justify-content-between mb-3 p-2"
                            >
                              <div className="d-flex align-items-center overflow-hidden me-2">
                                <span
                                  className="bg-white rounded flex-shrink-0 text-danger d-inline-flex align-items-center justify-content-center border"
                                  style={iconBoxMdStyle}
                                >
                                  <i className="ti ti-pdf fs-6"></i>
                                </span>
                                <div className="ms-2 overflow-hidden">
                                  <p className="fw-bold text-dark mb-0 small">{docType}</p>
                                  <small className="text-muted text-truncate d-block">
                                    {rawFileName}
                                  </small>
                                </div>
                              </div>
                              <Stack direction="horizontal" gap={1} className="flex-shrink-0">
                                {fileUrl !== '#' && (
                                  <>
                                    <Button
                                      as="a"
                                      href={fileUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      variant="outline-primary"
                                      size="sm"
                                      title="View in new tab"
                                    >
                                      <i className="ti ti-eye"></i>
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="outline-dark"
                                      size="sm"
                                      title="Download"
                                      onClick={() => handleDownloadFile(fileUrl, rawFileName)}
                                    >
                                      <i className="ti ti-download"></i>
                                    </Button>
                                  </>
                                )}
                              </Stack>
                            </div>
                          );
                        })
                      ) : (
                        <div className="py-3">
                          <NoData
                            title="No Documents Found"
                            message="No documents uploaded for this teacher."
                            imageHeight={70}
                            py={2}
                          />
                        </div>
                      )}
                    </Card.Body>
                  </Card>
                </Col>

                {/* Address Card */}
                <Col xxl={6} className="d-flex">
                  <Card className="flex-fill shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Address
                      </Card.Title>
                    </Card.Header>
                    <Card.Body>
                      <div className="d-flex align-items-center mb-3">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                          style={iconBoxMdStyle}
                        >
                          <i className="ti ti-map-pin-up fs-6"></i>
                        </span>
                        <div>
                          <p className="text-dark fw-medium mb-1">Address 1</p>
                          <p className="text-muted mb-0">
                            {address.address1 || teacher.address1 || 'N/A'}
                          </p>
                        </div>
                      </div>
                      <div className="d-flex align-items-center mb-3">
                        <span
                          className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                          style={iconBoxMdStyle}
                        >
                          <i className="ti ti-map-pins fs-6"></i>
                        </span>
                        <div>
                          <p className="text-dark fw-medium mb-1">Address 2</p>
                          <p className="text-muted mb-0">
                            {address.address2 || teacher.address2 || 'N/A'}
                          </p>
                        </div>
                      </div>
                      <Row className="mt-4 g-2">
                        <Col md={4}>
                          <div className="d-flex align-items-center">
                            <span
                              className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                              style={iconBoxSmStyle}
                            >
                              <i className="ti ti-map-pins"></i>
                            </span>
                            <div>
                              <p className="text-dark fw-medium mb-0 small">City</p>
                              <p className="text-muted small mb-0">
                                {address.city_name || address.city || teacher.city || 'N/A'}
                              </p>
                            </div>
                          </div>
                        </Col>
                        <Col md={4}>
                          <div className="d-flex align-items-center">
                            <span
                              className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                              style={iconBoxSmStyle}
                            >
                              <i className="ti ti-map-pins"></i>
                            </span>
                            <div>
                              <p className="text-dark fw-medium mb-0 small">State</p>
                              <p className="text-muted small mb-0">
                                {address.state_name || address.state || teacher.state || 'N/A'}
                              </p>
                            </div>
                          </div>
                        </Col>
                        <Col md={4}>
                          <div className="d-flex align-items-center">
                            <span
                              className="bg-light border rounded me-2 flex-shrink-0 text-secondary d-inline-flex align-items-center justify-content-center"
                              style={iconBoxSmStyle}
                            >
                              <i className="ti ti-map-pins"></i>
                            </span>
                            <div>
                              <p className="text-dark fw-medium mb-0 small">Country</p>
                              <p className="text-muted small mb-0">
                                {address.country_name ||
                                  address.country ||
                                  teacher.country ||
                                  'N/A'}
                              </p>
                            </div>
                          </div>
                        </Col>
                      </Row>
                    </Card.Body>
                  </Card>
                </Col>

                {/* Previous School Details Card */}
                <Col xxl={12}>
                  <Card className="shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Previous School Details
                      </Card.Title>
                    </Card.Header>
                    <Card.Body className="pb-1">
                      <Row>
                        <Col md={4}>
                          <div className="mb-3">
                            <p className="mb-1 text-dark fw-medium">Previous School Name</p>
                            <p className="text-muted mb-0">
                              {teacher.previous_school_name || 'N/A'}
                            </p>
                          </div>
                        </Col>
                        <Col md={4}>
                          <div className="mb-3">
                            <p className="mb-1 text-dark fw-medium">School Address</p>
                            <p className="text-muted mb-0">
                              {teacher.previous_school_address || 'N/A'}
                            </p>
                          </div>
                        </Col>
                        <Col md={4}>
                          <div className="mb-3">
                            <p className="mb-1 text-dark fw-medium">Phone Number</p>
                            <p className="text-muted mb-0">
                              {teacher.previous_school_phone || 'N/A'}
                            </p>
                          </div>
                        </Col>
                      </Row>
                    </Card.Body>
                  </Card>
                </Col>

                {/* Bank Details Card */}
                <Col xxl={6} className="d-flex">
                  <Card className="flex-fill shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Bank Details
                      </Card.Title>
                    </Card.Header>
                    <Card.Body className="pb-3">
                      <Row className="g-3">
                        <Col md={6}>
                          <p className="mb-1 text-dark fw-medium">Account Name</p>
                          <p className="text-muted mb-0">{bank.account_name || 'N/A'}</p>
                        </Col>
                        <Col md={6}>
                          <p className="mb-1 text-dark fw-medium">Account Number</p>
                          <p className="text-muted mb-0">{bank.account_number || 'N/A'}</p>
                        </Col>
                        <Col md={4}>
                          <p className="mb-1 text-dark fw-medium">Bank Name</p>
                          <p className="text-muted mb-0">{bank.bank_name || 'N/A'}</p>
                        </Col>
                        <Col md={4}>
                          <p className="mb-1 text-dark fw-medium">Branch</p>
                          <p className="text-muted mb-0">{bank.branch_name || 'N/A'}</p>
                        </Col>
                        <Col md={4}>
                          <p className="mb-1 text-dark fw-medium">IFSC</p>
                          <p className="text-muted mb-0">{bank.ifsc_code || 'N/A'}</p>
                        </Col>
                      </Row>
                    </Card.Body>
                  </Card>
                </Col>

                {/* Work Details Card */}
                <Col xxl={6} className="d-flex">
                  <Card className="flex-fill shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Work Details
                      </Card.Title>
                    </Card.Header>
                    <Card.Body className="pb-3">
                      <Row className="g-3">
                        <Col md={4}>
                          <p className="mb-1 text-dark fw-medium">EPF No</p>
                          <p className="text-muted mb-0">{payroll.epf_no || 'N/A'}</p>
                        </Col>
                        <Col md={4}>
                          <p className="mb-1 text-dark fw-medium">Basic Salary</p>
                          <p className="text-muted mb-0">
                            {payroll.basic_salary ? `₹${payroll.basic_salary}` : 'N/A'}
                          </p>
                        </Col>
                        <Col md={4}>
                          <p className="mb-1 text-dark fw-medium">Contract Type</p>
                          <p className="text-muted mb-0">
                            {payroll.contract_type_name || 'N/A'}
                          </p>
                        </Col>
                        <Col md={4}>
                          <p className="mb-1 text-dark fw-medium">Shift</p>
                          <p className="text-muted mb-0">{payroll.shift_name || 'N/A'}</p>
                        </Col>
                        <Col md={8}>
                          <p className="mb-1 text-dark fw-medium">Work Location</p>
                          <p className="text-muted mb-0">{payroll.work_location || 'N/A'}</p>
                        </Col>
                      </Row>
                    </Card.Body>
                  </Card>
                </Col>

                {/* Social Media Card */}
                <Col xxl={12}>
                  <Card className="shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Social Media
                      </Card.Title>
                    </Card.Header>
                    <Card.Body className="pb-3">
                      <Row className="row-cols-xxl-5 row-cols-xl-3 row-cols-md-2 g-3">
                        <Col>
                          <p className="mb-1 text-dark fw-medium">Facebook</p>
                          <p className="text-muted mb-0 text-truncate">
                            {social.facebook_link || 'N/A'}
                          </p>
                        </Col>
                        <Col>
                          <p className="mb-1 text-dark fw-medium">Twitter</p>
                          <p className="text-muted mb-0 text-truncate">
                            {social.twitter_link || 'N/A'}
                          </p>
                        </Col>
                        <Col>
                          <p className="mb-1 text-dark fw-medium">LinkedIn</p>
                          <p className="text-muted mb-0 text-truncate">
                            {social.linkedin_link || 'N/A'}
                          </p>
                        </Col>
                        <Col>
                          <p className="mb-1 text-dark fw-medium">YouTube</p>
                          <p className="text-muted mb-0 text-truncate">
                            {social.youtube_link || 'N/A'}
                          </p>
                        </Col>
                        <Col>
                          <p className="mb-1 text-dark fw-medium">Instagram</p>
                          <p className="text-muted mb-0 text-truncate">
                            {social.instagram_link || 'N/A'}
                          </p>
                        </Col>
                      </Row>
                    </Card.Body>
                  </Card>
                </Col>

                {/* Note Card */}
                <Col xxl={12}>
                  <Card className="shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Note
                      </Card.Title>
                    </Card.Header>
                    <Card.Body>
                      <p className="text-muted mb-0">
                        {teacher.notes || 'No notes available.'}
                      </p>
                    </Card.Body>
                  </Card>
                </Col>
              </Row>
            </Tab>

            {/* TAB 2: ASSIGNED CLASSES & SUBJECTS */}
            <Tab
              eventKey="classes"
              title={
                <span>
                  <i className="ti ti-book me-2"></i>Classes &amp; Subjects
                </span>
              }
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="fw-bold mb-0">
                    Assigned Classes &amp; Subjects
                  </Card.Title>
                  <Badge bg="primary">
                    {groupedByClass.length} {groupedByClass.length === 1 ? 'Class' : 'Classes'}
                  </Badge>
                </Card.Header>
                <Card.Body>
                  {groupedByClass.length > 0 ? (
                    <Row className="g-3">
                      {groupedByClass.map((grp, idx) => (
                        <Col key={grp.class_name || idx} md={6} lg={4} className="d-flex">
                          <div className="border rounded p-3 bg-light flex-fill">
                            <div className="d-flex align-items-center mb-2 pb-2 border-bottom">
                              <span
                                className="bg-primary-subtle text-primary rounded me-2 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                                style={iconBoxSmStyle}
                              >
                                <i className="ti ti-chalkboard fs-6"></i>
                              </span>
                              <div>
                                <span className="text-muted small d-block">Class</span>
                                <h6 className="fw-bold text-dark mb-0">{grp.class_name}</h6>
                              </div>
                            </div>
                            <div>
                              <span className="text-dark fw-medium small d-block mb-2">
                                Assigned Subjects ({grp.subjects.length})
                              </span>
                              {grp.subjects.length > 0 ? (
                                <div className="d-flex flex-wrap gap-1">
                                  {grp.subjects.map((subName, sIdx) => (
                                    <Badge
                                      key={sIdx}
                                      bg="white"
                                      text="dark"
                                      className="border px-2 py-1 fw-medium"
                                    >
                                      <i className="ti ti-book-2 text-primary me-1"></i>
                                      {subName}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted small">N/A</span>
                              )}
                            </div>
                          </div>
                        </Col>
                      ))}
                    </Row>
                  ) : (
                    <div className="py-3">
                      <NoData
                        title="No Classes or Subjects Assigned"
                        message="No classes or subjects have been assigned to this teacher yet."
                        imageHeight={80}
                        py={2}
                      />
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Tab>

            {/* TAB 3: PAYROLL */}
            <Tab
              eventKey="payroll"
              title={
                <span>
                  <i className="ti ti-table-options me-2"></i>Payroll
                </span>
              }
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="fw-bold mb-0">
                    Payroll Details
                  </Card.Title>
                </Card.Header>
                <Card.Body className="pb-1">
                  <Row>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">EPF No</p>
                        <p className="text-muted mb-0">{payroll.epf_no || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Basic Salary</p>
                        <p className="text-muted mb-0">{payroll.basic_salary || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Contract Type</p>
                        <p className="text-muted mb-0">{payroll.contract_type_name || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Work Shift</p>
                        <p className="text-muted mb-0">{payroll.shift_name || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Work Location</p>
                        <p className="text-muted mb-0">{payroll.work_location || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Date of Leaving</p>
                        <p className="text-muted mb-0">{formatDate(payroll.date_of_leaving)}</p>
                      </div>
                    </Col>
                  </Row>
                </Card.Body>
              </Card>
            </Tab>

            {/* TAB 4: BANK ACCOUNT */}
            <Tab
              eventKey="bank"
              title={
                <span>
                  <i className="ti ti-table-options me-2"></i>Bank Account Detail
                </span>
              }
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="fw-bold mb-0">
                    Bank Details
                  </Card.Title>
                </Card.Header>
                <Card.Body className="pb-1">
                  <Row>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Account Name</p>
                        <p className="text-muted mb-0">{bank.account_name || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Account Number</p>
                        <p className="text-muted mb-0">{bank.account_number || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Bank Name</p>
                        <p className="text-muted mb-0">{bank.bank_name || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">Branch</p>
                        <p className="text-muted mb-0">{bank.branch_name || 'N/A'}</p>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="mb-3">
                        <p className="mb-1 text-dark fw-medium">IFSC</p>
                        <p className="text-muted mb-0">{bank.ifsc_code || 'N/A'}</p>
                      </div>
                    </Col>
                  </Row>
                </Card.Body>
              </Card>
            </Tab>

            {/* TAB 5: ROUTINE */}
            <Tab
              eventKey="routine"
              title={
                <span>
                  <i className="ti ti-table-options me-2"></i>Routine
                </span>
              }
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="fw-bold mb-0">
                    Time Table
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <div className="d-flex flex-nowrap overflow-auto pb-2">
                    {teacher.routine_schedule && teacher.routine_schedule.length > 0 ? (
                      teacher.routine_schedule.map((day) => (
                        <div
                          key={day.day_id}
                          className="d-flex flex-column me-4 flex-fill"
                          style={{ minWidth: '220px' }}
                        >
                          <div className="mb-3">
                            <h6 className="fw-bold text-dark">{day.day_name}</h6>
                          </div>
                          {day.classes && day.classes.length > 0 ? (
                            day.classes.map((cls) => (
                              <div
                                key={cls.id}
                                className="rounded p-3 mb-4 border bg-white shadow-sm"
                              >
                                <div className="pb-2 border-bottom">
                                  <Badge
                                    bg="primary-subtle"
                                    text="primary"
                                    className="border border-primary-subtle text-nowrap fw-semibold"
                                  >
                                    {cls.period_name || 'N/A'}
                                  </Badge>
                                </div>
                                <span className="text-dark d-block py-2 small fw-medium">
                                  Class :{' '}
                                  {cls.class_name
                                    ? `${cls.class_name}, ${cls.section_name}`
                                    : 'N/A'}
                                </span>
                                <span className="text-dark d-block pb-2 small">
                                  Subject : {cls.subject_name || 'N/A'}
                                </span>
                                {cls.time_range && (
                                  <p className="text-dark mb-0 small">
                                    <i className="ti ti-clock me-1 text-muted"></i>
                                    {cls.time_range}
                                  </p>
                                )}
                              </div>
                            ))
                          ) : (
                            <div
                              className="rounded p-3 mb-4 border text-center text-muted bg-light"
                              style={{ borderStyle: 'dashed' }}
                            >
                              <p className="mb-0 small">No classes</p>
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="py-4 text-center text-muted w-100">
                        <NoData
                          title="No Routine Found"
                          message="No routine timetable found for this teacher."
                          imageHeight={90}
                          py={3}
                        />
                      </div>
                    )}
                  </div>
                </Card.Body>
              </Card>
            </Tab>

            {/* TAB 6: LEAVE & ATTENDANCE */}
            <Tab
              eventKey="leaves"
              title={
                <span>
                  <i className="ti ti-calendar-due me-2"></i>Leave &amp; Attendance
                </span>
              }
            >
              <Card className="shadow-sm mb-4">
                <Card.Body className="py-3">
                  <Nav
                    variant="pills"
                    activeKey={innerLeaveTab}
                    onSelect={(k) => k && setInnerLeaveTab(k)}
                    className="gap-2"
                  >
                    <Nav.Item>
                      <Nav.Link eventKey="leave">Leaves</Nav.Link>
                    </Nav.Item>
                    <Nav.Item>
                      <Nav.Link eventKey="attendance">Attendance</Nav.Link>
                    </Nav.Item>
                  </Nav>
                </Card.Body>
              </Card>

              {/* Leave Sub-Tab */}
              {innerLeaveTab === 'leave' && (
                <div>
                  <Row className="g-3 mb-3">
                    {teacher.leave_types && teacher.leave_types.length > 0 ? (
                      teacher.leave_types.map((lt) => (
                        <Col key={lt.id} lg={6} xxl={3} className="d-flex">
                          <Card className="flex-fill shadow-sm">
                            <Card.Body>
                              <h6 className="mb-2 fw-bold">
                                {lt.leave_name} ({lt.total_leaves})
                              </h6>
                              <div className="d-flex align-items-center flex-wrap">
                                <p className="border-end pe-2 me-2 mb-0 text-muted small">
                                  Used : {lt.used_leaves}
                                </p>
                                <p className="mb-0 text-success fw-semibold small">
                                  Available : {lt.available_leaves}
                                </p>
                              </div>
                            </Card.Body>
                          </Card>
                        </Col>
                      ))
                    ) : (
                      <Col xs={12}>
                        <Alert variant="light" className="border mb-0">
                          No leave categories configured.
                        </Alert>
                      </Col>
                    )}
                  </Row>

                  <Card className="shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="fw-bold mb-0">
                        Leaves
                      </Card.Title>
                    </Card.Header>
                    <Card.Body className="p-0">
                      <Table striped bordered hover responsive className="align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Sl No.</th>
                            <th>Leave Type</th>
                            <th>Leave Date</th>
                            <th>Duration</th>
                            <th>Applied On</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {teacher.leave_history && teacher.leave_history.length > 0 ? (
                            teacher.leave_history.map((rec, idx) => {
                              const firstDate = formatSlashDate(
                                rec.first_leave_date || rec.created_at
                              );
                              const lastDate = formatSlashDate(
                                rec.last_leave_date || rec.created_at
                              );
                              const dateRangeText =
                                firstDate === lastDate
                                  ? `${firstDate} - ${lastDate}`
                                  : `${firstDate} - ${lastDate}`;
                              const daysCount =
                                rec.all_leave_date?.length || Number(rec.duration) || 1;
                              const durationBadge =
                                rec.duration === 1
                                  ? 'Full Day'
                                  : rec.duration === 2
                                  ? 'Half Day'
                                  : 'Multiple';

                              return (
                                <tr key={rec.id || idx}>
                                  <td>{idx + 1}</td>
                                  <td className="fw-semibold text-dark">
                                    {rec.leave_name || 'Leave'}
                                  </td>
                                  <td>{dateRangeText}</td>
                                  <td>
                                    <Badge bg="secondary">{durationBadge}</Badge>
                                    <div className="text-muted small">{daysCount} days</div>
                                  </td>
                                  <td>{formatSlashDate(rec.created_at)}</td>
                                  <td>
                                    {rec.all_leave_date && rec.all_leave_date.length > 0 ? (
                                      rec.all_leave_date.map((ld, lIdx) => (
                                        <Badge
                                          key={ld.id || lIdx}
                                          bg={
                                            ld.status === 2
                                              ? 'success'
                                              : ld.status === 3
                                              ? 'danger'
                                              : 'warning'
                                          }
                                          text={ld.status === 2 || ld.status === 3 ? undefined : 'dark'}
                                          className="d-inline-flex align-items-center me-1 mb-1"
                                        >
                                          {formatSlashDate(ld.date)}
                                        </Badge>
                                      ))
                                    ) : (
                                      <Badge
                                        bg="warning"
                                        text="dark"
                                        className="d-inline-flex align-items-center"
                                      >
                                        {formatSlashDate(rec.created_at)}
                                      </Badge>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td colSpan={6} className="text-center py-4">
                                <NoData
                                  title="No Leave Applications Found"
                                  message="No leave applications recorded."
                                  imageHeight={80}
                                  py={2}
                                />
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </Table>
                    </Card.Body>
                  </Card>
                </div>
              )}

              {/* Attendance Sub-Tab */}
              {innerLeaveTab === 'attendance' && (
                <div>
                  <Card className="shadow-sm mb-4">
                    <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
                      <Card.Title as="h5" className="mb-0 fw-bold">
                        Attendance
                      </Card.Title>
                      <Stack direction="horizontal" gap={2} className="flex-wrap">
                        {teacher.attendance_summary?.last_updated && (
                          <span className="text-muted small">
                            Last Updated on : {formatDate(teacher.attendance_summary.last_updated)}
                          </span>
                        )}
                        <Button
                          type="button"
                          variant="outline-primary"
                          size="sm"
                          onClick={loadTeacherDetails}
                          title="Refresh Attendance"
                        >
                          <i className="ti ti-refresh-dot"></i>
                        </Button>
                        <Badge bg="light" text="dark" className="border py-2 px-3 fw-normal">
                          <i className="ti ti-calendar-due me-2 text-primary"></i>Year :{' '}
                          {selectedAttYear}
                        </Badge>
                      </Stack>
                    </Card.Header>
                    <Card.Body>
                      <Row className="g-3">
                        {/* Total Present */}
                        <Col md={6} xxl={3} className="d-flex">
                          <div className="d-flex align-items-center rounded border p-3 flex-fill bg-light">
                            <span
                              className="bg-success-subtle rounded me-2 flex-shrink-0 text-success d-inline-flex align-items-center justify-content-center"
                              style={iconBoxLgStyle}
                            >
                              <i className="ti ti-user-check fs-4"></i>
                            </span>
                            <div className="ms-2">
                              <p className="mb-1 text-muted small">Total Present</p>
                              <h5 className="fw-bold mb-0 text-dark">
                                {String(teacher.attendance_summary?.total_present || 0).padStart(
                                  2,
                                  '0'
                                )}
                              </h5>
                            </div>
                          </div>
                        </Col>

                        {/* Total Absent */}
                        <Col md={6} xxl={3} className="d-flex">
                          <div className="d-flex align-items-center rounded border p-3 flex-fill bg-light">
                            <span
                              className="bg-danger-subtle rounded me-2 flex-shrink-0 text-danger d-inline-flex align-items-center justify-content-center"
                              style={iconBoxLgStyle}
                            >
                              <i className="ti ti-user-x fs-4"></i>
                            </span>
                            <div className="ms-2">
                              <p className="mb-1 text-muted small">Total Absent</p>
                              <h5 className="fw-bold mb-0 text-dark">
                                {String(teacher.attendance_summary?.total_absent || 0).padStart(
                                  2,
                                  '0'
                                )}
                              </h5>
                            </div>
                          </div>
                        </Col>

                        {/* Half Day */}
                        <Col md={6} xxl={3} className="d-flex">
                          <div className="d-flex align-items-center rounded border p-3 flex-fill bg-light">
                            <span
                              className="bg-info-subtle rounded me-2 flex-shrink-0 text-info d-inline-flex align-items-center justify-content-center"
                              style={iconBoxLgStyle}
                            >
                              <i className="ti ti-calendar-event fs-4"></i>
                            </span>
                            <div className="ms-2">
                              <p className="mb-1 text-muted small">Half Day</p>
                              <h5 className="fw-bold mb-0 text-dark">
                                {String(teacher.attendance_summary?.half_day || 0).padStart(2, '0')}
                              </h5>
                            </div>
                          </div>
                        </Col>

                        {/* Late to School */}
                        <Col md={6} xxl={3} className="d-flex">
                          <div className="d-flex align-items-center rounded border p-3 flex-fill bg-light">
                            <span
                              className="bg-warning-subtle rounded me-2 flex-shrink-0 text-warning d-inline-flex align-items-center justify-content-center"
                              style={iconBoxLgStyle}
                            >
                              <i className="ti ti-clock-x fs-4"></i>
                            </span>
                            <div className="ms-2">
                              <p className="mb-1 text-muted small">Late</p>
                              <h5 className="fw-bold mb-0 text-dark">
                                {String(teacher.attendance_summary?.late || 0).padStart(2, '0')}
                              </h5>
                            </div>
                          </div>
                        </Col>
                      </Row>
                    </Card.Body>
                  </Card>

                  {/* Attendance 31x12 Grid Card */}
                  <Card className="shadow-sm">
                    <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
                      <Card.Title as="h5" className="mb-0 fw-bold">
                        Leave &amp; Attendance
                      </Card.Title>
                      <Stack direction="horizontal" gap={2} className="flex-wrap">
                        <Dropdown>
                          <Dropdown.Toggle
                            variant="outline-secondary"
                            size="sm"
                            id="teacher-attendance-period-dropdown"
                          >
                            <i className="ti ti-calendar-due me-2 text-primary"></i>
                            {attendancePeriod}
                          </Dropdown.Toggle>
                          <Dropdown.Menu className="shadow-sm">
                            <Dropdown.Item
                              active={attendancePeriod === 'This Year'}
                              onClick={() => setAttendancePeriod('This Year')}
                            >
                              This Year
                            </Dropdown.Item>
                            <Dropdown.Item
                              active={attendancePeriod === 'This Month'}
                              onClick={() => setAttendancePeriod('This Month')}
                            >
                              This Month
                            </Dropdown.Item>
                            <Dropdown.Item
                              active={attendancePeriod === 'This Week'}
                              onClick={() => setAttendancePeriod('This Week')}
                            >
                              This Week
                            </Dropdown.Item>
                          </Dropdown.Menu>
                        </Dropdown>

                        <Dropdown align="end">
                          <Dropdown.Toggle
                            variant="outline-secondary"
                            size="sm"
                            id="teacher-attendance-export-dropdown"
                          >
                            <i className="ti ti-file-export me-2"></i>Export
                          </Dropdown.Toggle>
                          <Dropdown.Menu className="shadow-sm">
                            <Dropdown.Item>
                              <i className="ti ti-file-type-xls me-2 text-success"></i>Export as
                              Excel
                            </Dropdown.Item>
                          </Dropdown.Menu>
                        </Dropdown>
                      </Stack>
                    </Card.Header>
                    <Card.Body className="p-0 py-3">
                      {/* Legend Pills */}
                      <div className="px-3">
                        <div className="d-flex align-items-center flex-wrap gap-2 mb-3">
                          <div className="d-flex align-items-center bg-white border rounded px-3 py-1">
                            <span
                              className="bg-success rounded me-2 flex-shrink-0 text-white d-inline-flex align-items-center justify-content-center"
                              style={iconBoxXsStyle}
                            >
                              <i className="ti ti-checks small"></i>
                            </span>
                            <span className="text-dark small fw-semibold">Present</span>
                          </div>
                          <div className="d-flex align-items-center bg-white border rounded px-3 py-1">
                            <span
                              className="bg-danger rounded me-2 flex-shrink-0 text-white d-inline-flex align-items-center justify-content-center"
                              style={iconBoxXsStyle}
                            >
                              <i className="ti ti-x small"></i>
                            </span>
                            <span className="text-dark small fw-semibold">Absent</span>
                          </div>
                          <div className="d-flex align-items-center bg-white border rounded px-3 py-1">
                            <span
                              className="bg-warning rounded me-2 flex-shrink-0 text-white d-inline-flex align-items-center justify-content-center"
                              style={iconBoxXsStyle}
                            >
                              <i className="ti ti-clock-x small"></i>
                            </span>
                            <span className="text-dark small fw-semibold">Late</span>
                          </div>
                          <div className="d-flex align-items-center bg-white border rounded px-3 py-1">
                            <span
                              className="bg-dark rounded me-2 flex-shrink-0 text-white d-inline-flex align-items-center justify-content-center"
                              style={iconBoxXsStyle}
                            >
                              <i className="ti ti-calendar-event small"></i>
                            </span>
                            <span className="text-dark small fw-semibold">Halfday</span>
                          </div>
                          <div className="d-flex align-items-center bg-white border rounded px-3 py-1">
                            <span
                              className="bg-info rounded me-2 flex-shrink-0 text-white d-inline-flex align-items-center justify-content-center"
                              style={iconBoxXsStyle}
                            >
                              <i className="ti ti-calendar-event small"></i>
                            </span>
                            <span className="text-dark small fw-semibold">Holiday</span>
                          </div>
                        </div>
                      </div>

                      {/* Attendance Matrix Table */}
                      <Table
                        striped
                        bordered
                        hover
                        responsive
                        size="sm"
                        className="text-center mb-0 align-middle"
                      >
                        <thead className="table-light">
                          <tr>
                            <th style={{ width: '90px' }}>
                              Date <span className="text-muted">|</span> Month
                            </th>
                            {[
                              'Jan',
                              'Feb',
                              'Mar',
                              'Apr',
                              'May',
                              'Jun',
                              'Jul',
                              'Aug',
                              'Sep',
                              'Oct',
                              'Nov',
                              'Dec',
                            ].map((m) => (
                              <th key={m}>{m}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                            <tr key={day}>
                              <td className="fw-semibold text-dark bg-light">{day}</td>
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((mNum) => {
                                const statusVal = teacher.attendance_matrix?.[day]?.[mNum];
                                const pillStyle = {
                                  margin: '0 auto',
                                  width: '8px',
                                  height: '15px',
                                  borderRadius: '5px',
                                  display: 'block',
                                };
                                if (statusVal === 1) {
                                  return (
                                    <td key={mNum}>
                                      <span
                                        className="bg-success"
                                        style={pillStyle}
                                        title="Present"
                                      ></span>
                                    </td>
                                  );
                                } else if (statusVal === 0) {
                                  return (
                                    <td key={mNum}>
                                      <span
                                        className="bg-danger"
                                        style={pillStyle}
                                        title="Absent"
                                      ></span>
                                    </td>
                                  );
                                } else if (statusVal === 2) {
                                  return (
                                    <td key={mNum}>
                                      <span
                                        className="bg-warning"
                                        style={pillStyle}
                                        title="Late"
                                      ></span>
                                    </td>
                                  );
                                } else if (statusVal === 3) {
                                  return (
                                    <td key={mNum}>
                                      <span
                                        className="bg-dark"
                                        style={pillStyle}
                                        title="Halfday"
                                      ></span>
                                    </td>
                                  );
                                }
                                return (
                                  <td key={mNum} className="text-muted small">
                                    -
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    </Card.Body>
                  </Card>
                </div>
              )}
            </Tab>
          </Tabs>
        </Col>
      </Row>

      {/* Login Details Modal */}
      <Modal
        show={showLoginModal}
        onHide={() => setShowLoginModal(false)}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Teacher Portal Login Credentials
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="bg-light p-3 rounded border mb-0">
            <div className="mb-2">
              <small className="text-muted d-block">Portal Username / Teacher ID</small>
              <strong className="text-dark fs-6">
                {teacher.teacher_id || (teacher.id ? `T-${teacher.id}` : 'N/A')}
              </strong>
            </div>
            <div className="mb-2">
              <small className="text-muted d-block">Login Email</small>
              <strong className="text-dark">{teacher.email_address || 'N/A'}</strong>
            </div>
            <div className="mb-2">
              <small className="text-muted d-block">Primary Contact Phone</small>
              <strong className="text-dark">{teacher.primary_contact_number || 'N/A'}</strong>
            </div>
            <div>
              <small className="text-muted d-block">Account Status</small>
              <Badge
                bg={teacher.status === 1 ? 'success-subtle' : 'danger-subtle'}
                text={teacher.status === 1 ? 'success' : 'danger'}
                className="border"
              >
                {teacher.status === 1 ? 'Active & Allowed to Login' : 'Inactive / Suspended'}
              </Badge>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setShowLoginModal(false)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default TeacherDetails;
