import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Alert, Badge, Button, ButtonGroup, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import Chart from 'chart.js/auto';
import {
  fetchSuperAdminDashboardApi,
  fetchSuperAdminBranchesApi,
} from '../../../api/superAdmin.api';
import Avatar from '../../../components/common/Avatar';
import { resolveImageUrl } from '../../../utils/url.util';

const formatINR = (val) => {
  const num = Number(val);
  if (isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
};

/**
 * Format bytes strictly into MB so Total - Used = Remaining is never misleadingly rounded
 */
const formatStorageMB = (bytes) => {
  const num = Number(bytes);
  if (!num || num <= 0) return '0.00 MB';
  const mb = num / (1024 * 1024);
  if (mb > 0 && mb < 0.01) {
    return `${mb.toFixed(4)} MB`;
  }
  return `${mb.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} MB`;
};

/**
 * Format exact human-readable unit for secondary tooltip/subtitle (KB / MB / GB)
 */
const formatExactBytes = (bytes) => {
  const num = Number(bytes);
  if (!num || num <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(num) / Math.log(k));
  return `${parseFloat((num / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
};

/**
 * Reusable Chart.js Canvas Component with optional Doughnut Center Text plugin
 */
const ChartCanvas = ({ type, data, options, centerText, centerSubtext, height = 250 }) => {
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
        const { width, chartArea, ctx: c } = chart;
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
          c.font = '500 11px Inter, system-ui, sans-serif';
          c.fillStyle = '#64748b';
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

const CATEGORY_COLORS = [
  '#3b82f6', // Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#6366f1', // Indigo
];

const SuperAdminDashboard = () => {
  const { user } = useSelector((state) => state.auth || {});

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState(null);

  // Interactive Chart Mode Toggles
  const [financeBarMode, setFinanceBarMode] = useState('cashflow'); // 'cashflow' | 'classwise'
  const [storageChartMode, setStorageChartMode] = useState('categories'); // 'categories' | 'quota'
  const [peopleChartTab, setPeopleChartTab] = useState('demographics'); // 'demographics' | 'attendance'
  const [attendanceFilter, setAttendanceFilter] = useState('all'); // 'all' | 'students' | 'teachers' | 'staff'
  const [branchChartMetric, setBranchChartMetric] = useState('people'); // 'people' | 'finance' | 'storage'

  const isMultiBranch =
    String(
      stats?.school?.registrationType ||
        stats?.school?.registration_type ||
        user?.registrationType ||
        user?.registration_type ||
        ''
    ).toLowerCase() === 'multiple';

  // Load consolidated or branch-filtered organization stats
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const savedBranchId =
        typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
      const branchQueryParam =
        savedBranchId && savedBranchId !== 'all' && savedBranchId !== '0'
          ? savedBranchId
          : null;

      const statsRes = await fetchSuperAdminDashboardApi(branchQueryParam);
      if (statsRes?.data) {
        setStats(statsRes.data);
      }

      const regType = String(
        statsRes?.data?.school?.registrationType ||
          statsRes?.data?.school?.registration_type ||
          user?.registrationType ||
          user?.registration_type ||
          ''
      ).toLowerCase();

      if (regType === 'multiple') {
        const branchesRes = await fetchSuperAdminBranchesApi();
        if (branchesRes?.data && Array.isArray(branchesRes.data)) {
          setBranches(branchesRes.data);
        }
      } else {
        setBranches([]);
      }
    } catch (err) {
      console.error('Failed to load Super Admin dashboard:', err);
      setError(err?.message || 'Failed to load organization metrics.');
    } finally {
      setLoading(false);
    }
  }, [user?.registrationType, user?.registration_type]);

  useEffect(() => {
    loadData();
    const handleBranchChange = () => {
      loadData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, [loadData]);

  const school = stats?.school || {};
  const branchesStats = stats?.branches || { total: 0, active: 0, inactive: 0 };
  const students = stats?.students || { total: 0, active: 0, inactive: 0, allowed: 0 };
  const teachers = stats?.teachers || { total: 0, active: 0, inactive: 0 };
  const staff = stats?.staff || { total: 0, active: 0, inactive: 0 };
  const classes = stats?.classes || { total: 0 };
  const fees = stats?.fees || { totalInvoiced: 0, collected: 0, outstanding: 0, byClass: [] };
  const salary = stats?.salary || { basic: 0, deductions: 0, payout: 0, netSalary: 0 };
  const inventory = stats?.inventory || {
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
  };
  const library = stats?.library || {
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
  };
  const attendance = stats?.attendance || {
    students: { present: 0, absent: 0, late: 0, halfday: 0 },
    teachers: { present: 0, absent: 0, late: 0, halfday: 0 },
    staff: { present: 0, absent: 0, late: 0, halfday: 0 },
  };
  const storage = stats?.storage || {
    usedBytes: 0,
    usedFormatted: '0 B',
    allocatedBytes: 0,
    allocatedFormatted: '0 B',
    availableBytes: 0,
    availableFormatted: '0 B',
    percentage: 0,
    warningLevel: 'normal',
    planName: 'Included Storage',
    categoriesBreakdown: [],
    branchesBreakdown: [],
  };
  const subscription = stats?.subscription || {
    planName: 'No Active Plan',
    planCode: 'N/A',
    billingCycle: 'N/A',
    status: 'inactive',
    daysLeft: 0,
    allowedStudents: 0,
    usedStudents: 0,
    allowedBranches: 0,
    usedBranches: 0,
  };

  // Exact MB Strings for Storage
  const allocatedMBStr = formatStorageMB(storage.allocatedBytes);
  const usedMBStr = formatStorageMB(storage.usedBytes);
  const remainingMBStr = formatStorageMB(storage.availableBytes);

  // Warning banner flags
  const isStorageWarning = storage.warningLevel === 'warning';
  const isStorageCritical = storage.warningLevel === 'critical';
  const isStorageLimitReached = storage.warningLevel === 'limit_reached';

  // Fee Collection Percentage
  const feeCollectionRate =
    fees.totalInvoiced > 0
      ? Math.round((Number(fees.collected || 0) / Number(fees.totalInvoiced)) * 100)
      : 0;

  // ---------------------------------------------------------------------------
  // CHART 1: Fee Collection Status (Doughnut Chart)
  // ---------------------------------------------------------------------------
  const feeDoughnutData = useMemo(() => {
    const collected = Number(fees.collected || 0);
    const outstanding = Number(fees.outstanding || 0);
    const hasData = collected > 0 || outstanding > 0;

    return {
      labels: hasData ? ['Collected Fees (₹)', 'Outstanding Dues (₹)'] : ['No Invoices Yet'],
      datasets: [
        {
          data: hasData ? [collected, outstanding] : [1],
          backgroundColor: hasData ? ['#10b981', '#ef4444'] : ['#e2e8f0'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6,
          cutout: '70%',
        },
      ],
    };
  }, [fees.collected, fees.outstanding]);

  const feeDoughnutOptions = useMemo(
    () => ({
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, padding: 16, font: { size: 12 } },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (fees.totalInvoiced <= 0) return ' ₹0';
              return ` ${ctx.label}: ${formatINR(ctx.raw)}`;
            },
          },
        },
      },
    }),
    [fees.totalInvoiced]
  );

  // ---------------------------------------------------------------------------
  // CHART 2: Financial Cashflow OR Class-wise Fee Comparison (Bar Chart)
  // ---------------------------------------------------------------------------
  const financeBarData = useMemo(() => {
    if (financeBarMode === 'classwise' && Array.isArray(fees.byClass) && fees.byClass.length > 0) {
      return {
        labels: fees.byClass.map((c) => `Class ${c.className}`),
        datasets: [
          {
            label: 'Collected (₹)',
            data: fees.byClass.map((c) => c.paid),
            backgroundColor: '#10b981',
            borderRadius: 6,
          },
          {
            label: 'Outstanding (₹)',
            data: fees.byClass.map((c) => c.due),
            backgroundColor: '#ef4444',
            borderRadius: 6,
          },
        ],
      };
    }

    return {
      labels: ['Total Invoiced', 'Fees Collected', 'Outstanding Dues', 'Basic Payroll', 'Net Salary Payout'],
      datasets: [
        {
          label: 'Amount (₹)',
          data: [
            Number(fees.totalInvoiced || 0),
            Number(fees.collected || 0),
            Number(fees.outstanding || 0),
            Number(salary.basic || 0),
            Number(salary.payout || 0),
          ],
          backgroundColor: ['#3b82f6', '#10b981', '#ef4444', '#f59e0b', '#8b5cf6'],
          borderRadius: 6,
          maxBarThickness: 44,
        },
      ],
    };
  }, [financeBarMode, fees.byClass, fees.totalInvoiced, fees.collected, fees.outstanding, salary.basic, salary.payout]);

  const financeBarOptions = useMemo(
    () => ({
      plugins: {
        legend: {
          display: financeBarMode === 'classwise',
          position: 'top',
          labels: { usePointStyle: true, font: { size: 12 } },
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
    [financeBarMode]
  );

  // ---------------------------------------------------------------------------
  // CHART 3: Cloud Storage Breakdown (Categories Pie OR Used vs Remaining MB Doughnut)
  // ---------------------------------------------------------------------------
  const storageChartData = useMemo(() => {
    const categories = storage.categoriesBreakdown || [];
    if (storageChartMode === 'categories' && categories.length > 0) {
      return {
        labels: categories.map((c) => `${c.label} (${c.mbFormatted || formatStorageMB(c.bytes)})`),
        datasets: [
          {
            data: categories.map((c) => Number((c.bytes / (1024 * 1024)).toFixed(4))),
            backgroundColor: categories.map((_, i) => CATEGORY_COLORS[i % CATEGORY_COLORS.length]),
            borderWidth: 2,
            borderColor: '#ffffff',
            hoverOffset: 6,
            cutout: '62%',
          },
        ],
      };
    }

    const usedMB = Number((storage.usedBytes / (1024 * 1024)).toFixed(4));
    const availMB = Number((storage.availableBytes / (1024 * 1024)).toFixed(4));
    const hasAllocation = usedMB > 0 || availMB > 0;
    // Ensure a tiny slice is still visible on the ring when usedMB > 0 but very small compared to 56,320 MB
    const visualUsedMB =
      usedMB > 0 && availMB > 0 && usedMB / (usedMB + availMB) < 0.015
        ? Number(((usedMB + availMB) * 0.015).toFixed(2))
        : usedMB;

    return {
      labels: [`Used (${usedMBStr})`, `Remaining (${remainingMBStr})`],
      datasets: [
        {
          data: hasAllocation ? [visualUsedMB, availMB] : [0, 1],
          backgroundColor: ['#3b82f6', '#10b981'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6,
          cutout: '68%',
        },
      ],
    };
  }, [storageChartMode, storage.categoriesBreakdown, storage.usedBytes, storage.availableBytes, usedMBStr, remainingMBStr]);

  const storageChartOptions = useMemo(
    () => ({
      plugins: {
        legend: {
          position: 'bottom',
          labels: { usePointStyle: true, padding: 12, font: { size: 11 } },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (storageChartMode === 'categories' && (storage.categoriesBreakdown || []).length > 0) {
                const cat = storage.categoriesBreakdown[ctx.dataIndex];
                if (cat) {
                  return ` ${cat.label}: ${formatStorageMB(cat.bytes)} (${cat.formatted}, ${cat.fileCount} files)`;
                }
              }
              if (ctx.dataIndex === 0) {
                return ` Used: ${usedMBStr} (${storage.usedFormatted})`;
              }
              return ` Remaining: ${remainingMBStr} (${storage.availableFormatted})`;
            },
          },
        },
      },
    }),
    [storageChartMode, storage.categoriesBreakdown, usedMBStr, remainingMBStr, storage.usedFormatted, storage.availableFormatted]
  );

  // ---------------------------------------------------------------------------
  // CHART 4: Organization People & Today's Attendance (Pie / Doughnut Chart)
  // ---------------------------------------------------------------------------
  const currentAttendanceStats = useMemo(() => {
    if (attendanceFilter === 'students') return attendance.students || { present: 0, absent: 0, late: 0, halfday: 0 };
    if (attendanceFilter === 'teachers') return attendance.teachers || { present: 0, absent: 0, late: 0, halfday: 0 };
    if (attendanceFilter === 'staff') return attendance.staff || { present: 0, absent: 0, late: 0, halfday: 0 };
    return {
      present:
        Number(attendance.students?.present || 0) +
        Number(attendance.teachers?.present || 0) +
        Number(attendance.staff?.present || 0),
      absent:
        Number(attendance.students?.absent || 0) +
        Number(attendance.teachers?.absent || 0) +
        Number(attendance.staff?.absent || 0),
      late:
        Number(attendance.students?.late || 0) +
        Number(attendance.teachers?.late || 0) +
        Number(attendance.staff?.late || 0),
      halfday:
        Number(attendance.students?.halfday || 0) +
        Number(attendance.teachers?.halfday || 0) +
        Number(attendance.staff?.halfday || 0),
    };
  }, [attendance, attendanceFilter]);

  const peopleOrAttendanceData = useMemo(() => {
    if (peopleChartTab === 'attendance') {
      const { present, late, halfday, absent } = currentAttendanceStats;
      const totalMarked = present + late + halfday + absent;
      return {
        labels: totalMarked > 0 ? ['Present', 'Late', 'Half Day', 'Absent'] : ['No Attendance Marked Today'],
        datasets: [
          {
            data: totalMarked > 0 ? [present, late, halfday, absent] : [1],
            backgroundColor: totalMarked > 0 ? ['#10b981', '#f59e0b', '#06b6d4', '#ef4444'] : ['#e2e8f0'],
            borderWidth: 2,
            borderColor: '#ffffff',
            hoverOffset: 6,
            cutout: '66%',
          },
        ],
      };
    }

    const totalPeople = Number(students.total || 0) + Number(teachers.total || 0) + Number(staff.total || 0);
    return {
      labels:
        totalPeople > 0
          ? ['Active Students', 'Inactive Students', 'Teachers / Faculty', 'Admin & Support Staff']
          : ['No Members Added'],
      datasets: [
        {
          data:
            totalPeople > 0
              ? [
                  Number(students.active || 0),
                  Number(students.inactive || 0),
                  Number(teachers.total || 0),
                  Number(staff.total || 0),
                ]
              : [1],
          backgroundColor: totalPeople > 0 ? ['#06b6d4', '#94a3b8', '#f59e0b', '#6366f1'] : ['#e2e8f0'],
          borderWidth: 2,
          borderColor: '#ffffff',
          hoverOffset: 6,
          cutout: '66%',
        },
      ],
    };
  }, [peopleChartTab, currentAttendanceStats, students.active, students.inactive, students.total, teachers.total, staff.total]);

  const peopleCenterLabel = useMemo(() => {
    if (peopleChartTab === 'attendance') {
      const { present, late, halfday, absent } = currentAttendanceStats;
      const total = present + late + halfday + absent;
      const pct = total > 0 ? Math.round(((present + late + halfday) / total) * 100) : 0;
      return { text: `${pct}%`, sub: `${total} Marked` };
    }
    const totalPeople = Number(students.total || 0) + Number(teachers.total || 0) + Number(staff.total || 0);
    return { text: `${totalPeople}`, sub: 'Total Members' };
  }, [peopleChartTab, currentAttendanceStats, students.total, teachers.total, staff.total]);

  // ---------------------------------------------------------------------------
  // CHART 5: Multi-Branch Comparison Bar Chart (Multi-Branch Only)
  // ---------------------------------------------------------------------------
  const branchComparisonBarData = useMemo(() => {
    const labels = branches.map((b) => b.branchName);
    if (branchChartMetric === 'finance') {
      return {
        labels,
        datasets: [
          {
            label: 'Fees Collected (₹)',
            data: branches.map((b) => Number(b.feesCollected || 0)),
            backgroundColor: '#10b981',
            borderRadius: 6,
          },
          {
            label: 'Outstanding Dues (₹)',
            data: branches.map((b) => Number(b.feesOutstanding || 0)),
            backgroundColor: '#ef4444',
            borderRadius: 6,
          },
          {
            label: 'Salary Payout (₹)',
            data: branches.map((b) => Number(b.salaryPayout || 0)),
            backgroundColor: '#8b5cf6',
            borderRadius: 6,
          },
        ],
      };
    }

    if (branchChartMetric === 'storage') {
      return {
        labels,
        datasets: [
          {
            label: 'Storage Used (MB)',
            data: branches.map((b) => Number(((b.storageBytes || 0) / (1024 * 1024)).toFixed(4))),
            backgroundColor: '#3b82f6',
            borderRadius: 6,
            maxBarThickness: 48,
          },
        ],
      };
    }

    return {
      labels,
      datasets: [
        {
          label: 'Students',
          data: branches.map((b) => Number(b.studentsCount || 0)),
          backgroundColor: '#06b6d4',
          borderRadius: 6,
        },
        {
          label: 'Teachers',
          data: branches.map((b) => Number(b.teachersCount || 0)),
          backgroundColor: '#f59e0b',
          borderRadius: 6,
        },
        {
          label: 'Staff',
          data: branches.map((b) => Number(b.staffCount || 0)),
          backgroundColor: '#6366f1',
          borderRadius: 6,
        },
      ],
    };
  }, [branches, branchChartMetric]);

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <div className="d-flex align-items-center">
            {school.logo ? (
              <img
                src={resolveImageUrl(school.logo)}
                alt="School Logo"
                className="me-3 rounded border"
                style={{ width: '48px', height: '48px', objectFit: 'contain' }}
              />
            ) : (
              <div
                className="d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary rounded me-3 fw-bold fs-4 flex-shrink-0"
                style={{ width: '48px', height: '48px' }}
              >
                {(school.name || 'S').charAt(0)}
              </div>
            )}
            <div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <h3 className="mb-0 fw-bold">{school.name || 'Organization Dashboard'}</h3>
                <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                  {isMultiBranch ? 'Multi-Branch Super Admin' : 'Organization Super Admin'}
                </Badge>
                {school.code && (
                  <Badge bg="light" text="dark" className="border">
                    Code: {school.code}
                  </Badge>
                )}
                {isMultiBranch && (
                  <Badge
                    bg={stats?.filter?.isFiltered ? 'info-subtle' : 'success-subtle'}
                    text={stats?.filter?.isFiltered ? 'info-emphasis' : 'success-emphasis'}
                    className={`border ${
                      stats?.filter?.isFiltered ? 'border-info-subtle' : 'border-success-subtle'
                    }`}
                  >
                    <i className="ti ti-map-pin me-1"></i>
                    {stats?.filter?.isFiltered
                      ? `Campus: ${stats.filter.branchName || `#${stats.filter.branchId}`}`
                      : 'All Campuses (Consolidated)'}
                  </Badge>
                )}
              </div>
              <nav className="mt-1" aria-label="breadcrumb">
                <ol className="breadcrumb mb-0">
                  <li className="breadcrumb-item">
                    <Link to="/admin/super-admin/dashboard">Organization</Link>
                  </li>
                  <li className="breadcrumb-item active" aria-current="page">
                    Super Admin Dashboard
                  </li>
                </ol>
              </nav>
            </div>
          </div>
        </Col>

        {/* Actions */}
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
            to="/admin/subscription"
            variant="primary"
            size="sm"
            className="d-flex align-items-center"
          >
            <i className="ti ti-crown me-1"></i> Subscription &amp; Storage
          </Button>
        </Col>
      </Row>

      {/* Storage Alert Banners (Threshold based: 75% warning, 90% critical, 100% limit reached) */}
      {isStorageLimitReached && (
        <Alert variant="danger" className="border-danger d-flex align-items-center justify-content-between mb-4 shadow-sm">
          <div className="d-flex align-items-center">
            <i className="ti ti-alert-triangle fs-2 text-danger me-3"></i>
            <div>
              <Alert.Heading as="h5" className="fw-bold mb-1">Storage Limit Reached ({storage.percentage}%)</Alert.Heading>
              <p className="mb-0">
                Your organization has consumed <strong>{usedMBStr} ({storage.usedFormatted})</strong> of your <strong>{allocatedMBStr} ({storage.allocatedFormatted})</strong> storage plan. New file uploads are blocked.
              </p>
            </div>
          </div>
          <Button as={Link} to="/admin/subscription" variant="danger" size="sm" className="text-nowrap ms-3">
            Upgrade Storage Now
          </Button>
        </Alert>
      )}

      {isStorageCritical && (
        <Alert variant="warning" className="border-warning d-flex align-items-center justify-content-between mb-4 shadow-sm">
          <div className="d-flex align-items-center">
            <i className="ti ti-alert-circle fs-2 text-warning me-3"></i>
            <div>
              <Alert.Heading as="h5" className="fw-bold mb-1">Critical Storage Warning ({storage.percentage}%)</Alert.Heading>
              <p className="mb-0">
                Your organization is approaching its storage limit (<strong>{usedMBStr}</strong> used of <strong>{allocatedMBStr}</strong>). Please upgrade your storage capacity to prevent interruptions.
              </p>
            </div>
          </div>
          <Button as={Link} to="/admin/subscription" variant="warning" size="sm" className="text-nowrap ms-3 text-dark fw-semibold">
            Upgrade Storage
          </Button>
        </Alert>
      )}

      {isStorageWarning && (
        <Alert variant="info" className="border-info d-flex align-items-center justify-content-between mb-4 shadow-sm">
          <div className="d-flex align-items-center">
            <i className="ti ti-info-circle fs-2 text-info me-3"></i>
            <div>
              <Alert.Heading as="h6" className="fw-bold mb-1">Storage Usage Notice ({storage.percentage}%)</Alert.Heading>
              <p className="mb-0 small">
                Your organization has used {usedMBStr} ({storage.usedFormatted}) of {allocatedMBStr} ({storage.allocatedFormatted}) allocated storage.
              </p>
            </div>
          </div>
          <Button as={Link} to="/admin/subscription" variant="outline-info" size="sm" className="text-nowrap ms-3">
            Expand Storage
          </Button>
        </Alert>
      )}

      {error && (
        <Alert variant="danger" className="mb-4 shadow-sm">
          <i className="ti ti-alert-circle me-2"></i>
          {error}
        </Alert>
      )}

      {/* Row 1: Top KPI Cards (Branches/Classes, Students, Teachers, Staff) */}
      <Row className="g-3 mb-4">
        {isMultiBranch ? (
          <Col xxl={3} md={6} className="d-flex">
            <Card className="flex-fill border-0 shadow-sm">
              <Card.Body>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div
                    className="d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary rounded flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-building-community fs-3"></i>
                  </div>
                  <Badge bg="primary">Campuses</Badge>
                </div>
                <h3 className="fw-bold mb-1 text-dark">
                  {loading ? '...' : branchesStats.total}
                </h3>
                <p className="text-muted small mb-3">Total Registered Branches</p>
                <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                  <span className="text-success fw-semibold">
                    <i className="ti ti-circle-check me-1"></i> Active: {branchesStats.active}
                  </span>
                  <span className="text-muted">
                    Inactive: {branchesStats.inactive}
                  </span>
                </div>
              </Card.Body>
            </Card>
          </Col>
        ) : (
          <Col xxl={3} md={6} className="d-flex">
            <Card className="flex-fill border-0 shadow-sm">
              <Card.Body>
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div
                    className="d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary rounded flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-chalkboard fs-3"></i>
                  </div>
                  <Badge bg="primary">Academics</Badge>
                </div>
                <h3 className="fw-bold mb-1 text-dark">
                  {loading ? '...' : classes.total}
                </h3>
                <p className="text-muted small mb-3">Total Active Classes</p>
                <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                  <span className="text-success fw-semibold">
                    <i className="ti ti-circle-check me-1"></i> Single Campus
                  </span>
                  <span className="text-muted">
                    {school.code || 'Main'}
                  </span>
                </div>
              </Card.Body>
            </Card>
          </Col>
        )}

        {/* Total Students */}
        <Col xxl={3} md={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm">
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div
                  className="d-inline-flex align-items-center justify-content-center bg-info-subtle text-info rounded flex-shrink-0"
                  style={{ width: '44px', height: '44px' }}
                >
                  <i className="ti ti-school fs-3"></i>
                </div>
                <Badge bg="info" text="dark">Students</Badge>
              </div>
              <h3 className="fw-bold mb-1 text-dark">
                {loading ? '...' : students.total}
              </h3>
              <p className="text-muted small mb-3">Total Enrolled Students</p>
              <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                <span className="text-success fw-semibold">
                  <i className="ti ti-circle-check me-1"></i> Active: {students.active}
                </span>
                <span className="text-muted">
                  {students.allowed > 0
                    ? Boolean(students.isBranchFiltered || stats?.filter?.isFiltered)
                      ? `Plan Seats: ${students.schoolTotal ?? students.total}/${students.allowed} (School)`
                      : `Plan Seats: ${students.total}/${students.allowed}`
                    : 'Capacity: Unlimited'}
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>

        {/* Total Teachers */}
        <Col xxl={3} md={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm">
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div
                  className="d-inline-flex align-items-center justify-content-center bg-warning-subtle text-warning rounded flex-shrink-0"
                  style={{ width: '44px', height: '44px' }}
                >
                  <i className="ti ti-users fs-3"></i>
                </div>
                <Badge bg="warning" text="dark">Faculty</Badge>
              </div>
              <h3 className="fw-bold mb-1 text-dark">
                {loading ? '...' : teachers.total}
              </h3>
              <p className="text-muted small mb-3">Total Faculty / Teachers</p>
              <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                <span className="text-success fw-semibold">
                  <i className="ti ti-circle-check me-1"></i> Active: {teachers.active}
                </span>
                <span className="text-muted">
                  Inactive: {teachers.inactive}
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>

        {/* Total Staff */}
        <Col xxl={3} md={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm">
            <Card.Body>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <div
                  className="d-inline-flex align-items-center justify-content-center bg-secondary-subtle text-secondary rounded flex-shrink-0"
                  style={{ width: '44px', height: '44px' }}
                >
                  <i className="ti ti-user-check fs-3"></i>
                </div>
                <Badge bg="secondary">Staff</Badge>
              </div>
              <h3 className="fw-bold mb-1 text-dark">
                {loading ? '...' : staff.total}
              </h3>
              <p className="text-muted small mb-3">Total Administrative Staff</p>
              <div className="d-flex align-items-center justify-content-between border-top pt-2 small">
                <span className="text-success fw-semibold">
                  <i className="ti ti-circle-check me-1"></i> Active: {staff.active}
                </span>
                <span className="text-muted">
                  Classes: {classes.total}
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Row 2: Visual Financial Analytics (Pie/Doughnut Chart + Cashflow/Class Bar Chart) */}
      <Row className="g-3 mb-4">
        {/* Fee Collection Status Pie / Doughnut Chart */}
        <Col xxl={4} lg={5} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <div className="d-flex align-items-center">
                <i className="ti ti-chart-donut-3 text-success fs-4 me-2"></i>
                <Card.Title as="h5" className="mb-0 fw-bold">Fee Collection Ratio</Card.Title>
              </div>
              <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                {feeCollectionRate}% Collected
              </Badge>
            </Card.Header>
            <Card.Body className="d-flex flex-column justify-content-between">
              <div className="my-auto py-2">
                <ChartCanvas
                  type="doughnut"
                  data={feeDoughnutData}
                  options={feeDoughnutOptions}
                  centerText={`${feeCollectionRate}%`}
                  centerSubtext="Collection Rate"
                  height={220}
                />
              </div>

              <Row className="g-2 mt-2 pt-2 border-top text-center">
                <Col xs={4}>
                  <div className="p-2 rounded bg-light">
                    <span className="text-muted d-block" style={{ fontSize: '11px' }}>Invoiced</span>
                    <span className="fw-bold text-primary small">{formatINR(fees.totalInvoiced)}</span>
                  </div>
                </Col>
                <Col xs={4}>
                  <div className="p-2 rounded bg-light">
                    <span className="text-muted d-block" style={{ fontSize: '11px' }}>Collected</span>
                    <span className="fw-bold text-success small">{formatINR(fees.collected)}</span>
                  </div>
                </Col>
                <Col xs={4}>
                  <div className="p-2 rounded bg-light">
                    <span className="text-muted d-block" style={{ fontSize: '11px' }}>Pending</span>
                    <span className="fw-bold text-danger small">{formatINR(fees.outstanding)}</span>
                  </div>
                </Col>
              </Row>
            </Card.Body>
          </Card>
        </Col>

        {/* Financial Cashflow & Class-Wise Fee Bar Chart */}
        <Col xxl={8} lg={7} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center">
                <i className="ti ti-chart-bar text-primary fs-4 me-2"></i>
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">Financial &amp; Payroll Analytics</Card.Title>
                  <p className="text-muted small mb-0">
                    Compare fee revenue against outstanding dues and staff salary payout
                  </p>
                </div>
              </div>

              <ButtonGroup size="sm">
                <Button
                  type="button"
                  variant={financeBarMode === 'cashflow' ? 'primary' : 'outline-primary'}
                  onClick={() => setFinanceBarMode('cashflow')}
                >
                  Revenue vs Payroll
                </Button>
                <Button
                  type="button"
                  variant={financeBarMode === 'classwise' ? 'primary' : 'outline-primary'}
                  onClick={() => setFinanceBarMode('classwise')}
                  disabled={!fees.byClass || fees.byClass.length === 0}
                >
                  Class-wise Fees
                </Button>
              </ButtonGroup>
            </Card.Header>

            <Card.Body>
              <ChartCanvas
                type="bar"
                data={financeBarData}
                options={financeBarOptions}
                height={240}
              />

              <Row className="g-2 mt-3 pt-2 border-top">
                <Col sm={4}>
                  <div className="d-flex align-items-center justify-content-between p-2 rounded bg-light small">
                    <span className="text-muted">Basic Salary:</span>
                    <span className="fw-bold text-dark">{formatINR(salary.basic)}</span>
                  </div>
                </Col>
                <Col sm={4}>
                  <div className="d-flex align-items-center justify-content-between p-2 rounded bg-light small">
                    <span className="text-muted">Deductions:</span>
                    <span className="fw-bold text-secondary">{formatINR(salary.deductions)}</span>
                  </div>
                </Col>
                <Col sm={4}>
                  <div className="d-flex align-items-center justify-content-between p-2 rounded bg-danger-subtle small">
                    <span className="text-danger fw-semibold">Net Salary Payout:</span>
                    <span className="fw-bold text-danger">{formatINR(salary.payout)}</span>
                  </div>
                </Col>
              </Row>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Row 3: Cloud Storage Pie/Doughnut (in MB) + People & Attendance Pie Chart */}
      <Row className="g-3 mb-4">
        {/* Cloud Storage Analytics Card (Strictly in MB) */}
        <Col xxl={6} lg={6} className="d-flex">
          <Card className="flex-fill border-0 shadow-sm">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center">
                <i className="ti ti-cloud-computing text-primary fs-3 me-2"></i>
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">Cloud Storage Analytics (MB)</Card.Title>
                  <span className="text-muted small">{storage.planName}</span>
                </div>
              </div>

              <ButtonGroup size="sm">
                <Button
                  type="button"
                  variant={storageChartMode === 'categories' ? 'primary' : 'outline-primary'}
                  onClick={() => setStorageChartMode('categories')}
                >
                  By File Category
                </Button>
                <Button
                  type="button"
                  variant={storageChartMode === 'quota' ? 'primary' : 'outline-primary'}
                  onClick={() => setStorageChartMode('quota')}
                >
                  Used vs Remaining
                </Button>
              </ButtonGroup>
            </Card.Header>

            <Card.Body>
              {/* Storage Segments in MB so 55 GB - 12 KB is accurately shown in MB */}
              <Row className="g-2 mb-3">
                <Col sm={4}>
                  <div className="text-center p-2 border rounded bg-light h-100">
                    <span className="text-muted small d-block">Total Allocation</span>
                    <h5 className="fw-bold text-dark mb-0">{allocatedMBStr}</h5>
                    <span className="text-muted" style={{ fontSize: '11px' }}>
                      ({storage.allocatedFormatted})
                    </span>
                  </div>
                </Col>
                <Col sm={4}>
                  <div className="text-center p-2 border rounded bg-primary-subtle h-100">
                    <span className="text-muted small d-block">Total Used</span>
                    <h5 className="fw-bold text-primary mb-0">{usedMBStr}</h5>
                    <span className="text-primary" style={{ fontSize: '11px' }}>
                      ({formatExactBytes(storage.usedBytes)})
                    </span>
                  </div>
                </Col>
                <Col sm={4}>
                  <div className="text-center p-2 border rounded bg-success-subtle h-100">
                    <span className="text-muted small d-block">Remaining Space</span>
                    <h5 className="fw-bold text-success mb-0">{remainingMBStr}</h5>
                    <span className="text-success" style={{ fontSize: '11px' }}>
                      ({(100 - Number(storage.percentage || 0)).toFixed(2)}% Free)
                    </span>
                  </div>
                </Col>
              </Row>

              {/* Storage Doughnut / Pie Chart */}
              <Row className="align-items-center g-3">
                <Col md={6}>
                  <ChartCanvas
                    type="doughnut"
                    data={storageChartData}
                    options={storageChartOptions}
                    centerText={usedMBStr}
                    centerSubtext={`of ${allocatedMBStr}`}
                    height={210}
                  />
                </Col>
                <Col md={6}>
                  <h6 className="fw-bold text-dark small text-uppercase mb-2">
                    Category Breakdown (MB)
                  </h6>
                  {storage.categoriesBreakdown && storage.categoriesBreakdown.length > 0 ? (
                    <div style={{ maxHeight: '185px', overflowY: 'auto' }}>
                      {storage.categoriesBreakdown.map((cat, idx) => (
                        <div
                          key={cat.category}
                          className="d-flex align-items-center justify-content-between py-1 border-bottom small"
                        >
                          <div className="d-flex align-items-center text-truncate me-2">
                            <span
                              className="rounded-circle me-2 flex-shrink-0"
                              style={{
                                width: '10px',
                                height: '10px',
                                backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
                              }}
                            ></span>
                            <span className="text-dark fw-medium text-truncate" title={cat.label}>
                              {cat.label}
                            </span>
                          </div>
                          <div className="text-end flex-shrink-0">
                            <span className="fw-bold text-dark">
                              {cat.mbFormatted || formatStorageMB(cat.bytes)}
                            </span>
                            <span className="text-muted ms-1" style={{ fontSize: '11px' }}>
                              ({cat.fileCount})
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 rounded bg-light text-center text-muted small">
                      No files uploaded to cloud storage yet.
                    </div>
                  )}
                </Col>
              </Row>
            </Card.Body>
            <Card.Footer className="bg-white border-top py-2 d-flex justify-content-between align-items-center small text-muted">
              <span>Thresholds: 75% Warning &bull; 90% Critical</span>
              <span className="fw-semibold text-dark">Usage: {storage.percentage}%</span>
            </Card.Footer>
          </Card>
        </Col>

        {/* Organization Demographics & Today's Live Attendance Pie Chart + Subscription Card */}
        <Col xxl={6} lg={6} className="d-flex flex-column gap-3">
          <Card className="flex-fill border-0 shadow-sm mb-0">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center">
                <i className="ti ti-chart-pie text-info fs-3 me-2"></i>
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    {peopleChartTab === 'demographics'
                      ? 'Organization Distribution'
                      : "Today's Live Attendance"}
                  </Card.Title>
                  <span className="text-muted small">
                    {peopleChartTab === 'demographics'
                      ? 'Students, Faculty & Administrative Staff'
                      : 'Real-time Present vs Absent breakdown'}
                  </span>
                </div>
              </div>

              <ButtonGroup size="sm">
                <Button
                  type="button"
                  variant={peopleChartTab === 'demographics' ? 'primary' : 'outline-primary'}
                  onClick={() => setPeopleChartTab('demographics')}
                >
                  Demographics
                </Button>
                <Button
                  type="button"
                  variant={peopleChartTab === 'attendance' ? 'primary' : 'outline-primary'}
                  onClick={() => setPeopleChartTab('attendance')}
                >
                  Today&apos;s Attendance
                </Button>
              </ButtonGroup>
            </Card.Header>

            <Card.Body>
              {peopleChartTab === 'attendance' && (
                <div className="d-flex justify-content-center gap-1 mb-2">
                  {['all', 'students', 'teachers', 'staff'].map((tabKey) => (
                    <Button
                      key={tabKey}
                      type="button"
                      size="sm"
                      variant={attendanceFilter === tabKey ? 'dark' : 'light'}
                      className={`${attendanceFilter === tabKey ? '' : 'border'} text-capitalize py-1 px-2`}
                      style={{ fontSize: '11px' }}
                      onClick={() => setAttendanceFilter(tabKey)}
                    >
                      {tabKey === 'all' ? 'All Members' : tabKey}
                    </Button>
                  ))}
                </div>
              )}

              <ChartCanvas
                type="doughnut"
                data={peopleOrAttendanceData}
                options={{
                  plugins: {
                    legend: {
                      position: 'right',
                      labels: { usePointStyle: true, padding: 14, font: { size: 12 } },
                    },
                  },
                }}
                centerText={peopleCenterLabel.text}
                centerSubtext={peopleCenterLabel.sub}
                height={195}
              />

              {/* Subscription Summary Bar inside right column */}
              <div className="mt-3 pt-3 border-top">
                <div className="d-flex align-items-center justify-content-between p-2 rounded bg-light border">
                  <div className="d-flex align-items-center">
                    <i className="ti ti-crown text-warning fs-3 me-2"></i>
                    <div>
                      <span className="fw-bold text-dark d-block small">
                        {subscription.planName}{' '}
                        <Badge
                          bg={
                            subscription.status === 'active'
                              ? 'success'
                              : subscription.status === 'trial'
                              ? 'info'
                              : 'secondary'
                          }
                          className="ms-1"
                        >
                          {String(subscription.status || 'inactive').toUpperCase()}
                        </Badge>
                      </span>
                      <span className="text-muted" style={{ fontSize: '11px' }}>
                        Cycle: <strong className="text-capitalize">{subscription.billingCycle}</strong>
                        {subscription.endDate ? ` • Ends: ${subscription.endDate}` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="text-end">
                    <Badge bg="warning" text="dark" className="fw-semibold">
                      {subscription.daysLeft} Days Left
                    </Badge>
                    <span className="d-block text-muted mt-1" style={{ fontSize: '11px' }}>
                      Seats: {students.total} / {subscription.allowedStudents > 0 ? subscription.allowedStudents : 'Unlimited'}
                    </span>
                  </div>
                </div>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Row 4: Multi-Branch Visual Comparison Chart & Directory Table (Multi-Branch Only) */}
      <Card className="border-0 shadow-sm mb-4">
        <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div className="d-flex align-items-center">
            <i className="ti ti-package text-primary fs-3 me-2"></i>
            <div>
              <Card.Title as="h5" className="mb-0 fw-bold">Organization Inventory &amp; Asset Overview</Card.Title>
              <span className="text-muted small">
                Consolidated real-time stock valuation, procurement pipeline &amp; fixed asset custody across campuses
              </span>
            </div>
          </div>
          <div className="d-flex align-items-center flex-wrap gap-2">
            <Button as={Link} to="/admin/inventory/stock" size="sm" variant="outline-primary">
              Live Stock
            </Button>
            <Button as={Link} to="/admin/inventory/issuance" size="sm" variant="outline-success">
              Issuance &amp; Kits
            </Button>
            <Button as={Link} to="/admin/inventory/purchase-orders" size="sm" variant="outline-secondary">
              Procurement
            </Button>
            <Button as={Link} to="/admin/inventory/reports" size="sm" variant="primary">
              Bin Card &amp; Reports
            </Button>
          </div>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col xl={3} sm={6}>
              <div className="border rounded p-3 bg-primary-subtle h-100 d-flex align-items-center justify-content-between">
                <div>
                  <p className="text-muted small mb-1">Total Stock Valuation</p>
                  <h4 className="fw-bold mb-1 text-primary">{formatINR(inventory.totalValuation)}</h4>
                  <span className="text-muted small">
                    {Number(inventory.totalUnitsOnHand || 0).toLocaleString('en-IN')} Units in {inventory.totalStores || 0} Store(s)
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
                  <h4 className="fw-bold mb-1 text-info">{inventory.totalItems || 0} SKUs</h4>
                  <span className="text-muted small">
                    Fixed Assets: {inventory.assets?.total || 0} (In Custody: {inventory.assets?.issued || 0})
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
                  <p className="text-muted small mb-1">Active Procurement</p>
                  <h4 className="fw-bold mb-1 text-warning">{inventory.openPurchaseOrders || 0} Open POs</h4>
                  <span className="text-muted small">
                    Pending PRs: {inventory.pendingRequisitions || 0} &bull; Value: {formatINR(inventory.openPoValue)}
                  </span>
                </div>
                <span
                  className="d-inline-flex align-items-center justify-content-center bg-warning text-dark rounded-circle flex-shrink-0"
                  style={{ width: '40px', height: '40px' }}
                >
                  <i className="ti ti-shopping-cart fs-5"></i>
                </span>
              </div>
            </Col>
            <Col xl={3} sm={6}>
              <div className="border rounded p-3 bg-danger-subtle h-100 d-flex align-items-center justify-content-between">
                <div>
                  <p className="text-muted small mb-1">Low-Stock Alerts</p>
                  <h4 className="fw-bold mb-1 text-danger">{inventory.lowStockCount || 0} Items</h4>
                  <span className="text-muted small">At or below reorder threshold</span>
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
        </Card.Body>
      </Card>

      {/* Organization Library & Circulation Overview */}
      <Card className="border-0 shadow-sm mb-4">
        <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div className="d-flex align-items-center">
            <i className="ti ti-books text-primary fs-3 me-2"></i>
            <div>
              <Card.Title as="h5" className="mb-0 fw-bold">Organization Library &amp; Circulation Overview</Card.Title>
              <span className="text-muted small">
                Consolidated bibliographic catalog, physical accession copies, active circulation &amp; overdue fines across campuses
              </span>
            </div>
          </div>
          <div className="d-flex align-items-center flex-wrap gap-2">
            <Button as={Link} to="/admin/library/circulation" size="sm" variant="outline-primary">
              Circulation Desk
            </Button>
            <Button as={Link} to="/admin/library/members" size="sm" variant="outline-success">
              Library Members
            </Button>
            <Button as={Link} to="/admin/library/fines" size="sm" variant="outline-danger">
              Fines &amp; No-Dues
            </Button>
            <Button as={Link} to="/admin/library/catalog" size="sm" variant="primary">
              Catalog &amp; Copies
            </Button>
          </div>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col xl={3} sm={6}>
              <div className="border rounded p-3 bg-primary-subtle h-100 d-flex align-items-center justify-content-between">
                <div>
                  <p className="text-muted small mb-1">Catalog Titles &amp; Copies</p>
                  <h4 className="fw-bold mb-1 text-primary">{library.totalTitles || 0} Titles</h4>
                  <span className="text-muted small">
                    {library.totalCopies || 0} Copies ({library.availableCopies || 0} Available)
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
                  <p className="text-muted small mb-1">Active Loans &amp; Members</p>
                  <h4 className="fw-bold mb-1 text-info">{library.issuedCopies || 0} Issued</h4>
                  <span className="text-muted small">
                    Members: {library.activeMembersCount || 0} &bull; Holds: {library.activeReservationsCount || 0}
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
                  <h4 className="fw-bold mb-1 text-warning">{library.overdueLoansCount || 0} Overdue</h4>
                  <span className="text-muted small">
                    Across {library.totalLibraries || 0} Campus Library(s)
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
                  <h4 className="fw-bold mb-1 text-danger">{formatINR(library.unpaidFinesAmount)}</h4>
                  <span className="text-muted small">Collected: {formatINR(library.collectedFinesAmount)}</span>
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

      {isMultiBranch && (
        <>
          {branches.length > 0 && (
            <Card className="border-0 shadow-sm mb-4">
              <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
                <div className="d-flex align-items-center">
                  <i className="ti ti-chart-histogram text-primary fs-3 me-2"></i>
                  <div>
                    <Card.Title as="h5" className="mb-0 fw-bold">Campus Comparison Chart</Card.Title>
                    <p className="text-muted small mb-0">
                      Side-by-side visual comparison across all registered branches
                    </p>
                  </div>
                </div>

                <ButtonGroup size="sm">
                  <Button
                    type="button"
                    variant={branchChartMetric === 'people' ? 'primary' : 'outline-primary'}
                    onClick={() => setBranchChartMetric('people')}
                  >
                    Students &amp; Staff
                  </Button>
                  <Button
                    type="button"
                    variant={branchChartMetric === 'finance' ? 'primary' : 'outline-primary'}
                    onClick={() => setBranchChartMetric('finance')}
                  >
                    Fees &amp; Payroll (₹)
                  </Button>
                  <Button
                    type="button"
                    variant={branchChartMetric === 'storage' ? 'primary' : 'outline-primary'}
                    onClick={() => setBranchChartMetric('storage')}
                  >
                    Storage (MB)
                  </Button>
                </ButtonGroup>
              </Card.Header>
              <Card.Body>
                <ChartCanvas
                  type="bar"
                  data={branchComparisonBarData}
                  options={{
                    plugins: {
                      legend: { position: 'top', labels: { usePointStyle: true } },
                    },
                    scales: {
                      y: { beginAtZero: true, grid: { color: '#f1f5f9' } },
                      x: { grid: { display: false } },
                    },
                  }}
                  height={230}
                />
              </Card.Body>
            </Card>
          )}

          <Card className="border-0 shadow-sm mb-4">
            <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <div className="d-flex align-items-center">
                <i className="ti ti-layout-grid text-primary fs-3 me-2"></i>
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">Branch Performance Overview</Card.Title>
                  <p className="text-muted small mb-0">
                    Consolidated real-time operational, academic, and financial metrics per campus
                  </p>
                </div>
              </div>
              <Button as={Link} to="/admin/settings/branches" variant="outline-primary" size="sm">
                <i className="ti ti-plus me-1"></i> Add Campus / Branch
              </Button>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted text-uppercase">
                    <th>Branch / Campus</th>
                    <th>Campus Head / Principal</th>
                    <th className="text-center">Students</th>
                    <th className="text-center">Teachers</th>
                    <th className="text-center">Staff</th>
                    <th className="text-end">Fees Collected</th>
                    <th className="text-end">Outstanding</th>
                    <th className="text-end">Salary Payout</th>
                    <th className="text-center">Storage (MB)</th>
                    <th className="text-center">Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="11" className="text-center py-4 text-muted">
                        <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                        Loading branch performance data...
                      </td>
                    </tr>
                  ) : branches.length === 0 ? (
                    <tr>
                      <td colSpan="11" className="text-center py-4 text-muted">
                        No branches found for this organization.
                      </td>
                    </tr>
                  ) : (
                    branches.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <div className="d-flex align-items-center">
                            <div
                              className="d-inline-flex align-items-center justify-content-center bg-light text-primary rounded me-2 fw-bold flex-shrink-0"
                              style={{ width: '32px', height: '32px' }}
                            >
                              {b.branchName.charAt(0)}
                            </div>
                            <div>
                              <span className="fw-bold text-dark d-block">
                                {b.branchName}
                              </span>
                              <span className="small text-muted">
                                {b.branchCode}
                                {b.isMainBranch && (
                                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle ms-1">
                                    Main Campus
                                  </Badge>
                                )}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="d-flex align-items-center">
                            <Avatar
                              src={b.headPicture}
                              name={b.principalName}
                              size={32}
                              className="me-2"
                            />
                            <div>
                              <span className="small fw-semibold text-dark d-block">
                                {b.principalName}
                              </span>
                              <span className="small text-muted">{b.headEmail || b.headPhone || ''}</span>
                            </div>
                          </div>
                        </td>
                        <td className="text-center fw-bold text-dark">
                          {b.studentsCount}
                        </td>
                        <td className="text-center fw-semibold text-dark">
                          {b.teachersCount}
                        </td>
                        <td className="text-center fw-semibold text-dark">
                          {b.staffCount}
                        </td>
                        <td className="text-end fw-bold text-success">
                          {formatINR(b.feesCollected)}
                        </td>
                        <td className="text-end fw-bold text-danger">
                          {formatINR(b.feesOutstanding)}
                        </td>
                        <td className="text-end fw-semibold text-dark">
                          {formatINR(b.salaryPayout)}
                        </td>
                        <td className="text-center">
                          <Badge bg="light" text="dark" className="border">
                            {formatStorageMB(b.storageBytes)}
                          </Badge>
                          <span className="d-block text-muted" style={{ fontSize: '10px' }}>
                            ({b.storageFormatted})
                          </span>
                        </td>
                        <td className="text-center">
                          <Badge bg={b.statusCode === 1 ? 'success' : 'secondary'}>
                            {b.status}
                          </Badge>
                        </td>
                        <td className="text-end">
                          <Button
                            as={Link}
                            to={`/admin/super-admin/branches/${b.id}`}
                            size="sm"
                            variant="outline-primary"
                          >
                            View Details &rarr;
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </>
      )}
    </div>
  );
};

export default SuperAdminDashboard;
