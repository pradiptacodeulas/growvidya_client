import { useEffect, useState, useCallback } from 'react';
import { Badge, Button, Card, Col, ListGroup, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentTransportApi } from '../../api/studentPortal.api';
import NoData from '../../components/common/NoData';

const StudentTransport = () => {
  const [transport, setTransport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadTransport = useCallback(async ({ silent = false } = {}) => {
    try {
      setLoading(true);
      const res = await fetchStudentTransportApi();
      const data = res?.data?.data ?? res?.data ?? null;
      setTransport(data);
    } catch (err) {
      if (!silent) {
        toast.error(err?.message || 'Failed to load transport details.');
      }
      setTransport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadTransport({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadTransport]);

  const helpers = Array.isArray(transport?.helpers) ? transport.helpers : [];
  const routeName = transport?.route_name || transport?.transport_route || '-';
  const plateNumber = transport?.number_plate || transport?.vehicle_number || '-';
  const vehicleName = transport?.bus_name || transport?.vehicle_name || 'School Bus';
  const pickupPoint = transport?.pickup_point || '-';
  const dropPoint = transport?.drop_point || transport?.pickup_point || '-';

  const vehicleRows = [
    { label: 'Route Name', value: routeName, bold: true },
    { label: 'Vehicle Name', value: vehicleName },
    { label: 'Registration / Plate No.', badge: plateNumber },
    ...(transport?.seat ? [{ label: 'Seating Capacity', value: `${transport.seat} Seats` }] : []),
    ...(transport?.color ? [{ label: 'Vehicle Color', value: transport.color }] : []),
  ];

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">School Transport</h3>
          <p className="text-muted fs-14 mb-0">
            View your assigned bus route, vehicle details, pickup/drop points, and transport staff contacts.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          {!loading && (
            <Badge
              bg={transport ? 'success' : 'light'}
              text={transport ? undefined : 'dark'}
              className="fs-13 px-3 py-2"
            >
              {transport ? 'Transport Enrolled' : 'Self Commute'}
            </Badge>
          )}
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadTransport()}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <Card className="border-0 shadow-sm">
          <Card.Body className="text-center py-5 text-muted fs-14">
            <Spinner animation="border" size="sm" className="me-2 text-primary" />
            Loading transport details...
          </Card.Body>
        </Card>
      ) : !transport ? (
        <Card className="border-0 shadow-sm">
          <Card.Body>
            <NoData
              title="No Transport Assigned"
              message="You are currently listed as a self-commuter with no school bus route assigned."
              imageHeight={120}
              py={4}
            />
          </Card.Body>
        </Card>
      ) : (
        /* Single Noticeable Transport Card */
        <Card className="border-0 shadow-sm">
          <div className="bg-light border-bottom p-3 p-md-4">
            <Row className="g-3 align-items-center">
              <Col md={4}>
                <div className="text-muted fs-13 fw-semibold mb-1">Assigned Route</div>
                <h4 className="fw-bold text-dark mb-2">{routeName}</h4>
                <Badge bg="primary" className="fs-13 px-3 py-2">
                  {plateNumber}
                </Badge>
              </Col>

              <Col sm={6} md={4}>
                <div className="p-3 bg-white rounded border">
                  <div className="text-muted fs-13 mb-1">Pickup Point</div>
                  <div className="fw-bold text-dark fs-15">{pickupPoint}</div>
                </div>
              </Col>

              <Col sm={6} md={4}>
                <div className="p-3 bg-white rounded border">
                  <div className="text-muted fs-13 mb-1">Drop Point</div>
                  <div className="fw-bold text-dark fs-15">{dropPoint}</div>
                </div>
              </Col>
            </Row>
          </div>

          <Card.Body className="p-3 p-md-4">
            <Row className="g-4">
              <Col lg={6}>
                <h6 className="fw-bold text-dark mb-3">Vehicle Details</h6>
                <div className="border rounded">
                  <ListGroup variant="flush">
                    {vehicleRows.map((row) => (
                      <ListGroup.Item
                        key={row.label}
                        className="py-3 px-3 d-flex align-items-center justify-content-between gap-2"
                      >
                        <span className="text-muted fs-14 fw-semibold">{row.label}</span>
                        {row.badge ? (
                          <Badge bg="light" text="dark" className="fs-13 px-2 py-1">
                            {row.badge}
                          </Badge>
                        ) : (
                          <span
                            className={`fs-14 ${row.bold ? 'fw-semibold text-dark' : 'text-dark'}`}
                          >
                            {row.value}
                          </span>
                        )}
                      </ListGroup.Item>
                    ))}
                  </ListGroup>
                </div>
              </Col>

              <Col lg={6}>
                <h6 className="fw-bold text-dark mb-3">Driver &amp; Helper Contacts</h6>
                {!transport.driver_name && helpers.length === 0 ? (
                  <div className="p-3 bg-light rounded border text-muted fs-14">
                    Driver and helper contact details are managed by the school transport office.
                  </div>
                ) : (
                  <div className="border rounded">
                    <ListGroup variant="flush">
                      {transport.driver_name && (
                        <ListGroup.Item className="py-3 px-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
                          <div>
                            <div className="d-flex align-items-center gap-2 mb-1">
                              <span className="fw-semibold text-dark fs-15">
                                {transport.driver_name}
                              </span>
                              <Badge bg="primary" className="fs-12 px-2 py-1">
                                Driver
                              </Badge>
                            </div>
                            <span className="text-muted fs-13">Assigned Bus Driver</span>
                          </div>
                          {transport.driver_phone ? (
                            <a
                              href={`tel:${transport.driver_phone}`}
                              className="btn btn-outline-primary btn-sm"
                            >
                              {transport.driver_phone}
                            </a>
                          ) : (
                            <span className="text-muted fs-14">-</span>
                          )}
                        </ListGroup.Item>
                      )}
                      {helpers.map((helper, idx) => (
                        <ListGroup.Item
                          key={helper.id || idx}
                          className="py-3 px-3 d-flex align-items-center justify-content-between flex-wrap gap-2"
                        >
                          <div>
                            <div className="d-flex align-items-center gap-2 mb-1">
                              <span className="fw-semibold text-dark fs-15">
                                {helper.name || '-'}
                              </span>
                              <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                                Helper
                              </Badge>
                            </div>
                            <span className="text-muted fs-13">Bus Attendant / Helper</span>
                          </div>
                          {helper.phone ? (
                            <a
                              href={`tel:${helper.phone}`}
                              className="btn btn-outline-secondary btn-sm"
                            >
                              {helper.phone}
                            </a>
                          ) : (
                            <span className="text-muted fs-14">-</span>
                          )}
                        </ListGroup.Item>
                      ))}
                    </ListGroup>
                  </div>
                )}
              </Col>
            </Row>
          </Card.Body>
        </Card>
      )}
    </div>
  );
};

export default StudentTransport;
