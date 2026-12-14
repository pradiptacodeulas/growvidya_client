import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Chart from 'chart.js/auto';
import {
  Badge,
  Button,
  ButtonGroup,
  Card,
  Col,
  ProgressBar,
  Row,
  Tab,
  Tabs,
} from 'react-bootstrap';
import { fetchTeacherDashboardApi } from '../../api/teacherDashboard.api';
import { fetchTeacherMyLeavesApi } from '../../api/teacherLeave.api';
import { fetchTeacherSyllabusApi } from '../../api/teacherAcademic.api';
import Avatar from '../../components/common/Avatar';
import LoadingScreen from '../../components/common/LoadingScreen';
import NoData from '../../components/common/NoData';

/**
 * Reusable Chart.js Canvas Component with optional Doughnut Center Text plugin
 */
const ChartCanvas = ({ type, data, options, centerText, centerSubtext, height = 200 }) => {
  const canvasRef = useRef(null);
  const chartInstanceRef = useRef(null);

  useEffect(() => {
    const ctx = canvasRef.current;
    if (!ctx) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const centerTextPlugin = {
      id: 'centerTextPlugin',
      beforeDraw(chart) {
        if (!centerText || (chart.config.type !== 'doughnut' && chart.config.type !== 'pie')) {
          return;
        }
        const { chartArea, ctx: c } = chart;
        if (!chartArea) return;
        const centerX = (chartArea.left + chartArea.right) / 2;
        const centerY = (chartArea.top + chartArea.bottom) / 2;

        c.save();
        c.textAlign = 'center';
        c.textBaseline = 'middle';

        c.font = 'bold 17px Inter, system-ui, sans-serif';
        c.fillStyle = '#1e293b';
        c.fillText(centerText, centerX, centerSubtext ? centerY - 7 : centerY);

        if (centerSubtext) {
          c.font = '600 12.5px Inter, system-ui, sans-serif';
          c.fillStyle = '#495057';
          c.fillText(centerSubtext, centerX, centerY + 11);
        }
        c.restore();
      },
    };

    chartInstanceRef.current = new Chart(ctx, {
      type,
      data,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        ...options,
      },
      plugins: centerText ? [centerTextPlugin] : [],
    });

    return () => {
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }
    };
  }, [type, data, options, centerText, centerSubtext]);

  return (
    <div style={{ position: 'relative', height: `${height}px`, width: '100%' }}>
      <canvas ref={canvasRef} />
    </div>
  );
};

