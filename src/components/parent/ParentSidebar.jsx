import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { logoutParent } from '../../store/slices/parentAuthSlice';
import { confirmLogout } from '../../utils/confirmModal';
import logoLight from '../../assets/logo_light.png';
import logoSmall from '../../assets/logo-small.png';
import { resolveImageUrl } from '../../utils/url.util';

const ParentSidebar = ({
  isCollapsed,
  isHovered,
  onMouseEnter,
  onMouseLeave,
  onToggleSidebar,
  onCloseMobileMenu,
}) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { parent, activeChild, activeSchool } = useSelector((state) => state.parentAuth);
  const messageUnreadCount = useSelector((state) => state.messageNotification?.unreadCount || 0);

  const rawSchoolLogo = resolveImageUrl(
    activeSchool?.schoolLogo || activeSchool?.school_logo || parent?.schoolLogo || parent?.school_logo
  );
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const schoolLogoSrc = rawSchoolLogo && failedLogoUrl !== rawSchoolLogo ? rawSchoolLogo : '';
  const schoolName =
    activeChild?.branch_name ||
    activeChild?.branchName ||
    parent?.branchName ||
    parent?.branch_name ||
    activeSchool?.schoolName ||
    activeSchool?.school_name ||
    parent?.schoolName ||
    parent?.school_name ||
    '';

  const handleLogout = async (e) => {
    e.preventDefault();
    if (onCloseMobileMenu) onCloseMobileMenu();
    const confirmed = await confirmLogout('Parent Portal');
    if (!confirmed) return;
    dispatch(logoutParent());
    navigate('/parentaccount/parentlogin');
  };

  const showFullLogo = !isCollapsed || isHovered;

  return (
    <div
      className="sidebar"
      id="sidebar"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {/* Sidebar Top Header Element (App Logo & Desktop Hamburger / Mobile Close Button) */}
      <div className="sidebar-logo d-flex align-items-center justify-content-between ps-3 pe-2">
        <Link to="/parent/dashboard" className="d-flex align-items-center text-decoration-none">
          <img
            src={showFullLogo ? logoLight : logoSmall}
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

        {/* Desktop Collapse Toggle Button */}
        <a
          id="toggle_btn"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            if (onToggleSidebar) onToggleSidebar();
          }}
          className={`d-none d-lg-flex text-white fs-5 align-items-center justify-content-center ${
            isCollapsed ? 'active' : ''
          }`}
          title={isCollapsed ? 'Permanently Expand Sidebar' : 'Collapse Sidebar'}
        >
          <i className="ti ti-menu-deep fs-5 text-white"></i>
        </a>

        {/* Mobile Close Button (shown on smaller screens < 992px) */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            if (onCloseMobileMenu) onCloseMobileMenu();
          }}
          className="d-flex d-lg-none btn btn-sm btn-outline-light rounded-circle align-items-center justify-content-center"
          title="Close Sidebar"
          style={{ width: '32px', height: '32px' }}
        >
          <i className="ti ti-x"></i>
        </button>
      </div>

      {/* Sidebar Scrollable Menu Body */}
      <div className="sidebar-inner slimscroll flex-fill">
        <div id="sidebar-menu" className="sidebar-menu">
          {/* School Profile / Header Widget */}
          {(schoolName || schoolLogoSrc) && (
            <ul className="mb-3">
              <li>
                <a
                  href="#school"
                  onClick={(e) => e.preventDefault()}
                  title={schoolName}
                  className="sidebar-brand-card d-flex align-items-center border bg-white rounded p-2 text-decoration-none"
                >
                  <span
                    className={`${schoolLogoSrc ? 'bg-transparent' : 'bg-primary-subtle text-primary fw-bold'} rounded flex-shrink-0 d-inline-flex align-items-center justify-content-center overflow-hidden`}
                    style={{ width: '32px', height: '32px', minWidth: '32px' }}
                  >
                    {schoolLogoSrc ? (
                      <img
                        src={schoolLogoSrc}
                        alt={schoolName}
                        className="img-fluid rounded"
                        style={{ maxHeight: '32px', maxWidth: '32px', objectFit: 'contain' }}
                        onError={() => setFailedLogoUrl(rawSchoolLogo)}
                      />
                    ) : (
                      <span>{schoolName.charAt(0).toUpperCase()}</span>
                    )}
                  </span>
                  {schoolName && (
                    <span className="sidebar-brand-label text-dark ms-2 fw-semibold text-truncate">{schoolName}</span>
                  )}
                </a>
              </li>
            </ul>
          )}

          {/* Navigation Menu Hierarchy */}
          <ul>
            <li>
              <ul>
                <li>
                  <NavLink
                    to="/parent/dashboard"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-dashboard"></i>
                    <span>Dashboard</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/profile/child"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-school"></i>
                    <span>Profile</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/syllabus"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-book-2"></i>
                    <span>Syllabus</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/studymaterial"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-books"></i>
                    <span>Study Material</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/fees"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-clipboard-list"></i>
                    <span>Fees</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/inventory"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-package"></i>
                    <span>Academic Kits &amp; Dues</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/library"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-books"></i>
                    <span>Library &amp; Borrowed Books</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/attendance"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-file-text"></i>
                    <span>Attendance</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/results"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-certificate"></i>
                    <span>Exam Result</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/timetable"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-calendar-time"></i>
                    <span>Class Routine</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/activities"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-activity"></i>
                    <span>Activities</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/transport"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-bus"></i>
                    <span>Transport</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/hostel"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-building-community"></i>
                    <span>Hostel</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/medical"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-first-aid-kit"></i>
                    <span>Medical</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/documents"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-file-certificate"></i>
                    <span>Documents</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/notices"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-speakerphone"></i>
                    <span>Notice Board</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/holidays"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-calendar-event"></i>
                    <span>Holidays</span>
                  </NavLink>
                </li>
                <li>
                  <NavLink
                    to="/parent/messages"
                    className={({ isActive }) =>
                      isActive ? 'active d-flex align-items-center position-relative' : 'd-flex align-items-center position-relative'
                    }
                    onClick={onCloseMobileMenu}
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
                <li>
                  <a href="#logout" onClick={handleLogout}>
                    <i className="ti ti-logout"></i>
                    <span>Logout</span>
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

export default ParentSidebar;
