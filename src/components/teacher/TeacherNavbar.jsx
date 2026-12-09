import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Button, Dropdown } from 'react-bootstrap';
import { logoutTeacher } from '../../store/slices/teacherAuthSlice';
import { confirmLogout } from '../../utils/confirmModal';
import { fetchTeacherAcademicYearsApi } from '../../api/teacherAcademic.api';
import { fetchTeacherNoticesApi } from '../../api/teacherAnnouncement.api';
import Avatar from '../common/Avatar';
import NavbarNotificationDropdown from '../common/NavbarNotificationDropdown';
import logoDark from '../../assets/logo_dark.png';

const TeacherNavbar = ({ onToggleMobileMenu, isMobileMenuOpen }) => {
  const dispatch = useDispatch();
  const { teacher } = useSelector((state) => state.teacherAuth);
  const [currentYearText, setCurrentYearText] = useState('');
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    const loadTeacherNotices = async () => {
      try {
        const res = await fetchTeacherNoticesApi();
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.notices)
          ? res.notices
          : Array.isArray(res)
          ? res
          : [];
        setNotifications(list);
      } catch (err) {
        console.error('Failed to load notices for teacher navbar:', err);
      }
    };
    loadTeacherNotices();

    window.addEventListener('growvidya:new_notice', loadTeacherNotices);
    return () => {
      window.removeEventListener('growvidya:new_notice', loadTeacherNotices);
    };
  }, []);

  useEffect(() => {
    const loadCurrentAcademicYear = async () => {
      try {
        const res = await fetchTeacherAcademicYearsApi();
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
        console.error('Failed to load academic year for teacher navbar:', err);
      }
    };

    loadCurrentAcademicYear();
  }, []);

  const handleLogout = async (e) => {
    e.preventDefault();
    const confirmed = await confirmLogout('Teacher Portal');
    if (!confirmed) return;
    dispatch(logoutTeacher());
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const teacherName =
    teacher?.name ||
    `${teacher?.firstName || ''} ${teacher?.lastName || ''}`.trim() ||
    'Teacher';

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
            to="/teacher/dashboard"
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
            {currentYearText && (
              <div
                className="me-2 d-none d-sm-flex align-items-center text-dark fw-medium"
                style={{ fontSize: '0.9rem' }}
              >
                <span>Academic Year: {currentYearText}</span>
              </div>
            )}

            <Badge
              bg="primary-subtle"
              text="primary-emphasis"
              className="border border-primary-subtle me-1 d-none d-md-inline-flex align-items-center py-2 px-2"
            >
              <i className="ti ti-user-star me-1"></i>Teacher Portal
            </Badge>

            <NavbarNotificationDropdown
              messagesPath="/teacher/messages"
              noticesPath="/teacher/announcements/notices"
              notices={notifications}
            />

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
                <Avatar src={teacher?.picture} name={teacherName} size={36} rounded />
              </Dropdown.Toggle>
              <Dropdown.Menu className="shadow-sm" style={{ minWidth: '220px' }}>
                <div className="d-flex align-items-center gap-2 px-3 py-2">
                  <Avatar src={teacher?.picture} name={teacherName} size={40} rounded />
                  <div className="overflow-hidden">
                    <div className="fw-bold small text-truncate">{teacherName}</div>
                    <div className="text-muted small text-truncate">
                      {teacher?.teacherId ? `#${teacher.teacherId}` : 'Teacher'}
                      {teacher?.className ? ` • ${teacher.className}` : ''}
                    </div>
                  </div>
                </div>
                <Dropdown.Divider className="my-1" />
                <Dropdown.Item as={Link} to="/teacher/profile">
                  <i className="ti ti-user-circle me-2 text-primary"></i>My Profile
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

export default TeacherNavbar;
