import { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Alert, Badge, Card, Col, Row, Spinner } from 'react-bootstrap';
import { fetchChildTransportApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';

const ParentTransport = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [transport, setTransport] = useState(null);

  useEffect(() => {
    const loadTransport = async () => {
      if (!activeChild?.id) return;
      try {
        setLoading(true);
        const res = await fetchChildTransportApi(activeChild.id);
        const data = res?.data?.data || res?.data || null;
        setTransport(data);
      } catch (err) {
        console.error('Failed to load transport details:', err);
        setTransport(null);
      } finally {
        setLoading(false);
      }
    };

    loadTransport();
  }, [activeChild?.id]);

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || '-';
  const className = activeChild?.class_name || '-';
  const sectionName = activeChild?.section_name || '-';
  const rollNumber = activeChild?.roll_number || '-';

  return (
    <div className="content">
      {/* Student Profile Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3 p-md-4">
          <div className="d-md-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center mb-3 mb-md-0">
              <Avatar
                src={photo}
                name={fullName}
                size={60}
                rounded={true}
                className="rounded-circle border border-2 border-primary border-opacity-25 flex-shrink-0 me-3"
              />
              <div>
                <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                  <h5 className="fw-bold text-dark mb-0">{fullName}</h5>
                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                    <i className="ti ti-id-badge me-1"></i>Adm: {admNo}
                  </Badge>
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

            <div className="d-flex gap-2">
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

      {/* Main Transport Content */}
      {loading ? (
        <Card className="shadow-sm text-center py-5">
          <Card.Body className="text-muted">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span className="fw-semibold">Loading transport details...</span>
          </Card.Body>
        </Card>
      ) : !transport ? (
        <Card className="shadow-sm text-center py-5">
          <Card.Body>
            <div
              className="mx-auto mb-3 d-inline-flex align-items-center justify-content-center rounded-circle bg-primary-subtle text-primary-emphasis"
              style={{ width: '72px', height: '72px' }}
            >
              <i className="ti ti-bus fs-1"></i>
            </div>
            <p className="text-muted fw-semibold mb-0 mx-auto" style={{ maxWidth: '420px' }}>
              No transport facility assigned to this student.
            </p>
          </Card.Body>
        </Card>
      ) : (
        <>
          {/* Journey Overview Visual Banner */}
          <Card className="shadow-sm mb-4 overflow-hidden">
            <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <Card.Title as="h5" className="fw-bold text-dark mb-0 d-flex align-items-center">
                <i className="ti ti-bus me-2 text-primary"></i>
                Transport &amp; Bus Route Details
              </Card.Title>
              <Badge
                pill
                bg="success-subtle"
                text="success-emphasis"
                className="border border-success-subtle px-3 py-2"
              >
                <i className="ti ti-circle-check me-1"></i>Active Subscription
              </Badge>
            </Card.Header>

            <Card.Body className="p-4 bg-light">
              <div className="p-4 bg-white rounded-3 border">
                <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
                  {/* Origin / Pickup Point */}
                  <div className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-circle bg-success-subtle text-success-emphasis d-inline-flex align-items-center justify-content-center flex-shrink-0"
                      style={{ width: '48px', height: '48px' }}
                    >
                      <i className="ti ti-map-pin fs-4"></i>
                    </div>
                    <div>
                      <small className="text-uppercase fw-bold text-muted d-block">
                        Pickup Point
                      </small>
                      <h5 className="fw-bold text-dark mb-0">
                        {transport.pickup_point || 'Assigned Stop'}
                      </h5>
                    </div>
                  </div>

                  {/* Route Connection Track */}
                  <div
                    className="d-none d-md-flex flex-column align-items-center flex-fill px-4"
                    style={{ minWidth: '180px' }}
                  >
                    <Badge
                      pill
                      bg="primary-subtle"
                      text="primary-emphasis"
                      className="border border-primary-subtle px-3 py-1 mb-2"
                    >
                      <i className="ti ti-bus me-1"></i>
                      {transport.transport_route || 'Daily Bus Route'}
                    </Badge>
                    <div className="w-100 position-relative d-flex align-items-center">
                      <div
                        className="w-100"
                        style={{ borderTop: '2px dashed #94a3b8' }}
                      ></div>
                      <i className="ti ti-chevron-right position-absolute end-0 text-muted small"></i>
                    </div>
                  </div>

                  {/* Destination / Drop Point */}
                  <div className="d-flex align-items-center gap-3">
                    <div
                      className="rounded-circle bg-danger-subtle text-danger-emphasis d-inline-flex align-items-center justify-content-center flex-shrink-0"
                      style={{ width: '48px', height: '48px' }}
                    >
                      <i className="ti ti-flag fs-4"></i>
                    </div>
                    <div>
                      <small className="text-uppercase fw-bold text-muted d-block">
                        Drop Point
                      </small>
                      <h5 className="fw-bold text-dark mb-0">
                        {transport.drop_point || 'Destination Stop'}
                      </h5>
                    </div>
                  </div>
                </div>
              </div>
            </Card.Body>
          </Card>

          {/* 4 Detail Stat Cards */}
          <Row className="g-3 mb-4">
            {/* Route Name Card */}
            <Col md={6} xl={3}>
              <Card className="shadow-sm h-100">
                <Card.Body className="p-3">
                  <div className="d-flex align-items-center mb-3">
                    <div
                      className="rounded-circle bg-secondary-subtle text-dark me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                      style={{ width: '46px', height: '46px' }}
                    >
                      <i className="ti ti-route fs-5"></i>
                    </div>
                    <div className="overflow-hidden">
                      <small className="text-muted text-uppercase fw-bold d-block">
                        Transport Route
                      </small>
                      <h6
                        className="fw-bold text-dark mb-0 text-truncate"
                        title={transport.transport_route}
                      >
                        {transport.transport_route || 'N/A'}
                      </h6>
                    </div>
                  </div>
                  {transport.fare && Number(transport.fare) > 0 && (
                    <div className="pt-2 border-top d-flex align-items-center justify-content-between small">
                      <span className="text-muted">Monthly Fare:</span>
                      <strong className="text-primary">₹{transport.fare} / mo</strong>
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Col>

            {/* Vehicle Number Card */}
            <Col md={6} xl={3}>
              <Card className="shadow-sm h-100">
                <Card.Body className="p-3">
                  <div className="d-flex align-items-center mb-3">
                    <div
                      className="rounded-circle bg-primary-subtle text-primary-emphasis me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                      style={{ width: '46px', height: '46px' }}
                    >
                      <i className="ti ti-bus fs-5"></i>
                    </div>
                    <div>
                      <small className="text-muted text-uppercase fw-bold d-block">
                        Vehicle / Plate No.
                      </small>
                      <Badge bg="primary" className="px-2 py-1">
                        {transport.number_plate || transport.vehicle_number || 'N/A'}
                      </Badge>
                    </div>
                  </div>
                  <div className="pt-2 border-top d-flex align-items-center justify-content-between small">
                    <span className="text-muted">Vehicle:</span>
                    <span className="text-dark fw-semibold">
                      {transport.bus_name || transport.vehicle_name || 'School Bus'}
                    </span>
                  </div>
                </Card.Body>
              </Card>
            </Col>

            {/* Pickup Stop Card */}
            <Col md={6} xl={3}>
              <Card className="shadow-sm h-100">
                <Card.Body className="p-3">
                  <div className="d-flex align-items-center mb-3">
                    <div
                      className="rounded-circle bg-success-subtle text-success-emphasis me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                      style={{ width: '46px', height: '46px' }}
                    >
                      <i className="ti ti-map-pin fs-5"></i>
                    </div>
                    <div className="overflow-hidden">
                      <small className="text-muted text-uppercase fw-bold d-block">
                        Pickup Stop
                      </small>
                      <h6
                        className="fw-bold text-dark mb-0 text-truncate"
                        title={transport.pickup_point}
                      >
                        {transport.pickup_point || 'N/A'}
                      </h6>
                    </div>
                  </div>
                  <div className="pt-2 border-top d-flex align-items-center justify-content-between small">
                    <span className="text-muted">Direction:</span>
                    <Badge bg="success-subtle" text="success-emphasis">
                      To School
                    </Badge>
                  </div>
                </Card.Body>
              </Card>
            </Col>

            {/* Drop Stop Card */}
            <Col md={6} xl={3}>
              <Card className="shadow-sm h-100">
                <Card.Body className="p-3">
                  <div className="d-flex align-items-center mb-3">
                    <div
                      className="rounded-circle bg-danger-subtle text-danger-emphasis me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                      style={{ width: '46px', height: '46px' }}
                    >
                      <i className="ti ti-flag fs-5"></i>
                    </div>
                    <div className="overflow-hidden">
                      <small className="text-muted text-uppercase fw-bold d-block">
                        Drop Stop
                      </small>
                      <h6
                        className="fw-bold text-dark mb-0 text-truncate"
                        title={transport.drop_point}
                      >
                        {transport.drop_point || 'N/A'}
                      </h6>
                    </div>
                  </div>
                  <div className="pt-2 border-top d-flex align-items-center justify-content-between small">
                    <span className="text-muted">Direction:</span>
                    <Badge bg="danger-subtle" text="danger-emphasis">
                      From School
                    </Badge>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Safety & Guidelines Notice */}
          <Alert
            variant="primary"
            className="border-0 border-start border-4 border-primary shadow-sm mb-0 d-flex align-items-center justify-content-between flex-wrap gap-2"
          >
            <div className="d-flex align-items-center">
              <i className="ti ti-shield-check fs-3 text-primary me-3 flex-shrink-0"></i>
              <div>
                <h6 className="fw-bold text-dark mb-1">School Bus Safety &amp; Tracking Assistance</h6>
                <p className="text-muted small mb-0">
                  Students are requested to be at their designated pickup stop 5 minutes prior to
                  scheduled bus arrival.
                </p>
              </div>
            </div>
            {(transport?.driver_phone || transport?.driver_contact || transport?.school_phone) && (
              <a
                href={`tel:${
                  transport.driver_phone || transport.driver_contact || transport.school_phone
                }`}
                className="btn btn-sm btn-primary d-inline-flex align-items-center rounded-pill px-3"
              >
                <i className="ti ti-phone me-1"></i> Contact Transport
              </a>
            )}
          </Alert>
        </>
      )}
    </div>
  );
};

export default ParentTransport;
