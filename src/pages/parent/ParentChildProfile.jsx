import { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Card, Col, Row, Spinner } from 'react-bootstrap';
import { fetchChildProfileApi } from '../../api/parentChild.api';
import Avatar from '../../components/common/Avatar';

const ParentChildProfile = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async () => {
    if (!activeChild?.id) return;
    try {
      setLoading(true);
      const res = await fetchChildProfileApi(activeChild.id);
      const childData = res?.data?.data || res?.data?.student || res?.data || null;
      if (childData) {
        setStudent(childData);
      }
    } catch (e) {
      console.error('Failed to load child profile:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [activeChild?.id]);

  const currentChild = student || activeChild;

  const fullName =
    currentChild?.full_name ||
    `${currentChild?.first_name || ''} ${currentChild?.last_name || ''}`.trim() ||
    'Student';

  const formatDate = (dateVal) => {
    if (!dateVal) return 'N/A';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return dateVal;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateVal;
    }
  };

  const className = currentChild?.class_name || '-';
  const sectionName = currentChild?.section_name || '-';
  const rollNumber = currentChild?.roll_number || '-';
  const admNo = currentChild?.admission_number || '-';
  const gender = currentChild?.gender_name || currentChild?.gender || '-';
  const dob = formatDate(currentChild?.date_of_birth || currentChild?.dob);
  const bloodGroup = currentChild?.blood_group_name || currentChild?.blood_group || '-';
  const house = currentChild?.house_name || currentChild?.house || currentChild?.school_house || 'N/A';
  const religion = currentChild?.religion_name || currentChild?.religion || 'N/A';
  const caste = currentChild?.caste || '';
  const category = currentChild?.category_name || currentChild?.category || 'General';
  const motherTongue = currentChild?.mother_tongue_name || currentChild?.mother_tongue || '-';
  const languagesKnown = currentChild?.languages_known || currentChild?.language_known || 'N/A';
  const contactPhone =
    currentChild?.primary_contact_number ||
    currentChild?.phone ||
    currentChild?.mobile ||
    '-';
  const contactEmail =
    currentChild?.email_address ||
    currentChild?.email ||
    '-';

  const isActiveStudent = Number(currentChild?.student_status ?? currentChild?.status) === 1;

  return (
    <div className="content">
      {/* Student Profile Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3 p-md-4">
          <div className="d-md-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center mb-3 mb-md-0">
              <Avatar
                src={currentChild?.picture}
                name={fullName}
                size={64}
                rounded={true}
                className="rounded-circle border border-2 border-primary border-opacity-25 flex-shrink-0 me-3"
              />
              <div>
                <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                  <h5 className="fw-bold text-dark mb-0">{fullName}</h5>
                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                    <i className="ti ti-id-badge me-1"></i>Adm: {admNo}
                  </Badge>
                  {currentChild && (
                    <Badge
                      bg={isActiveStudent ? 'success-subtle' : 'danger-subtle'}
                      text={isActiveStudent ? 'success-emphasis' : 'danger-emphasis'}
                      className={`border d-inline-flex align-items-center ${
                        isActiveStudent ? 'border-success-subtle' : 'border-danger-subtle'
                      }`}
                    >
                      <span
                        className={`rounded-circle me-1 ${isActiveStudent ? 'bg-success' : 'bg-danger'}`}
                        style={{ width: '6px', height: '6px' }}
                      ></span>
                      {isActiveStudent ? 'Active' : 'Inactive'}
                    </Badge>
                  )}
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 small text-muted">
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-school me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName !== '-' ? `(${sectionName})` : ''}
                    </strong>
                  </span>
                  <span className="text-muted opacity-50">&bull;</span>
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-list-numbers me-1 text-info"></i>
                    Roll No: <strong className="text-dark ms-1">{rollNumber}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="d-flex gap-2 align-items-center">
              <Link
                to="/parent/dashboard"
                className="btn btn-outline-secondary btn-sm fw-semibold d-inline-flex align-items-center"
              >
                <i className="ti ti-arrow-left me-1"></i> Back to Dashboard
              </Link>
            </div>
          </div>
        </Card.Body>
      </Card>

      {loading ? (
        <Card className="shadow-sm text-center py-5">
          <Card.Body>
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span className="text-muted fw-semibold">Loading student profile...</span>
          </Card.Body>
        </Card>
      ) : (
        <Row className="g-4">
          {/* Left Column: Personal Details */}
          <Col lg={8}>
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between">
                <Card.Title as="h5" className="fw-bold text-dark mb-0">
                  <i className="ti ti-user me-2 text-primary"></i>Basic Personal Information
                </Card.Title>
              </Card.Header>
              <Card.Body className="p-4">
                <Row className="g-3">
                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-hash me-1 text-muted"></i>Roll Number
                      </small>
                      <strong className="text-dark">{rollNumber}</strong>
                    </div>
                  </Col>

                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-gender-bigender me-1 text-muted"></i>Gender
                      </small>
                      <strong className="text-dark">{gender}</strong>
                    </div>
                  </Col>

                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-cake me-1 text-muted"></i>Date of Birth
                      </small>
                      <strong className="text-dark">{dob}</strong>
                    </div>
                  </Col>

                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-droplet me-1 text-danger"></i>Blood Group
                      </small>
                      <strong className="text-dark">{bloodGroup}</strong>
                    </div>
                  </Col>

                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-home me-1 text-info"></i>School House
                      </small>
                      <strong className="text-dark">{house}</strong>
                    </div>
                  </Col>

                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-pray me-1 text-warning"></i>Religion
                      </small>
                      <strong className="text-dark">{religion}</strong>
                    </div>
                  </Col>

                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-layers-intersect me-1 text-secondary"></i>Caste / Category
                      </small>
                      <strong className="text-dark">
                        {caste ? `${caste} / ` : ''}
                        {category}
                      </strong>
                    </div>
                  </Col>

                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-language me-1 text-success"></i>Mother Tongue
                      </small>
                      <strong className="text-dark">{motherTongue}</strong>
                    </div>
                  </Col>

                  <Col sm={6} md={4}>
                    <div className="p-3 bg-light rounded-3 border h-100">
                      <small className="text-muted text-uppercase fw-bold d-block mb-1">
                        <i className="ti ti-messages me-1 text-primary"></i>Languages Known
                      </small>
                      <strong className="text-dark">{languagesKnown}</strong>
                    </div>
                  </Col>
                </Row>
              </Card.Body>
            </Card>
          </Col>

          {/* Right Column: Contact & Quick Links */}
          <Col lg={4}>
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between">
                <Card.Title as="h5" className="fw-bold text-dark mb-0">
                  <i className="ti ti-address-book me-2 text-success"></i>Contact Details
                </Card.Title>
              </Card.Header>
              <Card.Body className="p-4">
                <div className="d-flex align-items-center p-3 bg-light rounded-3 border mb-3">
                  <div
                    className="rounded-circle bg-success-subtle text-success-emphasis me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-phone fs-5"></i>
                  </div>
                  <div className="overflow-hidden">
                    <small className="text-muted text-uppercase fw-bold d-block">
                      Primary Contact Number
                    </small>
                    <strong className="text-dark text-truncate d-block">{contactPhone}</strong>
                  </div>
                </div>

                <div className="d-flex align-items-center p-3 bg-light rounded-3 border">
                  <div
                    className="rounded-circle bg-primary-subtle text-primary-emphasis me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-mail fs-5"></i>
                  </div>
                  <div className="overflow-hidden">
                    <small className="text-muted text-uppercase fw-bold d-block">Email Address</small>
                    <strong className="text-dark text-truncate d-block">{contactEmail}</strong>
                  </div>
                </div>
              </Card.Body>
            </Card>

            {/* Quick Actions Card */}
            <Card className="shadow-sm">
              <Card.Header className="bg-white py-3">
                <Card.Title as="h5" className="fw-bold text-dark mb-0">
                  <i className="ti ti-adjustments me-2 text-info"></i>Student Quick Portal
                </Card.Title>
              </Card.Header>
              <Card.Body className="p-3">
                <div className="d-grid gap-2">
                  <Link
                    to="/parent/fees"
                    className="btn btn-outline-warning text-dark fw-semibold text-start p-2 d-flex align-items-center justify-content-between"
                  >
                    <span>
                      <i className="ti ti-wallet me-2 text-warning"></i>Fee Invoices &amp; Payments
                    </span>
                    <i className="ti ti-chevron-right small text-muted"></i>
                  </Link>
                  <Link
                    to="/parent/attendance"
                    className="btn btn-outline-primary fw-semibold text-start p-2 d-flex align-items-center justify-content-between"
                  >
                    <span>
                      <i className="ti ti-calendar-check me-2"></i>Attendance Records
                    </span>
                    <i className="ti ti-chevron-right small text-muted"></i>
                  </Link>
                  <Link
                    to="/parent/results"
                    className="btn btn-outline-success fw-semibold text-start p-2 d-flex align-items-center justify-content-between"
                  >
                    <span>
                      <i className="ti ti-certificate me-2"></i>Exam Results &amp; Grades
                    </span>
                    <i className="ti ti-chevron-right small text-muted"></i>
                  </Link>
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default ParentChildProfile;
