import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Badge,
  Button,
  Card,
  Col,
  ListGroup,
  Modal,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentDashboardApi } from '../../api/studentPortal.api';
import Avatar from '../../components/common/Avatar';
import NoData from '../../components/common/NoData';
import StudentChartCanvas from '../../components/student/StudentChartCanvas';
import { resolveImageUrl } from '../../utils/url.util';

const formatTime = (t) => {
  if (!t) return '';
  const str = String(t).trim();
  const match = str.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return str;
  let h = parseInt(match[1], 10);
  const m = match[2];
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
};

const parseTimeToMinutes = (t) => {
  if (!t) return null;
  const str = String(t).trim();
  const match = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const meridiem = match[3] ? match[3].toUpperCase() : null;
  if (meridiem === 'PM' && h < 12) h += 12;
  if (meridiem === 'AM' && h === 12) h = 0;
  return h * 60 + m;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.slice(0, 10).split('-').map(Number);
    const localDt = new Date(y, m - 1, d);
    if (!Number.isNaN(localDt.getTime())) {
      return localDt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return str;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const stripHtml = (html) => {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const StudentDashboard = () => {
  const { student: authStudent } = useSelector((state) => state.studentAuth);

  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [selectedNotice, setSelectedNotice] = useState(null);

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    try {
      setLoading(true);
      const res = await fetchStudentDashboardApi();
      const payload = res?.data?.data ?? res?.data ?? null;
      setDashboard(payload);
    } catch (err) {
      if (!silent) {
        toast.error(err?.message || 'Failed to load student dashboard.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadDashboard({ silent: true });
    });

    const handleRealtimeNotice = () => {
      if (!cancelled) loadDashboard({ silent: true });
    };
    window.addEventListener('growvidya:new_notice', handleRealtimeNotice);
    return () => {
      cancelled = true;
      window.removeEventListener('growvidya:new_notice', handleRealtimeNotice);
    };
  }, [loadDashboard]);

  const student = dashboard?.student || authStudent || {};
  const metrics = useMemo(() => dashboard?.metrics || {}, [dashboard]);
  const todayClasses = useMemo(
    () => (Array.isArray(dashboard?.todayClasses) ? dashboard.todayClasses : []),
    [dashboard]
  );
  const notices = useMemo(
    () => (Array.isArray(dashboard?.notices) ? dashboard.notices : []),
    [dashboard]
  );

  const studentName =
    student.full_name ||
    `${student.first_name || ''} ${student.last_name || ''}`.trim() ||
    'Student';
  const className = student.class_name || student.class || '-';
  const sectionName = student.section_name || student.section || '';

  const attendancePct = Number(metrics.attendancePercentage ?? 0);
  const presentDays = Number(metrics.presentDays ?? 0);
  const absentDays = Number(metrics.absentDays ?? 0);
  const lateHalfDays = Number(metrics.lateDays ?? 0) + Number(metrics.halfDays ?? 0);
  const totalDays = Number(metrics.totalDays ?? 0);

  const totalAssignments = Number(metrics.totalAssignments ?? 0);
  const attemptedAssignments = Number(metrics.attemptedAssignments ?? 0);
  const pendingAssignments = Number(metrics.pendingAssignments ?? 0);
  const materialsCount = Number(metrics.materialsCount ?? 0);

  const todayWeekday = useMemo(
    () => new Date().toLocaleDateString('en-US', { weekday: 'long' }),
    []
  );

  // Detect ongoing or next upcoming period for gentle row highlight
  const highlightedPeriod = (() => {
    if (todayClasses.length === 0) return { index: -1, status: null };
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();

    let nextIdx = -1;
    let nextStart = Infinity;

    for (let i = 0; i < todayClasses.length; i += 1) {
      const start = parseTimeToMinutes(todayClasses[i].start_time);
      const end = parseTimeToMinutes(todayClasses[i].end_time);
      if (start !== null && end !== null && nowMins >= start && nowMins <= end) {
        return { index: i, status: 'Now' };
      }
      if (start !== null && start > nowMins && start < nextStart) {
        nextStart = start;
        nextIdx = i;
      }
    }

    if (nextIdx !== -1) {
      return { index: nextIdx, status: 'Up Next' };
    }
    return { index: -1, status: null };
  })();

  // 6 Practical Frequent Quick Links with Large Clear Icons (fs-30 = 30px)
  const quickLinks = useMemo(
    () => [
      {
        label: 'Class Routine',
        to: '/student/timetable',
        icon: 'ti-calendar-time',
        circleClass: 'bg-primary text-white',
        badge: todayClasses.length > 0 ? `${todayClasses.length} Today` : null,
        badgeBg: 'primary',
      },
      {
        label: 'My Attendance',
        to: '/student/attendance',
        icon: 'ti-calendar-check',
        circleClass: 'bg-success text-white',
        badge: totalDays > 0 ? `${attendancePct}%` : null,
        badgeBg: attendancePct >= 75 ? 'success' : 'warning',
        badgeText: attendancePct >= 75 ? undefined : 'dark',
      },
      {
        label: 'Assignments',
        to: '/student/assignments',
        icon: 'ti-clipboard-text',
        circleClass: 'bg-warning text-dark',
        badge: pendingAssignments > 0 ? `${pendingAssignments} Pending` : null,
        badgeBg: 'warning',
        badgeText: 'dark',
      },
      {
        label: 'Study Material',
        to: '/student/study-materials',
        icon: 'ti-book-2',
        circleClass: 'bg-info text-white',
        badge: materialsCount > 0 ? `${materialsCount} Files` : null,
        badgeBg: 'info',
      },
      {
        label: 'Exam Results',
        to: '/student/results',
        icon: 'ti-certificate',
        circleClass: 'bg-danger text-white',
        badge: null,
        badgeBg: 'danger',
      },
      {
        label: 'Library',
        to: '/student/library',
        icon: 'ti-books',
        circleClass: 'bg-dark text-white',
        badge: null,
        badgeBg: 'dark',
      },
    ],
    [todayClasses.length, totalDays, attendancePct, pendingAssignments, materialsCount]
  );

  // Chart.js Doughnut Data: Attendance
  const attendanceChartData = useMemo(
    () => ({
      labels: ['Present', 'Absent', 'Late / Half-Day'],
      datasets: [
        {
          data: [presentDays, absentDays, lateHalfDays],
          backgroundColor: ['#198754', '#dc3545', '#ffc107'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 4,
        },
      ],
    }),
    [presentDays, absentDays, lateHalfDays]
  );

  const attendanceChartOptions = useMemo(
    () => ({
      cutout: '68%',
      plugins: {
        legend: { display: false },
        studentCenterText: {
          text: `${attendancePct}%`,
          subtext: 'Attendance',
          color: '#212529',
        },
      },
    }),
    [attendancePct]
  );

  // Chart.js Doughnut Data: Assignments
  const assignmentsChartData = useMemo(
    () => ({
      labels: ['Attempted', 'Pending'],
      datasets: [
        {
          data: [attemptedAssignments, pendingAssignments],
          backgroundColor: ['#0d6efd', '#ffc107'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 4,
        },
      ],
    }),
    [attemptedAssignments, pendingAssignments]
  );

  const assignmentsChartOptions = useMemo(
    () => ({
      cutout: '68%',
      plugins: {
        legend: { display: false },
        studentCenterText: {
          text: `${attemptedAssignments}/${totalAssignments}`,
          subtext: 'Completed',
          color: '#212529',
        },
      },
    }),
    [attemptedAssignments, totalAssignments]
  );

  return (
    <div className="content">
      {/* Section 1: Student Profile Card */}
      <Card
        className="border-0 shadow-sm mb-4 text-white"
        style={{ backgroundColor: '#202c4b' }}
      >
        <Card.Body className="p-3 p-md-4">
          <div className="d-flex align-items-start justify-content-between gap-3">
            <div className="d-flex align-items-center gap-3 min-w-0">
              <div className="rounded-circle p-1 bg-white bg-opacity-10 flex-shrink-0">
                <Avatar
                  src={resolveImageUrl(student.picture)}
                  name={studentName}
                  size={70}
                  rounded
                />
              </div>
              <div className="min-w-0">
                {student.admission_number && (
                  <div className="mb-2">
                    <Badge bg="primary" className="fs-13 px-3 py-2 fw-semibold">
                      Adm: {student.admission_number}
                    </Badge>
                  </div>
                )}
                <h3 className="fw-bold text-white mb-2 text-truncate">{studentName}</h3>
                <div className="d-flex align-items-center flex-wrap gap-3 text-white-50 fs-14 mb-2">
                  <span className="d-inline-flex align-items-center gap-1">
                    <i className="ti ti-chalkboard fs-16 text-white"></i>
                    <span>
                      Class {className}
                      {sectionName ? ` - ${sectionName}` : ''}
                    </span>
                  </span>
                  {student.roll_number && (
                    <span className="d-inline-flex align-items-center gap-1">
                      <i className="ti ti-id-badge-2 fs-16 text-white"></i>
                      <span>Roll No: {student.roll_number}</span>
                    </span>
                  )}
                </div>
                {student.school_name && (
                  <p className="text-white fs-15 fw-semibold mb-0 d-inline-flex align-items-center gap-2">
                    <i className="ti ti-school fs-18 text-white"></i>
                    <span>{student.school_name}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Top-right Edit Profile Icon Button */}
            <Link
              to="/student/profile?edit=1"
              className="btn btn-outline-light btn-sm d-inline-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 34, height: 34 }}
              title="Edit Profile"
              aria-label="Edit Profile"
            >
              <i className="ti ti-edit fs-16"></i>
            </Link>
          </div>
        </Card.Body>
      </Card>

      {/* Section 2: Practical Frequent Quick Links with Large Icons */}
      <div className="mb-4">
        <div className="d-flex align-items-center justify-content-between mb-2">
          <h5 className="fw-bold text-dark mb-0">Quick Links</h5>
          <span className="text-muted fs-13">Frequently used shortcuts</span>
        </div>
        <Row className="g-3">
          {quickLinks.map((item) => (
            <Col key={item.to} xs={6} sm={4} lg={2}>
              <Link to={item.to} className="text-decoration-none">
                <Card className="border-0 shadow-sm h-100 text-center mb-0">
                  <Card.Body className="py-3 px-2 d-flex flex-column align-items-center justify-content-center">
                    <div
                      className={`d-inline-flex align-items-center justify-content-center rounded-circle mb-2 ${item.circleClass}`}
                      style={{ width: 64, height: 64 }}
                    >
                      <i className={`ti ${item.icon} fs-30`}></i>
                    </div>
                    <div className="fw-semibold text-dark fs-14">{item.label}</div>
                    {item.badge && (
                      <Badge
                        bg={item.badgeBg}
                        text={item.badgeText}
                        className="fs-12 px-2 py-1 mt-2"
                      >
                        {item.badge}
                      </Badge>
                    )}
                  </Card.Body>
                </Card>
              </Link>
            </Col>
          ))}
        </Row>
      </div>

      {/* Section 3: Today's Classes (Secondary Header) + Readable Doughnut Graphs */}
      <Row className="g-3 mb-4">
        <Col lg={7}>
          <Card className="border-0 shadow-sm h-100 mb-0 overflow-hidden">
            <Card.Header className="bg-secondary text-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div>
                <div className="d-flex align-items-center gap-2 mb-1">
                  <h5 className="card-title mb-0 fw-bold text-white">Today&apos;s Classes</h5>
                  <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                    {todayWeekday}
                  </Badge>
                </div>
                <span className="text-white text-opacity-75 fs-13">
                  {todayClasses.length} scheduled period{todayClasses.length === 1 ? '' : 's'}
                </span>
              </div>
              <Link to="/student/timetable" className="btn btn-light btn-sm text-dark fw-semibold">
                Full Routine
              </Link>
            </Card.Header>
            <Card.Body className="p-0">
              {loading ? (
                <div className="text-center py-5 text-muted fs-14">
                  <Spinner animation="border" size="sm" className="me-2 text-primary" />
                  Loading today&apos;s schedule...
                </div>
              ) : todayClasses.length === 0 ? (
                <NoData
                  title="No Classes Scheduled Today"
                  message="You have no classes on today's routine."
                  imageHeight={90}
                  py={4}
                />
              ) : (
                <div className="table-responsive">
                  <Table hover className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="fs-13 text-muted text-uppercase">
                        <th>Time</th>
                        <th>Subject</th>
                        <th>Teacher</th>
                        <th>Room</th>
                      </tr>
                    </thead>
                    <tbody>
                      {todayClasses.map((cls, idx) => {
                        const isHighlighted = highlightedPeriod.index === idx;
                        const cellClass = idx === todayClasses.length - 1 ? 'border-bottom-0' : '';
                        return (
                          <tr key={cls.id || idx} className={isHighlighted ? 'table-light' : ''}>
                            <td className={`text-nowrap ${cellClass}`}>
                              <div className="d-flex align-items-center gap-2">
                                <span className="fw-semibold text-dark fs-14">
                                  {formatTime(cls.start_time)} - {formatTime(cls.end_time)}
                                </span>
                                {isHighlighted && highlightedPeriod.status && (
                                  <Badge
                                    bg={highlightedPeriod.status === 'Now' ? 'success' : 'info'}
                                    className="fs-12 px-2 py-1"
                                  >
                                    {highlightedPeriod.status}
                                  </Badge>
                                )}
                              </div>
                            </td>
                            <td className={`fw-semibold text-dark fs-14 ${cellClass}`}>
                              {cls.subject_name || 'Subject'}
                            </td>
                            <td className={`text-muted fs-14 ${cellClass}`}>
                              {cls.teacher_name || 'Assigned Teacher'}
                            </td>
                            <td className={`text-muted fs-14 ${cellClass}`}>
                              {cls.room_no || cls.room_number || '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>

        {/* Simple Student-Friendly Graphs with Large Readable Counts */}
        <Col lg={5}>
          <Row className="g-3 h-100">
            {/* My Attendance Doughnut */}
            <Col md={6} lg={12}>
              <Card className="border-0 shadow-sm h-100 mb-0">
                <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
                  <h5 className="card-title mb-0 fw-bold text-dark">My Attendance</h5>
                  <Link
                    to="/student/attendance"
                    className="btn btn-sm btn-link text-decoration-none p-0 fs-14"
                  >
                    Details
                  </Link>
                </Card.Header>
                <Card.Body className="py-3">
                  {loading ? (
                    <div className="text-center py-4 text-muted fs-14">
                      <Spinner animation="border" size="sm" className="me-2 text-primary" />
                      Loading...
                    </div>
                  ) : totalDays === 0 ? (
                    <div className="text-center py-4 text-muted fs-14">
                      No attendance marked yet this month.
                    </div>
                  ) : (
                    <Row className="align-items-center g-3">
                      <Col xs={6}>
                        <StudentChartCanvas
                          type="doughnut"
                          data={attendanceChartData}
                          options={attendanceChartOptions}
                          height={155}
                          ariaLabel="Monthly attendance breakdown"
                        />
                      </Col>
                      <Col xs={6}>
                        <div className="d-flex flex-column gap-3">
                          <div className="d-flex align-items-center justify-content-between">
                            <span className="text-dark fs-15 fw-medium">Present</span>
                            <span className="fs-18 fw-bold text-success">{presentDays}</span>
                          </div>
                          <div className="d-flex align-items-center justify-content-between">
                            <span className="text-dark fs-15 fw-medium">Absent</span>
                            <span className="fs-18 fw-bold text-danger">{absentDays}</span>
                          </div>
                          <div className="d-flex align-items-center justify-content-between">
                            <span className="text-dark fs-15 fw-medium">Late / Half</span>
                            <span className="fs-18 fw-bold text-warning">{lateHalfDays}</span>
                          </div>
                        </div>
                      </Col>
                    </Row>
                  )}
                </Card.Body>
              </Card>
            </Col>

            {/* Assignments Progress Doughnut */}
            <Col md={6} lg={12}>
              <Card className="border-0 shadow-sm h-100 mb-0">
                <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
                  <h5 className="card-title mb-0 fw-bold text-dark">Assignments Progress</h5>
                  <Link
                    to="/student/assignments"
                    className="btn btn-sm btn-link text-decoration-none p-0 fs-14"
                  >
                    Open
                  </Link>
                </Card.Header>
                <Card.Body className="py-3">
                  {loading ? (
                    <div className="text-center py-4 text-muted fs-14">
                      <Spinner animation="border" size="sm" className="me-2 text-primary" />
                      Loading...
                    </div>
                  ) : totalAssignments === 0 ? (
                    <div className="text-center py-4 text-muted fs-14">
                      No assignments assigned yet.
                    </div>
                  ) : (
                    <Row className="align-items-center g-3">
                      <Col xs={6}>
                        <StudentChartCanvas
                          type="doughnut"
                          data={assignmentsChartData}
                          options={assignmentsChartOptions}
                          height={155}
                          ariaLabel="Assignments progress breakdown"
                        />
                      </Col>
                      <Col xs={6}>
                        <div className="d-flex flex-column gap-3">
                          <div className="d-flex align-items-center justify-content-between">
                            <span className="text-dark fs-15 fw-medium">Total</span>
                            <span className="fs-18 fw-bold text-dark">{totalAssignments}</span>
                          </div>
                          <div className="d-flex align-items-center justify-content-between">
                            <span className="text-dark fs-15 fw-medium">Attempted</span>
                            <span className="fs-18 fw-bold text-primary">
                              {attemptedAssignments}
                            </span>
                          </div>
                          <div className="d-flex align-items-center justify-content-between">
                            <span className="text-dark fs-15 fw-medium">Pending</span>
                            <span className="fs-18 fw-bold text-warning">
                              {pendingAssignments}
                            </span>
                          </div>
                        </div>
                      </Col>
                    </Row>
                  )}
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Col>
      </Row>

      {/* Section 4: Recent Notices (Clean Text-Only Separated List) */}
      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
          <h5 className="card-title mb-0 fw-bold text-dark">Recent Notices</h5>
          <Link to="/student/notices" className="btn btn-sm btn-outline-primary">
            View All
          </Link>
        </Card.Header>
        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-4 text-muted fs-14">
              <Spinner animation="border" size="sm" className="me-2 text-primary" />
              Loading notices...
            </div>
          ) : notices.length === 0 ? (
            <NoData
              title="No Recent Notices"
              message="There are currently no active announcements."
              imageHeight={80}
              py={3}
            />
          ) : (
            <ListGroup variant="flush">
              {notices.map((notice, idx) => {
                const excerpt = stripHtml(notice.message || '');
                return (
                  <ListGroup.Item
                    key={notice.id || idx}
                    action
                    onClick={() => setSelectedNotice(notice)}
                    className="py-3 px-3 px-md-4 d-flex align-items-center justify-content-between gap-3"
                  >
                    <div className="min-w-0 flex-grow-1">
                      <div className="fw-semibold text-dark fs-15 text-truncate">
                        {notice.title || 'Announcement'}
                      </div>
                      {excerpt && (
                        <div className="text-muted fs-13 text-truncate mt-1">{excerpt}</div>
                      )}
                    </div>
                    <Badge bg="light" text="dark" className="fs-12 px-3 py-2 flex-shrink-0">
                      {formatDate(notice.publish_on || notice.notice_date || notice.created_at)}
                    </Badge>
                  </ListGroup.Item>
                );
              })}
            </ListGroup>
          )}
        </Card.Body>
      </Card>

      {/* Notice Reader Modal */}
      <Modal
        show={Boolean(selectedNotice)}
        onHide={() => setSelectedNotice(null)}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <div>
            <Modal.Title className="fw-bold h5 mb-1">{selectedNotice?.title}</Modal.Title>
            <div className="text-muted fs-13">
              {formatDate(
                selectedNotice?.publish_on ||
                  selectedNotice?.notice_date ||
                  selectedNotice?.created_at
              )}
            </div>
          </div>
        </Modal.Header>
        <Modal.Body>
          <div
            className="p-3 bg-light rounded border fs-14 text-dark"
            dangerouslySetInnerHTML={{
              __html:
                selectedNotice?.message || '<p class="text-muted mb-0">No details provided.</p>',
            }}
          />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" size="sm" onClick={() => setSelectedNotice(null)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default StudentDashboard;
