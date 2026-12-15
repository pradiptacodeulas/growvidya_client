import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Button, ButtonGroup, Card, Col, ProgressBar, Row } from 'react-bootstrap';
import Chart from 'chart.js/auto';
import { fetchDashboardStatsApi } from '../../api/adminDashboard.api';
import Avatar from '../../components/common/Avatar';
import usePermission from '../../hooks/usePermission';
import NoData from '../../components/common/NoData';
import { resolveImageUrl } from '../../utils/url.util';
import studentSvg from '../../assets/student.svg';
import teacherSvg from '../../assets/teacher.svg';
import staffSvg from '../../assets/staff.svg';

const FEES_MODULES = [
  'feesmanagement/payments',
  'feesmanagement/structures',
  'feesmanagement/components',
  'feesmanagement/allocations',
  'feesmanagement/invoices',
];

const INVENTORY_MODULES = [
  'inventory/settings',
  'inventory/masters',
  'inventory/suppliers',
  'inventory/kits',
  'inventory/requisitions',
  'inventory/purchaseOrders',
  'inventory/grn',
  'inventory/stock',
  'inventory/issuance',
  'inventory/returns',
  'inventory/transfers',
  'inventory/audits',
  'inventory/reports',
];

const LIBRARY_MODULES = [
  'library/settings',
  'library/policies',
  'library/catalog',
  'library/copies',
  'library/acquisitions',
  'library/members',
  'library/circulation',
  'library/reservations',
  'library/fines',
  'library/audits',
  'library/reports',
];