const TeacherDashboard = () => {
  const { teacher: authTeacher } = useSelector((state) => state.teacherAuth || {});
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState(null);
  const [leavesList, setLeavesList] = useState([]);
  const [syllabusList, setSyllabusList] = useState([]);

  // Interactive widget toggles
  const [attendanceMode, setAttendanceMode] = useState('teacher'); // 'teacher' | 'students'
  const [teacherAttPeriod, setTeacherAttPeriod] = useState('overall'); // 'this_week' | 'last_week' | 'last_month' | 'overall'
  const [announcementTab, setAnnouncementTab] = useState('events'); // 'events' | 'notices' | 'holidays'

  useEffect(() => {
    const loadAllDashboardData = async () => {
      try {
        setLoading(true);
        const [dashRes, leavesRes, sylRes] = await Promise.all([
          fetchTeacherDashboardApi().catch(() => null),
          fetchTeacherMyLeavesApi().catch(() => null),
          fetchTeacherSyllabusApi().catch(() => null),
        ]);

        if (dashRes?.data) {
          setDashboardData(dashRes.data);
        }

        const leaves = Array.isArray(leavesRes?.data?.leaves)
          ? leavesRes.data.leaves
          : Array.isArray(leavesRes?.data)
          ? leavesRes.data
          : Array.isArray(dashRes?.data?.teacher_leave)
          ? dashRes.data.teacher_leave
          : [];
        setLeavesList(leaves);

        const syls = Array.isArray(sylRes?.data?.syllabus)
          ? sylRes.data.syllabus
          : Array.isArray(sylRes?.data)
          ? sylRes.data
          : Array.isArray(dashRes?.data?.syllabus)
          ? dashRes.data.syllabus
          : [];
        setSyllabusList(syls);
      } catch (err) {
        console.error('Failed to load teacher dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    loadAllDashboardData();
  }, []);

  const teacherInfo = dashboardData?.teacher || authTeacher || {};
  const teacherName =
    teacherInfo?.name ||
    `${teacherInfo?.firstName || ''} ${teacherInfo?.lastName || ''}`.trim() ||
    'Teacher';
  const todayClasses = dashboardData?.todayClasses || [];
  const academicYear = dashboardData?.academicYear || {};
  const todayDayName = dashboardData?.todayDayName || '';
  const todayDate = dashboardData?.todayDate || '';

  const events = dashboardData?.events || [];
  const notices = dashboardData?.notices || [];
  const holidays = dashboardData?.holidays || [];

  // Assigned classes summary
  const assignedClassNames = [];
  const pushUniqueClass = (val) => {
    if (val === undefined || val === null) return;
    String(val)
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .forEach((name) => {
        if (!assignedClassNames.includes(name)) assignedClassNames.push(name);
      });
  };

  const rawAssignedClasses =
    teacherInfo?.assignedClasses ?? teacherInfo?.assigned_classes;
  if (Array.isArray(rawAssignedClasses)) {
    rawAssignedClasses.forEach((c) => pushUniqueClass(c));
  } else if (rawAssignedClasses) {
    pushUniqueClass(rawAssignedClasses);
  }

  if (assignedClassNames.length === 0) {
    const assignments = Array.isArray(teacherInfo?.classAssignments)
      ? teacherInfo.classAssignments
      : Array.isArray(teacherInfo?.class_assignments)
      ? teacherInfo.class_assignments
      : [];
    assignments.forEach((ca) => {
      pushUniqueClass(ca?.class_name || ca?.className || ca?.class_id);
    });
  }

  if (assignedClassNames.length === 0) {
    pushUniqueClass(teacherInfo?.className ?? teacherInfo?.class_name);
  }

  const primaryClassLabel =
    assignedClassNames.length === 0
      ? 'Not Assigned'
      : assignedClassNames.length === 1
      ? `Class ${assignedClassNames[0]}${
          teacherInfo?.sectionName ? ` (${teacherInfo.sectionName})` : ''
        }`
      : `Classes ${assignedClassNames.join(', ')}`;

  // ---------------------------------------------------------------------------
  // 1. Syllabus 3-State Breakdown & Doughnut Chart (Completed / In Progress / Pending)
  // ---------------------------------------------------------------------------
  const syllabusStats = useMemo(() => {
    const total = syllabusList.length;
    if (total === 0) {
      return {
        total: 0,
        completed: 0,
        inProgress: 0,
        pending: 0,
        completedPct: 0,
        inProgressPct: 0,
        pendingPct: 0,
      };
    }
    let completed = 0;
    let inProgress = 0;
    let pending = 0;

    syllabusList.forEach((s) => {
      const st = Number(s.status);
      if (st === 3 || Number(s.progress) === 100) completed++;
      else if (st === 2) inProgress++;
      else pending++;
    });

    const completedPct = Math.round((completed / total) * 100);
    const inProgressPct = Math.round((inProgress / total) * 100);
    const pendingPct = Math.max(0, 100 - completedPct - inProgressPct);

    return {
      total,
      completed,
      inProgress,
      pending,
      completedPct,
      inProgressPct,
      pendingPct,
    };
  }, [syllabusList]);

  const syllabusDoughnutData = useMemo(() => {
    const { total, completed, inProgress, pending } = syllabusStats;
    const hasData = total > 0;
    return {
      labels: hasData
        ? ['Completed', 'In Progress', 'Pending']
        : ['No Syllabus Added'],
      datasets: [
        {
          data: hasData ? [completed, inProgress, pending] : [1],
          backgroundColor: hasData
            ? ['#10b981', '#3b82f6', '#ef4444']
            : ['#e2e8f0'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6,
          cutout: '70%',
        },
      ],
    };
  }, [syllabusStats]);

  const syllabusDoughnutOptions = useMemo(
    () => ({
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (syllabusStats.total <= 0) return ' 0 Topics';
              return ` ${ctx.label}: ${ctx.raw} Topic(s)`;
            },
          },
        },
      },
    }),
    [syllabusStats.total]
  );

  // ---------------------------------------------------------------------------
  // 2. Attendance Breakdown & Doughnut Chart (My Attendance vs Class Students)
  // ---------------------------------------------------------------------------
  const teacherAttendancePeriods = dashboardData?.teacher_attendance_data?.periods || {};
  const recentDays = dashboardData?.teacher_attendance_data?.recent_days || [];
  const fallbackTeacherAtt = dashboardData?.attendanceSummary || {
    present: 0,
    late: 0,
    halfday: 0,
    absent: 0,
  };
  const studentAttSummary = dashboardData?.studentAttendanceSummary || {
    total: 0,
    present: 0,
    late: 0,
    halfday: 0,
    absent: 0,
    marked: false,
  };

  const activeAttendance = useMemo(() => {
    if (attendanceMode === 'students') {
      const present = Number(studentAttSummary.present || 0);
      const late = Number(studentAttSummary.late || 0);
      const halfday = Number(studentAttSummary.halfday || 0);
      const absent = Number(studentAttSummary.absent || 0);
      const total = present + late + halfday + absent;
      const pct =
        total > 0 ? Math.round(((present + late + halfday) / total) * 100) : 0;
      return { present, late, halfday, absent, total, pct };
    }

    const periodObj = teacherAttendancePeriods[teacherAttPeriod];
    const present = Number(
      periodObj ? periodObj.present : fallbackTeacherAtt.present || 0
    );
    const late = Number(periodObj ? periodObj.late : fallbackTeacherAtt.late || 0);
    const halfday = Number(
      periodObj ? periodObj.half : fallbackTeacherAtt.halfday || 0
    );
    const absent = Number(
      periodObj ? periodObj.absent : fallbackTeacherAtt.absent || 0
    );
    const total = present + late + halfday + absent;
    const pct =
      total > 0 ? Math.round(((present + late + halfday) / total) * 100) : 0;
    return { present, late, halfday, absent, total, pct };
  }, [
    attendanceMode,
    teacherAttPeriod,
    teacherAttendancePeriods,
    fallbackTeacherAtt,
    studentAttSummary,
  ]);

  const attendanceDoughnutData = useMemo(() => {
    const { present, late, halfday, absent, total } = activeAttendance;
    const hasData = total > 0;
    const isStudentMode = attendanceMode === 'students';
    return {
      labels: hasData
        ? isStudentMode
          ? ['Present', 'Absent']
          : ['Present', 'Late', 'Half Day', 'Absent']
        : ['No Attendance Recorded'],
      datasets: [
        {
          data: hasData
            ? isStudentMode
              ? [present + late + halfday, absent]
              : [present, late, halfday, absent]
            : [1],
          backgroundColor: hasData
            ? isStudentMode
              ? ['#10b981', '#ef4444']
              : ['#10b981', '#f59e0b', '#06b6d4', '#ef4444']
            : ['#e2e8f0'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6,
          cutout: '68%',
        },
      ],
    };
  }, [activeAttendance, attendanceMode]);

  const attendanceDoughnutOptions = useMemo(
    () => ({
      plugins: {
        legend: {
          position: 'right',
          labels: { usePointStyle: true, padding: 12, color: '#495057', font: { size: 12.5, weight: '500' } },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (activeAttendance.total <= 0) return ' 0 Days';
              return ` ${ctx.label}: ${ctx.raw}`;
            },
          },
        },
      },
    }),
    [activeAttendance.total]
  );

  // Leave summary counts
  const leaveStats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    leavesList.forEach((lv) => {
      const st = Number(lv.leave_status ?? lv.status ?? 1);
      if (st === 2) approved++;
      else if (st === 3) rejected++;
      else pending++;
    });
    return { total: leavesList.length, pending, approved, rejected };
  }, [leavesList]);

  if (loading && !dashboardData) {
    return <LoadingScreen message="Loading Teacher Dashboard..." />;
  }

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <h3 className="mb-0 fw-bold">Teacher Dashboard</h3>
            {academicYear?.range && (
              <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
                <i className="ti ti-calendar-stats me-1"></i>
                Session: {academicYear.range}
              </Badge>
            )}
            {todayDayName && (
              <Badge bg="light" text="secondary" className="border">
                <i className="ti ti-clock me-1"></i>
                {todayDayName}
                {todayDate ? `, ${todayDate}` : ''}
              </Badge>
            )}
          </div>
          <nav className="mt-1">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Teacher Dashboard
              </li>
            </ol>
          </nav>
        </Col>

        {/* Header Quick Actions */}
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Link
            to="/teacher/attendance/student"
            className="btn btn-outline-primary btn-sm d-flex align-items-center"
          >
            <i className="ti ti-user-check me-1"></i> Student Attendance
          </Link>
          <Link
            to="/teacher/leaves/apply"
            className="btn btn-primary btn-sm d-flex align-items-center shadow-sm"
          >
            <i className="ti ti-calendar-plus me-1"></i> Apply Leave
          </Link>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Row 1: Teacher Profile + Schedule & Analytics + Announcements */}
      <Row className="g-3 mb-4">
        <Col xxl={8} xl={12}>
          {/* Teacher Profile Banner + Syllabus 3-State Doughnut Chart */}
          <Row className="g-3 mb-4">
            <Col xxl={7} xl={7} className="d-flex">
              <Card bg="dark" text="white" className="position-relative flex-fill border-0 shadow-sm mb-0">
                <Card.Body className="d-flex flex-column justify-content-between">
                  <div className="d-sm-flex align-items-center justify-content-between row-gap-3">
                    <div className="d-flex align-items-center overflow-hidden mb-2 mb-sm-0">
                      <Avatar
                        src={teacherInfo?.picture}
                        name={teacherName}
                        size={72}
                        rounded={false}
                        className="border border-2 border-white me-3 flex-shrink-0"
                        alt={teacherName}
                      />
                      <div className="overflow-hidden">
                        <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                          <Badge bg="primary">
                            {teacherInfo?.teacherId ||
                              (teacherInfo?.id ? `T-${teacherInfo.id}` : 'Faculty')}
                          </Badge>
                          {teacherInfo?.qualification && (
                            <Badge bg="light" text="dark">
                              {teacherInfo.qualification}
                            </Badge>
                          )}
                        </div>
                        <h3 className="text-white mb-1 text-truncate fw-bold">
                          {teacherName}
                        </h3>
                        <div className="d-flex align-items-center flex-wrap text-light small gap-2">
                          <span>
                            <i className="ti ti-chalkboard me-1"></i>
                            {primaryClassLabel}
                          </span>
                          {teacherInfo?.subjectName && (
                            <span>
                              &bull; <i className="ti ti-book me-1"></i>
                              {teacherInfo.subjectName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <Link
                      to="/teacher/profile"
                      className="btn btn-primary btn-sm flex-shrink-0"
                    >
                      <i className="ti ti-user-edit me-1"></i>Edit Profile
                    </Link>
                  </div>

                  {/* Footer meta inside dark profile banner */}
                  <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 border-top border-secondary pt-3 mt-3 small text-light">
                    <span>
                      <i className="ti ti-mail me-1"></i>
                      {teacherInfo?.email || 'No email registered'}
                    </span>
                    {teacherInfo?.phone && (
                      <span>
                        <i className="ti ti-phone me-1"></i>
                        {teacherInfo.phone}
                      </span>
                    )}
                  </div>
                </Card.Body>
              </Card>
            </Col>

            {/* Syllabus Breakdown Doughnut Chart */}
            <Col xxl={5} xl={5} className="d-flex">
              <Card className="flex-fill border-0 shadow-sm mb-0">
                <Card.Header className="bg-white border-bottom py-2 d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Syllabus Analytics
                  </Card.Title>
                  <Link
                    to="/teacher/academics/syllabus"
                    className="link-primary small fw-medium text-decoration-none"
                  >
                    View All &rarr;
                  </Link>
                </Card.Header>
                <Card.Body className="py-3 d-flex align-items-center">
                  <Row className="align-items-center w-100 g-2">
                    <Col sm={6}>
                      <ChartCanvas
                        type="doughnut"
                        data={syllabusDoughnutData}
                        options={syllabusDoughnutOptions}
                        centerText={`${syllabusStats.completedPct}%`}
                        centerSubtext="Completed"
                        height={145}
                      />
                    </Col>
                    <Col sm={6}>
                      <div className="d-flex flex-column gap-2 small">
                        <div className="d-flex align-items-center justify-content-between p-2 rounded bg-light">
                          <span>
                            <i
                              className="ti ti-circle-filled text-success me-1"
                              style={{ fontSize: '0.5rem' }}
                            ></i>
                            Completed
                          </span>
                          <span className="fw-bold text-dark">
                            {syllabusStats.completed} ({syllabusStats.completedPct}%)
                          </span>
                        </div>
                        <div className="d-flex align-items-center justify-content-between p-2 rounded bg-light">
                          <span>
                            <i
                              className="ti ti-circle-filled text-primary me-1"
                              style={{ fontSize: '0.5rem' }}
                            ></i>
                            In Progress
                          </span>
                          <span className="fw-bold text-dark">
                            {syllabusStats.inProgress} ({syllabusStats.inProgressPct}%)
                          </span>
                        </div>
                        <div className="d-flex align-items-center justify-content-between p-2 rounded bg-light">
                          <span>
                            <i
                              className="ti ti-circle-filled text-danger me-1"
                              style={{ fontSize: '0.5rem' }}
                            ></i>
                            Pending
                          </span>
                          <span className="fw-bold text-dark">
                            {syllabusStats.pending} ({syllabusStats.pendingPct}%)
                          </span>
                        </div>
                      </div>
                    </Col>
                  </Row>
                </Card.Body>
              </Card>
            </Col>
          </Row>

          {/* Today's Class Schedule */}
          <Card className="border-0 shadow-sm mb-4">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <div className="d-flex align-items-center">
                <i className="ti ti-clock-hour-4 text-primary fs-4 me-2"></i>
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Today&apos;s Class Schedule
                  </Card.Title>
                  <span className="text-muted small">
                    {todayDayName ? `${todayDayName}'s Timetable` : 'Daily Routine'}
                  </span>
                </div>
              </div>
              <Link to="/teacher/routine" className="btn btn-outline-primary btn-sm">
                Full Routine &rarr;
              </Link>
            </Card.Header>
            <Card.Body>
              {todayClasses.length === 0 ? (
                <NoData
                  title="No Classes Scheduled Today"
                  message="You have no classes scheduled on your routine for today."
                  imageHeight={80}
                  py={2}
                />
              ) : (
                <Row className="g-3">
                  {todayClasses.map((cls, idx) => (
                    <Col key={cls.id || idx} md={3} sm={6} xs={12}>
                      <div className="bg-light rounded p-3 border h-100 d-flex flex-column justify-content-between">
                        <div>
                          <div className="d-flex align-items-center justify-content-between mb-2 gap-1 flex-wrap">
                            <Badge bg="primary" className="d-inline-flex align-items-center">
                              <i className="ti ti-clock me-1"></i>
                              {cls.start_time ? String(cls.start_time).substring(0, 5) : '-'} -{' '}
                              {cls.end_time ? String(cls.end_time).substring(0, 5) : '-'}
                            </Badge>
                            {cls.period_name && (
                              <Badge bg="white" text="secondary" className="border">
                                {cls.period_name}
                              </Badge>
                            )}
                          </div>
                          <h6 className="text-dark fw-bold mb-1">
                            {cls.class_name
                              ? `Class ${cls.class_name}${
                                  cls.section_name ? ` (${cls.section_name})` : ''
                                }`
                              : 'Class -'}
                          </h6>
                        </div>
                        {cls.subject_name && (
                          <div className="mt-2 pt-2 border-top small text-muted">
                            <i className="ti ti-book me-1 text-primary"></i>
                            <span className="fw-medium text-dark">{cls.subject_name}</span>
                          </div>
                        )}
                      </div>
                    </Col>
                  ))}
                </Row>
              )}
            </Card.Body>
          </Card>
          {/* /Today's Class Schedule */}

          {/* Attendance Analytics Doughnut + Leave Status */}
          <Row className="g-3">
            {/* Attendance Analytics Card */}
            <Col xxl={6} xl={6} md={6} className="d-flex">
              <Card className="flex-fill border-0 shadow-sm mb-0">
                <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
                  <div className="d-flex align-items-center">
                    <i className="ti ti-chart-donut-3 text-primary fs-4 me-2"></i>
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Attendance
                    </Card.Title>
                  </div>

                  <ButtonGroup size="sm" role="group">
                    <Button
                      type="button"
                      variant={attendanceMode === 'teacher' ? 'primary' : 'outline-primary'}
                      onClick={() => setAttendanceMode('teacher')}
                    >
                      My Attendance
                    </Button>
                    <Button
                      type="button"
                      variant={attendanceMode === 'students' ? 'primary' : 'outline-primary'}
                      onClick={() => setAttendanceMode('students')}
                    >
                      Class Students
                    </Button>
                  </ButtonGroup>
                </Card.Header>

                <Card.Body className="d-flex flex-column justify-content-between">
                  {attendanceMode === 'teacher' ? (
                    <>
                      {/* Period Filter Pills for Teacher Personal Attendance */}
                      <div className="d-flex justify-content-between align-items-center flex-wrap gap-1 mb-2">
                        {[
                          { key: 'this_week', label: 'This Week' },
                          { key: 'last_week', label: 'Last Week' },
                          { key: 'last_month', label: 'Last Month' },
                          { key: 'overall', label: 'Overall' },
                        ].map((p) => (
                          <Button
                            key={p.key}
                            type="button"
                            size="sm"
                            variant={teacherAttPeriod === p.key ? 'dark' : 'outline-secondary'}
                            className="py-1 px-2"
                            style={{ fontSize: '0.8125rem' }}
                            onClick={() => setTeacherAttPeriod(p.key)}
                          >
                            {p.label}
                          </Button>
                        ))}
                      </div>

                      {/* Mon-Sun This Week Status Strip */}
                      {recentDays.length > 0 && (
                        <div className="d-flex justify-content-between align-items-center bg-light rounded p-2 mb-2 border">
                          {recentDays.map((d, idx) => {
                            const badgeColor =
                              d.status === '1'
                                ? 'bg-success text-white'
                                : d.status === '2'
                                ? 'bg-warning text-dark'
                                : d.status === '3'
                                ? 'bg-info text-white'
                                : d.status === '0'
                                ? 'bg-danger text-white'
                                : 'bg-white text-muted border';
                            const statusText =
                              d.status === '1'
                                ? 'Present'
                                : d.status === '2'
                                ? 'Late'
                                : d.status === '3'
                                ? 'Half Day'
                                : d.status === '0'
                                ? 'Absent'
                                : 'Not Marked';
                            return (
                              <div
                                key={d.date || idx}
                                className="text-center"
                                title={`${d.day_name} (${d.date}): ${statusText}`}
                              >
                                <span
                                  className="text-muted d-block mb-1"
                                  style={{ fontSize: '0.78rem' }}
                                >
                                  {d.day_name}
                                </span>
                                <span
                                  className={`badge rounded-circle d-inline-flex align-items-center justify-content-center p-0 ${badgeColor}`}
                                  style={{ width: '24px', height: '24px', fontSize: '0.7rem' }}
                                >
                                  {d.day}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="d-flex align-items-center justify-content-between bg-light rounded p-2 mb-2 border small">
                      <span className="text-muted">
                        <i className="ti ti-users me-1 text-primary"></i>
                        Today&apos;s Class Student Attendance
                      </span>
                      <Link
                        to="/teacher/attendance/student"
                        className="fw-semibold text-primary text-decoration-none"
                      >
                        Manage &rarr;
                      </Link>
                    </div>
                  )}

                  {/* Attendance Doughnut Chart */}
                  <div className="my-auto py-1">
                    <ChartCanvas
                      type="doughnut"
                      data={attendanceDoughnutData}
                      options={attendanceDoughnutOptions}
                      centerText={`${activeAttendance.pct}%`}
                      centerSubtext={
                        attendanceMode === 'students'
                          ? `${activeAttendance.total} Students`
                          : `${activeAttendance.total} Days`
                      }
                      height={165}
                    />
                  </div>

                  {/* Summary Metric Boxes (Students: Present/Absent only; Teacher: 4 states) */}
                  <Row className="g-2 mt-2 pt-2 border-top text-center">
                    <Col xs={attendanceMode === 'students' ? 6 : 3}>
                      <div className="p-2 rounded bg-success-subtle border border-success-subtle">
                        <h6 className="mb-0 fw-bold text-success">
                          {attendanceMode === 'students'
                            ? activeAttendance.present + activeAttendance.late + activeAttendance.halfday
                            : activeAttendance.present}
                        </h6>
                        <span className="text-muted small d-block">
                          Present
                        </span>
                      </div>
                    </Col>
                    {attendanceMode !== 'students' && (
                      <>
                        <Col xs={3}>
                          <div className="p-2 rounded bg-warning-subtle border border-warning-subtle">
                            <h6 className="mb-0 fw-bold text-warning-emphasis">
                              {activeAttendance.late}
                            </h6>
                            <span className="text-muted small d-block">
                              Late
                            </span>
                          </div>
                        </Col>
                        <Col xs={3}>
                          <div className="p-2 rounded bg-info-subtle border border-info-subtle">
                            <h6 className="mb-0 fw-bold text-info-emphasis">
                              {activeAttendance.halfday}
                            </h6>
                            <span className="text-muted small d-block">
                              Half Day
                            </span>
                          </div>
                        </Col>
                      </>
                    )}
                    <Col xs={attendanceMode === 'students' ? 6 : 3}>
                      <div className="p-2 rounded bg-danger-subtle border border-danger-subtle">
                        <h6 className="mb-0 fw-bold text-danger">
                          {activeAttendance.absent}
                        </h6>
                        <span className="text-muted small d-block">
                          Absent
                        </span>
                      </div>
                    </Col>
                  </Row>
                </Card.Body>
              </Card>
            </Col>
            {/* /Attendance Analytics Card */}

            {/* Leave Status */}
            <Col xxl={6} xl={6} md={6} className="d-flex">
              <Card className="flex-fill border-0 shadow-sm mb-0">
                <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
                  <div className="d-flex align-items-center">
                    <i className="ti ti-calendar-off text-danger fs-4 me-2"></i>
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      My Leave Status
                    </Card.Title>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    {leaveStats.pending > 0 && (
                      <Badge
                        bg="warning-subtle"
                        text="dark"
                        className="border border-warning-subtle"
                      >
                        {leaveStats.pending} Pending
                      </Badge>
                    )}
                    <Link
                      to="/teacher/leaves/my-leaves"
                      className="link-primary small fw-medium text-decoration-none"
                    >
                      View All &rarr;
                    </Link>
                  </div>
                </Card.Header>
                <Card.Body className="d-flex flex-column justify-content-between">
                  {leavesList.length === 0 ? (
                    <div className="my-auto">
                      <NoData
                        title="No Leave Applications"
                        message="No recent leave applications found."
                        imageHeight={75}
                        py={2}
                      />
                    </div>
                  ) : (
                    <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                      {leavesList.slice(0, 4).map((lv, lIdx) => {
                        const statusVal = Number(lv.leave_status ?? lv.status ?? 1);
                        const dateStr = lv.leave_date
                          ? String(lv.leave_date).split('T')[0]
                          : lv.first_leave_date
                          ? String(lv.first_leave_date).split('T')[0]
                          : '—';
                        return (
                          <div
                            key={lv.id || lIdx}
                            className="bg-light d-sm-flex align-items-center justify-content-between p-3 mb-2 rounded border"
                          >
                            <div className="d-flex align-items-center mb-2 mb-sm-0 overflow-hidden me-2">
                              <div
                                className="bg-danger-subtle text-danger flex-shrink-0 me-2 rounded-circle d-inline-flex align-items-center justify-content-center"
                                style={{ width: '40px', height: '40px' }}
                              >
                                <i className="ti ti-calendar-event fs-5"></i>
                              </div>
                              <div className="overflow-hidden">
                                <h6 className="mb-1 text-dark fw-semibold text-truncate">
                                  {lv.leave_name || 'Leave Application'}
                                </h6>
                                <p className="mb-0 text-muted small">
                                  <i className="ti ti-calendar me-1"></i>
                                  Date: {dateStr}
                                </p>
                              </div>
                            </div>
                            <div className="d-flex gap-1 flex-shrink-0">
                              {statusVal === 2 ? (
                                <Badge bg="success" className="d-inline-flex align-items-center">
                                  <i
                                    className="ti ti-circle-filled me-1"
                                    style={{ fontSize: '0.45rem' }}
                                  ></i>
                                  Approved
                                </Badge>
                              ) : statusVal === 3 ? (
                                <Badge bg="danger" className="d-inline-flex align-items-center">
                                  <i
                                    className="ti ti-circle-filled me-1"
                                    style={{ fontSize: '0.45rem' }}
                                  ></i>
                                  Rejected
                                </Badge>
                              ) : (
                                <Badge
                                  bg="warning"
                                  text="dark"
                                  className="d-inline-flex align-items-center"
                                >
                                  <i
                                    className="ti ti-circle-filled me-1"
                                    style={{ fontSize: '0.45rem' }}
                                  ></i>
                                  Pending
                                </Badge>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <Row className="g-2 mt-2 pt-2 border-top text-center small">
                    <Col xs={4}>
                      <div className="p-2 rounded bg-light">
                        <span className="text-muted small d-block">
                          Approved
                        </span>
                        <span className="fw-bold text-success">{leaveStats.approved}</span>
                      </div>
                    </Col>
                    <Col xs={4}>
                      <div className="p-2 rounded bg-light">
                        <span className="text-muted small d-block">
                          Pending
                        </span>
                        <span className="fw-bold text-warning-emphasis">{leaveStats.pending}</span>
                      </div>
                    </Col>
                    <Col xs={4}>
                      <div className="p-2 rounded bg-light">
                        <span className="text-muted small d-block">
                          Rejected
                        </span>
                        <span className="fw-bold text-danger">{leaveStats.rejected}</span>
                      </div>
                    </Col>
                  </Row>
                </Card.Body>
              </Card>
            </Col>
            {/* /Leave Status */}
          </Row>
        </Col>

        {/* Right Column: Tabbed Announcements & School Calendar (Events | Notices | Holidays) */}
        <Col xxl={4} xl={12} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center">
                <i className="ti ti-speakerphone text-primary fs-4 me-2"></i>
                <Card.Title as="h5" className="mb-0 fw-bold">
                  School Updates
                </Card.Title>
              </div>
              <Link
                to={
                  announcementTab === 'notices'
                    ? '/teacher/announcements/notices'
                    : announcementTab === 'holidays'
                    ? '/teacher/announcements/holidays'
                    : '/teacher/announcements/events'
                }
                className="link-primary small fw-medium text-decoration-none"
              >
                View All &rarr;
              </Link>
            </Card.Header>

            <Card.Body className="d-flex flex-column">
              <Tabs
                id="teacher-dashboard-updates-tabs"
                activeKey={announcementTab}
                onSelect={(k) => k && setAnnouncementTab(k)}
                fill
                className="mb-3"
              >
                <Tab eventKey="events" title="Events">
                  <div style={{ maxHeight: '560px', overflowY: 'auto' }}>
                    {events.length === 0 ? (
                      <NoData
                        title="No Upcoming Events"
                        message="No upcoming school events scheduled."
                        imageHeight={85}
                        py={3}
                      />
                    ) : (
                      events.map((evt, eIdx) => (
                        <div
                          key={evt.id || eIdx}
                          className="d-flex align-items-start border rounded p-3 mb-2 bg-light"
                        >
                          <div
                            className="bg-primary-subtle text-primary rounded-circle me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                            style={{ width: '40px', height: '40px' }}
                          >
                            <i className="ti ti-calendar-event fs-5"></i>
                          </div>
                          <div className="flex-fill overflow-hidden">
                            <h6 className="mb-1 text-dark fw-semibold text-truncate">
                              {evt.title || evt.name}
                            </h6>
                            <p className="text-muted small mb-0">
                              <i className="ti ti-calendar me-1"></i>
                              {evt.event_date
                                ? String(evt.event_date).split('T')[0]
                                : evt.date || 'Scheduled'}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Tab>

                <Tab eventKey="notices" title="Notices">
                  <div style={{ maxHeight: '560px', overflowY: 'auto' }}>
                    {notices.length === 0 ? (
                      <NoData
                        title="No Notices"
                        message="No recent notices published."
                        imageHeight={85}
                        py={3}
                      />
                    ) : (
                      notices.map((ntc, nIdx) => (
                        <div
                          key={ntc.id || nIdx}
                          className="d-flex align-items-start border rounded p-3 mb-2 bg-light"
                        >
                          <div
                            className="bg-info-subtle text-info rounded-circle me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                            style={{ width: '40px', height: '40px' }}
                          >
                            <i className="ti ti-note fs-5"></i>
                          </div>
                          <div className="flex-fill overflow-hidden">
                            <h6 className="mb-1 text-dark fw-semibold text-truncate">
                              {ntc.title || 'Notice'}
                            </h6>
                            <p className="text-muted small mb-0">
                              <i className="ti ti-calendar me-1"></i>
                              {ntc.publish_on
                                ? String(ntc.publish_on).split('T')[0]
                                : ntc.notice_date
                                ? String(ntc.notice_date).split('T')[0]
                                : 'Published'}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Tab>

                <Tab eventKey="holidays" title="Holidays">
                  <div style={{ maxHeight: '560px', overflowY: 'auto' }}>
                    {holidays.length === 0 ? (
                      <NoData
                        title="No Upcoming Holidays"
                        message="No upcoming holidays listed."
                        imageHeight={85}
                        py={3}
                      />
                    ) : (
                      holidays.map((hld, hIdx) => (
                        <div
                          key={hld.id || hIdx}
                          className="d-flex align-items-start border rounded p-3 mb-2 bg-light"
                        >
                          <div
                            className="bg-danger-subtle text-danger rounded-circle me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                            style={{ width: '40px', height: '40px' }}
                          >
                            <i className="ti ti-beach fs-5"></i>
                          </div>
                          <div className="flex-fill overflow-hidden">
                            <h6 className="mb-1 text-dark fw-semibold text-truncate">
                              {hld.title || hld.holiday_name || 'Holiday'}
                            </h6>
                            <p className="text-muted small mb-0">
                              <i className="ti ti-calendar me-1"></i>
                              {hld.date
                                ? String(hld.date).split('T')[0]
                                : hld.from_date
                                ? String(hld.from_date).split('T')[0]
                                : 'Holiday'}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </Tab>
              </Tabs>
            </Card.Body>
          </Card>
        </Col>
        {/* /Right Column */}
      </Row>
      {/* /Row 1 */}

      {/* Row 3: Syllabus / Lesson Plan Cards */}
      <Row>
        <Col md={12}>
          <Card className="border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <div className="d-flex align-items-center">
                <i className="ti ti-book text-success fs-4 me-2"></i>
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Syllabus / Lesson Plans
                  </Card.Title>
                  <span className="text-muted small">
                    Topic-wise progress across your assigned classes
                  </span>
                </div>
              </div>
              <Link
                to="/teacher/academics/syllabus"
                className="btn btn-outline-primary btn-sm"
              >
                Manage Syllabus &rarr;
              </Link>
            </Card.Header>
            <Card.Body>
              {syllabusList.length === 0 ? (
                <NoData
                  title="No Syllabus / Lesson Plans"
                  message="No lesson plans or syllabus topics found."
                  imageHeight={85}
                  py={2}
                />
              ) : (
                <div
                  className="d-flex gap-3 overflow-auto pb-2"
                  style={{ scrollbarWidth: 'thin' }}
                >
                  {syllabusList.map((syl, sIdx) => {
                    const colorClasses = [
                      {
                        badgeBg: 'warning-subtle',
                        badgeText: 'dark',
                        variant: 'warning',
                      },
                      {
                        badgeBg: 'info-subtle',
                        badgeText: 'dark',
                        variant: 'info',
                      },
                      {
                        badgeBg: 'danger-subtle',
                        badgeText: 'danger',
                        variant: 'danger',
                      },
                      {
                        badgeBg: 'success-subtle',
                        badgeText: 'success',
                        variant: 'success',
                      },
                    ];
                    const color = colorClasses[sIdx % colorClasses.length];
                    const pct =
                      syl.progress ||
                      (Number(syl.status) === 3 ? 100 : Number(syl.status) === 2 ? 70 : 10);
                    const isCompleted = Number(syl.status) === 3 || pct === 100;
                    const inProgress = Number(syl.status) === 2;

                    return (
                      <Card
                        key={syl.id || sIdx}
                        className="mb-0 flex-shrink-0 border shadow-none"
                        style={{ width: '250px' }}
                      >
                        <Card.Body className="p-3">
                          <div className="d-flex align-items-center justify-content-between mb-2">
                            <Badge bg={color.badgeBg} text={color.badgeText} className="fw-semibold">
                              {syl.class_name
                                ? String(syl.class_name).startsWith('Class')
                                  ? syl.class_name
                                  : `Class ${syl.class_name}`
                                : 'Class -'}
                            </Badge>
                            {syl.subject_name && (
                              <Badge
                                bg="light"
                                text="secondary"
                                className="border text-truncate"
                                style={{ maxWidth: '115px' }}
                              >
                                {syl.subject_name}
                              </Badge>
                            )}
                          </div>
                          <div className="border-bottom mb-3 pb-2" style={{ minHeight: '62px' }}>
                            <h6
                              className="mb-2 text-dark fw-semibold text-truncate"
                              title={
                                syl.lession ||
                                syl.topic_name ||
                                syl.unit_name ||
                                syl.title ||
                                'Lesson Plan'
                              }
                            >
                              {syl.lession ||
                                syl.topic_name ||
                                syl.unit_name ||
                                syl.title ||
                                'Lesson Plan'}
                            </h6>
                            <ProgressBar
                              now={pct}
                              variant={color.variant}
                              className="mb-1"
                              style={{ height: '6px' }}
                            />
                          </div>
                          <div className="d-flex align-items-center justify-content-between">
                            <span className="text-muted small">{pct}%</span>
                            {isCompleted ? (
                              <Badge bg="success" className="d-inline-flex align-items-center">
                                <i
                                  className="ti ti-circle-filled me-1"
                                  style={{ fontSize: '0.45rem' }}
                                ></i>
                                Completed
                              </Badge>
                            ) : inProgress ? (
                              <Badge bg="primary" className="d-inline-flex align-items-center">
                                <i
                                  className="ti ti-circle-filled me-1"
                                  style={{ fontSize: '0.45rem' }}
                                ></i>
                                In Progress
                              </Badge>
                            ) : (
                              <Badge bg="danger" className="d-inline-flex align-items-center">
                                <i
                                  className="ti ti-circle-filled me-1"
                                  style={{ fontSize: '0.45rem' }}
                                ></i>
                                Pending
                              </Badge>
                            )}
                          </div>
                        </Card.Body>
                      </Card>
                    );
                  })}
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
      {/* /Row 3 */}
    </div>
  );
};

export default TeacherDashboard;
