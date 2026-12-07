import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import { fetchTeacherAssignedHostelApi } from '../../../api/teacherHostel.api';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';

const TeacherMyHostel = () => {
  const [assignedHostels, setAssignedHostels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchTeacherAssignedHostelApi().catch(() => null);
      if (res?.data?.hostels && Array.isArray(res.data.hostels)) {
        setAssignedHostels(res.data.hostels);
      } else if (res?.data?.assigned_hostel) {
        setAssignedHostels([res.data.assigned_hostel]);
      } else if (Array.isArray(res?.data)) {
        setAssignedHostels(res.data);
      } else {
        setAssignedHostels([]);
      }
    } catch (err) {
      console.error('Error loading assigned hostel:', err);
      toast.error('Failed to load your assigned hostel details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const primaryHostel = assignedHostels[0] || null;
  const totalPages = Math.max(1, Math.ceil(assignedHostels.length / limit));
  const paginatedHostels = useMemo(() => {
    const start = (page - 1) * limit;
    return assignedHostels.slice(start, start + limit);
  }, [assignedHostels, page, limit]);

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 text-dark fw-bold">My Hostel</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Hostel</li>
              <li className="breadcrumb-item active" aria-current="page">
                My Hostel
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
            <p className="text-muted mt-2 mb-0">Loading your assigned hostel details...</p>
          </Card.Body>
        </Card>
      ) : assignedHostels.length === 0 ? (
        <Card className="shadow-sm border-0">
          <NoData
            title="No Hostel Assigned"
            message="You are currently not assigned to any hostel accommodation. If you require hostel facilities, please contact your school administrator."
            imageHeight={120}
            py={4}
          />
        </Card>
      ) : (
        <>
          {/* Quick Overview Cards */}
          <Row className="g-3 mb-4">
            <Col md={4} sm={6}>
              <Card className="bg-white shadow-sm border-0 h-100">
                <Card.Body className="p-3 d-flex align-items-center">
                  <div
                    className="bg-primary-subtle text-primary rounded-circle me-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-building fs-5"></i>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Hostel Name</span>
                    <h6 className="fw-bold text-dark mb-0">
                      {primaryHostel.hostel_name || 'Assigned Hostel'}
                    </h6>
                  </div>
                </Card.Body>
              </Card>
            </Col>

            <Col md={4} sm={6}>
              <Card className="bg-white shadow-sm border-0 h-100">
                <Card.Body className="p-3 d-flex align-items-center">
                  <div
                    className="bg-success-subtle text-success rounded-circle me-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-door-enter fs-5"></i>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Room Number</span>
                    <h6 className="fw-bold text-dark mb-0">
                      {primaryHostel.room_number ? `Room ${primaryHostel.room_number}` : '—'}
                    </h6>
                  </div>
                </Card.Body>
              </Card>
            </Col>

            <Col md={4} sm={12}>
              <Card className="bg-white shadow-sm border-0 h-100">
                <Card.Body className="p-3 d-flex align-items-center">
                  <div
                    className="bg-warning-subtle text-warning-emphasis rounded-circle me-3 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-calendar fs-5"></i>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Academic Year</span>
                    <h6 className="fw-bold text-dark mb-0">
                      {primaryHostel.academic_year_label || 'Current Session'}
                    </h6>
                  </div>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Assigned Hostels Table */}
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 border-bottom d-flex align-items-center justify-content-between">
              <Card.Title as="h5" className="mb-0 text-dark fw-semibold">
                <i className="ti ti-building-community me-2 text-primary"></i>
                Assigned Hostel Information
              </Card.Title>
              <Badge bg="success-subtle" text="success" className="border border-success-subtle fw-medium px-3 py-2">
                Active Assignment
              </Badge>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="text-center" style={{ width: '80px' }}>Sl No.</th>
                    <th>Hostel Name</th>
                    <th>Room Number</th>
                    <th>Hostel Fee (₹)</th>
                    <th>Academic Year</th>
                    <th className="text-center" style={{ width: '120px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedHostels.map((h, idx) => (
                    <tr key={h.id || idx}>
                      <td className="text-center text-dark fw-medium">
                        {(page - 1) * limit + idx + 1}
                      </td>
                      <td>
                        <div className="d-flex align-items-center">
                          <span
                            className="bg-primary-subtle text-primary rounded me-2 d-inline-flex align-items-center justify-content-center flex-shrink-0"
                            style={{ width: '32px', height: '32px' }}
                          >
                            <i className="ti ti-building"></i>
                          </span>
                          <span className="fw-semibold text-dark">
                            {h.hostel_name || '—'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <Badge bg="info-subtle" text="dark" className="border border-info-subtle fw-medium">
                          {h.room_number ? `Room ${h.room_number}` : 'Not Allocated'}
                        </Badge>
                      </td>
                      <td>
                        <span className="fw-semibold text-success">
                          ₹{Number(h.hostel_fee || 0).toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </td>
                      <td>
                        <span className="text-muted small">
                          {h.academic_year_label || 'Current Session'}
                        </span>
                      </td>
                      <td className="text-center">
                        <Badge bg="success-subtle" text="success" className="border border-success-subtle fw-medium">
                          <i className="ti ti-circle-check me-1"></i>Assigned
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={page}
              limit={limit}
              total={assignedHostels.length}
              totalPages={totalPages}
              onPageChange={setPage}
              onLimitChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              itemLabel="hostel assignments"
              loading={loading}
            />
          </Card>
        </>
      )}
    </div>
  );
};

export default TeacherMyHostel;
