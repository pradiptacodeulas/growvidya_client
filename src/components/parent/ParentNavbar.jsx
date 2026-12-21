import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, Button, Dropdown, Spinner } from 'react-bootstrap';
import { logoutParent, switchStudent } from '../../store/slices/parentAuthSlice';
import { confirmLogout } from '../../utils/confirmModal';
import {
  fetchParentAcademicYearsApi,
  fetchParentNoticesApi,
  fetchChildActivitiesApi,
} from '../../api/parentChild.api';
import NavbarNotificationDropdown from '../common/NavbarNotificationDropdown';
import Avatar from '../common/Avatar';
import logoLight from '../../assets/logo_light.png';

const ParentNavbar = ({ onToggleMobileMenu, isMobileMenuOpen }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { parent, activeChild, children, schools, activeSchool } = useSelector((state) => state.parentAuth);

  const [selectedYear, setSelectedYear] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [switching, setSwitching] = useState(false);

  const activeSchoolId = activeChild?.school_id || activeSchool?.schoolId || parent?.schoolId || null;

  useEffect(() => {
    const loadAcademicYears = async () => {
      try {
        setSelectedYear('');
        const res = await fetchParentAcademicYearsApi();
        const years = Array.isArray(res?.data?.data)
          ? res.data.data
          : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res)
          ? res
          : [];

        if (years.length > 0) {
          const activeYear =
            years.find(
              (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
            ) || years[0];
          if (activeYear) {
            setSelectedYear(
              String(activeYear.academic_year || activeYear.name || '')
                .replace(/\s*\(?current\)?\s*$/i, '')
                .trim()
            );
          }
        } else {
          setSelectedYear('');
        }
      } catch (err) {
        console.error('Failed to load academic years for parent navbar:', err);
      }
    };

    loadAcademicYears();
  }, [activeSchoolId, activeChild?.branch_id, activeChild?.id]);

  useEffect(() => {
    const loadNoticesAndActivities = async () => {
      try {
        const [noticeRes, actRes] = await Promise.all([
          fetchParentNoticesApi(activeChild?.id).catch(() => null),
          activeChild?.id
            ? fetchChildActivitiesApi(activeChild.id).catch(() => null)
            : Promise.resolve(null),
        ]);

        const noticeList = Array.isArray(noticeRes?.data?.data)
          ? noticeRes.data.data
          : Array.isArray(noticeRes?.data?.notices)
          ? noticeRes.data.notices
          : Array.isArray(noticeRes?.data)
          ? noticeRes.data
          : [];

        const activityList = Array.isArray(actRes?.data?.data)
          ? actRes.data.data
          : Array.isArray(actRes?.data)
          ? actRes.data
          : [];

        const mappedActivities = activityList.slice(0, 5).map((act) => ({
          id: `act_${act.id}`,
          type: 'activity',
          title: act.title || 'Student Activity',
          message: act.activity_description || act.title || '',
          publish_on: act.date || act.created_at,
          notice_date: act.date || act.created_at,
          url: '/parent/activities',
        }));

        const combined = [...mappedActivities, ...noticeList].sort((a, b) => {
          const dA = new Date(a.publish_on || a.notice_date || a.created_at || 0).getTime() || 0;
          const dB = new Date(b.publish_on || b.notice_date || b.created_at || 0).getTime() || 0;
          return dB - dA;
        });

        setNotifications(combined);
      } catch (err) {
        console.error('Failed to load notices for parent navbar:', err);
      }
    };

    loadNoticesAndActivities();
    window.addEventListener('growvidya:new_notice', loadNoticesAndActivities);
    window.addEventListener('growvidya:new_activity', loadNoticesAndActivities);
    return () => {
      window.removeEventListener('growvidya:new_notice', loadNoticesAndActivities);
      window.removeEventListener('growvidya:new_activity', loadNoticesAndActivities);
    };
  }, [activeChild?.id]);

  const handleLogout = async (e) => {
    e.preventDefault();
    const confirmed = await confirmLogout('Parent Portal');
    if (!confirmed) return;
    dispatch(logoutParent());
    navigate('/parentaccount/parentlogin');
  };

  const handleChildSwitch = async (studentId) => {
    if (activeChild?.id === studentId || switching) return;
    try {
      setSwitching(true);
      await dispatch(switchStudent(studentId)).unwrap();
    } catch (e) {
      console.error('Failed to switch child:', e);
    } finally {
      setSwitching(false);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const parentName =
    parent?.name ||
    `${parent?.firstName || parent?.first_name || ''} ${parent?.lastName || parent?.last_name || ''}`.trim() ||
    parent?.email ||
    '';

  const activeChildName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    '';

  const uniqueChildren = Array.from(
    new Map(
      (children || []).map((c) => [
        `${c.school_id || ''}:${c.admission_number ? String(c.admission_number).trim().toLowerCase() : c.id}`,
        c,
      ])
    ).values()
  );

  const distinctChildSchoolIds = new Set(uniqueChildren.map((c) => c.school_id).filter(Boolean));
  const distinctChildBranchIds = new Set(uniqueChildren.map((c) => c.branch_id).filter(Boolean));
  const hasMultipleSchools = (Array.isArray(schools) && schools.length > 1) || distinctChildSchoolIds.size > 1;
  const hasMultipleCampuses = hasMultipleSchools || distinctChildBranchIds.size > 1;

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
          <i className="ti ti-x fs-4 text-white"></i>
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
            to="/parent/dashboard"
            className="d-flex d-lg-none align-items-center text-decoration-none me-2"
          >
            <img
              src={logoLight}
              alt="Growvidya Logo"
              style={{ height: '30px', width: 'auto', maxWidth: '135px', objectFit: 'contain' }}
            />
          </Link>

          <div className="me-auto"></div>

          <div className="d-flex align-items-center gap-1">
            {selectedYear && (
              <div
                className="me-2 d-none d-sm-flex align-items-center text-white fw-medium"
                style={{ fontSize: '0.9rem' }}
              >
                <span>Academic Year: {selectedYear}</span>
              </div>
            )}

            {uniqueChildren.length > 0 && (
              <Dropdown align="end" className="me-1">
                <Dropdown.Toggle
                  size="sm"
                  variant="light"
                  disabled={switching}
                  className="rounded-pill d-flex align-items-center gap-2 bg-white text-dark border-0"
                >
                  <Avatar src={activeChild?.picture} name={activeChildName} size={22} rounded />
                  <span
                    className="small fw-semibold text-truncate d-none d-sm-inline"
                    style={{ maxWidth: '130px' }}
                  >
                    {activeChildName}
                  </span>
                  {activeChild && (
                    <Badge
                      bg={
                        Number(activeChild.student_status ?? activeChild.status) === 1
                          ? 'success-subtle'
                          : 'danger-subtle'
                      }
                      text={
                        Number(activeChild.student_status ?? activeChild.status) === 1
                          ? 'success-emphasis'
                          : 'danger-emphasis'
                      }
                      className="d-none d-md-inline"
                    >
                      {Number(activeChild.student_status ?? activeChild.status) === 1
                        ? 'Active'
                        : 'Inactive'}
                    </Badge>
                  )}
                  {activeChild?.class_name && (
                    <Badge bg="primary-subtle" text="primary-emphasis" className="d-none d-md-inline">
                      {activeChild.class_name}
                    </Badge>
                  )}
                  {switching && <Spinner animation="border" size="sm" />}
                </Dropdown.Toggle>

                <Dropdown.Menu className="p-2 shadow-sm" style={{ minWidth: '250px' }}>
                  <Dropdown.Header className="text-uppercase small fw-bold pb-1">
                    Select Child Profile
                  </Dropdown.Header>
                  {uniqueChildren.map((child, idx) => {
                    const isSelected = activeChild?.id === child.id;
                    const cName =
                      child.full_name || `${child.first_name || ''} ${child.last_name || ''}`.trim();
                    const isChildActive = Number(child.student_status ?? child.status) === 1;
                    return (
                      <Dropdown.Item
                        key={`nav-child-${child.id || idx}-${idx}`}
                        active={isSelected}
                        onClick={() => handleChildSwitch(child.id)}
                        className="d-flex align-items-center justify-content-between rounded py-2"
                      >
                        <div className="d-flex align-items-center gap-2 overflow-hidden">
                          <Avatar src={child.picture} name={cName} size={28} rounded />
                          <div className="text-truncate">
                            <div className="d-flex align-items-center gap-1">
                              <span className="small text-truncate">{cName}</span>
                              <Badge
                                bg={isChildActive ? 'success' : 'danger'}
                                style={{ fontSize: '0.65rem' }}
                              >
                                {isChildActive ? 'Active' : 'Inactive'}
                              </Badge>
                            </div>
                            <small className={isSelected ? 'text-white-50' : 'text-muted'}>
                              {child.class_name ? `Class ${child.class_name}` : '—'}
                              {hasMultipleCampuses && (child.branch_name || child.school_name)
                                ? ` · ${child.branch_name || child.school_name}`
                                : ''}
                            </small>
                          </div>
                        </div>
                        {isSelected && <i className="ti ti-check ms-2"></i>}
                      </Dropdown.Item>
                    );
                  })}
                </Dropdown.Menu>
              </Dropdown>
            )}

            <NavbarNotificationDropdown
              messagesPath="/parent/messages"
              noticesPath="/parent/notices"
              notices={notifications}
            />

            <Button
              type="button"
              size="sm"
              variant="outline-secondary"
              onClick={toggleFullscreen}
              id="btnFullscreen"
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
                <Avatar src={parent?.picture} name={parentName} size={36} rounded />
              </Dropdown.Toggle>

              <Dropdown.Menu className="shadow-sm" style={{ minWidth: '220px' }}>
                <div className="d-flex align-items-center gap-2 px-3 py-2">
                  <Avatar src={parent?.picture} name={parentName} size={40} rounded />
                  <div className="overflow-hidden">
                    <div className="fw-bold small text-truncate">{parentName || '—'}</div>
                    {parent?.email && (
                      <small className="text-muted text-truncate d-block">{parent.email}</small>
                    )}
                  </div>
                </div>
                <Dropdown.Divider className="my-1" />
                <Dropdown.Item as={Link} to="/parent/profile">
                  <i className="ti ti-user-circle me-2 text-muted"></i>My Profile
                </Dropdown.Item>
                <Dropdown.Item as={Link} to="/parent/profile/child">
                  <i className="ti ti-school me-2 text-muted"></i>Child Profile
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

export default ParentNavbar;
