import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Col, ListGroup, Row } from 'react-bootstrap';
import { fetchParentDashboardApi } from '../../api/parentDashboard.api';
import { switchStudent } from '../../store/slices/parentAuthSlice';
import Avatar from '../../components/common/Avatar';
import NoData from '../../components/common/NoData';

const ParentDashboard = () => {
  const dispatch = useDispatch();
  const { parent, activeChild, children } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [dashboardData, setDashboardData] = useState({
    activeChild: null,
    attendance: { total: 0, present: 0, absent: 0, percentage: 100 },
    fees: { totalDue: 0, totalPaid: 0, totalAmount: 0 },
    todayClasses: [],
    notices: [],
    events: [],
    holidays: [],
  });

  const loadDashboard = async (studentId) => {
    try {
      setLoading(true);
      const res = await fetchParentDashboardApi(studentId);
      if (res?.data?.data) {
        setDashboardData(res.data.data);
      }
    } catch (err) {
      console.error('Failed to load parent dashboard:', err);
      toast.error('Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard(activeChild?.id);
  }, [activeChild?.id]);

  const handleChildSwitch = async (studentId) => {
    if (activeChild?.id === studentId || switching) return;
    try {
      setSwitching(true);
      await dispatch(switchStudent(studentId)).unwrap();
    } catch (e) {
      console.error('Failed to switch child:', e);
      toast.error('Failed to switch child.');
    } finally {
      setSwitching(false);
    }
  };

  const currentChild = dashboardData.activeChild || activeChild;
  const childName =
    currentChild?.full_name ||
    `${currentChild?.first_name || ''} ${currentChild?.last_name || ''}`.trim() ||
    'Student';
  const isCurrentChildActive = Number(currentChild?.student_status ?? currentChild?.status) === 1;

  return (
    <div className="content">
      {/* 1. Welcome & Child Selector Hero Banner */}
      <Card
        className="border-0 shadow-sm mb-4 rounded-4"
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #334155 100%)',
          color: '#ffffff',
        }}
      >
        <Card.Body className="p-4">
          <Row className="align-items-center g-3">
            <Col lg={7}>
              <div className="d-flex align-items-center">
                <div className="position-relative me-3 flex-shrink-0">
                  <Avatar
                    src={currentChild?.picture}
                    name={childName}
                    size={76}
                    rounded={true}
                    className="rounded-circle border border-3 border-white border-opacity-25 shadow"
                  />
                  <span
                    className={`position-absolute bottom-0 end-0 ${
                      isCurrentChildActive ? 'bg-success' : 'bg-danger'
                    } border border-2 border-white rounded-circle`}
                    style={{ width: '14px', height: '14px' }}
                  ></span>
                </div>
                <div>
                  <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                    <Badge bg="primary" className="bg-opacity-25 text-white border border-primary border-opacity-25">
                      <i className="ti ti-id me-1"></i>Adm No: {currentChild?.admission_number || 'N/A'}
                    </Badge>
                    {currentChild && (
                      <Badge
                        bg={isCurrentChildActive ? 'success' : 'danger'}
                        className="text-white d-inline-flex align-items-center"
                      >
                        <span
                          className="rounded-circle bg-white me-1 d-inline-block"
                          style={{ width: '6px', height: '6px' }}
                        ></span>
                        {isCurrentChildActive ? 'Active' : 'Inactive'}
                      </Badge>
                    )}
                  </div>
                  <h4 className="fw-bold text-white mb-1">
                    Welcome Back, {parent?.firstName || parent?.name || 'Parent'}!
                  </h4>
                  <div className="d-flex align-items-center flex-wrap gap-3 small text-white-50">
                    <span>
                      <i className="ti ti-user text-info me-1"></i>Child:{' '}
                      <strong className="text-white">{childName}</strong>
                    </span>
                    <span>
                      <i className="ti ti-school text-warning me-1"></i>Class:{' '}
                      <strong className="text-white">
                        {currentChild?.class_name || 'N/A'}{' '}
                        {currentChild?.section_name ? `(${currentChild.section_name})` : ''}
                      </strong>
                    </span>
                    <span>
                      <i className="ti ti-list-numbers text-success me-1"></i>Roll No:{' '}
                      <strong className="text-white">{currentChild?.roll_number || 'N/A'}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </Col>

            {/* Multiple Children Switcher */}
            <Col lg={5} className="text-lg-end">
              <div className="bg-white bg-opacity-10 p-3 rounded-3 d-inline-block text-start border border-white border-opacity-10 w-100">
                <small className="text-uppercase fw-bold text-white-50 d-block mb-2">
                  <i className="ti ti-users me-1"></i>Select Child Profile
                </small>
                <div className="d-flex align-items-center flex-wrap gap-2">
                  {children && children.length > 0 ? (
                    Array.from(
                      new Map(
                        children.map((c) => [
                          c.admission_number ? String(c.admission_number).trim().toLowerCase() : c.id,
                          c,
                        ])
                      ).values()
                    ).map((c, idx) => {
                      const isActive = activeChild?.id === c.id;
                      const isChildActive = Number(c.student_status ?? c.status) === 1;
                      return (
                        <Button
                          key={`dash-child-${c.id || idx}-${idx}`}
                          type="button"
                          size="sm"
                          variant={isActive ? 'primary' : 'dark'}
                          className={`d-inline-flex align-items-center gap-2 rounded-pill px-3 py-1 fw-semibold ${
                            isActive
                              ? 'shadow-sm border-0'
                              : 'bg-white bg-opacity-10 text-white border border-white border-opacity-25'
                          }`}
                          onClick={() => handleChildSwitch(c.id)}
                          disabled={switching}
                        >
                          <Avatar
                            src={c.picture}
                            name={c.first_name || c.full_name}
                            size={22}
                            rounded={true}
                            className="rounded-circle"
                          />
                          <span>{c.first_name || c.full_name}</span>
                          <Badge
                            pill
                            bg={isChildActive ? 'success' : 'danger'}
                            className="text-white"
                          >
                            {isChildActive ? 'Active' : 'Inactive'}
                          </Badge>
                          {isActive && <i className="ti ti-circle-check ms-1"></i>}
                        </Button>
                      );
                    })
                  ) : (
                    <small className="text-white-50">No Linked Children</small>
                  )}
                </div>
              </div>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* 2. Top Quick Feature Shortcuts */}
      <Row className="g-3 mb-4">
        <Col xs={6} md={4} xl={2}>
          <Link to="/parent/studymaterial" className="text-decoration-none">
            <Card className="shadow-sm h-100 text-center">
              <Card.Body className="p-3">
                <div
                  className="rounded-circle bg-secondary-subtle text-secondary-emphasis d-inline-flex align-items-center justify-content-center mx-auto mb-2"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-books fs-4"></i>
                </div>
                <h6 className="fw-bold mb-0 text-dark">Study Material</h6>
                <small className="text-muted">Class Notes</small>
              </Card.Body>
            </Card>
          </Link>
        </Col>

        <Col xs={6} md={4} xl={2}>
          <Link to="/parent/fees" className="text-decoration-none">
            <Card className="shadow-sm h-100 text-center">
              <Card.Body className="p-3">
                <div
                  className="rounded-circle bg-warning-subtle text-warning-emphasis d-inline-flex align-items-center justify-content-center mx-auto mb-2"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-report-money fs-4"></i>
                </div>
                <h6 className="fw-bold mb-0 text-dark">Fee Payments</h6>
                <small className="text-muted">Due &amp; Receipts</small>
              </Card.Body>
            </Card>
          </Link>
        </Col>

        <Col xs={6} md={4} xl={2}>
          <Link to="/parent/attendance" className="text-decoration-none">
            <Card className="shadow-sm h-100 text-center">
              <Card.Body className="p-3">
                <div
                  className="rounded-circle bg-primary-subtle text-primary-emphasis d-inline-flex align-items-center justify-content-center mx-auto mb-2"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-calendar-check fs-4"></i>
                </div>
                <h6 className="fw-bold mb-0 text-dark">Attendance</h6>
                <small className="text-muted">Monthly Record</small>
              </Card.Body>
            </Card>
          </Link>
        </Col>

        <Col xs={6} md={4} xl={2}>
          <Link to="/parent/results" className="text-decoration-none">
            <Card className="shadow-sm h-100 text-center">
              <Card.Body className="p-3">
                <div
                  className="rounded-circle bg-success-subtle text-success-emphasis d-inline-flex align-items-center justify-content-center mx-auto mb-2"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-certificate fs-4"></i>
                </div>
                <h6 className="fw-bold mb-0 text-dark">Exam Results</h6>
                <small className="text-muted">Grades &amp; Marks</small>
              </Card.Body>
            </Card>
          </Link>
        </Col>

        <Col xs={6} md={4} xl={2}>
          <Link to="/parent/timetable" className="text-decoration-none">
            <Card className="shadow-sm h-100 text-center">
              <Card.Body className="p-3">
                <div
                  className="rounded-circle bg-info-subtle text-info-emphasis d-inline-flex align-items-center justify-content-center mx-auto mb-2"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-calendar-time fs-4"></i>
                </div>
                <h6 className="fw-bold mb-0 text-dark">Routine</h6>
                <small className="text-muted">Class Schedule</small>
              </Card.Body>
            </Card>
          </Link>
        </Col>

        <Col xs={6} md={4} xl={2}>
          <Link to="/parent/transport" className="text-decoration-none">
            <Card className="shadow-sm h-100 text-center">
              <Card.Body className="p-3">
                <div
                  className="rounded-circle bg-danger-subtle text-danger-emphasis d-inline-flex align-items-center justify-content-center mx-auto mb-2"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-bus fs-4"></i>
                </div>
                <h6 className="fw-bold mb-0 text-dark">Transport</h6>
                <small className="text-muted">Bus &amp; Route</small>
              </Card.Body>
            </Card>
          </Link>
        </Col>
      </Row>

      {/* 3. Metric Summaries: Attendance & Fees */}
      <Row className="g-3 mb-4">
        {/* Attendance Summary */}
        <Col lg={6}>
          <Card className="shadow-sm h-100">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between py-3">
              <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                <i className="ti ti-chart-pie me-2 text-primary"></i>Attendance Overview
              </Card.Title>
              <Link to="/parent/attendance" className="btn btn-sm btn-outline-primary rounded-pill px-3">
                View Full Sheet
              </Link>
            </Card.Header>
            <Card.Body className="p-4">
              <Row className="align-items-center">
                <Col sm={5} className="text-center mb-3 mb-sm-0">
                  <div
                    className="rounded-circle bg-primary-subtle text-primary-emphasis d-flex flex-column align-items-center justify-content-center mx-auto"
                    style={{ width: '110px', height: '110px' }}
                  >
                    <h3 className="mb-0 fw-bold">
                      {loading ? '...' : `${dashboardData.attendance?.percentage ?? 100}%`}
                    </h3>
                    <small className="fw-semibold">Attendance</small>
                  </div>
                </Col>
                <Col sm={7}>
                  <div className="d-flex justify-content-between py-2 border-bottom small">
                    <span className="text-muted">Total Recorded Days:</span>
                    <strong className="text-dark">{dashboardData.attendance?.total || 0}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-2 border-bottom small">
                    <span className="text-muted">Present Days:</span>
                    <strong className="text-success">{dashboardData.attendance?.present || 0}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-2 small">
                    <span className="text-muted">Absent Days:</span>
                    <strong className="text-danger">{dashboardData.attendance?.absent || 0}</strong>
                  </div>
                </Col>
              </Row>
            </Card.Body>
          </Card>
        </Col>

        {/* Fees Summary */}
        <Col lg={6}>
          <Card className="shadow-sm h-100">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between py-3">
              <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                <i className="ti ti-wallet me-2 text-warning"></i>Fee Status &amp; Balance
              </Card.Title>
              <Link to="/parent/fees" className="btn btn-sm btn-outline-warning text-dark rounded-pill px-3">
                View Invoices
              </Link>
            </Card.Header>
            <Card.Body className="p-4">
              <Row className="align-items-center">
                <Col sm={5} className="text-center mb-3 mb-sm-0">
                  <div
                    className="rounded-circle bg-warning-subtle text-warning-emphasis d-flex flex-column align-items-center justify-content-center mx-auto"
                    style={{ width: '110px', height: '110px' }}
                  >
                    <small className="text-muted fw-semibold">Pending Due</small>
                    <h4 className="mb-0 fw-bold text-danger">₹{dashboardData.fees?.totalDue || 0}</h4>
                  </div>
                </Col>
                <Col sm={7}>
                  <div className="d-flex justify-content-between py-2 border-bottom small">
                    <span className="text-muted">Total Paid Fees:</span>
                    <strong className="text-success">₹{dashboardData.fees?.totalPaid || 0}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-2 border-bottom small">
                    <span className="text-muted">Total Outstanding Due:</span>
                    <strong className="text-danger">₹{dashboardData.fees?.totalDue || 0}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-2 small">
                    <span className="text-muted">Total Fee Amount:</span>
                    <strong className="text-dark">₹{dashboardData.fees?.totalAmount || 0}</strong>
                  </div>
                </Col>
              </Row>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* 4. Today's Class Routine & Announcements */}
      <Row className="g-3">
        {/* Today's Schedule */}
        <Col lg={6}>
          <Card className="shadow-sm h-100">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between py-3">
              <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                <i className="ti ti-clock me-2 text-info"></i>Today&apos;s Class Schedule
              </Card.Title>
              <Link to="/parent/timetable" className="btn btn-sm btn-outline-info rounded-pill px-3">
                Full Weekly Routine
              </Link>
            </Card.Header>
            <Card.Body className="p-3">
              {dashboardData.todayClasses && dashboardData.todayClasses.length > 0 ? (
                <ListGroup variant="flush">
                  {dashboardData.todayClasses.map((item, idx) => (
                    <ListGroup.Item
                      key={idx}
                      className="px-0 py-2 d-flex align-items-center justify-content-between"
                    >
                      <div className="d-flex align-items-center gap-3">
                        <Badge bg="light" text="dark" className="border px-2 py-1 fw-semibold">
                          {item.start_time && item.end_time
                            ? `${item.start_time} - ${item.end_time}`
                            : item.start_time || '-'}
                        </Badge>
                        <div>
                          <div className="fw-bold text-dark small">{item.subject_name || '-'}</div>
                          <small className="text-muted">
                            Teacher: {item.teacher_name || 'Not Assigned'}
                          </small>
                        </div>
                      </div>
                      {item.room_no && (
                        <Badge bg="info-subtle" text="info-emphasis" className="border border-info-subtle">
                          Room {item.room_no}
                        </Badge>
                      )}
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              ) : (
                <div className="py-2">
                  <NoData
                    title="No Classes Scheduled"
                    message="No classes scheduled for today or it's a school holiday."
                    imageHeight={65}
                    py={2}
                  />
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>

        {/* School Announcements / Notices */}
        <Col lg={6}>
          <Card className="shadow-sm h-100">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between py-3">
              <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                <i className="ti ti-bell me-2 text-primary"></i>School Notices &amp; Announcements
              </Card.Title>
              <Link to="/parent/notices" className="btn btn-sm btn-outline-primary rounded-pill px-3">
                View All
              </Link>
            </Card.Header>
            <Card.Body className="p-3">
              {dashboardData.notices && dashboardData.notices.length > 0 ? (
                <ListGroup variant="flush">
                  {dashboardData.notices.map((notice, idx) => (
                    <ListGroup.Item key={notice.id || idx} className="px-0 py-2">
                      <div className="d-flex justify-content-between align-items-start gap-2">
                        <h6 className="mb-1 fw-bold text-dark small" style={{ lineHeight: '1.5' }}>
                          {notice.title}
                        </h6>
                        <Badge bg="light" text="muted" className="border fw-normal flex-shrink-0">
                          {notice.created_at ? new Date(notice.created_at).toLocaleDateString() : ''}
                        </Badge>
                      </div>
                      <p
                        className="mb-0 small text-muted text-truncate"
                        style={{ maxWidth: '480px', lineHeight: '1.5' }}
                      >
                        {String(notice.message || notice.description || '')
                          .replace(/<[^>]*>/g, ' ')
                          .replace(/&nbsp;/gi, ' ')
                          .replace(/\s+/g, ' ')
                          .trim()}
                      </p>
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              ) : (
                <div className="py-2">
                  <NoData
                    title="No Notices Published"
                    message="No recent notices published."
                    imageHeight={65}
                    py={2}
                  />
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default ParentDashboard;
