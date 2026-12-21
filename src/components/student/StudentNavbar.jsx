import { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Dropdown } from 'react-bootstrap';
import { logoutStudent } from '../../store/slices/studentAuthSlice';
import { confirmLogout } from '../../utils/confirmModal';
import { fetchStudentNoticesApi } from '../../api/studentPortal.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../common/Avatar';
import StudentNotificationDropdown from './StudentNotificationDropdown';
import logoLight from '../../assets/logo_light.png';

const StudentNavbar = ({ onToggleMobileMenu, isMobileMenuOpen }) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { student } = useSelector((state) => state.studentAuth);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    const loadStudentNotices = async () => {
      try {
        const res = await fetchStudentNoticesApi({ page: 1, limit: 6 });
        const payload = res?.data?.data ?? res?.data ?? [];
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.items)
          ? payload.items
          : [];
        setNotifications(list);
      } catch (err) {
        console.error('Failed to load notices for student navbar:', err);
      }
    };

    loadStudentNotices();
    window.addEventListener('growvidya:new_notice', loadStudentNotices);
    return () => {
      window.removeEventListener('growvidya:new_notice', loadStudentNotices);
    };
  }, []);

  const handleLogout = async (e) => {
    e.preventDefault();
    const confirmed = await confirmLogout('Student Portal');
    if (!confirmed) return;
    dispatch(logoutStudent());
    navigate('/studentaccount/studentlogin');
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const studentName =
    student?.full_name ||
    `${student?.first_name || ''} ${student?.last_name || ''}`.trim() ||
    student?.name ||
    '';

  const studentPhoto = resolveImageUrl(student?.picture);
  const admissionNo = student?.admission_number || student?.roll_number || '';

  return (
    <div className="header is-fixed">
      <a
        id="mobile_btn"
        className={`mobile_btn ${isMobileMenuOpen ? 'menu-opened' : ''}`}
        href="#sidebar"
        onClick={(e) => {
          e.preventDefault();
          if (onToggleMobileMenu) onToggleMobileMenu();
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
            to="/student/dashboard"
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
            <StudentNotificationDropdown notices={notifications} />

            <Button
              type="button"
              size="sm"
              variant="outline-secondary"
              id="btnFullscreen"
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
                <Avatar src={studentPhoto} name={studentName} size={36} rounded />
              </Dropdown.Toggle>

              <Dropdown.Menu className="shadow-sm" style={{ minWidth: '230px' }}>
                <div className="d-flex align-items-center gap-2 px-3 py-2">
                  <Avatar src={studentPhoto} name={studentName} size={40} rounded />
                  <div className="overflow-hidden">
                    <div className="fw-bold small text-truncate">{studentName || '—'}</div>
                    {admissionNo && (
                      <small className="text-primary text-truncate d-block">
                        Adm: {admissionNo}
                      </small>
                    )}
                  </div>
                </div>
                <Dropdown.Divider className="my-1" />
                <Dropdown.Item as={Link} to="/student/profile">
                  <i className="ti ti-user-circle me-2 text-muted"></i>My Profile
                </Dropdown.Item>
                <Dropdown.Item as={Link} to="/student/change-password">
                  <i className="ti ti-lock me-2 text-muted"></i>Change Password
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

export default StudentNavbar;
