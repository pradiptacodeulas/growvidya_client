import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Alert, Badge, Button, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import {
  fetchSuperAdminBranchDetailsApi,
  fetchSuperAdminBranchTeachersApi,
} from '../../../api/superAdmin.api';
import Avatar from '../../../components/common/Avatar';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

const DEFAULT_TEACHERS_LIMIT = 10;
const TEACHERS_PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

const formatINR = (val) => {
  const num = Number(val);
  if (isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
};

const BranchDetailsView = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();

  const trimmedRawId = String(rawId ?? '').trim();
  const decodedId = decodeParam(trimmedRawId);
  const parsedBranchId = Number(decodedId);
  const branchId = Number.isInteger(parsedBranchId) && parsedBranchId > 0 ? parsedBranchId : null;
  const isRawNumericId = /^\d+$/.test(trimmedRawId);
  const encodedBranchId = branchId ? encodeParam(branchId) : '';

  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState(null);
  const [error, setError] = useState(null);

  const [teachers, setTeachers] = useState([]);
  const [teachersPagination, setTeachersPagination] = useState({
    page: 1,
    limit: DEFAULT_TEACHERS_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [teachersError, setTeachersError] = useState(null);
  const teachersReqIdRef = useRef(0);

  const loadBranchDetails = useCallback(async () => {
    if (!branchId) {
      setDetails(null);
      setTeachers([]);
      setError('Invalid branch ID.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setTeachersError(null);
      const res = await fetchSuperAdminBranchDetailsApi(branchId, {
        teachersPage: 1,
        teachersLimit: DEFAULT_TEACHERS_LIMIT,
      });
      if (res?.data) {
        setDetails(res.data);
        const initialTeachers = res.data.staff?.teachers || [];
        const initialPagination = res.data.staff?.teachersPagination || {
          page: 1,
          limit: DEFAULT_TEACHERS_LIMIT,
          total: initialTeachers.length,
          totalPages: Math.max(1, Math.ceil(initialTeachers.length / DEFAULT_TEACHERS_LIMIT)),
        };
        setTeachers(initialTeachers);
        setTeachersPagination(initialPagination);
      } else {
        setError('Branch data not found.');
      }
    } catch (err) {
      console.error('Failed to load branch details:', err);
      setError(err?.message || 'Failed to load branch details.');
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  const loadBranchTeachers = useCallback(
    async (targetPage, targetLimit) => {
      if (!branchId) return;
      const reqId = ++teachersReqIdRef.current;

      try {
        setTeachersLoading(true);
        setTeachersError(null);
        const res = await fetchSuperAdminBranchTeachersApi(branchId, {
          page: targetPage,
          limit: targetLimit,
        });

        if (reqId !== teachersReqIdRef.current) return;

        if (res?.data) {
          const nextTeachers = res.data.teachers || [];
          const nextPagination = res.data.pagination || {
            page: targetPage,
            limit: targetLimit,
            total: nextTeachers.length,
            totalPages: Math.max(1, Math.ceil(nextTeachers.length / targetLimit)),
          };
          setTeachers(nextTeachers);
          setTeachersPagination(nextPagination);
        } else {
          setTeachersError('Unable to load faculty members.');
        }
      } catch (err) {
        if (reqId !== teachersReqIdRef.current) return;
        console.error('Failed to load branch faculty members:', err);
        setTeachersError(err?.message || 'Failed to load faculty members.');
      } finally {
        if (reqId === teachersReqIdRef.current) {
          setTeachersLoading(false);
        }
      }
    },
    [branchId]
  );

  const handleTeachersPageChange = useCallback(
    (nextPage) => {
      loadBranchTeachers(nextPage, teachersPagination.limit);
    },
    [loadBranchTeachers, teachersPagination.limit]
  );

  const handleTeachersLimitChange = useCallback(
    (nextLimit) => {
      loadBranchTeachers(1, nextLimit);
    },
    [loadBranchTeachers]
  );

  useEffect(() => {
    if (branchId && isRawNumericId && encodedBranchId && encodedBranchId !== trimmedRawId) {
      navigate(`/admin/super-admin/branches/${encodedBranchId}`, { replace: true });
      return;
    }

    loadBranchDetails();
  }, [branchId, isRawNumericId, encodedBranchId, trimmedRawId, navigate, loadBranchDetails]);

  if (loading) {
    return (
      <div className="content">
        <div className="d-flex justify-content-center align-items-center py-5">
          <Spinner animation="border" variant="primary" className="me-2" />
          <span>Loading branch details...</span>
        </div>
      </div>
    );
  }

  if (error || !details) {
    return (
      <div className="content">
        <Alert variant="danger" className="shadow-sm my-4">
          <Alert.Heading as="h5" className="fw-bold mb-2">Error Loading Branch Details</Alert.Heading>
          <p className="mb-3">{error || 'Branch details could not be retrieved.'}</p>
          <Button as={Link} to="/admin/super-admin/dashboard" variant="outline-danger" size="sm">
            &larr; Back to Organization Dashboard
          </Button>
        </Alert>
      </div>
    );
  }

  const { overview, academic, finance, storage } = details;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <h3 className="mb-0 fw-bold">{overview.branchName}</h3>
            {overview.isMainBranch && (
              <Badge bg="primary">Main Campus</Badge>
            )}
            <Badge bg={overview.statusCode === 1 ? 'success' : 'danger'}>
              {overview.status}
            </Badge>
          </div>
          <nav className="mt-1" aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/super-admin/dashboard">Organization</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {overview.branchCode}
              </li>
            </ol>
          </nav>
        </Col>

        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button as={Link} to="/admin/super-admin/dashboard" variant="outline-secondary" size="sm">
            &larr; Back to Dashboard
          </Button>
          <Button as={Link} to="/admin/settings/branches" variant="primary" size="sm">
            <i className="ti ti-edit me-1"></i> Edit Branch Settings
          </Button>
        </Col>
      </Row>

      {/* Row 1: Campus Overview & Head Card */}
      <Row className="g-3 mb-4">
        <Col lg={8}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Header className="bg-white border-bottom py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">Campus Profile &amp; Location</Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6}>
                  <span className="text-muted small d-block mb-1">Campus Name</span>
                  <span className="fw-bold text-dark">{overview.branchName}</span>
                </Col>
                <Col md={6}>
                  <span className="text-muted small d-block mb-1">Branch Code</span>
                  <Badge bg="light" text="dark" className="border">{overview.branchCode}</Badge>
                </Col>
                <Col md={6}>
                  <span className="text-muted small d-block mb-1">Helpline Phone</span>
                  <span className="fw-semibold text-dark">{overview.phone || 'Not Provided'}</span>
                </Col>
                <Col md={6}>
                  <span className="text-muted small d-block mb-1">Email Address</span>
                  <span className="fw-semibold text-dark">{overview.email || 'Not Provided'}</span>
                </Col>
                <Col xs={12}>
                  <span className="text-muted small d-block mb-1">Street Address</span>
                  <p className="text-dark mb-0">
                    {[overview.address, overview.city, overview.state, overview.country, overview.pincode]
                      .filter(Boolean)
                      .join(', ') || 'Address not registered'}
                  </p>
                </Col>
                {(() => {
                  // Read-only Teacher App attendance geofence (if provided by the API)
                  const lat = overview.latitude ?? overview.lat;
                  const lng = overview.longitude ?? overview.lng;
                  if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') {
                    return null;
                  }
                  const radius = overview.attendanceRadiusM ?? overview.attendance_radius_m;
                  const geoAddress = overview.geoAddress ?? overview.geo_address;
                  const geoEnabled = Number(overview.geoAttendanceEnabled ?? overview.geo_attendance_enabled ?? 0) === 1;
                  return (
                    <Col xs={12}>
                      <span className="text-muted small d-block mb-1">Attendance Location (Teacher App)</span>
                      <div className="d-flex align-items-center flex-wrap gap-2">
                        <Badge
                          bg={geoEnabled ? 'success-subtle' : 'light'}
                          text={geoEnabled ? 'success-emphasis' : 'dark'}
                          className={`border ${geoEnabled ? 'border-success-subtle' : ''}`}
                        >
                          {geoEnabled ? `Set${radius ? ` · ${radius} m` : ''}` : 'Disabled'}
                        </Badge>
                        {geoAddress && <span className="text-dark small">{geoAddress}</span>}
                        <a
                          href={`https://www.google.com/maps?q=${lat},${lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="small font-monospace"
                        >
                          <i className="ti ti-map-pin me-1"></i>
                          {Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}
                        </a>
                      </div>
                    </Col>
                  );
                })()}
              </Row>
            </Card.Body>
          </Card>
        </Col>

        {/* Head / Principal Card */}
        <Col lg={4}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Header className="bg-white border-bottom py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">Campus Leadership</Card.Title>
            </Card.Header>
            <Card.Body className="text-center p-4">
              <Avatar
                src={overview.headPicture}
                name={overview.principalName}
                size={72}
                className="mx-auto mb-3 shadow-sm"
              />
              <h5 className="fw-bold text-dark mb-1">{overview.principalName}</h5>
              <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle mb-3">
                {overview.headRole}
              </Badge>
              <div className="text-start border-top pt-3 small">
                <div className="mb-2 text-muted">
                  <i className="ti ti-mail me-2"></i>
                  <span>{overview.headEmail || 'No email registered'}</span>
                </div>
                <div className="text-muted">
                  <i className="ti ti-phone me-2"></i>
                  <span>{overview.headPhone || 'No phone registered'}</span>
                </div>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Row 2: Academic Statistics & Attendance */}
      <Row className="g-3 mb-4">
        {/* Academic KPI Cards */}
        <Col md={3}>
          <Card className="border-0 shadow-sm p-3">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-semibold">STUDENTS</span>
              <i className="ti ti-school fs-3 text-info"></i>
            </div>
            <h3 className="fw-bold text-dark mb-1">{academic.students.total}</h3>
            <span className="text-success small fw-semibold">
              Active: {academic.students.active} &bull; Inactive: {academic.students.inactive}
            </span>
          </Card>
        </Col>

        <Col md={3}>
          <Card className="border-0 shadow-sm p-3">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-semibold">TEACHERS</span>
              <i className="ti ti-users fs-3 text-warning"></i>
            </div>
            <h3 className="fw-bold text-dark mb-1">{academic.teachers.total}</h3>
            <span className="text-success small fw-semibold">
              Active: {academic.teachers.active} &bull; Inactive: {academic.teachers.inactive}
            </span>
          </Card>
        </Col>

        <Col md={3}>
          <Card className="border-0 shadow-sm p-3">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-semibold">CLASSES &amp; SECTIONS</span>
              <i className="ti ti-chalkboard fs-3 text-primary"></i>
            </div>
            <h3 className="fw-bold text-dark mb-1">{academic.classesCount}</h3>
            <span className="text-muted small">
              {academic.sectionsCount} Sections Configured
            </span>
          </Card>
        </Col>

        <Col md={3}>
          <Card className="border-0 shadow-sm p-3">
            <div className="d-flex align-items-center justify-content-between mb-2">
              <span className="text-muted small fw-semibold">BRANCH STORAGE</span>
              <i className="ti ti-database fs-3 text-secondary"></i>
            </div>
            <h3 className="fw-bold text-dark mb-1">{storage.usedFormatted}</h3>
            <span className="text-muted small">
              {storage.materialsCount} study materials &bull; {storage.documentsCount} docs
            </span>
          </Card>
        </Col>
      </Row>

      {/* Row 3: Financial & Attendance Summaries */}
      <Row className="g-3 mb-4">
        {/* Financial Performance */}
        <Col lg={6}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Header className="bg-white border-bottom py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">Campus Financial Overview</Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3 mb-4">
                <Col xs={4}>
                  <div className="text-center p-3 rounded bg-light border">
                    <span className="text-muted small d-block mb-1">Invoiced</span>
                    <h5 className="fw-bold text-dark mb-0">{formatINR(finance.feesInvoiced)}</h5>
                  </div>
                </Col>
                <Col xs={4}>
                  <div className="text-center p-3 rounded bg-light border">
                    <span className="text-muted small d-block mb-1">Collected</span>
                    <h5 className="fw-bold text-success mb-0">{formatINR(finance.feesCollected)}</h5>
                  </div>
                </Col>
                <Col xs={4}>
                  <div className="text-center p-3 rounded bg-light border">
                    <span className="text-muted small d-block mb-1">Outstanding</span>
                    <h5 className="fw-bold text-danger mb-0">{formatINR(finance.feesOutstanding)}</h5>
                  </div>
                </Col>
              </Row>

              <div className="p-3 rounded bg-light border mb-3">
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted small">Campus Staff Salary Payout:</span>
                  <span className="fw-bold text-dark">{formatINR(finance.salaryPayout)}</span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="text-muted small">Basic Salary:</span>
                  <span className="text-secondary small">{formatINR(finance.salaryBasic)}</span>
                </div>
              </div>

              <h6 className="fw-bold text-dark small text-uppercase mb-2">Recent Fee Transactions</h6>
              {finance.recentPayments && finance.recentPayments.length > 0 ? (
                <Table striped bordered hover responsive size="sm" className="align-middle mb-0">
                  <thead className="table-light small text-muted">
                    <tr>
                      <th>Receipt</th>
                      <th>Student</th>
                      <th>Class</th>
                      <th className="text-end">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {finance.recentPayments.map((p) => (
                      <tr key={p.id} className="small">
                        <td>
                          <span className="fw-semibold text-dark">{p.receiptNo || p.txnNo}</span>
                        </td>
                        <td>{p.studentName}</td>
                        <td>{p.className}</td>
                        <td className="text-end fw-bold text-success">
                          {formatINR(p.amountPaid)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : (
                <p className="text-muted small mb-0">No fee transactions recorded for this branch.</p>
              )}
            </Card.Body>
          </Card>
        </Col>

        {/* Today's Attendance & Faculty Roster */}
        <Col lg={6}>
          <Card className="border-0 shadow-sm h-100">
            <Card.Header className="bg-white border-bottom py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">Today&apos;s Attendance &amp; Faculty</Card.Title>
            </Card.Header>
            <Card.Body>
              {/* Today's Attendance */}
              <div className="p-3 rounded bg-light border mb-4">
                <span className="fw-bold text-dark small text-uppercase d-block mb-2">
                  Student Attendance Today
                </span>
                <div className="d-flex justify-content-around text-center">
                  <div>
                    <span className="text-muted small d-block">Present</span>
                    <h5 className="fw-bold text-success mb-0">{academic.attendanceToday.present}</h5>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Absent</span>
                    <h5 className="fw-bold text-danger mb-0">{academic.attendanceToday.absent}</h5>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Late</span>
                    <h5 className="fw-bold text-warning mb-0">{academic.attendanceToday.late}</h5>
                  </div>
                </div>
              </div>

              {/* Faculty Roster */}
              <div className="d-flex align-items-center justify-content-between mb-2">
                <h6 className="fw-bold text-dark small text-uppercase mb-0">Assigned Faculty Members</h6>
                {teachersLoading && (
                  <span className="text-muted small d-inline-flex align-items-center gap-1">
                    <Spinner animation="border" size="sm" variant="primary" />
                    Loading...
                  </span>
                )}
              </div>

              {teachersError && (
                <Alert variant="danger" className="py-2 px-3 small d-flex align-items-center justify-content-between mb-2">
                  <span>{teachersError}</span>
                  <Button
                    size="sm"
                    variant="outline-danger"
                    onClick={() => loadBranchTeachers(teachersPagination.page, teachersPagination.limit)}
                  >
                    Retry
                  </Button>
                </Alert>
              )}

              {teachers.length > 0 ? (
                <div className={teachersLoading ? 'opacity-50' : ''}>
                  <Table striped bordered hover responsive size="sm" className="align-middle mb-0">
                    <thead className="table-light small text-muted">
                      <tr>
                        <th>Teacher</th>
                        <th>Contact</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {teachers.map((t) => (
                        <tr key={t.id} className="small">
                          <td>
                            <span className="fw-semibold text-dark">{t.name}</span>
                            {t.qualification && (
                              <span className="text-muted d-block small">{t.qualification}</span>
                            )}
                          </td>
                          <td className="text-muted">{t.phone || t.email || 'N/A'}</td>
                          <td>
                            <Badge bg={t.status === 'Active' ? 'success' : 'danger'}>
                              {t.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              ) : !teachersLoading ? (
                <p className="text-muted small mb-0">No faculty members assigned to this campus.</p>
              ) : null}
            </Card.Body>
            {teachersPagination.total > 0 && (
              <TablePaginationFooter
                page={teachersPagination.page}
                limit={teachersPagination.limit}
                total={teachersPagination.total}
                totalPages={teachersPagination.totalPages}
                onPageChange={handleTeachersPageChange}
                onLimitChange={handleTeachersLimitChange}
                pageSizeOptions={TEACHERS_PAGE_SIZE_OPTIONS}
                itemLabel="faculty members"
                loading={teachersLoading}
              />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default BranchDetailsView;
