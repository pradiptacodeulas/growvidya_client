import { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Card, Col, Row, Spinner } from 'react-bootstrap';
import { fetchChildHostelApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';

const ParentHostel = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [hostel, setHostel] = useState(null);

  useEffect(() => {
    const loadHostel = async () => {
      if (!activeChild?.id) return;
      try {
        setLoading(true);
        const res = await fetchChildHostelApi(activeChild.id);
        const data = res?.data?.data || res?.data || null;
        setHostel(data);
      } catch (err) {
        console.error('Failed to load hostel details:', err);
        setHostel(null);
      } finally {
        setLoading(false);
      }
    };

    loadHostel();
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

      {/* Hostel Allocation Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="fw-bold text-dark mb-0 d-flex align-items-center">
            <i className="ti ti-building-community me-2 text-primary"></i>Hostel Allocation &amp; Details
          </Card.Title>
          {hostel && (
            <Badge
              pill
              bg="success-subtle"
              text="success-emphasis"
              className="border border-success-subtle px-3 py-2"
            >
              <i className="ti ti-circle-check me-1"></i>Boarder (Hostel Resident)
            </Badge>
          )}
        </Card.Header>
        <Card.Body className="p-4">
          {loading ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span className="fw-semibold">Loading hostel details...</span>
            </div>
          ) : !hostel ? (
            <div className="text-center py-5 text-muted">
              <div
                className="mx-auto mb-3 d-inline-flex align-items-center justify-content-center rounded-circle bg-primary-subtle text-primary-emphasis"
                style={{ width: '64px', height: '64px' }}
              >
                <i className="ti ti-building fs-2"></i>
              </div>
              <h6 className="fw-bold text-dark mb-1">Day Scholar / Not Enrolled in Hostel</h6>
              <p className="small text-muted mb-0">
                This student is not currently residing in the school hostel premises.
              </p>
            </div>
          ) : (
            <Row className="g-3">
              {/* Hostel Building Name */}
              <Col md={6}>
                <div className="p-3 bg-light rounded-3 border d-flex align-items-center h-100">
                  <div
                    className="rounded-circle bg-primary-subtle text-primary-emphasis me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-building-community fs-5"></i>
                  </div>
                  <div>
                    <small className="text-muted text-uppercase fw-bold d-block">
                      Hostel Building / Name
                    </small>
                    <strong className="text-dark">{hostel.hostel_name || 'Hostel'}</strong>
                  </div>
                </div>
              </Col>

              {/* Assigned Room Number */}
              <Col md={6}>
                <div className="p-3 bg-light rounded-3 border d-flex align-items-center h-100">
                  <div
                    className="rounded-circle bg-info-subtle text-info-emphasis me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-door fs-5"></i>
                  </div>
                  <div>
                    <small className="text-muted text-uppercase fw-bold d-block">
                      Assigned Room Number
                    </small>
                    <strong className="text-dark">
                      {hostel.room_number !== undefined && hostel.room_number !== null
                        ? hostel.room_number
                        : 'N/A'}
                    </strong>
                  </div>
                </div>
              </Col>

              {/* Hostel Fee (if applicable) */}
              {hostel.hostel_fee && Number(hostel.hostel_fee) > 0 && (
                <Col md={6}>
                  <div className="p-3 bg-light rounded-3 border d-flex align-items-center h-100">
                    <div
                      className="rounded-circle bg-success-subtle text-success-emphasis me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                      style={{ width: '44px', height: '44px' }}
                    >
                      <i className="ti ti-wallet fs-5"></i>
                    </div>
                    <div>
                      <small className="text-muted text-uppercase fw-bold d-block">
                        Hostel Monthly Fee
                      </small>
                      <strong className="text-success">₹{hostel.hostel_fee} / mo</strong>
                    </div>
                  </div>
                </Col>
              )}
            </Row>
          )}
        </Card.Body>
      </Card>
    </div>
  );
};

export default ParentHostel;
