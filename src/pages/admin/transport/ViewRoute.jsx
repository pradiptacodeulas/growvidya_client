import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import { fetchRouteByIdApi } from '../../../api/adminTransport.api';
import { decodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';

const ViewRoute = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);

  const [route, setRoute] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadRouteDetails = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetchRouteByIdApi(id);
      const data = res?.data?.route || res?.data || res?.route;
      if (data) {
        setRoute(data);
      } else {
        toast.error('Route details not found.');
        navigate('/admin/transport/route');
      }
    } catch (err) {
      console.error('Error fetching route details:', err);
      toast.error('Failed to load route details.');
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    loadRouteDetails();
  }, [loadRouteDetails]);

  const formatCurrency = (val) => {
    const num = Number(val) || 0;
    return `₹${num.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Route Details</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/transport/route' }}>
              Route List
            </Breadcrumb.Item>
            <Breadcrumb.Item active>View Route</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button as={Link} to="/admin/transport/route" variant="outline-secondary">
            <i className="ti ti-arrow-left me-1"></i>Back to Routes
          </Button>
          <Button as={Link} to={`/admin/transport/route/edit/${id}`} variant="primary">
            <i className="ti ti-edit-circle me-1"></i>Edit Route
          </Button>
        </Col>
      </Row>

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            Loading route details...
          </Card.Body>
        </Card>
      ) : !route ? (
        <Card className="shadow-sm">
          <Card.Body className="py-5">
            <NoData
              title="Route Not Found"
              message="Route information could not be found."
              action={
                <Button as={Link} to="/admin/transport/route" variant="primary" size="sm" className="mt-3">
                  Back to Routes
                </Button>
              }
            />
          </Card.Body>
        </Card>
      ) : (
        <>
          {/* Route Summary Card */}
          <Card className="shadow-sm mb-4">
            <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                <i className="ti ti-route me-2 text-primary"></i>
                {route.transport_route}
              </Card.Title>
              <Badge bg={Number(route.status) === 1 ? 'success' : 'danger'} className="px-3 py-2">
                {Number(route.status) === 1 ? 'Active' : 'Inactive'}
              </Badge>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6} lg={3}>
                  <div className="border rounded p-3 bg-light h-100">
                    <span className="text-muted small text-uppercase fw-semibold d-block mb-1">
                      Transport Route
                    </span>
                    <h5 className="mb-0 text-dark fw-semibold">{route.transport_route || '—'}</h5>
                  </div>
                </Col>

                <Col md={6} lg={3}>
                  <div className="border rounded p-3 bg-light h-100">
                    <span className="text-muted small text-uppercase fw-semibold d-block mb-1">
                      Route Fee / Fare
                    </span>
                    <h5 className="mb-0 text-success fw-bold">{formatCurrency(route.fare)}</h5>
                  </div>
                </Col>

                <Col md={6} lg={3}>
                  <div className="border rounded p-3 bg-light h-100">
                    <span className="text-muted small text-uppercase fw-semibold d-block mb-1">
                      Assigned Bus
                    </span>
                    <h5 className="mb-0 text-dark fw-semibold">
                      {route.bus_name || route.vehicle_name || 'Not Assigned'}
                    </h5>
                    {(route.bus_number || route.number_plate) && (
                      <Badge bg="dark" className="mt-1">
                        {route.bus_number || route.number_plate}
                      </Badge>
                    )}
                  </div>
                </Col>

                <Col md={6} lg={3}>
                  <div className="border rounded p-3 bg-light h-100">
                    <span className="text-muted small text-uppercase fw-semibold d-block mb-1">
                      Bus Capacity &amp; Color
                    </span>
                    <h6 className="mb-1 text-dark fw-semibold">
                      {route.bus_seat ? `${route.bus_seat} Seats` : '—'}
                    </h6>
                    <span className="text-muted small">
                      Color: {route.bus_color || 'Standard'}
                    </span>
                  </div>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          {/* Operators Card (Driver & Helpers) */}
          <Row className="g-4 mb-4">
            {/* Driver */}
            <Col md={6}>
              <Card className="shadow-sm h-100">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold d-flex align-items-center">
                    <i className="ti ti-steering-wheel me-2 text-primary"></i>
                    Driver Information
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  {route.driver_name ? (
                    <Table borderless responsive className="align-middle mb-0">
                      <tbody>
                        <tr>
                          <td className="text-muted fw-semibold" style={{ width: '40%' }}>
                            Driver Name
                          </td>
                          <td className="text-dark fw-bold">{route.driver_name}</td>
                        </tr>
                        <tr>
                          <td className="text-muted fw-semibold">Phone</td>
                          <td>
                            {route.driver_phone ? (
                              <a href={`tel:${route.driver_phone}`} className="text-primary">
                                {route.driver_phone}
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                        <tr>
                          <td className="text-muted fw-semibold">License Number</td>
                          <td>{route.driver_license || '—'}</td>
                        </tr>
                      </tbody>
                    </Table>
                  ) : (
                    <NoData
                      title="No Driver Assigned"
                      message="No driver currently assigned to this bus."
                      imageHeight={70}
                      py={2}
                    />
                  )}
                </Card.Body>
              </Card>
            </Col>

            {/* Helpers */}
            <Col md={6}>
              <Card className="shadow-sm h-100">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold d-flex align-items-center">
                    <i className="ti ti-users-group me-2 text-primary"></i>
                    Assigned Helpers
                  </Card.Title>
                </Card.Header>
                <Card.Body className={route.helpers_details?.length ? 'p-0' : ''}>
                  {route.helpers_details && route.helpers_details.length > 0 ? (
                    <Table striped bordered hover responsive className="align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th>#</th>
                          <th>Helper Name</th>
                          <th>Phone</th>
                        </tr>
                      </thead>
                      <tbody>
                        {route.helpers_details.map((h, i) => (
                          <tr key={h.id || i}>
                            <td>{i + 1}</td>
                            <td className="fw-semibold text-dark">{h.name}</td>
                            <td>
                              {h.phone ? (
                                <a href={`tel:${h.phone}`} className="text-primary">
                                  {h.phone}
                                </a>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  ) : (
                    <NoData
                      title="No Helpers Assigned"
                      message="No helpers currently assigned to this bus."
                      imageHeight={70}
                      py={2}
                    />
                  )}
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Bottom Action Buttons */}
          <div className="d-flex justify-content-end gap-2 mb-4">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate('/admin/transport/route')}
            >
              Back to Route List
            </Button>
            <Button as={Link} to={`/admin/transport/route/edit/${id}`} variant="primary">
              <i className="ti ti-edit-circle me-1"></i>Edit Route
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default ViewRoute;
