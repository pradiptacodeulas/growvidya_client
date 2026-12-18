import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Button, Col, Dropdown, Row } from 'react-bootstrap';
import { logoutAdmin } from '../../store/slices/authSlice';
import { confirmLogout } from '../../utils/confirmModal';
import { fetchAcademicYearsApi } from '../../api/adminAcademic.api';
import { fetchNoticesApi } from '../../api/adminAnnouncement.api';
import { fetchBranchesApi } from '../../api/branch.api';
import usePermission from '../../hooks/usePermission';
import { useSubscription } from '../../context/SubscriptionContext';
import NavbarNotificationDropdown from './NavbarNotificationDropdown';
import Avatar from './Avatar';
import logoDark from '../../assets/logo_dark.png';

const Navbar = ({ onToggleMobileMenu, isMobileMenuOpen }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useSelector((state) => state.auth);
  const { can, isSuperAdmin } = usePermission();
  const { subscription, isTrial, isExpired, isPending, isActivePaid, isActiveTrial, daysLeft } =
    useSubscription();

  const [currentYearText, setCurrentYearText] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchId] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all'
  );

  useEffect(() => {
    if (isExpired) return;
    const loadNotices = async () => {
      try {
        const res = await fetchNoticesApi();
        const rawList = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.notices)
          ? res.notices
          : Array.isArray(res)
          ? res
          : [];
        const currentUserId = Number(user?.id || user?.userId || 0);
        const filtered = rawList.filter((n) => {
          if (Number(n.status ?? 1) !== 1) return false;
          if (
            n.target_type === 'specific_users' &&
            Array.isArray(n.target_user_ids) &&
            n.target_user_ids.length > 0
          ) {
            if (!currentUserId) return isSuperAdmin;
            return n.target_user_ids.some(
              (u) =>
                Number(u?.id ?? u) === currentUserId &&
                (!u?.role || ['staff', 'admin', 'user'].includes(String(u.role).toLowerCase()))
            );
          }
          return true;
        });
        setNotifications(filtered);
      } catch (err) {
        console.error('Failed to load notices for admin navbar:', err);
      }
    };
    loadNotices();

    window.addEventListener('growvidya:new_notice', loadNotices);
    return () => {
      window.removeEventListener('growvidya:new_notice', loadNotices);
    };
  }, [isExpired, user?.id, user?.userId, user?.schoolId, isSuperAdmin]);

  useEffect(() => {
    if (isExpired) return;
    const loadCurrentAcademicYear = async () => {
      try {
        setCurrentYearText('');
        const res = await fetchAcademicYearsApi();
        const years = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.academicYears)
          ? res.data.academicYears
          : Array.isArray(res)
          ? res
          : [];

        const activeYear =
          years.find(
            (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
          ) || years[0];
        if (activeYear) {
          setCurrentYearText(
            String(activeYear.academic_year || activeYear.name || '')
              .replace(/\s*\(?current\)?\s*$/i, '')
              .trim()
          );
        }
      } catch (err) {
        console.error('Failed to load current academic year for navbar:', err);
      }
    };

    loadCurrentAcademicYear();
  }, [isExpired, user?.schoolId, user?.id]);

  useEffect(() => {
    if (isExpired || !isSuperAdmin) return;
    const loadBranches = async () => {
      try {
        setBranches([]);
        const res = await fetchBranchesApi({ status: 1 });
        const list = Array.isArray(res?.data) ? res.data : [];
        setBranches(list);

        const currentActive = localStorage.getItem('active_branch_id');
        if (currentActive && currentActive !== 'all' && list.length > 0) {
          const isValid = list.some((b) => String(b.id) === String(currentActive));
          if (!isValid) {
            localStorage.setItem('active_branch_id', 'all');
            localStorage.removeItem('active_branch_name');
            setActiveBranchId('all');
            window.dispatchEvent(
              new CustomEvent('branch_changed', { detail: { branchId: null, branchName: null } })
            );
          } else {
            const activeObj = list.find((b) => String(b.id) === String(currentActive));
            setActiveBranchId(String(currentActive));
            if (activeObj?.branch_name) {
              localStorage.setItem('active_branch_name', activeObj.branch_name);
            } else {
              localStorage.removeItem('active_branch_name');
            }
            window.dispatchEvent(
              new CustomEvent('branch_changed', {
                detail: {
                  branchId: Number(currentActive),
                  branchName: activeObj?.branch_name || null,
                },
              })
            );
          }
        } else {
          localStorage.removeItem('active_branch_name');
          setActiveBranchId('all');
          window.dispatchEvent(
            new CustomEvent('branch_changed', { detail: { branchId: null, branchName: null } })
          );
        }
      } catch (err) {
        console.error('Failed to load branches for navbar:', err);
      }
    };
    loadBranches();

    window.addEventListener('branch_list_updated', loadBranches);
    return () => {
      window.removeEventListener('branch_list_updated', loadBranches);
    };
  }, [isExpired, isSuperAdmin, user?.schoolId, user?.id]);

  const handleSelectBranch = (branchId) => {
    if (!branchId || branchId === 'all') {
      localStorage.setItem('active_branch_id', 'all');
      localStorage.removeItem('active_branch_name');
      setActiveBranchId('all');
      window.dispatchEvent(
        new CustomEvent('branch_changed', { detail: { branchId: null, branchName: null } })
      );
    } else {
      localStorage.setItem('active_branch_id', String(branchId));
      const activeObj = branches.find((b) => String(b.id) === String(branchId));
      if (activeObj?.branch_name) {
        localStorage.setItem('active_branch_name', activeObj.branch_name);
      }
      setActiveBranchId(String(branchId));
      window.dispatchEvent(
        new CustomEvent('branch_changed', {
          detail: { branchId: Number(branchId), branchName: activeObj?.branch_name || null },
        })
      );
    }
    window.location.reload();
  };

  const activeBranchName =
    !activeBranchId || activeBranchId === 'all'
      ? 'All Branches'
      : branches.find((b) => String(b.id) === String(activeBranchId))?.branch_name || 'Campus';

  const handleLogout = async (e) => {
    e.preventDefault();
    const portalLabel = isSuperAdmin ? 'Admin Portal' : 'Staff Portal';
    const confirmed = await confirmLogout(portalLabel);
    if (!confirmed) return;
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(
        'post_logout_login_path',
        isSuperAdmin ? '/account/login/adminlogin' : '/account/login/stafflogin'
      );
    }
    dispatch(logoutAdmin());
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleNavigateToSubscription = (e) => {
    if (e) e.stopPropagation();
    if (!isSuperAdmin) return;
    if (location.pathname !== '/admin/subscription' || location.search) {
      navigate('/admin/subscription');
    } else {
      const plansSection = document.getElementById('plans-selection-section');
      if (plansSection) {
        plansSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const adminDisplayName = user?.firstName
    ? `${user.firstName} ${user.lastName || ''}`.trim()
    : 'Admin';

  const showNonSuperAdminCampus =
    !isExpired && !isSuperAdmin && Boolean(user?.branchName || user?.branch_name);
  const showSuperAdminBranchSwitcher =
    !isExpired &&
    isSuperAdmin &&
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple' &&
    branches.length > 0;

  return (
    <div className="header is-fixed">
      <a
        id="mobile_btn"
        className={`mobile_btn ${isMobileMenuOpen ? 'menu-opened' : ''}`}
        href="#sidebar"
        onClick={(e) => {
          e.preventDefault();
          onToggleMobileMenu();
        }}
        title={isMobileMenuOpen ? 'Close Menu' : 'Open Menu'}
      >
        {isMobileMenuOpen ? (
          <i className="ti ti-x fs-4 text-primary"></i>
        ) : (
          <span className="bar-icon">
            <span></span>
            <span></span>
            <span></span>
          </span>
        )}
      </a>

      <div className="header-user">
        <div className="nav user-menu">
          <Link
            to={isSuperAdmin ? '/admin/super-admin/dashboard' : '/admin/dashboard'}
            className="d-flex d-lg-none align-items-center text-decoration-none me-2"
          >
            <img
              src={logoDark}
              alt="Growvidya Logo"
              style={{ height: '30px', width: 'auto', maxWidth: '135px', objectFit: 'contain' }}
            />
          </Link>

          <div className="me-auto"></div>

          <div className="d-flex align-items-center gap-1">
            {isPending && (
              <div
                className="me-2 d-none d-md-flex align-items-center gap-1 bg-warning-subtle border border-warning rounded px-3 py-1 text-dark fw-semibold small"
                title={
                  subscription?.end_date
                    ? `Valid until ${subscription.end_date} (${daysLeft} days validity once approved)`
                    : 'Plan approval is pending Super Admin review'
                }
              >
                <i className="ti ti-clock-hour-4 text-warning-emphasis"></i>
                {subscription?.plan_name && (
                  <span className="d-none d-sm-inline">{subscription.plan_name}:</span>
                )}
                <strong className="text-warning-emphasis">Pending Approval</strong>
                {daysLeft > 0 && <span className="text-muted">({daysLeft}d)</span>}
                {isSuperAdmin && (
                  <Button
                    as={Link}
                    to="/admin/subscription"
                    size="sm"
                    variant="outline-warning"
                    className="text-dark fw-bold py-0 px-2 ms-1 rounded-pill"
                  >
                    View
                  </Button>
                )}
              </div>
            )}

            {isActiveTrial &&
              (isSuperAdmin ? (
                <Link
                  to="/admin/subscription"
                  onClick={handleNavigateToSubscription}
                  className="me-2 d-none d-md-flex align-items-center gap-1 bg-warning-subtle border border-warning rounded px-3 py-1 text-dark fw-semibold small text-decoration-none"
                >
                  <i className="ti ti-bolt text-warning-emphasis"></i>
                  {subscription?.plan_name && (
                    <span className="d-none d-sm-inline">{subscription.plan_name}:</span>
                  )}
                  <strong className="text-danger">
                    {daysLeft <= 0 ? 'Expires today' : `${daysLeft} days remaining`}
                  </strong>
                </Link>
              ) : (
                <div className="me-2 d-none d-md-flex align-items-center gap-1 bg-warning-subtle border border-warning rounded px-3 py-1 text-dark fw-semibold small">
                  <i className="ti ti-bolt text-warning-emphasis"></i>
                  {subscription?.plan_name && (
                    <span className="d-none d-sm-inline">{subscription.plan_name}:</span>
                  )}
                  <strong className="text-danger">
                    {daysLeft <= 0 ? 'Expires today' : `${daysLeft} days remaining`}
                  </strong>
                </div>
              ))}

            {isExpired && !isPending && (
              <div
                onClick={isSuperAdmin ? handleNavigateToSubscription : undefined}
                role={isSuperAdmin ? 'button' : undefined}
                tabIndex={isSuperAdmin ? 0 : undefined}
                style={isSuperAdmin ? { cursor: 'pointer' } : undefined}
                className="me-2 d-none d-md-flex align-items-center gap-2 bg-danger-subtle border border-danger rounded px-3 py-1 text-danger fw-semibold small"
              >
                <span className="d-inline-flex align-items-center gap-1">
                  <i className="ti ti-alert-triangle"></i>
                  <span>
                    {subscription?.plan_name
                      ? `${subscription.plan_name} Expired`
                      : isTrial
                      ? 'Trial Expired'
                      : 'Subscription Expired'}
                  </span>
                </span>
                {isSuperAdmin && (
                  <Button
                    as={Link}
                    to="/admin/subscription"
                    size="sm"
                    variant="danger"
                    className="py-0 px-2 rounded-pill"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <i className="ti ti-refresh me-1"></i>Renew Plan
                  </Button>
                )}
              </div>
            )}

            {isActivePaid && (
              <div
                onClick={isSuperAdmin && daysLeft <= 30 ? handleNavigateToSubscription : undefined}
                role={isSuperAdmin && daysLeft <= 30 ? 'button' : undefined}
                tabIndex={isSuperAdmin && daysLeft <= 30 ? 0 : undefined}
                style={isSuperAdmin && daysLeft <= 30 ? { cursor: 'pointer' } : undefined}
                className={`me-2 d-none d-md-flex align-items-center gap-1 rounded px-3 py-1 fw-semibold small border ${
                  daysLeft <= 15
                    ? 'bg-danger-subtle border-danger text-danger'
                    : daysLeft <= 30
                    ? 'bg-warning-subtle border-warning text-dark'
                    : 'bg-success-subtle border-success-subtle text-success-emphasis'
                }`}
                title={
                  subscription?.end_date
                    ? `Valid until ${subscription.end_date} (${daysLeft} days remaining)`
                    : `${daysLeft} days remaining`
                }
              >
                <i
                  className={`ti ${
                    daysLeft <= 15
                      ? 'ti-clock-hour-4 text-danger'
                      : daysLeft <= 30
                      ? 'ti-clock-hour-4 text-warning-emphasis'
                      : 'ti-crown text-warning'
                  }`}
                ></i>
                {subscription?.plan_name && (
                  <span className="d-none d-sm-inline">{subscription.plan_name}:</span>
                )}
                <strong
                  className={
                    daysLeft <= 15
                      ? 'text-danger'
                      : daysLeft <= 30
                      ? 'text-dark'
                      : 'text-success'
                  }
                >
                  {daysLeft <= 0 ? 'Expires today' : `${daysLeft} days remaining`}
                </strong>
                {isSuperAdmin && daysLeft <= 30 && (
                  <Button
                    as={Link}
                    to="/admin/subscription"
                    size="sm"
                    variant="warning"
                    className="text-dark fw-bold py-0 px-2 ms-1 rounded-pill"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <i className="ti ti-refresh me-1"></i>Renew
                  </Button>
                )}
              </div>
            )}

            {showNonSuperAdminCampus && (
              <div
                className="d-none d-sm-flex align-items-center px-2"
                title={user?.branchName || user?.branch_name || 'My Campus'}
              >
                <strong className="text-dark text-truncate branch-switcher-label">
                  {user?.branchName || user?.branch_name || 'My Campus'}
                </strong>
              </div>
            )}

            {showSuperAdminBranchSwitcher && (
              <Dropdown align="end">
                <Dropdown.Toggle
                  size="sm"
                  variant="link"
                  className="branch-switcher-toggle d-flex align-items-center gap-1 border-0 text-dark text-decoration-none shadow-none px-2 py-1"
                  title={activeBranchName}
                >
                  <strong className="text-dark text-truncate branch-switcher-label">
                    {activeBranchName}
                  </strong>
                </Dropdown.Toggle>
                <Dropdown.Menu className="branch-dropdown-menu border-0 shadow-sm py-1">
                  <div className="branch-dropdown-list">
                    <Dropdown.Item
                      active={!activeBranchId || activeBranchId === 'all'}
                      onClick={() => handleSelectBranch(null)}
                      className="branch-dropdown-item d-flex align-items-center gap-2 py-2 px-3"
                    >
                      <i className="ti ti-world text-muted flex-shrink-0"></i>
                      <span>All Branches</span>
                    </Dropdown.Item>
                    {branches.map((b) => {
                      const isSelected = String(activeBranchId) === String(b.id);
                      return (
                        <Dropdown.Item
                          key={b.id}
                          active={isSelected}
                          onClick={() => handleSelectBranch(b.id)}
                          className="branch-dropdown-item d-flex align-items-center gap-2 py-2 px-3"
                        >
                          <i className="ti ti-map-pin text-muted flex-shrink-0"></i>
                          <span>
                            {b.branch_name}
                            {b.is_main_branch === 1 ? ' (Main)' : ''}
                          </span>
                        </Dropdown.Item>
                      );
                    })}
                  </div>
                  <Dropdown.Divider className="my-1" />
                  <Dropdown.Item
                    as={Link}
                    to="/admin/settings/branches"
                    className="d-flex align-items-center gap-2 py-2 px-3 text-dark"
                  >
                    <i className="ti ti-settings text-muted"></i>
                    <span>Manage Campuses</span>
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown>
            )}

            {(showNonSuperAdminCampus || showSuperAdminBranchSwitcher) && currentYearText && (
              <span
                className="vr d-none d-sm-inline-block mx-1 text-secondary opacity-25 align-self-center"
                style={{ height: '18px' }}
                aria-hidden="true"
              />
            )}

            {!isExpired && currentYearText && (
              <div
                className="me-2 d-none d-sm-flex align-items-center text-dark fw-medium px-1"
                style={{ fontSize: '0.9rem' }}
              >
                <span>Academic Year: {currentYearText}</span>
              </div>
            )}

            {!isExpired &&
              (isSuperAdmin || can('ward/students', 'add') || can('staff/teachers', 'add')) && (
                <Dropdown align="end" className="d-none d-md-block me-1">
                  <Dropdown.Toggle
                    as={Button}
                    size="sm"
                    variant="outline-secondary"
                    title="Add New"
                    className="no-caret d-inline-flex align-items-center justify-content-center p-0"
                    style={{ width: '34px', height: '34px' }}
                  >
                    <i className="ti ti-square-rounded-plus"></i>
                  </Dropdown.Toggle>
                  <Dropdown.Menu className="shadow-sm p-3" style={{ minWidth: '240px' }}>
                    <h6 className="mb-2 pb-2 border-bottom fw-bold">Add New</h6>
                    <Row className="g-2">
                      {(isSuperAdmin || can('ward/students', 'add')) && (
                        <Col xs={6}>
                          <Dropdown.Item
                            as={Link}
                            to="/admin/students/add"
                            className="bg-primary-subtle rounded p-2 text-center"
                          >
                            <div
                              className="d-inline-flex align-items-center justify-content-center bg-primary rounded-circle text-white mb-1"
                              style={{ width: '36px', height: '36px' }}
                            >
                              <i className="ti ti-school"></i>
                            </div>
                            <div className="small fw-semibold text-dark">Student</div>
                          </Dropdown.Item>
                        </Col>
                      )}
                      {(isSuperAdmin || can('staff/teachers', 'add')) && (
                        <Col xs={6}>
                          <Dropdown.Item
                            as={Link}
                            to="/admin/teachers/add"
                            className="bg-success-subtle rounded p-2 text-center"
                          >
                            <div
                              className="d-inline-flex align-items-center justify-content-center bg-success rounded-circle text-white mb-1"
                              style={{ width: '36px', height: '36px' }}
                            >
                              <i className="ti ti-users"></i>
                            </div>
                            <div className="small fw-semibold text-dark">Teacher</div>
                          </Dropdown.Item>
                        </Col>
                      )}
                    </Row>
                  </Dropdown.Menu>
                </Dropdown>
              )}

            {!isExpired && (
              <NavbarNotificationDropdown
                messagesPath="/admin/message"
                noticesPath="/admin/announcement/notice"
                notices={notifications}
              />
            )}

            <Button
              as={Link}
              to="/admin/help-support"
              size="sm"
              variant="outline-secondary"
              title="Help & Support Tickets"
              className="d-inline-flex align-items-center justify-content-center me-1"
              style={{ width: '34px', height: '34px' }}
            >
              <i className="ti ti-headset text-primary"></i>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline-secondary"
              onClick={toggleFullscreen}
              title="Toggle Fullscreen"
              className="d-none d-lg-inline-flex align-items-center justify-content-center me-1"
              style={{ width: '34px', height: '34px' }}
            >
              <i className="ti ti-maximize"></i>
            </Button>

            <Dropdown align="end" className="ms-1">
              <Dropdown.Toggle
                variant="link"
                aria-label="Open profile menu"
                className="no-caret p-0 border-0 bg-transparent shadow-none d-flex align-items-center text-decoration-none"
              >
                <Avatar
                  src={user?.picture || user?.profile_image || user?.avatar}
                  name={adminDisplayName}
                  size={36}
                  rounded
                />
              </Dropdown.Toggle>
              <Dropdown.Menu className="shadow-sm" style={{ minWidth: '220px' }}>
                <div className="d-flex align-items-center gap-2 px-3 py-2">
                  <Avatar
                    src={user?.picture || user?.profile_image || user?.avatar}
                    name={adminDisplayName}
                    size={40}
                    rounded
                  />
                  <div className="overflow-hidden">
                    <div className="fw-bold small text-truncate">{adminDisplayName}</div>
                    <div className="text-primary small text-truncate">
                      {user?.roleName || 'Administrator'}
                    </div>
                  </div>
                </div>
                <Dropdown.Divider className="my-1" />
                <Dropdown.Item as={Link} to="/admin/profile">
                  <i className="ti ti-user-circle me-2"></i>My Profile
                </Dropdown.Item>
                <Dropdown.Item as={Link} to="/admin/help-support">
                  <i className="ti ti-headset me-2 text-primary"></i>Help &amp; Support
                </Dropdown.Item>
                <Dropdown.Divider className="my-1" />
                <Dropdown.Item onClick={handleLogout} className="text-danger">
                  <i className="ti ti-logout me-2"></i>Logout
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Navbar;
