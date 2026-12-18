import React, { useState, useEffect } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { logoutAdmin } from '../../store/slices/authSlice';
import { confirmLogout } from '../../utils/confirmModal';
import logoDark from '../../assets/logo_dark.png';
import logoSmall from '../../assets/logo-small.png';
import { resolveImageUrl } from '../../utils/url.util';
import usePermission from '../../hooks/usePermission';
import { useSubscription } from '../../context/SubscriptionContext';
import { fetchBranchesApi } from '../../api/branch.api';
import { toast } from '../../utils/toast';

const WARD_MODULES = ['ward/students', 'ward/parents'];
const STAFF_MODULES = ['staff/teachers', 'staff/users'];
const ACADEMIC_MODULES = [
  'academic/shift',
  'academic/classes',
  'academic/days',
  'academic/sections',
  'academic/period',
  'academic/house',
  'academic/year',
  'academic/documentType',
  'academic/subject',
  'academic/routine',
  'academic/syllabus',
  'academic/assignmenttype',
  'academic/assignment',
  'academic/material',
];
const ATTENDANCE_MODULES = ['attendance/student', 'attendance/teacher', 'attendance/staff'];
const LEAVES_MODULES = ['leaves/leaveassign', 'leaves/leaveapply'];
const EXAMINATION_MODULES = [
  'examination/gradeSettings',
  'examination/exam',
  'examination/examtype',
  'examination/examsubject',
  'examination/examschedule',
  'examination/examAttendance',
  'examination/examResult',
];
const PAYROLL_MODULES = ['settings/salarydatesettings'];
const TRANSPORT_MODULES = ['transport/bus', 'transport/driver', 'transport/helper', 'transport/route'];
const HOSTEL_MODULES = ['hostel/hostelList', 'hostel/hostelRooms'];
const ANNOUNCEMENT_MODULES = ['announcement/notice', 'announcement/event', 'announcement/holiday'];
const FEES_MODULES = [
  'feesmanagement/payments',
  'feesmanagement/structures',
  'feesmanagement/components',
  'feesmanagement/allocations',
  'feesmanagement/invoices',
];
const RECORDS_MODULES = ['records/admitcard', 'records/idcard', 'records/marksheet'];
const CERTIFICATE_MODULES = [
  'certificate/category',
  'certificate/template',
  'certificate/certificatecreate',
];
const REPORT_MODULES = [
  'report/classReport',
  'report/studentReport',
  'report/feeReport',
  'report/examReport',
  'report/payrollReport',
  'report/promotionReport',
  'report/attendanceReport',
  'report/calendarReport',
];
const SETTINGS_MODULES = [
  'settings/miscManagement',
  'settings/general',
  'settings/salarydatesettings',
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

const Sidebar = ({
  isCollapsed,
  isHovered,
  onMouseEnter,
  onMouseLeave,
  onToggleSidebar,
  isMobileMenuOpen,
  onCloseMobileMenu,
}) => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth || {});
  const messageUnreadCount = useSelector((state) => state.messageNotification?.unreadCount || 0);
  const { can, hasAny, isSuperAdmin } = usePermission();
  const {
    subscription,
    isTrial,
    isExpired,
    isSuspended,
    isPending,
    hasPendingOffline,
    pendingSubscription,
    isLockedOut,
    isActive,
    isActivePaid,
    daysLeft,
  } = useSubscription();

  const isBillingAdmin = isSuperAdmin;

  const handleGoToSubscription = () => {
    if (location.pathname !== '/admin/subscription' || location.search) {
      navigate('/admin/subscription');
    } else {
      const plansSection = document.getElementById('plans-selection-section');
      if (plansSection) {
        plansSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const handleLockedMenuClick = (e) => {
    if (isLockedOut) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (!isBillingAdmin) {
        toast.info('School portal services are temporarily paused. Please contact your School Administration.');
        return;
      }
      if (isPending) {
        toast.info('Operational menus will unlock automatically once your offline bank transfer is verified by Super Admin.');
        handleGoToSubscription();
        return;
      }
      if (isSuspended) {
        toast.warning('Your school subscription is currently suspended. Please check Subscription & Billing or contact Help & Support.');
        handleGoToSubscription();
        return;
      }
      toast.warning(
        isTrial
          ? 'Operational menus are locked because your free trial has ended. Select a plan to continue.'
          : 'Operational menus are locked because your subscription has expired. Renew or upgrade to restore access.'
      );
      handleGoToSubscription();
    }
  };

  const [activeBranchName, setActiveBranchName] = useState('');

  useEffect(() => {
    const resolveActiveBranch = async () => {
      const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
      if (!activeBranchId || activeBranchId === 'all') {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('active_branch_name');
        }
        setActiveBranchName('');
        return;
      }

      if (!isSuperAdmin) {
        const assignedBranchName = user?.branchName || user?.branch_name || '';
        setActiveBranchName(assignedBranchName);
        return;
      }

      try {
        const res = await fetchBranchesApi({ status: 1 });
        const list = Array.isArray(res?.data) ? res.data : [];
        const matched = list.find((b) => String(b.id) === String(activeBranchId));
        if (matched?.branch_name) {
          setActiveBranchName(matched.branch_name);
          localStorage.setItem('active_branch_name', matched.branch_name);
        } else {
          localStorage.setItem('active_branch_id', 'all');
          localStorage.removeItem('active_branch_name');
          setActiveBranchName('');
        }
      } catch (_) {}
    };

    resolveActiveBranch();

    const handleBranchChanged = (e) => {
      const bId = e.detail?.branchId;
      const newName = e.detail?.branchName || '';
      if (!bId || bId === 'all') {
        setActiveBranchName('');
      } else {
        setActiveBranchName(newName);
      }
    };

    window.addEventListener('branch_changed', handleBranchChanged);
    window.addEventListener('branch_list_updated', resolveActiveBranch);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChanged);
      window.removeEventListener('branch_list_updated', resolveActiveBranch);
    };
  }, [isSuperAdmin, user?.schoolId, user?.id, user?.branchName, user?.branch_name]);

  const rawSchoolLogo = resolveImageUrl(user?.schoolLogo || user?.school_logo);
  const [logoError, setLogoError] = useState(false);
  useEffect(() => {
    setLogoError(false);
  }, [rawSchoolLogo]);
  const schoolLogoSrc = !logoError ? rawSchoolLogo : '';
  const schoolName = user?.schoolName || user?.school_name || '';
  const currentBranchName = activeBranchName || (!isSuperAdmin ? (user?.branchName || user?.branch_name) : '');
  const displayName = currentBranchName || schoolName;

  const isSchoolSuperAdmin = Boolean(
    isSuperAdmin ||
      Number(user?.adminType || user?.admin_type) === 1 ||
      String(user?.roleName || user?.role_name || '').toLowerCase() === 'super admin'
  );
  const isMultiBranchSuperAdmin =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple' &&
    isSchoolSuperAdmin;
  const homeDashboardPath = isSchoolSuperAdmin ? '/admin/super-admin/dashboard' : '/admin/dashboard';

  const getActiveMenuFromPath = (path) => {
    if (path.includes('/admin/students') || path.includes('/admin/parents')) return 'ward';
    if (
      path.includes('/admin/teachers') ||
      path.includes('/admin/staff') ||
      path.includes('/admin/users')
    )
      return 'staff';
    if (path.includes('/admin/academics') || path.includes('/admin/academic')) return 'academic';
    if (path.includes('/admin/attendance')) return 'attendance';
    if (path.includes('/admin/leaves')) return 'leaves';
    if (path.includes('/admin/examinations') || path.includes('/admin/examination')) return 'examination';
    if (path.includes('/admin/payroll')) return 'payroll';
    if (path.includes('/admin/transport')) return 'transport';
    if (path.includes('/admin/hostel') || path.includes('/hostel')) return 'hostel';
    if (path.includes('/admin/announcement') || path.includes('/announcement')) return 'announcement';
    if (path.includes('/admin/fees') || path.includes('feesmanagement')) return 'fees';
    if (path.includes('/admin/inventory')) return 'inventory';
    if (path.includes('/admin/library')) return 'library';
    if (path.includes('/admin/certificates') || path.includes('/admin/manage-certificate')) return 'manageCertificate';
    if (path.includes('/admin/records') || path.includes('/records/')) return 'records';
    if (path.includes('/admin/reports')) return 'report';
    if (path.includes('/admin/settings') || path.includes('/settings')) return 'settings';
    return null;
  };

  const [openSubmenu, setOpenSubmenu] = useState(() => {
    if (isLockedOut) return {};
    const active = getActiveMenuFromPath(location.pathname);
    return active ? { [active]: true } : {};
  });

  useEffect(() => {
    if (isLockedOut) {
      setOpenSubmenu({});
      return;
    }
    const active = getActiveMenuFromPath(location.pathname);
    if (active) {
      setOpenSubmenu({ [active]: true });
    } else {
      setOpenSubmenu({});
    }
  }, [location.pathname, isLockedOut]);

  const toggleSubmenu = (menuKey) => {
    if (isLockedOut) {
      handleLockedMenuClick();
      return;
    }
    setOpenSubmenu((prev) => {
      const isCurrentlyOpen = Boolean(prev[menuKey]);
      return isCurrentlyOpen ? {} : { [menuKey]: true };
    });
  };

  const handleLogout = async (e) => {
    e.preventDefault();
    if (onCloseMobileMenu) onCloseMobileMenu();
    const portalLabel = isSchoolSuperAdmin ? 'Admin Portal' : 'Staff Portal';
    const confirmed = await confirmLogout(portalLabel);
    if (!confirmed) return;
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(
        'post_logout_login_path',
        isSchoolSuperAdmin ? '/account/login/adminlogin' : '/account/login/stafflogin'
      );
    }
    dispatch(logoutAdmin());
  };

  const showFullLogo = !isCollapsed || isHovered;

  return (
    <div
      className="sidebar"
      id="sidebar"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="sidebar-logo d-flex align-items-center justify-content-between ps-3 pe-2">
        <Link to={homeDashboardPath} className="d-flex align-items-center text-decoration-none">
          <img
            src={showFullLogo ? logoDark : logoSmall}
            alt="Growvidya Logo"
            style={{
              width: showFullLogo ? '185px' : '38px',
              maxWidth: showFullLogo ? '195px' : '38px',
              maxHeight: showFullLogo ? '50px' : '38px',
              height: 'auto',
              objectFit: 'contain',
              transition: 'all 0.2s ease',
            }}
          />
        </Link>

        <a
          id="toggle_btn"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onToggleSidebar();
          }}
          className={`d-none d-lg-flex text-dark fs-5 align-items-center justify-content-center ${isCollapsed ? 'active' : ''}`}
          title={isCollapsed ? 'Permanently Expand Sidebar' : 'Collapse Sidebar'}
        >
          <i className="ti ti-menu-deep fs-5 text-dark"></i>
        </a>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            if (onCloseMobileMenu) onCloseMobileMenu();
          }}
          className="d-flex d-lg-none btn btn-sm btn-outline-secondary rounded-circle align-items-center justify-content-center"
          title="Close Sidebar"
          style={{ width: '32px', height: '32px' }}
        >
          <i className="ti ti-x"></i>
        </button>
      </div>

      <div className="sidebar-inner slimscroll flex-fill">
        <div id="sidebar-menu" className="sidebar-menu">
          <ul className="mb-3">
            <li>
              <a
                href="#school"
                onClick={(e) => e.preventDefault()}
                className="sidebar-brand-card d-flex align-items-center border bg-white rounded p-2 text-decoration-none"
                title={displayName !== schoolName && schoolName ? `${displayName} (${schoolName})` : displayName}
              >
                <span
                  className={`${schoolLogoSrc ? 'bg-transparent' : 'bg-primary-subtle text-primary fw-bold'} rounded flex-shrink-0 d-inline-flex align-items-center justify-content-center overflow-hidden`}
                  style={{ width: '32px', height: '32px', minWidth: '32px' }}
                >
                  {schoolLogoSrc ? (
                    <img
                      src={schoolLogoSrc}
                      alt={displayName}
                      className="img-fluid rounded"
                      style={{ maxHeight: '32px', maxWidth: '32px', objectFit: 'contain' }}
                      onError={() => setLogoError(true)}
                    />
                  ) : (
                    <span>{(displayName || 'S').charAt(0).toUpperCase()}</span>
                  )}
                </span>
                <span className="sidebar-brand-label text-dark ms-2 fw-semibold text-truncate">{displayName}</span>
              </a>
            </li>
          </ul>

          <ul>
            <li>
              <ul>
                {isPending && isBillingAdmin && showFullLogo && (
                  <li className="p-2 mb-2">
                    <div className="bg-warning-subtle border border-warning rounded p-2 text-dark small">
                      <div className="d-flex align-items-center mb-1">
                        <i className="ti ti-clock-hour-4 text-warning-emphasis me-1"></i>
                        <span className="fw-bold text-uppercase">
                          {subscription?.plan_name || 'Bank Transfer Pending'}
                        </span>
                      </div>
                      <p className="mb-2 text-muted" style={{ lineHeight: '1.3' }}>
                        Offline transfer under Super Admin verification.
                      </p>
                      <Link
                        to="/admin/subscription"
                        className="btn btn-warning btn-sm w-100 fw-semibold text-dark text-center d-block"
                      >
                        View Status
                      </Link>
                    </div>
                  </li>
                )}

                {isActive && hasPendingOffline && isBillingAdmin && showFullLogo && (
                  <li className="p-2 mb-2">
                    <div className="bg-info-subtle border border-info rounded p-2 text-dark small">
                      <div className="d-flex align-items-center mb-1">
                        <i className="ti ti-clock-check text-info-emphasis me-1"></i>
                        <span className="fw-bold text-uppercase">Offline Renewal Queued</span>
                      </div>
                      <p className="mb-2 text-muted" style={{ lineHeight: '1.3' }}>
                        {pendingSubscription?.plan_name || 'Order'} awaiting UTR verification. Current access remains active.
                      </p>
                      <Link
                        to="/admin/subscription"
                        className="btn btn-outline-primary btn-sm w-100 fw-semibold text-center d-block bg-white"
                      >
                        View Order
                      </Link>
                    </div>
                  </li>
                )}

                {isSuspended && isBillingAdmin && showFullLogo && (
                  <li className="p-2 mb-2">
                    <div className="bg-danger-subtle border border-danger rounded p-2 text-danger small">
                      <div className="d-flex align-items-center mb-1">
                        <i className="ti ti-ban me-1 text-danger"></i>
                        <span className="fw-bold text-uppercase">License Suspended</span>
                      </div>
                      <p className="mb-2 text-muted" style={{ lineHeight: '1.3' }}>
                        Operational modules are paused. Contact platform support or review billing.
                      </p>
                      <Link
                        to="/admin/subscription"
                        className="btn btn-danger btn-sm w-100 fw-semibold text-center d-block"
                      >
                        Review Billing
                      </Link>
                    </div>
                  </li>
                )}

                {isExpired && isBillingAdmin && showFullLogo && (
                  <li className="p-2 mb-2">
                    <div className="bg-danger-subtle border border-danger rounded p-2 text-danger small">
                      <div className="d-flex align-items-center mb-1">
                        <i className="ti ti-lock me-1 text-danger"></i>
                        <span className="fw-bold text-uppercase">
                          {subscription?.plan_name
                            ? `${subscription.plan_name} Expired`
                            : isTrial
                            ? 'Trial Expired'
                            : 'Subscription Expired'}
                        </span>
                      </div>
                      <p className="mb-2 text-muted" style={{ lineHeight: '1.3' }}>
                        Operational menus are locked. Renew or upgrade to restore access immediately.
                      </p>
                      <div className="d-flex flex-column gap-1">
                        <Link
                          to="/admin/subscription"
                          onClick={() => {
                            if (location.pathname === '/admin/subscription' && !location.search) {
                              const plansSection = document.getElementById('plans-selection-section');
                              if (plansSection) {
                                plansSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                              }
                            }
                          }}
                          className="btn btn-danger text-white btn-sm w-100 fw-semibold d-flex align-items-center justify-content-center"
                        >
                          {isTrial ? (
                            <>
                              <i className="ti ti-arrow-up-right me-1"></i> View Plans
                            </>
                          ) : (
                            <>
                              <i className="ti ti-refresh me-1"></i> Renew Plan
                            </>
                          )}
                        </Link>
                      </div>
                    </div>
                  </li>
                )}

                {/* Operational Modules Wrapper: Disabled when locked out */}
                <div className="position-relative">
                  {isLockedOut && (
                    <div
                      onClick={handleLockedMenuClick}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        bottom: 0,
                        zIndex: 100,
                        cursor: 'not-allowed',
                      }}
                      title="Operational menus are paused until an active subscription is restored."
                    />
                  )}
                  <div
                    style={
                      isLockedOut
                        ? {
                            opacity: 0.38,
                            filter: 'grayscale(100%)',
                            pointerEvents: 'none',
                            userSelect: 'none',
                          }
                        : {}
                    }
                  >
                    {isSchoolSuperAdmin && (
                      <li>
                        <NavLink
                          to="/admin/super-admin/dashboard"
                          className={({ isActive: navActive }) =>
                            navActive || location.pathname.includes('/admin/super-admin') ? 'active' : ''
                          }
                        >
                          <i className="ti ti-building-community"></i>
                          <span>Organization Dashboard</span>
                        </NavLink>
                      </li>
                    )}

                    <li>
                      <NavLink
                        to={isSchoolSuperAdmin ? '/admin/dashboard?view=branch' : '/admin/dashboard'}
                        className={({ isActive: navActive }) =>
                          navActive && !location.pathname.includes('/admin/super-admin') ? 'active' : ''
                        }
                      >
                        <i className="ti ti-layout-dashboard"></i>
                        <span>{isMultiBranchSuperAdmin ? 'Branch Dashboard' : 'Dashboard'}</span>
                      </NavLink>
                    </li>

                    {/* Academic */}
                    {hasAny(ACADEMIC_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.academic ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('academic');
                          }}
                          className={openSubmenu.academic ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-notebook"></i>
                          <span>Academic</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.academic ? 'submenu-open' : ''}`}>
                          {can('academic/year', 'view') && (
                            <li><NavLink to="/admin/academics/years" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/years') || location.pathname.startsWith('/admin/academic/years') || location.pathname.startsWith('/admin/academic/year') ? 'active' : '')}><span>Academic Year</span></NavLink></li>
                          )}
                          {can('academic/shift', 'view') && (
                            <li><NavLink to="/admin/academics/shifts" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/shifts') || location.pathname.startsWith('/admin/academic/shifts') || location.pathname.startsWith('/admin/academic/shift') ? 'active' : '')}><span>Shift</span></NavLink></li>
                          )}
                          {can('academic/classes', 'view') && (
                            <li><NavLink to="/admin/academics/classes" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/classes') || location.pathname.startsWith('/admin/academic/classes') || location.pathname.startsWith('/admin/academic/class') ? 'active' : '')}><span>Class</span></NavLink></li>
                          )}
                          {can('academic/sections', 'view') && (
                            <li><NavLink to="/admin/academics/sections" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/sections') || location.pathname.startsWith('/admin/academic/sections') || location.pathname.startsWith('/admin/academic/section') ? 'active' : '')}><span>Section</span></NavLink></li>
                          )}
                          {can('academic/subject', 'view') && (
                            <li><NavLink to="/admin/academics/subjects" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/subjects') || location.pathname.startsWith('/admin/academic/subjects') || location.pathname.startsWith('/admin/academic/subject') ? 'active' : '')}><span>Subject</span></NavLink></li>
                          )}
                          {can('academic/days', 'view') && (
                            <li><NavLink to="/admin/academics/days" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/days') || location.pathname.startsWith('/admin/academic/days') || location.pathname.startsWith('/admin/academic/day') ? 'active' : '')}><span>Days</span></NavLink></li>
                          )}
                          {can('academic/period', 'view') && (
                            <li><NavLink to="/admin/academics/periods" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/periods') || location.pathname.startsWith('/admin/academic/periods') || location.pathname.startsWith('/admin/academic/period') ? 'active' : '')}><span>Period</span></NavLink></li>
                          )}
                          {can('academic/routine', 'view') && (
                            <li><NavLink to="/admin/academics/routine" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/routine') || location.pathname.startsWith('/admin/academics/routines') ? 'active' : '')}><span>Routine</span></NavLink></li>
                          )}
                          {can('academic/house', 'view') && (
                            <li><NavLink to="/admin/academics/houses" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/houses') || location.pathname.startsWith('/admin/academic/houses') || location.pathname.startsWith('/admin/academic/house') ? 'active' : '')}><span>House</span></NavLink></li>
                          )}
                          {can('academic/documentType', 'view') && (
                            <li><NavLink to="/admin/academics/document-types" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/document-types') ? 'active' : '')}><span>Document Type</span></NavLink></li>
                          )}
                          {can('academic/syllabus', 'view') && (
                            <li><NavLink to="/admin/academics/syllabus" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/syllabus') ? 'active' : '')}><span>Syllabus</span></NavLink></li>
                          )}
                          {can('academic/assignmenttype', 'view') && (
                            <li><NavLink to="/admin/academics/assignment-types" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/assignment-types') ? 'active' : '')}><span>Assignment Type</span></NavLink></li>
                          )}
                          {can('academic/assignment', 'view') && (
                            <li><NavLink to="/admin/academics/assignments" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/assignments') ? 'active' : '')}><span>Assignment</span></NavLink></li>
                          )}
                          {can('academic/material', 'view') && (
                            <li><NavLink to="/admin/academics/study-material" className={({ isActive: navActive }) => (navActive || location.pathname.startsWith('/admin/academics/study-material') || location.pathname.startsWith('/admin/academics/study-materials') ? 'active' : '')}><span>Study Material</span></NavLink></li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Ward */}
                    {hasAny(WARD_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.ward ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('ward');
                          }}
                          className={openSubmenu.ward ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-school"></i>
                          <span>Ward</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.ward ? 'submenu-open' : ''}`}>
                          {can('ward/students', 'view') && (
                            <>
                              <li>
                                <NavLink
                                  to="/admin/students"
                                  end
                                  className={({ isActive: navActive }) =>
                                    navActive ||
                                    (location.pathname.startsWith('/admin/students') &&
                                      !location.pathname.startsWith('/admin/students/activities') &&
                                      !location.pathname.startsWith('/admin/students/promote'))
                                      ? 'active'
                                      : ''
                                  }
                                >
                                  <span>Students</span>
                                </NavLink>
                              </li>
                              <li>
                                <NavLink
                                  to="/admin/students/activities"
                                  className={({ isActive: navActive }) =>
                                    navActive || location.pathname.startsWith('/admin/students/activities')
                                      ? 'active'
                                      : ''
                                  }
                                >
                                  <span>Student Activities</span>
                                </NavLink>
                              </li>
                              <li>
                                <NavLink
                                  to="/admin/students/promote"
                                  className={({ isActive: navActive }) =>
                                    navActive || location.pathname.startsWith('/admin/students/promote')
                                      ? 'active'
                                      : ''
                                  }
                                >
                                  <span>Student Promotion</span>
                                </NavLink>
                              </li>
                            </>
                          )}
                          {can('ward/parents', 'view') && (
                            <li>
                              <NavLink to="/admin/parents" className={({ isActive: navActive }) => (navActive ? 'active' : '')}>
                                <span>Parents</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Staff */}
                    {hasAny(STAFF_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.staff ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('staff');
                          }}
                          className={openSubmenu.staff ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-users"></i>
                          <span>Staff</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.staff ? 'submenu-open' : ''}`}>
                          {can('staff/teachers', 'view') && (
                            <li>
                              <NavLink to="/admin/teachers" className={({ isActive: navActive }) => (navActive ? 'active' : '')}>
                                <span>Teachers</span>
                              </NavLink>
                            </li>
                          )}
                          {can('staff/users', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/users"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname === '/admin/staff' ? 'active' : ''
                                }
                              >
                                <span>Users</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Attendance */}
                    {hasAny(ATTENDANCE_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.attendance ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('attendance');
                          }}
                          className={openSubmenu.attendance ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-calendar-user"></i>
                          <span>Attendance</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.attendance ? 'submenu-open' : ''}`}>
                          {can('attendance/student', 'view') && (
                            <li><NavLink to="/admin/attendance/student" className={({ isActive: navActive }) => (navActive ? 'active' : '')}><span>Student Attendance</span></NavLink></li>
                          )}
                          {can('attendance/teacher', 'view') && (
                            <li><NavLink to="/admin/attendance/teacher" className={({ isActive: navActive }) => (navActive ? 'active' : '')}><span>Teacher Attendance</span></NavLink></li>
                          )}
                          {can('attendance/staff', 'view') && (
                            <li><NavLink to="/admin/attendance/staff" className={({ isActive: navActive }) => (navActive ? 'active' : '')}><span>Staff Attendance</span></NavLink></li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Leaves Application */}
                    {hasAny(LEAVES_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.leaves ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('leaves');
                          }}
                          className={openSubmenu.leaves ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-beach"></i>
                          <span>Leaves Application</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.leaves ? 'submenu-open' : ''}`}>
                          {can('leaves/leaveassign', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/leaves/assign"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/leaves/assign') ? 'active' : ''
                                }
                              >
                                <span>Leave Assign</span>
                              </NavLink>
                            </li>
                          )}
                          {can('leaves/leaveapply', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/leaves"
                                end
                                className={({ isActive: navActive }) =>
                                  navActive || (location.pathname.startsWith('/admin/leaves') && !location.pathname.startsWith('/admin/leaves/assign'))
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Leave apply</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Examination */}
                    {hasAny(EXAMINATION_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.examination ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('examination');
                          }}
                          className={openSubmenu.examination ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-file-text"></i>
                          <span>Examination</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.examination ? 'submenu-open' : ''}`}>
                          {can('examination/gradeSettings', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/examinations/grades"
                                className={({ isActive: navActive }) => (navActive || location.pathname.includes('gradeSettings') ? 'active' : '')}
                              >
                                <span>Grade</span>
                              </NavLink>
                            </li>
                          )}
                          {can('examination/exam', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/examinations/exams"
                                className={({ isActive: navActive }) => (navActive || (location.pathname.startsWith('/admin/examinations/exams') || location.pathname === '/admin/examination/exam') ? 'active' : '')}
                              >
                                <span>Exam</span>
                              </NavLink>
                            </li>
                          )}
                          {can('examination/examtype', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/examinations/exam-types"
                                className={({ isActive: navActive }) => (navActive || location.pathname.includes('examtype') ? 'active' : '')}
                              >
                                <span>Exam Type</span>
                              </NavLink>
                            </li>
                          )}
                          {can('examination/examsubject', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/examinations/exam-subjects"
                                className={({ isActive: navActive }) => (navActive || location.pathname.includes('examsubject') ? 'active' : '')}
                              >
                                <span>Exam Subject</span>
                              </NavLink>
                            </li>
                          )}
                          {can('examination/examschedule', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/examinations/schedules"
                                className={({ isActive: navActive }) => (navActive || location.pathname.includes('examschedule') ? 'active' : '')}
                              >
                                <span>Exam Schedule</span>
                              </NavLink>
                            </li>
                          )}
                          {can('examination/examAttendance', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/examinations/attendance"
                                className={({ isActive: navActive }) => (navActive || location.pathname.includes('examAttendance') ? 'active' : '')}
                              >
                                <span>Exam Attendance</span>
                              </NavLink>
                            </li>
                          )}
                          {can('examination/examResult', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/examinations/results"
                                className={({ isActive: navActive }) => (navActive || location.pathname.includes('examResult') ? 'active' : '')}
                              >
                                <span>Exam Result</span>
                              </NavLink>
                            </li>
                          )}
                          {can('examination/examResult', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/examinations/generate-marksheet"
                                className={({ isActive: navActive }) => (navActive || location.pathname.includes('generate-marksheet') ? 'active' : '')}
                              >
                                <span>Generate Marksheet</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Message */}
                    <li>
                      <NavLink
                        to="/admin/message"
                        className={({ isActive: navActive }) =>
                          navActive || location.pathname.startsWith('/admin/message') || location.pathname.startsWith('/admin/messages')
                            ? 'active d-flex align-items-center position-relative'
                            : 'd-flex align-items-center position-relative'
                        }
                      >
                        <i className="ti ti-message-dots"></i>
                        <span>Message</span>
                        {messageUnreadCount > 0 && (
                          <span
                            className="badge bg-danger text-white fw-bold"
                            style={{
                              position: 'absolute',
                              right: '14px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              width: '20px',
                              height: '20px',
                              minWidth: '20px',
                              maxWidth: '20px',
                              borderRadius: '50%',
                              fontSize: messageUnreadCount > 9 ? '9px' : '10.5px',
                              padding: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              lineHeight: 1,
                              flexShrink: 0,
                            }}
                          >
                            {messageUnreadCount > 99 ? '99+' : messageUnreadCount}
                          </span>
                        )}
                      </NavLink>
                    </li>

                    {/* Payroll */}
                    {(isSuperAdmin || hasAny(PAYROLL_MODULES, 'view')) && (
                      <li className={`submenu ${openSubmenu.payroll ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('payroll');
                          }}
                          className={openSubmenu.payroll ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-coins"></i>
                          <span>Payroll</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.payroll ? 'submenu-open' : ''}`}>
                          <li>
                            <NavLink
                              to="/admin/payroll/beneficiaries"
                              className={({ isActive: navActive }) =>
                                navActive || location.pathname.startsWith('/admin/payroll/beneficiar')
                                  ? 'active'
                                  : ''
                              }
                            >
                              <span>Beneficiary Management</span>
                            </NavLink>
                          </li>
                          <li>
                            <NavLink
                              to="/admin/payroll/salary"
                              end
                              className={({ isActive: navActive }) =>
                                navActive ||
                                location.pathname === '/admin/payroll/salary' ||
                                location.pathname === '/admin/payroll/salaries'
                                  ? 'active'
                                  : ''
                              }
                            >
                              <span>Salary Payment</span>
                            </NavLink>
                          </li>
                          <li>
                            <NavLink
                              to="/admin/payroll/salary-history"
                              className={({ isActive: navActive }) =>
                                navActive ||
                                location.pathname.startsWith('/admin/payroll/salary-history')
                                  ? 'active'
                                  : ''
                              }
                            >
                              <span>Salary Payment History</span>
                            </NavLink>
                          </li>
                        </ul>
                      </li>
                    )}

                    {/* Transport */}
                    {hasAny(TRANSPORT_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.transport ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('transport');
                          }}
                          className={openSubmenu.transport ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-bus"></i>
                          <span>Transport</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.transport ? 'submenu-open' : ''}`}>
                          {can('transport/bus', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/transport/bus"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.startsWith('/admin/transport/bus') ||
                                  location.pathname.startsWith('/admin/transport/vehicles')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Bus</span>
                              </NavLink>
                            </li>
                          )}
                          {can('transport/driver', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/transport/driver"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/transport/driver')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Driver</span>
                              </NavLink>
                            </li>
                          )}
                          {can('transport/helper', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/transport/helper"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/transport/helper')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Helper</span>
                              </NavLink>
                            </li>
                          )}
                          {can('transport/route', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/transport/route"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/transport/route')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Route</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Hostel */}
                    {hasAny(HOSTEL_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.hostel ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('hostel');
                          }}
                          className={openSubmenu.hostel ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-building-community"></i>
                          <span>Hostel</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.hostel ? 'submenu-open' : ''}`}>
                          {can('hostel/hostelList', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/hostel/list"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.startsWith('/admin/hostel/list') ||
                                  location.pathname.startsWith('/admin/hostel/add') ||
                                  location.pathname.startsWith('/admin/hostel/edit')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Hostel List</span>
                              </NavLink>
                            </li>
                          )}
                          {can('hostel/hostelRooms', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/hostel/rooms"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/hostel/rooms')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Hostel Rooms</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Announcement */}
                    {hasAny(ANNOUNCEMENT_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.announcement ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('announcement');
                          }}
                          className={openSubmenu.announcement ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-speakerphone"></i>
                          <span>Announcement</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.announcement ? 'submenu-open' : ''}`}>
                          {can('announcement/notice', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/announcement/notice"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/announcement/notice')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Notice</span>
                              </NavLink>
                            </li>
                          )}
                          {can('announcement/event', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/announcement/event"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/announcement/event')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Event</span>
                              </NavLink>
                            </li>
                          )}
                          {can('announcement/holiday', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/announcement/holiday"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/announcement/holiday')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Holiday</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Fees Management */}
                    {hasAny(FEES_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.fees ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('fees');
                          }}
                          className={openSubmenu.fees ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-receipt-2"></i>
                          <span>Fees Management</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.fees ? 'submenu-open' : ''}`}>
                          {can('feesmanagement/components', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/fees/components"
                                className={({ isActive: navActive }) => (navActive ? 'active' : '')}
                              >
                                <span>Fee Headings</span>
                              </NavLink>
                            </li>
                          )}
                          {can('feesmanagement/structures', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/fees/structures"
                                className={({ isActive: navActive }) => (navActive || location.pathname.includes('/fees/structures') ? 'active' : '')}
                              >
                                <span>Fee Groups &amp; Structures</span>
                              </NavLink>
                            </li>
                          )}
                          {can('feesmanagement/allocations', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/fees/allocations"
                                className={({ isActive: navActive }) => (navActive ? 'active' : '')}
                              >
                                <span>Fee Allocation/Assign</span>
                              </NavLink>
                            </li>
                          )}
                          {can('feesmanagement/invoices', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/fees/invoices"
                                className={({ isActive: navActive }) => (navActive ? 'active' : '')}
                              >
                                <span>Invoices &amp; Demand</span>
                              </NavLink>
                            </li>
                          )}
                          {can('feesmanagement/payments', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/fees/dashboard"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname === '/admin/fees/collect' || location.pathname === '/admin/fees' ? 'active' : ''
                                }
                              >
                                <span>Fees Collection</span>
                              </NavLink>
                            </li>
                          )}
                          {can('feesmanagement/payments', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/fees/payments"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.startsWith('/admin/fees/payments') ||
                                  location.pathname.startsWith('/admin/fees/receipts')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Payment History &amp; Receipts</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Inventory & Asset Management */}
                    {(isSuperAdmin || hasAny(INVENTORY_MODULES, 'view')) && (
                      <li className={`submenu ${openSubmenu.inventory ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('inventory');
                          }}
                          className={openSubmenu.inventory ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-package"></i>
                          <span>Inventory &amp; Assets</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.inventory ? 'submenu-open' : ''}`}>
                          {(isSuperAdmin ||
                            can('inventory/masters', 'view') ||
                            can('inventory/settings', 'view')) && (
                            <li>
                              <NavLink
                                to={
                                  isSuperAdmin || can('inventory/masters', 'view')
                                    ? '/admin/inventory/store-types'
                                    : '/admin/inventory/settings'
                                }
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/inventory/store-types') ||
                                  location.pathname.includes('/inventory/item-types') ||
                                  location.pathname.includes('/inventory/categories') ||
                                  location.pathname.includes('/inventory/units') ||
                                  location.pathname.includes('/inventory/settings')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Inventory Setup</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin ||
                            can('inventory/masters', 'view') ||
                            can('inventory/suppliers', 'view') ||
                            can('inventory/kits', 'view')) && (
                            <li>
                              <NavLink
                                to={
                                  isSuperAdmin || can('inventory/masters', 'view')
                                    ? '/admin/inventory/masters'
                                    : can('inventory/suppliers', 'view')
                                    ? '/admin/inventory/suppliers'
                                    : '/admin/inventory/kits'
                                }
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/inventory/masters') ||
                                  location.pathname.includes('/inventory/items') ||
                                  location.pathname.includes('/inventory/stores') ||
                                  location.pathname.includes('/inventory/suppliers') ||
                                  location.pathname.includes('/inventory/kits')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Catalog &amp; Stores</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin || can('inventory/stock', 'view')) && (
                            <li>
                              <NavLink
                                to="/admin/inventory/stock"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.includes('/inventory/serials')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Live Stock &amp; Fixed Assets</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin ||
                            can('inventory/requisitions', 'view') ||
                            can('inventory/purchaseOrders', 'view') ||
                            can('inventory/grn', 'view')) && (
                            <li>
                              <NavLink
                                to="/admin/inventory/purchase-orders"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/inventory/requisitions') ||
                                  location.pathname.includes('/inventory/purchase-orders') ||
                                  location.pathname.includes('/inventory/grn')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Procurement (PR / PO / GRN)</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin ||
                            can('inventory/issuance', 'view') ||
                            can('inventory/returns', 'view')) && (
                            <li>
                              <NavLink
                                to="/admin/inventory/issuance"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.includes('/inventory/returns')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Issuance, Returns &amp; No-Dues</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin ||
                            can('inventory/transfers', 'view') ||
                            can('inventory/audits', 'view') ||
                            can('inventory/reports', 'view')) && (
                            <li>
                              <NavLink
                                to="/admin/inventory/transfers"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/inventory/audits') ||
                                  location.pathname.includes('/inventory/reports')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Transfers, Audits &amp; Bin Card</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Library Management */}
                    {(isSuperAdmin || hasAny(LIBRARY_MODULES, 'view')) && (
                      <li className={`submenu ${openSubmenu.library ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('library');
                          }}
                          className={openSubmenu.library ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-books"></i>
                          <span>Library Management</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.library ? 'submenu-open' : ''}`}>
                          {(isSuperAdmin ||
                            can('library/catalog', 'view') ||
                            can('library/policies', 'view') ||
                            can('library/settings', 'view')) && (
                            <li>
                              <NavLink
                                to={
                                  isSuperAdmin || can('library/catalog', 'view')
                                    ? '/admin/library/categories'
                                    : '/admin/library/policies'
                                }
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/library/categories') ||
                                  location.pathname.includes('/library/authors') ||
                                  location.pathname.includes('/library/publishers') ||
                                  location.pathname.includes('/library/policies') ||
                                  location.pathname.includes('/library/settings') ||
                                  location.pathname.includes('/library/details/category/') ||
                                  location.pathname.includes('/library/details/author/') ||
                                  location.pathname.includes('/library/details/publisher/') ||
                                  location.pathname.includes('/library/details/policy/')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Library Structure</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin || can('library/catalog', 'view')) && (
                            <li>
                              <NavLink
                                to="/admin/library/libraries"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/library/libraries') ||
                                  location.pathname.includes('/library/racks') ||
                                  location.pathname.includes('/library/details/library/') ||
                                  location.pathname.includes('/library/details/rack/')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Libraries &amp; Racks</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin ||
                            can('library/catalog', 'view') ||
                            can('library/copies', 'view')) && (
                            <li>
                              <NavLink
                                to="/admin/library/catalog"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/library/catalog') ||
                                  location.pathname.includes('/library/copies') ||
                                  location.pathname.includes('/library/details/book/') ||
                                  location.pathname.includes('/library/details/copy/')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Books &amp; Copies</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin ||
                            can('library/circulation', 'view') ||
                            can('library/members', 'view') ||
                            can('library/reservations', 'view')) && (
                            <li>
                              <NavLink
                                to={
                                  isSuperAdmin || can('library/members', 'view')
                                    ? '/admin/library/members'
                                    : can('library/circulation', 'view')
                                    ? '/admin/library/circulation'
                                    : '/admin/library/reservations'
                                }
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/library/members') ||
                                  location.pathname.includes('/library/circulation') ||
                                  location.pathname.includes('/library/reservations') ||
                                  location.pathname.includes('/library/details/member/') ||
                                  location.pathname.includes('/library/details/circulation/') ||
                                  location.pathname.includes('/library/details/reservation/')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Members &amp; Circulation</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin ||
                            can('library/acquisitions', 'view') ||
                            can('library/fines', 'view') ||
                            can('library/audits', 'view') ||
                            can('library/reports', 'view')) && (
                            <li>
                              <NavLink
                                to={
                                  isSuperAdmin || can('library/acquisitions', 'view')
                                    ? '/admin/library/acquisitions'
                                    : can('library/fines', 'view')
                                    ? '/admin/library/fines'
                                    : '/admin/library/audits'
                                }
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.includes('/library/acquisitions') ||
                                  location.pathname.includes('/library/fines') ||
                                  location.pathname.includes('/library/no-dues') ||
                                  location.pathname.includes('/library/audits') ||
                                  location.pathname.includes('/library/reports') ||
                                  location.pathname.includes('/library/audits/view/') ||
                                  location.pathname.includes('/library/details/acquisition/') ||
                                  location.pathname.includes('/library/details/vendor/') ||
                                  location.pathname.includes('/library/details/fine/') ||
                                  location.pathname.includes('/library/details/audit/')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Acquisitions, Fines &amp; Audits</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Records & Documents */}
                    {hasAny(RECORDS_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.records ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('records');
                          }}
                          className={openSubmenu.records ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-id-badge-2"></i>
                          <span>Records &amp; Documents</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.records ? 'submenu-open' : ''}`}>
                          {can('records/admitcard', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/records/admit-card"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.startsWith('/admin/records/admit-card') ||
                                  location.pathname.startsWith('/admin/records/admitcard')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Admit Card</span>
                              </NavLink>
                            </li>
                          )}
                          {can('records/idcard', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/records/id-card"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.startsWith('/admin/records/id-card') ||
                                  location.pathname.startsWith('/admin/records/idcard')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>ID Card</span>
                              </NavLink>
                            </li>
                          )}
                          {can('records/marksheet', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/records/marksheet"
                                className={({ isActive: navActive }) =>
                                  navActive ||
                                  location.pathname.startsWith('/admin/records/marksheet') ||
                                  location.pathname.startsWith('/admin/records/mark-sheet')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Mark Sheet</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Manage Certificate */}
                    {hasAny(CERTIFICATE_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.manageCertificate ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('manageCertificate');
                          }}
                          className={openSubmenu.manageCertificate ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-certificate"></i>
                          <span>Manage Certificate</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.manageCertificate ? 'submenu-open' : ''}`}>
                          {can('certificate/category', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/certificates/category"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/certificates/categor')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Certificate Category</span>
                              </NavLink>
                            </li>
                          )}
                          {can('certificate/template', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/certificates/border"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/certificates/border')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Certificate Border</span>
                              </NavLink>
                            </li>
                          )}
                          {can('certificate/template', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/certificates/template"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/certificates/template')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Certificate Template</span>
                              </NavLink>
                            </li>
                          )}
                          {can('certificate/certificatecreate', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/certificates/create"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/certificates/create')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Certificate Create</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Reports */}
                    {hasAny(REPORT_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.report ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('report');
                          }}
                          className={openSubmenu.report ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-chart-bar"></i>
                          <span>Reports</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.report ? 'submenu-open' : ''}`}>
                          {hasAny(['report/classReport', 'report/studentReport'], 'view') && (
                            <li>
                              <NavLink
                                to="/admin/reports/academic-report"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/reports/academic-report')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Academic Report</span>
                              </NavLink>
                            </li>
                          )}
                          {hasAny(['report/feeReport', 'feesmanagement/dashboard', 'feesmanagement/invoices'], 'view') && (
                            <li>
                              <NavLink
                                to="/admin/reports/fee-report"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/reports/fee-report')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Fee Report</span>
                              </NavLink>
                            </li>
                          )}
                          {hasAny(['report/examReport', 'examination/examResult'], 'view') && (
                            <li>
                              <NavLink
                                to="/admin/reports/exam-report"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/reports/exam-report')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Exam Report</span>
                              </NavLink>
                            </li>
                          )}
                          {hasAny(['report/payrollReport', 'payroll/salary'], 'view') && (
                            <li>
                              <NavLink
                                to="/admin/reports/payroll-report"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/reports/payroll-report')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Payroll Report</span>
                              </NavLink>
                            </li>
                          )}
                          {hasAny(['report/promotionReport', 'report/studentReport'], 'view') && (
                            <li>
                              <NavLink
                                to="/admin/reports/promotion-report"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/reports/promotion')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Promotion Report</span>
                              </NavLink>
                            </li>
                          )}
                          {can('report/attendanceReport', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/reports/attendance-report"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/reports/attendance')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Attendance Report</span>
                              </NavLink>
                            </li>
                          )}
                          {can('report/calendarReport', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/reports/calendar-report"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.startsWith('/admin/reports/calendar')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Calendar Report</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Settings */}
                    {hasAny(SETTINGS_MODULES, 'view') && (
                      <li className={`submenu ${openSubmenu.settings ? 'active' : ''}`}>
                        <a
                          href="#"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleSubmenu('settings');
                          }}
                          className={openSubmenu.settings ? 'subdrop active' : ''}
                        >
                          <i className="ti ti-settings"></i>
                          <span>Settings</span>
                          <span className="menu-arrow"></span>
                        </a>
                        <ul className={`sidebar-submenu-list ${openSubmenu.settings ? 'submenu-open' : ''}`}>
                          {can('settings/miscManagement', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/settings/misc-management"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.includes('misc') || location.pathname.includes('mics')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Mics Management</span>
                              </NavLink>
                            </li>
                          )}
                          {can('settings/general', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/settings/general-setting"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.includes('general')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>General Setting</span>
                              </NavLink>
                            </li>
                          )}
                          {can('settings/salarydatesettings', 'view') && (
                            <li>
                              <NavLink
                                to="/admin/settings/salary-date"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.includes('salary-date') || location.pathname.includes('salarydate')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Salary Date</span>
                              </NavLink>
                            </li>
                          )}
                          {(isSuperAdmin || can('settings/branches', 'view')) && (
                            <li>
                              <NavLink
                                to="/admin/settings/branches"
                                className={({ isActive: navActive }) =>
                                  navActive || location.pathname.includes('branches')
                                    ? 'active'
                                    : ''
                                }
                              >
                                <span>Campuses / Branches</span>
                              </NavLink>
                            </li>
                          )}
                        </ul>
                      </li>
                    )}

                    {/* Roles & Permissions */}
                    {(isSuperAdmin || can('permissions/permission', 'view')) && (
                      <li>
                        <NavLink
                          to="/admin/roles-permissions"
                          className={({ isActive: navActive }) =>
                            navActive || location.pathname.startsWith('/admin/roles-permissions')
                              ? 'active'
                              : ''
                          }
                        >
                          <i className="ti ti-user-shield"></i>
                          <span>Roles &amp; Permissions</span>
                        </NavLink>
                      </li>
                    )}
                  </div>
                </div>

                {/* Subscription & Billing - Billing Admin / Super Admin */}
                {isBillingAdmin && (
                  <li
                    className={
                      isLockedOut || (isActivePaid && daysLeft <= 30)
                        ? 'my-2 rounded border border-warning bg-warning-subtle shadow-sm'
                        : ''
                    }
                  >
                    <NavLink
                      to="/admin/subscription"
                      className={({ isActive: navActive }) =>
                        navActive ||
                        location.pathname.startsWith('/admin/subscription') ||
                        location.pathname.startsWith('/admin/billing')
                          ? 'active'
                          : ''
                      }
                    >
                      <i className="ti ti-crown text-warning"></i>
                      <span className={isLockedOut ? 'fw-bold text-dark' : ''}>
                        Subscription &amp; Billing
                      </span>
                      {(isLockedOut || (isActivePaid && daysLeft <= 30)) && showFullLogo && (
                        <span
                          className={`badge ${
                            isLockedOut || daysLeft <= 15 ? 'bg-danger text-white' : 'bg-warning text-dark'
                          } ms-auto`}
                        >
                          {isPending ? 'Pending' : isTrial ? 'Upgrade' : 'Renew'}
                        </span>
                      )}
                    </NavLink>
                  </li>
                )}

                {/* Help & Support */}
                <li>
                  <NavLink
                    to="/admin/help-support"
                    className={({ isActive: navActive }) =>
                      navActive || location.pathname.startsWith('/admin/help-support')
                        ? 'active'
                        : ''
                    }
                  >
                    <i className="ti ti-headset text-primary"></i>
                    <span>Help &amp; Support</span>
                  </NavLink>
                </li>

                {/* Logout */}
                <li>
                  <a href="#logout" onClick={handleLogout} className="text-danger">
                    <i className="ti ti-logout text-danger"></i>
                    <span className="text-danger">Logout</span>
                  </a>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default Sidebar;
