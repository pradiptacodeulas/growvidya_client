import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import { fetchTeacherAssignedTransportApi } from '../../../api/teacherTransport.api';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';

const TeacherMyTransport = () => {
  const [assignedTransports, setAssignedTransports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchTeacherAssignedTransportApi().catch(() => null);
      if (res?.data?.transports && Array.isArray(res.data.transports)) {
        setAssignedTransports(res.data.transports);
      } else if (res?.data?.assigned_transport) {
        setAssignedTransports([res.data.assigned_transport]);
      } else if (Array.isArray(res?.data)) {
        setAssignedTransports(res.data);
      } else {
        setAssignedTransports([]);
      }
    } catch (err) {
      console.error('Error loading assigned transport:', err);
      toast.error('Failed to load your assigned transport details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const primaryTransport = assignedTransports[0] || null;
  const totalPages = Math.max(1, Math.ceil(assignedTransports.length / limit));
  const paginatedTransports = useMemo(() => {
    const start = (page - 1) * limit;
    return assignedTransports.slice(start, start + limit);
  }, [assignedTransports, page, limit]);

  const getStatusDetails = (statusVal) => {
    const s = Number(statusVal);
    switch (s) {
      case 1:
        return {
          label: 'Active',
          headerLabel: 'Active Assignment',
          bg: 'success-subtle',
          text: 'success',
          borderClass: 'border border-success-subtle',
          icon: 'ti ti-circle-check',
        };
      case 2:
        return {
          label: 'Inactive',
          headerLabel: 'Inactive Assignment',
          bg: 'danger-subtle',
          text: 'danger',
          borderClass: 'border border-danger-subtle',
          icon: 'ti ti-circle-x',
        };
      case 4:
        return {
          label: 'Soft Delete',
          headerLabel: 'Soft Deleted',
          bg: 'secondary-subtle',
          text: 'secondary',
          borderClass: 'border border-secondary-subtle',
          icon: 'ti ti-trash',
        };
      default:
        return {
          label: 'Inactive',
          headerLabel: 'Inactive Assignment',
          bg: 'danger-subtle',
          text: 'danger',
          borderClass: 'border border-danger-subtle',
          icon: 'ti ti-circle-x',
        };
    }
  };

  const renderStatusBadge = (statusVal) => {
    const details = getStatusDetails(statusVal);
    return (
      <Badge bg={details.bg} text={details.text} className={`${details.borderClass} fw-medium`}>
        <i className={`${details.icon} me-1`}></i>
        {details.label}
      </Badge>
    );
  };

  const primaryStatusDetails = primaryTransport
    ? getStatusDetails(primaryTransport.status ?? primaryTransport.staus)
    : null;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 text-dark fw-bold">My Transport</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Transport</li>
              <li className="breadcrumb-item active" aria-current="page">
                My Transport
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={loadData}
            disabled={loading}
            title="Refresh"
          >
            {loading ? (
              <Spinner animation="border" size="sm" />
            ) : (
              <i className="ti ti-refresh"></i>
            )}
          </Button>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Main Content */}
      {loading ? (
        <Card className="shadow-sm border-0">
          <Card.Body className="text-center py-5">
            <Spinner animation="border" variant="primary" className="me-2" role="status" />
            <p className="text-muted mt-2 mb-0">Loading your assigned transport details...</p>
          </Card.Body>
        </Card>
      ) : assignedTransports.length === 0 ? (
        <Card className="shadow-sm border-0">
          <NoData
            title="No Transport Assigned"
            message="You are currently not assigned to any transport route or vehicle. If you require transportation services, please contact your school administrator."
            imageHeight={120}
            py={4}
          />
        </Card>
      ) : (
        <>
          {/* Quick Overview Cards */}
          <Row className="g-3 mb-4">
            {/* Route Card */}
            <Col md={3} sm={6}>
              <Card className="bg-white shadow-sm border-0 h-100">
                <Card.Body className="p-3 d-flex align-items-center">
                  <div
                    className="bg-primary-subtle text-primary rounded-circle me-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-route fs-5"></i>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Assigned Route</span>
                    <h6 className="fw-bold text-dark mb-0">
                      {primaryTransport.route_name || 'Standard Route'}
                    </h6>
                    {primaryTransport.route_fare ? (
                      <span className="text-success small fw-medium">
                        ₹{Number(primaryTransport.route_fare).toLocaleString('en-IN')} / mo
                      </span>
                    ) : null}
                  </div>
                </Card.Body>
              </Card>
            </Col>

            {/* Vehicle Card */}
            <Col md={3} sm={6}>
              <Card className="bg-white shadow-sm border-0 h-100">
                <Card.Body className="p-3 d-flex align-items-center">
                  <div
                    className="bg-info-subtle text-info-emphasis rounded-circle me-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-bus fs-5"></i>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Vehicle / Bus</span>
                    <h6 className="fw-bold text-dark mb-0">
                      {primaryTransport.vehicle_name || 'School Bus'}
                    </h6>
                    <span className="text-muted small">
                      {primaryTransport.number_plate ? `Plate: ${primaryTransport.number_plate}` : '—'}
                    </span>
                  </div>
                </Card.Body>
              </Card>
            </Col>

            {/* Driver Card */}
            <Col md={3} sm={6}>
              <Card className="bg-white shadow-sm border-0 h-100">
                <Card.Body className="p-3 d-flex align-items-center">
                  <div
                    className="bg-success-subtle text-success rounded-circle me-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-steering-wheel fs-5"></i>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Driver</span>
                    <h6 className="fw-bold text-dark mb-0">
                      {primaryTransport.driver_name || 'Not Allocated'}
                    </h6>
                    {primaryTransport.driver_phone ? (
                      <a
                        href={`tel:${primaryTransport.driver_phone}`}
                        className="text-primary small fw-medium d-inline-flex align-items-center text-decoration-none"
                      >
                        <i className="ti ti-phone me-1"></i>
                        {primaryTransport.driver_phone}
                      </a>
                    ) : (
                      <span className="text-muted small">—</span>
                    )}
                  </div>
                </Card.Body>
              </Card>
            </Col>

            {/* Helper Card */}
            <Col md={3} sm={6}>
              <Card className="bg-white shadow-sm border-0 h-100">
                <Card.Body className="p-3 d-flex align-items-center">
                  <div
                    className="bg-warning-subtle text-warning-emphasis rounded-circle me-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-user-shield fs-5"></i>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Bus Helper</span>
                    <h6 className="fw-bold text-dark mb-0">
                      {primaryTransport.helper_name || 'Not Allocated'}
                    </h6>
                    {primaryTransport.helper_phone ? (
                      <a
                        href={`tel:${primaryTransport.helper_phone}`}
                        className="text-primary small fw-medium d-inline-flex align-items-center text-decoration-none"
                      >
                        <i className="ti ti-phone me-1"></i>
                        {primaryTransport.helper_phone}
                      </a>
                    ) : (
                      <span className="text-muted small">—</span>
                    )}
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Assigned Transports Table */}
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 border-bottom d-flex align-items-center justify-content-between">
              <Card.Title as="h5" className="mb-0 text-dark fw-semibold">
                <i className="ti ti-bus me-2 text-primary"></i>
                Assigned Transport Information
              </Card.Title>
              {primaryStatusDetails && (
                <Badge
                  bg={primaryStatusDetails.bg}
                  text={primaryStatusDetails.text}
                  className={`${primaryStatusDetails.borderClass} fw-medium px-3 py-2`}
                >
                  {primaryStatusDetails.headerLabel}
                </Badge>
              )}
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="text-center" style={{ width: '70px' }}>Sl No.</th>
                    <th>Route Name</th>
                    <th>Vehicle / Number Plate</th>
                    <th>Pickup Point</th>
                    <th>Drop Point</th>
                    <th>Driver</th>
                    <th>Helper</th>
                    <th>Fare (₹)</th>
                    <th className="text-center" style={{ width: '120px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedTransports.map((t, idx) => (
                    <tr key={t.id || idx}>
                      <td className="text-center text-dark fw-medium">
                        {(page - 1) * limit + idx + 1}
                      </td>
                      <td>
                        <div className="d-flex align-items-center">
                          <span
                            className="bg-primary-subtle text-primary rounded me-2 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                            style={{ width: '32px', height: '32px' }}
                          >
                            <i className="ti ti-route"></i>
                          </span>
                          <div>
                            <span className="fw-semibold text-dark d-block">
                              {t.route_name || 'Standard Route'}
                            </span>
                            {t.academic_year_label ? (
                              <span className="text-muted small">
                                {t.academic_year_label}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <span className="fw-medium text-dark d-block">
                            {t.vehicle_name || 'School Vehicle'}
                          </span>
                          <Badge bg="secondary-subtle" text="dark" className="border">
                            {t.number_plate || '—'}
                          </Badge>
                        </div>
                      </td>
                      <td>
                        <span className="text-dark small fw-medium">
                          <i className="ti ti-map-pin me-1 text-danger"></i>
                          {t.pickup_point || 'Not specified'}
                        </span>
                      </td>
                      <td>
                        <span className="text-dark small fw-medium">
                          <i className="ti ti-flag-filled me-1 text-success"></i>
                          {t.drop_point || 'Not specified'}
                        </span>
                      </td>
                      <td>
                        {t.driver_name ? (
                          <div>
                            <span className="fw-medium text-dark d-block small">
                              {t.driver_name}
                            </span>
                            {t.driver_phone ? (
                              <a
                                href={`tel:${t.driver_phone}`}
                                className="text-primary small text-decoration-none"
                              >
                                {t.driver_phone}
                              </a>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-muted small">—</span>
                        )}
                      </td>
                      <td>
                        {t.helper_name ? (
                          <div>
                            <span className="fw-medium text-dark d-block small">
                              {t.helper_name}
                            </span>
                            {t.helper_phone ? (
                              <a
                                href={`tel:${t.helper_phone}`}
                                className="text-primary small text-decoration-none"
                              >
                                {t.helper_phone}
                              </a>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-muted small">—</span>
                        )}
                      </td>
                      <td>
                        <span className="fw-semibold text-success">
                          ₹{Number(t.route_fare || 0).toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </td>
                      <td className="text-center">
                        {renderStatusBadge(t.status ?? t.staus)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={page}
              limit={limit}
              total={assignedTransports.length}
              totalPages={totalPages}
              onPageChange={setPage}
              onLimitChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              itemLabel="transport assignments"
              loading={loading}
            />
          </Card>
        </>
      )}
    </div>
  );
};

export default TeacherMyTransport;