const formatINR = (val) => {
  const num = Number(val);
  if (isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
};

/**
 * Reusable Chart.js Canvas Component with optional Doughnut Center Text plugin
 */
const ChartCanvas = ({ type, data, options, centerText, centerSubtext, height = 220 }) => {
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

        c.font = 'bold 18px Inter, system-ui, sans-serif';
        c.fillStyle = '#1e293b';
        c.fillText(centerText, centerX, centerSubtext ? centerY - 8 : centerY);

        if (centerSubtext) {
          c.font = '600 12.5px Inter, system-ui, sans-serif';
          c.fillStyle = '#495057';
          c.fillText(centerSubtext, centerX, centerY + 12);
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

const AdminDashboard = () => {
  const { user } = useSelector((state) => state.auth || {});
  const { hasAny, isSuperAdmin } = usePermission();
  const [searchParams] = useSearchParams();
  const isBranchView = searchParams.get('view') === 'branch';

  const [stats, setStats] = useState({
    branchInfo: null,
    students: { total: 0, active: 0, inactive: 0 },
    teachers: { total: 0, active: 0, inactive: 0 },
    staff: { total: 0, active: 0, inactive: 0 },
    parents: { total: 0, active: 0, inactive: 0 },
    attendanceSummary: {
      students: { present: 0, absent: 0, late: 0, halfday: 0 },
      teachers: { present: 0, absent: 0, late: 0, halfday: 0 },
      staff: { present: 0, absent: 0, late: 0, halfday: 0 },
    },
    leaveRequests: [],
    notices: [],
    studentActivities: [],
    feesSummary: {
      totalInvoiced: 0,
      totalPaid: 0,
      totalDue: 0,
      byClass: [],
    },
    inventorySummary: {
      totalItems: 0,
      totalStores: 0,
      totalValuation: 0,
      totalUnitsOnHand: 0,
      lowStockCount: 0,
      pendingRequisitions: 0,
      openPurchaseOrders: 0,
      openPoValue: 0,
      assets: { total: 0, issued: 0, inStore: 0, maintenance: 0 },
      byCategory: [],
      lowStockAlerts: [],
    },
    librarySummary: {
      totalLibraries: 0,
      totalTitles: 0,
      totalCopies: 0,
      availableCopies: 0,
      issuedCopies: 0,
      reservedCopies: 0,
      unavailableCopies: 0,
      totalValuation: 0,
      activeMembersCount: 0,
      overdueLoansCount: 0,
      activeReservationsCount: 0,
      unpaidFinesCount: 0,
      unpaidFinesAmount: 0,
      collectedFinesAmount: 0,
      byCategory: [],
      overdueAlerts: [],
    },
    recentAlert: null,
  });
  const [loading, setLoading] = useState(true);
  const [attendanceTab, setAttendanceTab] = useState('students'); // 'all' | 'students' | 'teachers' | 'staff'
  const [feesViewMode, setFeesViewMode] = useState('charts'); // 'charts' | 'list'

  const isSchoolSuperAdmin = Boolean(
    isSuperAdmin ||
      user?.isSuperAdmin ||
      Number(user?.adminType || user?.admin_type) === 1 ||
      String(user?.roleName || user?.role_name || '').toLowerCase() === 'super admin'
  );

  const isMultiBranch =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple';

  const canViewFees = isSuperAdmin || hasAny(FEES_MODULES, 'view');
  const canViewInventory = isSuperAdmin || hasAny(INVENTORY_MODULES, 'view');
  const canViewLibrary = isSuperAdmin || hasAny(LIBRARY_MODULES, 'view');

  const loadStats = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetchDashboardStatsApi();
      if (response && response.data && typeof response.data === 'object') {
        setStats(response.data);
      }
    } catch (err) {
      console.error('Failed to fetch dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isSchoolSuperAdmin && !isBranchView) {
      return;
    }
    loadStats();

    const handleBranchChange = () => {
      loadStats();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, [isSchoolSuperAdmin, isBranchView, loadStats]);

  // School Super Admins default to the Organization Dashboard unless viewing operational dashboard (?view=branch)
  if (isSchoolSuperAdmin && !isBranchView) {
    return <Navigate to="/admin/super-admin/dashboard" replace />;
  }

  // Active campus context name
  const cachedBranchId =
    typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const cachedBranchName =
    typeof window !== 'undefined' ? localStorage.getItem('active_branch_name') : '';
  const activeBranchLabel =
    stats?.branchInfo?.branchName ||
    (cachedBranchId && cachedBranchId !== 'all' ? cachedBranchName : '') ||
    (!isSchoolSuperAdmin ? user?.branchName || user?.branch_name : '');

  const schoolName = user?.schoolName || user?.school_name || '';
  const schoolLogo = resolveImageUrl(user?.schoolLogo || user?.school_logo);

  // ---------------------------------------------------------------------------
  // Attendance Calculations (includes present, late, halfday, absent)
  // ---------------------------------------------------------------------------
  const currentAttendance = useMemo(() => {
    const summary = stats?.attendanceSummary || {};
    if (attendanceTab === 'all') {
      const stu = summary.students || {};
      const tch = summary.teachers || {};
      const stf = summary.staff || {};
      return {
        present: Number(stu.present || 0) + Number(tch.present || 0) + Number(stf.present || 0),
        absent: Number(stu.absent || 0) + Number(tch.absent || 0) + Number(stf.absent || 0),
        late: Number(stu.late || 0) + Number(tch.late || 0) + Number(stf.late || 0),
        halfday: Number(stu.halfday || 0) + Number(tch.halfday || 0) + Number(stf.halfday || 0),
      };
    }
    const target = summary[attendanceTab] || {};
    return {
      present: Number(target.present || 0),
      absent: Number(target.absent || 0),
      late: Number(target.late || 0),
      halfday: Number(target.halfday || 0),
    };
  }, [stats?.attendanceSummary, attendanceTab]);

  const totalAtt =
    currentAttendance.present +
    currentAttendance.absent +
    currentAttendance.late +
    currentAttendance.halfday;

  const attRate =
    totalAtt > 0
      ? Math.round(
          ((currentAttendance.present + currentAttendance.late + currentAttendance.halfday) /
            totalAtt) *
            100
        )
      : 0;

  const attendanceDoughnutData = useMemo(() => {
    const { present, late, halfday, absent } = currentAttendance;
    const hasMarked = totalAtt > 0;
    const isStudentOnly = attendanceTab === 'students';
    return {
      labels: hasMarked
        ? isStudentOnly
          ? ['Present', 'Absent']
          : ['Present', 'Late', 'Half Day', 'Absent']
        : ['No Attendance Marked Today'],
      datasets: [
        {
          data: hasMarked
            ? isStudentOnly
              ? [present + late + halfday, absent]
              : [present, late, halfday, absent]
            : [1],
          backgroundColor: hasMarked
            ? isStudentOnly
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
  }, [currentAttendance, totalAtt, attendanceTab]);

  const attendanceDoughnutOptions = useMemo(
    () => ({
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, padding: 12, color: '#495057', font: { size: 12.5, weight: '500' } },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (totalAtt <= 0) return ' 0 Marked';
              return ` ${ctx.label}: ${ctx.raw}`;
            },
          },
        },
      },
    }),
    [totalAtt]
  );

  // ---------------------------------------------------------------------------
  // Fees Calculations & Charts
  // ---------------------------------------------------------------------------
  const feesTotal = Number(stats?.feesSummary?.totalInvoiced || 0);
  const feesPaid = Number(stats?.feesSummary?.totalPaid || 0);
  const feesDue = Number(stats?.feesSummary?.totalDue || 0);
  const feesByClass = stats?.feesSummary?.byClass || [];

  const feeCollectionRate =
    feesTotal > 0 ? Math.round((feesPaid / feesTotal) * 100) : 0;

  const feeDoughnutData = useMemo(() => {
    const hasData = feesPaid > 0 || feesDue > 0;
    return {
      labels: hasData ? ['Collected (₹)', 'Outstanding (₹)'] : ['No Invoices Yet'],
      datasets: [
        {
          data: hasData ? [feesPaid, feesDue] : [1],
          backgroundColor: hasData ? ['#10b981', '#ef4444'] : ['#e2e8f0'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6,
          cutout: '70%',
        },
      ],
    };
  }, [feesPaid, feesDue]);

  const feeDoughnutOptions = useMemo(
    () => ({
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, padding: 12, color: '#495057', font: { size: 12.5, weight: '500' } },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (feesTotal <= 0) return ' ₹0';
              return ` ${ctx.label}: ${formatINR(ctx.raw)}`;
            },
          },
        },
      },
    }),
    [feesTotal]
  );

  const classFeeBarData = useMemo(() => {
    const hasClasses = Array.isArray(feesByClass) && feesByClass.length > 0;
    if (!hasClasses) {
      return {
        labels: ['Total Invoiced', 'Collected', 'Outstanding'],
        datasets: [
          {
            label: 'Amount (₹)',
            data: [feesTotal, feesPaid, feesDue],
            backgroundColor: ['#3b82f6', '#10b981', '#ef4444'],
            borderRadius: 6,
            maxBarThickness: 40,
          },
        ],
      };
    }

    return {
      labels: feesByClass.map((c) => `Class ${c.class_name || c.className || 'N/A'}`),
      datasets: [
        {
          label: 'Collected (₹)',
          data: feesByClass.map((c) => Number(c.paid || 0)),
          backgroundColor: '#10b981',
          borderRadius: 6,
        },
        {
          label: 'Outstanding (₹)',
          data: feesByClass.map((c) => Number(c.due || 0)),
          backgroundColor: '#ef4444',
          borderRadius: 6,
        },
      ],
    };
  }, [feesByClass, feesTotal, feesPaid, feesDue]);

  const classFeeBarOptions = useMemo(
    () => ({
      plugins: {
        legend: {
          display: Array.isArray(feesByClass) && feesByClass.length > 0,
          position: 'top',
          labels: { usePointStyle: true, color: '#495057', font: { size: 12.5, weight: '500' } },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label || ''}: ${formatINR(ctx.raw)}`,
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: (val) => `₹${Number(val).toLocaleString('en-IN')}`,
          },
          grid: { color: '#f1f5f9' },
        },
        x: {
          grid: { display: false },
        },
      },
    }),
    [feesByClass]
  );

  // Leave request status counts
  const leaveCounts = useMemo(() => {
    const list = stats?.leaveRequests || [];
    return {
      total: list.length,
      pending: list.filter((l) => l.status === 'Pending').length,
      approved: list.filter((l) => l.status === 'Approved').length,
    };
  }, [stats?.leaveRequests]);

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <div className="d-flex align-items-center">
            {schoolLogo ? (
              <img
                src={schoolLogo}
                alt="School Logo"
                className="me-3 rounded border"
                style={{ width: '46px', height: '46px', objectFit: 'contain' }}
              />
            ) : (
              <div
                className="d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary rounded me-3 fw-bold fs-4 flex-shrink-0"
                style={{ width: '48px', height: '48px' }}
              >
                {(activeBranchLabel || schoolName || 'B').charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <h3 className="mb-0 fw-bold">
                  {isMultiBranch || isBranchView ? 'Branch Dashboard' : 'Admin Dashboard'}
                </h3>
                <Badge
                  bg={activeBranchLabel ? 'info-subtle' : 'success-subtle'}
                  text={activeBranchLabel ? 'info-emphasis' : 'success-emphasis'}
                  className={`border ${
                    activeBranchLabel ? 'border-info-subtle' : 'border-success-subtle'
                  }`}
                >
                  <i className="ti ti-map-pin me-1"></i>
                  {activeBranchLabel
                    ? `Campus: ${activeBranchLabel}${
                        stats?.branchInfo?.branchCode ? ` (${stats.branchInfo.branchCode})` : ''
                      }`
                    : isMultiBranch
                    ? 'All Campuses (Consolidated)'
                    : schoolName || 'Main Campus'}
                </Badge>
              </div>
              <nav className="mt-1" aria-label="breadcrumb">
                <ol className="breadcrumb mb-0">
                  <li className="breadcrumb-item">
                    <Link
                      to={
                        isSchoolSuperAdmin
                          ? '/admin/dashboard?view=branch'
                          : '/admin/dashboard'
                      }
                    >
                      Dashboard
                    </Link>
                  </li>
                  <li className="breadcrumb-item active" aria-current="page">
                    {isMultiBranch || isBranchView ? 'Branch Operations' : 'Admin Dashboard'}
                  </li>
                </ol>
              </nav>
            </div>
          </div>
        </Col>

        {/* Header Quick Actions */}
        {isSchoolSuperAdmin && (
          <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
            {isMultiBranch && (
              <Button
                as={Link}
                to="/admin/settings/branches"
                variant="outline-primary"
                size="sm"
                className="d-flex align-items-center"
              >
                <i className="ti ti-building-community me-1"></i> Manage Branches
              </Button>
            )}
            <Button
              as={Link}
              to="/admin/super-admin/dashboard"
              variant="primary"
              size="sm"
              className="d-flex align-items-center"
            >
              <i className="ti ti-chart-pie me-1"></i> Organization Dashboard
            </Button>
          </Col>
        )}
      </Row>
      {/* /Page Header */}

      {/* Row 1: 4 Metric Cards (Total Students, Teachers, Staff, Parents) */}
      <Row className="g-3 mb-4">
        {/* Total Students */}
        <Col xxl={3} sm={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Link to="/admin/students" className="text-decoration-none">
              <Card.Body>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div
                    className="d-inline-flex align-items-center justify-content-center bg-danger-subtle rounded flex-shrink-0"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <img
                      src={studentSvg}
                      alt="student"
                      style={{ width: '28px', height: '28px' }}
                    />
                  </div>
                  <Badge bg="danger">Students</Badge>
                </div>
                <h3 className="mb-1 text-dark fw-bold">
                  {loading ? '...' : stats?.students?.total ?? 0}
                </h3>
                <p className="text-muted small mb-3">Total Enrolled Students</p>
                <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                  <span className="text-success fw-semibold">
                    <i className="ti ti-circle-check me-1"></i> Active:{' '}
                    {stats?.students?.active ?? 0}
                  </span>
                  <span className="text-muted">
                    Inactive: {stats?.students?.inactive ?? 0}
                  </span>
                </div>
              </Card.Body>
            </Link>
          </Card>
        </Col>

        {/* Total Teachers */}
        <Col xxl={3} sm={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Link to="/admin/teachers" className="text-decoration-none">
              <Card.Body>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div
                    className="d-inline-flex align-items-center justify-content-center bg-secondary-subtle rounded flex-shrink-0"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <img
                      src={teacherSvg}
                      alt="teacher"
                      style={{ width: '28px', height: '28px' }}
                    />
                  </div>
                  <Badge bg="info" text="dark">Teachers</Badge>
                </div>
                <h3 className="mb-1 text-dark fw-bold">
                  {loading ? '...' : stats?.teachers?.total ?? 0}
                </h3>
                <p className="text-muted small mb-3">Total Faculty / Teachers</p>
                <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                  <span className="text-success fw-semibold">
                    <i className="ti ti-circle-check me-1"></i> Active:{' '}
                    {stats?.teachers?.active ?? 0}
                  </span>
                  <span className="text-muted">
                    Inactive: {stats?.teachers?.inactive ?? 0}
                  </span>
                </div>
              </Card.Body>
            </Link>
          </Card>
        </Col>

        {/* Total Staff */}
        <Col xxl={3} sm={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Link to="/admin/staff" className="text-decoration-none">
              <Card.Body>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div
                    className="d-inline-flex align-items-center justify-content-center bg-warning-subtle rounded flex-shrink-0"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <img
                      src={staffSvg}
                      alt="staff"
                      style={{ width: '28px', height: '28px' }}
                    />
                  </div>
                  <Badge bg="warning" text="dark">Staff</Badge>
                </div>
                <h3 className="mb-1 text-dark fw-bold">
                  {loading ? '...' : stats?.staff?.total ?? 0}
                </h3>
                <p className="text-muted small mb-3">Total Administrative Staff</p>
                <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                  <span className="text-success fw-semibold">
                    <i className="ti ti-circle-check me-1"></i> Active:{' '}
                    {stats?.staff?.active ?? 0}
                  </span>
                  <span className="text-muted">
                    Inactive: {stats?.staff?.inactive ?? 0}
                  </span>
                </div>
              </Card.Body>
            </Link>
          </Card>
        </Col>

        {/* Total Parents */}
        <Col xxl={3} sm={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Link to="/admin/parents" className="text-decoration-none">
              <Card.Body>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div
                    className="d-inline-flex align-items-center justify-content-center bg-success-subtle rounded flex-shrink-0"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <i className="ti ti-users fs-4 text-success"></i>
                  </div>
                  <Badge bg="success">Parents</Badge>
                </div>
                <h3 className="mb-1 text-dark fw-bold">
                  {loading ? '...' : stats?.parents?.total ?? 0}
                </h3>
                <p className="text-muted small mb-3">Total Registered Parents</p>
                <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                  <span className="text-success fw-semibold">
                    <i className="ti ti-circle-check me-1"></i> Active:{' '}
                    {stats?.parents?.active ?? 0}
                  </span>
                  <span className="text-muted">
                    Inactive: {stats?.parents?.inactive ?? 0}
                  </span>
                </div>
              </Card.Body>
            </Link>
          </Card>
        </Col>
      </Row>
      {/* /Row 1 */}

      {/* Row 2: 4 Action Links */}
      <Row className="g-3 mb-4">
        {/* View Attendance */}
        <Col xl={3} md={6} className="d-flex">
          <Card
            as={Link}
            to="/admin/attendance/student"
            className="bg-warning-subtle border border-warning-subtle flex-fill text-decoration-none shadow-sm mb-0"
          >
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between">
                <div className="d-flex align-items-center">
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-warning rounded flex-shrink-0 me-2"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <i className="ti ti-calendar-share fs-4 text-white"></i>
                  </span>
                  <div className="overflow-hidden">
                    <h6 className="fw-semibold text-dark mb-0">
                      View Attendance
                    </h6>
                  </div>
                </div>
                <span
                  className="btn btn-light border p-0 flex-shrink-0 rounded-circle d-inline-flex align-items-center justify-content-center"
                  style={{ width: '32px', height: '32px' }}
                >
                  <i className="ti ti-chevron-right"></i>
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>

        {/* New Events */}
        <Col xl={3} md={6} className="d-flex">
          <Card
            as={Link}
            to="/admin/announcement/event"
            className="bg-success-subtle border border-success-subtle flex-fill text-decoration-none shadow-sm mb-0"
          >
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between">
                <div className="d-flex align-items-center">
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-success rounded flex-shrink-0 me-2"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <i className="ti ti-speakerphone fs-4 text-white"></i>
                  </span>
                  <div className="overflow-hidden">
                    <h6 className="fw-semibold text-dark mb-0">
                      New Events
                    </h6>
                  </div>
                </div>
                <span
                  className="btn btn-light border p-0 flex-shrink-0 rounded-circle d-inline-flex align-items-center justify-content-center"
                  style={{ width: '32px', height: '32px' }}
                >
                  <i className="ti ti-chevron-right"></i>
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>

        {/* Holiday */}
        <Col xl={3} md={6} className="d-flex">
          <Card
            as={Link}
            to="/admin/announcement/holiday"
            className="bg-danger-subtle border border-danger-subtle flex-fill text-decoration-none shadow-sm mb-0"
          >
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between">
                <div className="d-flex align-items-center">
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-danger rounded flex-shrink-0 me-2"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <i className="ti ti-calendar-event fs-4 text-white"></i>
                  </span>
                  <div className="overflow-hidden">
                    <h6 className="fw-semibold text-dark mb-0">Holiday</h6>
                  </div>
                </div>
                <span
                  className="btn btn-light border p-0 flex-shrink-0 rounded-circle d-inline-flex align-items-center justify-content-center"
                  style={{ width: '32px', height: '32px' }}
                >
                  <i className="ti ti-chevron-right"></i>
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>

        {/* Finance & Accounts */}
        <Col xl={3} md={6} className="d-flex">
          <Card
            as={Link}
            to="/admin/fees/dashboard"
            className="bg-secondary-subtle border border-secondary-subtle flex-fill text-decoration-none shadow-sm mb-0"
          >
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between">
                <div className="d-flex align-items-center">
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-secondary rounded flex-shrink-0 me-2"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <i className="ti ti-moneybag fs-4 text-white"></i>
                  </span>
                  <div className="overflow-hidden">
                    <h6 className="fw-semibold text-dark mb-0">
                      Finance &amp; Accounts
                    </h6>
                  </div>
                </div>
                <span
                  className="btn btn-light border p-0 flex-shrink-0 rounded-circle d-inline-flex align-items-center justify-content-center"
                  style={{ width: '32px', height: '32px' }}
                >
                  <i className="ti ti-chevron-right"></i>
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
      {/* /Row 2 */}

      {/* Row 3: Visual Analytics — Today's Attendance Doughnut + Fees Collection Charts */}
      <Row className="g-3 mb-4">
        {/* Today's Attendance Doughnut Chart Widget */}
        <Col xxl={4} xl={5} md={12} className="d-flex flex-column">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <div className="d-flex align-items-center">
                <i className="ti ti-chart-donut-3 text-primary fs-4 me-2"></i>
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">Today&apos;s Attendance</Card.Title>
                  <span className="text-muted small">Live daily attendance breakdown</span>
                </div>
              </div>
              <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                {attRate}% Rate
              </Badge>
            </Card.Header>

            <Card.Body className="d-flex flex-column justify-content-between">
              {/* Role Filter Pills */}
              <div className="d-flex justify-content-center gap-1 mb-3 flex-wrap">
                {[
                  { key: 'students', label: 'Students' },
                  { key: 'teachers', label: 'Teachers' },
                  { key: 'staff', label: 'Staff' },
                  { key: 'all', label: 'All' },
                ].map((item) => (
                  <Button
                    key={item.key}
                    type="button"
                    size="sm"
                    variant={attendanceTab === item.key ? 'primary' : 'light'}
                    className={`${attendanceTab === item.key ? '' : 'border'} py-1 px-3 fw-medium`}
                    onClick={() => setAttendanceTab(item.key)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>

              {/* Attendance Doughnut Chart */}
              <div className="my-auto py-1">
                <ChartCanvas
                  type="doughnut"
                  data={attendanceDoughnutData}
                  options={attendanceDoughnutOptions}
                  centerText={`${attRate}%`}
                  centerSubtext={`${totalAtt} Marked`}
                  height={210}
                />
              </div>

              {/* Attendance Metric Boxes (Students: Present/Absent only; Teachers/Staff/All: 4 states) */}
              <Row className="g-2 mt-2 pt-2 border-top text-center">
                <Col xs={attendanceTab === 'students' ? 6 : 3}>
                  <div className="p-2 rounded bg-success-subtle border border-success-subtle">
                    <h6 className="mb-0 fw-bold text-success">
                      {attendanceTab === 'students'
                        ? currentAttendance.present + currentAttendance.late + currentAttendance.halfday
                        : currentAttendance.present}
                    </h6>
                    <span className="text-muted small d-block">
                      Present
                    </span>
                  </div>
                </Col>
                {attendanceTab !== 'students' && (
                  <>
                    <Col xs={3}>
                      <div className="p-2 rounded bg-warning-subtle border border-warning-subtle">
                        <h6 className="mb-0 fw-bold text-warning">
                          {currentAttendance.late}
                        </h6>
                        <span className="text-muted small d-block">
                          Late
                        </span>
                      </div>
                    </Col>
                    <Col xs={3}>
                      <div className="p-2 rounded bg-info-subtle border border-info-subtle">
                        <h6 className="mb-0 fw-bold text-info">
                          {currentAttendance.halfday}
                        </h6>
                        <span className="text-muted small d-block">
                          Half Day
                        </span>
                      </div>
                    </Col>
                  </>
                )}
                <Col xs={attendanceTab === 'students' ? 6 : 3}>
                  <div className="p-2 rounded bg-danger-subtle border border-danger-subtle">
                    <h6 className="mb-0 fw-bold text-danger">
                      {currentAttendance.absent}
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

        {/* Fees Collection & Class-wise Analytics */}
        <Col xxl={8} xl={7} md={12} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center">
                <i className="ti ti-chart-bar text-success fs-4 me-2"></i>
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">Fees Collection Analytics</Card.Title>
                  <span className="text-muted small">
                    Invoiced vs. collected fee revenue across classes
                  </span>
                </div>
              </div>

              {canViewFees && (
                <div className="d-flex align-items-center gap-2">
                  <ButtonGroup size="sm">
                    <Button
                      type="button"
                      variant={feesViewMode === 'charts' ? 'primary' : 'outline-primary'}
                      onClick={() => setFeesViewMode('charts')}
                    >
                      <i className="ti ti-chart-pie me-1"></i>Visual Charts
                    </Button>
                    <Button
                      type="button"
                      variant={feesViewMode === 'list' ? 'primary' : 'outline-primary'}
                      onClick={() => setFeesViewMode('list')}
                    >
                      <i className="ti ti-list-details me-1"></i>Class Progress
                    </Button>
                  </ButtonGroup>
                  <Button as={Link} to="/admin/fees/dashboard" variant="outline-secondary" size="sm">
                    View All &rarr;
                  </Button>
                </div>
              )}
            </Card.Header>

            <Card.Body className="d-flex flex-column justify-content-between">
              {!canViewFees ? (
                <div className="text-center py-5 text-muted my-auto">
                  <i className="ti ti-lock fs-1 text-warning mb-2 d-block"></i>
                  <h5 className="fw-semibold text-dark mb-1">Permission Required</h5>
                  <p className="mb-0 text-muted">
                    You do not have permission to view fees collection records.
                  </p>
                </div>
              ) : (
                <>
                  {/* Fee Metric Summary Boxes */}
                  <Row className="g-3 mb-3">
                    <Col md={4}>
                      <div className="border rounded p-3 bg-primary-subtle d-flex align-items-center justify-content-between">
                        <div>
                          <p className="text-muted small mb-1">Total Invoiced</p>
                          <h4 className="fw-bold mb-0 text-primary">
                            {formatINR(feesTotal)}
                          </h4>
                        </div>
                        <span
                          className="d-inline-flex align-items-center justify-content-center bg-primary text-white rounded-circle flex-shrink-0"
                          style={{ width: '40px', height: '40px' }}
                        >
                          <i className="ti ti-file-invoice fs-5"></i>
                        </span>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="border rounded p-3 bg-success-subtle d-flex align-items-center justify-content-between">
                        <div>
                          <p className="text-muted small mb-1">Total Collected</p>
                          <h4 className="fw-bold mb-0 text-success">
                            {formatINR(feesPaid)}
                          </h4>
                        </div>
                        <Badge bg="success">{feeCollectionRate}%</Badge>
                      </div>
                    </Col>
                    <Col md={4}>
                      <div className="border rounded p-3 bg-danger-subtle d-flex align-items-center justify-content-between">
                        <div>
                          <p className="text-muted small mb-1">Total Outstanding</p>
                          <h4 className="fw-bold mb-0 text-danger">
                            {formatINR(feesDue)}
                          </h4>
                        </div>
                        <span
                          className="d-inline-flex align-items-center justify-content-center bg-danger text-white rounded-circle flex-shrink-0"
                          style={{ width: '40px', height: '40px' }}
                        >
                          <i className="ti ti-alert-circle fs-5"></i>
                        </span>
                      </div>
                    </Col>
                  </Row>

                  {/* Toggleable Visual Charts OR Class Breakdown Progress List */}
                  {feesViewMode === 'charts' ? (
                    <Row className="g-3 align-items-center my-auto">
                      <Col lg={5}>
                        <ChartCanvas
                          type="doughnut"
                          data={feeDoughnutData}
                          options={feeDoughnutOptions}
                          centerText={`${feeCollectionRate}%`}
                          centerSubtext="Collected"
                          height={205}
                        />
                      </Col>
                      <Col lg={7}>
                        <ChartCanvas
                          type="bar"
                          data={classFeeBarData}
                          options={classFeeBarOptions}
                          height={205}
                        />
                      </Col>
                    </Row>
                  ) : (
                    <Row
                      className="g-2 my-auto"
                      style={{ maxHeight: '215px', overflowY: 'auto' }}
                    >
                      {feesByClass.length > 0 ? (
                        feesByClass.map((cls, idx) => {
                          const clsTotal = Number(cls.total || 0);
                          const clsPaid = Number(cls.paid || 0);
                          const clsDue = Number(cls.due || 0);
                          const clsPct =
                            clsTotal > 0 ? Math.round((clsPaid / clsTotal) * 100) : 0;
                          return (
                            <Col md={6} key={idx}>
                              <div className="p-2 border rounded bg-light">
                                <div className="d-flex justify-content-between align-items-center mb-1">
                                  <span className="fw-bold small text-dark">
                                    Class {cls.class_name || cls.className}
                                  </span>
                                  <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                                    {clsPct}% Paid
                                  </Badge>
                                </div>
                                <div className="d-flex justify-content-between small text-muted mb-1">
                                  <span>Paid: {formatINR(clsPaid)}</span>
                                  <span>Due: {formatINR(clsDue)}</span>
                                </div>
                                <ProgressBar now={clsPct} variant="success" style={{ height: '6px' }} />
                              </div>
                            </Col>
                          );
                        })
                      ) : (
                        <div className="text-center py-4 text-muted">
                          No class-wise fee invoice data available.
                        </div>
                      )}
                    </Row>
                  )}

                  {/* Recent Fee Payment Highlight Banner (from stats.recentAlert) */}
                  {stats.recentAlert && (
                    <div className="mt-3 pt-2 border-top">
                      <div className="d-flex align-items-center justify-content-between p-2 rounded bg-light border flex-wrap gap-2">
                        <div className="d-flex align-items-center">
                          <Avatar
                            src={stats.recentAlert.picture}
                            name={stats.recentAlert.studentName}
                            size={36}
                            rounded={true}
                            className="me-2 flex-shrink-0"
                          />
                          <div>
                            <div className="d-flex align-items-center gap-2 flex-wrap">
                              <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                                Latest Fee Payment
                              </Badge>
                              <span className="fw-bold text-dark small">
                                {stats.recentAlert.studentName}
                              </span>
                              {stats.recentAlert.className && (
                                <span className="text-muted small">
                                  (Class {stats.recentAlert.className}
                                  {stats.recentAlert.sectionName
                                    ? ` - ${stats.recentAlert.sectionName}`
                                    : ''}
                                  )
                                </span>
                              )}
                            </div>
                            <span className="text-muted small d-block">
                              {stats.recentAlert.invoiceTitle || 'Fee Payment'}
                              {stats.recentAlert.receiptNo
                                ? ` • Receipt: ${stats.recentAlert.receiptNo}`
                                : ''}
                              {stats.recentAlert.paymentDate
                                ? ` • ${stats.recentAlert.paymentDate}`
                                : ''}
                            </span>
                          </div>
                        </div>
                        <div className="text-end">
                          <span className="fw-bold text-success">
                            +{formatINR(stats.recentAlert.amountPaid)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
      {/* /Row 3 */}

      {/* Integrated Inventory & Asset Management Section */}
      {canViewInventory && (
        <Card className="border-0 shadow-sm mb-4">
          <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div className="d-flex align-items-center">
              <i className="ti ti-package text-primary fs-4 me-2"></i>
              <div>
                <Card.Title as="h5" className="mb-0 fw-bold">Inventory &amp; Asset Management</Card.Title>
                <span className="text-muted small">
                  Live stock valuation, campus stores, procurement pipeline &amp; serialized fixed assets
                </span>
              </div>
            </div>
            <div className="d-flex align-items-center flex-wrap gap-2">
              <Button as={Link} to="/admin/inventory/stock" size="sm" variant="outline-primary">
                <i className="ti ti-replace me-1"></i>Live Stock
              </Button>
              <Button as={Link} to="/admin/inventory/issuance" size="sm" variant="outline-success">
                <i className="ti ti-arrows-right-left me-1"></i>Issue Stock / Kits
              </Button>
              <Button as={Link} to="/admin/inventory/purchase-orders" size="sm" variant="outline-secondary">
                <i className="ti ti-shopping-cart me-1"></i>Procurement
              </Button>
              <Button as={Link} to="/admin/inventory/masters" size="sm" variant="primary">
                <i className="ti ti-box me-1"></i>Catalog &amp; Stores
              </Button>
            </div>
          </Card.Header>

          <Card.Body>
            <Row className="g-3 mb-3">
              <Col xl={3} sm={6}>
                <div className="border rounded p-3 bg-primary-subtle h-100 d-flex align-items-center justify-content-between">
                  <div>
                    <p className="text-muted small mb-1">Total Stock Valuation</p>
                    <h4 className="fw-bold mb-1 text-primary">
                      {formatINR(stats?.inventorySummary?.totalValuation || 0)}
                    </h4>
                    <span className="text-muted small">
                      {Number(stats?.inventorySummary?.totalUnitsOnHand || 0).toLocaleString('en-IN')} Units across{' '}
                      {stats?.inventorySummary?.totalStores || 0} Store(s)
                    </span>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-primary text-white rounded-circle flex-shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <i className="ti ti-building-warehouse fs-5"></i>
                  </span>
                </div>
              </Col>

              <Col xl={3} sm={6}>
                <div className="border rounded p-3 bg-info-subtle h-100 d-flex align-items-center justify-content-between">
                  <div>
                    <p className="text-muted small mb-1">Catalog &amp; Fixed Assets</p>
                    <h4 className="fw-bold mb-1 text-info">
                      {stats?.inventorySummary?.totalItems || 0} Items
                    </h4>
                    <span className="text-muted small">
                      Serialized Assets: {stats?.inventorySummary?.assets?.total || 0} (Issued:{' '}
                      {stats?.inventorySummary?.assets?.issued || 0})
                    </span>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-info text-white rounded-circle flex-shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <i className="ti ti-qrcode fs-5"></i>
                  </span>
                </div>
              </Col>

              <Col xl={3} sm={6}>
                <div className="border rounded p-3 bg-warning-subtle h-100 d-flex align-items-center justify-content-between">
                  <div>
                    <p className="text-muted small mb-1">Procurement Pipeline</p>
                    <h4 className="fw-bold mb-1 text-warning">
                      {stats?.inventorySummary?.openPurchaseOrders || 0} Open POs
                    </h4>
                    <span className="text-muted small">
                      Pending PRs: {stats?.inventorySummary?.pendingRequisitions || 0} &bull; PO Value:{' '}
                      {formatINR(stats?.inventorySummary?.openPoValue || 0)}
                    </span>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-warning text-dark rounded-circle flex-shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <i className="ti ti-truck-delivery fs-5"></i>
                  </span>
                </div>
              </Col>

              <Col xl={3} sm={6}>
                <div className="border rounded p-3 bg-danger-subtle h-100 d-flex align-items-center justify-content-between">
                  <div>
                    <p className="text-muted small mb-1">Low-Stock Reorder Alerts</p>
                    <h4 className="fw-bold mb-1 text-danger">
                      {stats?.inventorySummary?.lowStockCount || 0} Alerts
                    </h4>
                    <span className="text-muted small">
                      Items at or below reorder threshold
                    </span>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-danger text-white rounded-circle flex-shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <i className="ti ti-alert-triangle fs-5"></i>
                  </span>
                </div>
              </Col>
            </Row>

            {Array.isArray(stats?.inventorySummary?.lowStockAlerts) &&
              stats.inventorySummary.lowStockAlerts.length > 0 && (
                <div className="border-top pt-3 mt-2">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <h6 className="fw-bold text-danger small text-uppercase mb-0">
                      <i className="ti ti-bell-ringing me-1"></i>Immediate Reorder Attention
                    </h6>
                    <Link to="/admin/inventory/stock" className="small fw-semibold">
                      View All Stock &rarr;
                    </Link>
                  </div>
                  <Row className="g-2">
                    {stats.inventorySummary.lowStockAlerts.slice(0, 4).map((al) => (
                      <Col md={3} sm={6} key={al.id}>
                        <div className="p-2 border rounded bg-light d-flex justify-content-between align-items-center">
                          <div className="text-truncate me-2">
                            <span className="fw-bold text-dark d-block small text-truncate">
                              {al.item_name}
                            </span>
                            <span className="text-muted small">
                              {al.store_name} ({al.sku_code})
                            </span>
                          </div>
                          <Badge bg="danger" className="flex-shrink-0">
                            {Number(al.available_qty || 0)} {al.unit_symbol || ''}
                          </Badge>
                        </div>
                      </Col>
                    ))}
                  </Row>
                </div>
              )}
          </Card.Body>
        </Card>
      )}

      {/* Integrated Library Management Section */}
      {canViewLibrary && (
        <Card className="border-0 shadow-sm mb-4">
          <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div className="d-flex align-items-center">
              <i className="ti ti-books text-primary fs-4 me-2"></i>
              <div>
                <Card.Title as="h5" className="mb-0 fw-bold">Library &amp; Circulation Management</Card.Title>
                <span className="text-muted small">
                  Live bibliographic catalog, physical accession copies, active loans, overdue alerts &amp; library fines
                </span>
              </div>
            </div>
            <div className="d-flex align-items-center flex-wrap gap-2">
              <Button as={Link} to="/admin/library/circulation" size="sm" variant="outline-primary">
                <i className="ti ti-arrows-left-right me-1"></i>Circulation Desk
              </Button>
              <Button as={Link} to="/admin/library/members" size="sm" variant="outline-success">
                <i className="ti ti-id-badge-2 me-1"></i>Members
              </Button>
              <Button as={Link} to="/admin/library/fines" size="sm" variant="outline-danger">
                <i className="ti ti-receipt-2 me-1"></i>Fines &amp; No-Dues
              </Button>
              <Button as={Link} to="/admin/library/catalog" size="sm" variant="primary">
                <i className="ti ti-books me-1"></i>Catalog &amp; Copies
              </Button>
            </div>
          </Card.Header>

          <Card.Body>
            <Row className="g-3">
              <Col xl={3} sm={6}>
                <div className="border rounded p-3 bg-primary-subtle h-100 d-flex align-items-center justify-content-between">
                  <div>
                    <p className="text-muted small mb-1">Catalog Titles &amp; Copies</p>
                    <h4 className="fw-bold mb-1 text-primary">
                      {stats?.librarySummary?.totalTitles || 0} Titles
                    </h4>
                    <span className="text-muted small">
                      {stats?.librarySummary?.totalCopies || 0} Copies ({stats?.librarySummary?.availableCopies || 0} Available)
                    </span>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-primary text-white rounded-circle flex-shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <i className="ti ti-books fs-5"></i>
                  </span>
                </div>
              </Col>

              <Col xl={3} sm={6}>
                <div className="border rounded p-3 bg-info-subtle h-100 d-flex align-items-center justify-content-between">
                  <div>
                    <p className="text-muted small mb-1">Active Circulation &amp; Holds</p>
                    <h4 className="fw-bold mb-1 text-info">
                      {stats?.librarySummary?.issuedCopies || 0} Issued
                    </h4>
                    <span className="text-muted small">
                      Members: {stats?.librarySummary?.activeMembersCount || 0} &bull; Holds:{' '}
                      {stats?.librarySummary?.activeReservationsCount || 0}
                    </span>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-info text-white rounded-circle flex-shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <i className="ti ti-id-badge-2 fs-5"></i>
                  </span>
                </div>
              </Col>

              <Col xl={3} sm={6}>
                <div className="border rounded p-3 bg-warning-subtle h-100 d-flex align-items-center justify-content-between">
                  <div>
                    <p className="text-muted small mb-1">Overdue Loans</p>
                    <h4 className="fw-bold mb-1 text-warning">
                      {stats?.librarySummary?.overdueLoansCount || 0} Overdue
                    </h4>
                    <span className="text-muted small">
                      Past due date across {stats?.librarySummary?.totalLibraries || 0} Library(s)
                    </span>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-warning text-dark rounded-circle flex-shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <i className="ti ti-clock-exclamation fs-5"></i>
                  </span>
                </div>
              </Col>

              <Col xl={3} sm={6}>
                <div className="border rounded p-3 bg-danger-subtle h-100 d-flex align-items-center justify-content-between">
                  <div>
                    <p className="text-muted small mb-1">Unpaid Library Fines</p>
                    <h4 className="fw-bold mb-1 text-danger">
                      {formatINR(stats?.librarySummary?.unpaidFinesAmount || 0)}
                    </h4>
                    <span className="text-muted small">
                      Collected: {formatINR(stats?.librarySummary?.collectedFinesAmount || 0)}
                    </span>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-danger text-white rounded-circle flex-shrink-0"
                    style={{ width: '40px', height: '40px' }}
                  >
                    <i className="ti ti-receipt-2 fs-5"></i>
                  </span>
                </div>
              </Col>
            </Row>
          </Card.Body>
        </Card>
      )}

      {/* Row 4: Quick Links + Leave Requests */}
      <Row className="g-3 mb-4">
        {/* Quick Links */}
        <Col xxl={6} md={12} className="d-flex flex-column">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <div className="d-flex align-items-center">
                <i className="ti ti-bolt text-primary fs-4 me-2"></i>
                <Card.Title as="h5" className="mb-0 fw-bold">Quick Links</Card.Title>
              </div>
              <Badge bg="light" text="dark" className="border">Shortcuts</Badge>
            </Card.Header>
            <Card.Body className="d-flex flex-column justify-content-center">
              <Row className="g-3">
                {[
                  {
                    title: 'Calendar',
                    to: '/admin/reports/calendar-report',
                    icon: 'ti ti-calendar',
                    colorClass: 'bg-success-subtle',
                    borderClass: 'border-success',
                    bgClass: 'bg-success',
                  },
                  {
                    title: 'Fees',
                    to: '/admin/fees/dashboard',
                    icon: 'ti ti-report-money',
                    colorClass: 'bg-secondary-subtle',
                    borderClass: 'border-secondary',
                    bgClass: 'bg-secondary',
                  },
                  {
                    title: 'Routines',
                    to: '/admin/academics/routines',
                    icon: 'ti ti-calendar-time',
                    colorClass: 'bg-primary-subtle',
                    borderClass: 'border-primary',
                    bgClass: 'bg-primary',
                  },
                  {
                    title: 'Home Works',
                    to: '/admin/academics/assignments',
                    icon: 'ti ti-clipboard-list',
                    colorClass: 'bg-danger-subtle',
                    borderClass: 'border-danger',
                    bgClass: 'bg-danger',
                  },
                  {
                    title: 'Attendance',
                    to: '/admin/attendance/student',
                    icon: 'ti ti-user-check',
                    colorClass: 'bg-warning-subtle',
                    borderClass: 'border-warning',
                    bgClass: 'bg-warning',
                  },
                  {
                    title: 'Reports',
                    to: '/admin/reports/academic-report',
                    icon: 'ti ti-file-analytics',
                    colorClass: 'bg-info-subtle',
                    borderClass: 'border-info',
                    bgClass: 'bg-info',
                  },
                ].map((item) => (
                  <Col md={4} sm={6} key={item.title}>
                    <Link
                      to={item.to}
                      className={`d-block ${item.colorClass} rounded p-3 text-center text-decoration-none`}
                    >
                      <div
                        className={`border p-1 ${item.borderClass} rounded-circle mb-2 mx-auto d-flex align-items-center justify-content-center`}
                        style={{ width: '48px', height: '48px' }}
                      >
                        <span
                          className={`d-inline-flex align-items-center justify-content-center w-100 h-100 ${item.bgClass} rounded-circle text-white`}
                        >
                          <i className={`${item.icon} fs-5`}></i>
                        </span>
                      </div>
                      <p className="text-dark fw-semibold mb-0">{item.title}</p>
                    </Link>
                  </Col>
                ))}
              </Row>
            </Card.Body>
          </Card>
        </Col>

        {/* Leave Requests */}
        <Col xxl={6} xl={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center">
                <i className="ti ti-calendar-exclamation text-warning fs-4 me-2"></i>
                <Card.Title as="h5" className="mb-0 fw-bold">Leave Requests</Card.Title>
              </div>
              <div className="d-flex align-items-center gap-2">
                {leaveCounts.pending > 0 && (
                  <Badge bg="warning-subtle" text="warning-emphasis" className="border border-warning-subtle">
                    {leaveCounts.pending} Pending
                  </Badge>
                )}
                <Badge bg="light" text="dark" className="border fw-normal">
                  {leaveCounts.total} Recent
                </Badge>
              </div>
            </Card.Header>
            <Card.Body
              className="p-3"
              style={{ maxHeight: '340px', overflowY: 'auto' }}
            >
              {stats.leaveRequests && stats.leaveRequests.length > 0 ? (
                stats.leaveRequests.map((req) => {
                  const statusTone =
                    req.status === 'Approved'
                      ? 'success'
                      : req.status === 'Rejected'
                      ? 'danger'
                      : 'warning';
                  return (
                    <Card className="mb-2 border shadow-none" key={req.id}>
                      <Card.Body className="p-3">
                        <div className="d-flex align-items-center justify-content-between mb-2">
                          <div className="d-flex align-items-center overflow-hidden me-2">
                            <Avatar
                              src={req.picture}
                              name={req.name}
                              size={42}
                              rounded={true}
                              className="flex-shrink-0 me-2"
                            />
                            <div className="overflow-hidden">
                              <h6 className="mb-1 text-truncate fw-bold">
                                <span className="text-dark">{req.name}</span>
                                <Badge bg="danger-subtle" text="danger-emphasis" className="border border-danger-subtle ms-2">
                                  {req.leaveType}
                                </Badge>
                              </h6>
                              <p className="text-muted small mb-0 text-truncate text-capitalize">
                                {req.role}
                              </p>
                            </div>
                          </div>

                          <div className="d-flex gap-1 flex-shrink-0">
                            <Badge
                              bg={`${statusTone}-subtle`}
                              text={`${statusTone}-emphasis`}
                              className={`border border-${statusTone}-subtle d-inline-flex align-items-center`}
                            >
                              <i className="ti ti-circle-filled me-1" style={{ fontSize: '6px' }}></i>
                              {req.status}
                            </Badge>
                          </div>
                        </div>

                        <div className="d-flex align-items-center justify-content-between border-top pt-2 mt-2 small text-muted">
                          <p className="mb-0">
                            Leave :{' '}
                            <span className="fw-semibold text-dark">
                              {req.dates}
                            </span>
                          </p>
                          <p className="mb-0">
                            Apply on :{' '}
                            <span className="fw-semibold text-dark">
                              {req.appliedOn}
                            </span>
                          </p>
                        </div>
                      </Card.Body>
                    </Card>
                  );
                })
              ) : (
                <div className="py-2">
                  <NoData
                    title="No Leave Requests"
                    message="No leave requests found."
                    imageHeight={70}
                    py={2}
                  />
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
      {/* /Row 4 */}

      {/* Row 5: Notice Board + Student Activity */}
      <Row className="g-3">
        {/* Notice Board (Real Database Rows) */}
        <Col xxl={6} xl={12} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <Card.Title as="h5" className="mb-0 fw-bold">Notice Board</Card.Title>
              <Link to="/admin/announcement/notice" className="fw-medium small">
                View All &rarr;
              </Link>
            </Card.Header>
            <Card.Body>
              {stats.notices && stats.notices.length > 0 ? (
                stats.notices.map((notice) => (
                  <div
                    className="d-sm-flex align-items-center justify-content-between mb-3 pb-3 border-bottom"
                    key={notice.id}
                  >
                    <div className="d-flex align-items-center overflow-hidden me-2 mb-2 mb-sm-0">
                      <span
                        className="d-inline-flex align-items-center justify-content-center bg-primary-subtle me-2 rounded-circle flex-shrink-0"
                        style={{ width: '40px', height: '40px' }}
                      >
                        <i className="ti ti-note fs-5 text-primary"></i>
                      </span>
                      <div className="overflow-hidden">
                        <h6 className="text-truncate mb-1 fw-bold text-dark">
                          {notice.title}
                        </h6>
                        <p className="text-muted small mb-0">
                          <i className="ti ti-calendar me-1"></i>
                          Added on : {notice.publishOn || notice.noticeDate}
                        </p>
                      </div>
                    </div>
                    <Badge bg="light" text="dark" className="border flex-shrink-0">
                      <i className="ti ti-clock me-1"></i>
                      {notice.daysDiff} Days {notice.isFuture ? 'Left' : 'Ago'}
                    </Badge>
                  </div>
                ))
              ) : (
                <div className="py-2">
                  <NoData
                    title="No Notices Available"
                    message="No notices available."
                    imageHeight={70}
                    py={2}
                  />
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>

        {/* Student Activity (Real Database Rows) */}
        <Col xxl={6} xl={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <Card.Title as="h5" className="mb-0 fw-bold">Student Activity</Card.Title>
              <Badge bg="light" text="dark" className="border fw-normal">
                {stats.studentActivities?.length || 0} Recent
              </Badge>
            </Card.Header>
            <Card.Body
              className="p-3"
              style={{ maxHeight: '340px', overflowY: 'auto' }}
            >
              {stats.studentActivities && stats.studentActivities.length > 0 ? (
                stats.studentActivities.map((act) => (
                  <div
                    className="d-flex align-items-center overflow-hidden p-3 mb-2 border rounded bg-light"
                    key={act.id}
                  >
                    <Avatar
                      src={act.picture}
                      name={act.name}
                      size={42}
                      rounded={true}
                      className="flex-shrink-0 me-3"
                    />
                    <div className="overflow-hidden flex-fill">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <h6 className="mb-0 text-truncate fw-bold text-dark">
                          {act.name}
                        </h6>
                        {act.date && (
                          <span className="text-muted small">{act.date}</span>
                        )}
                      </div>
                      <p className="text-muted small mb-0 text-truncate">
                        {act.description || '-'}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-2">
                  <NoData
                    title="No Student Activity"
                    message="No student activity recorded."
                    imageHeight={70}
                    py={2}
                  />
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
      {/* /Row 5 */}
    </div>
  );
};

export default AdminDashboard;
