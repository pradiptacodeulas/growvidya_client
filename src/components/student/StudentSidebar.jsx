import { useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Badge } from 'react-bootstrap';
import { logoutStudent } from '../../store/slices/studentAuthSlice';
import { confirmLogout } from '../../utils/confirmModal';
import logoDark from '../../assets/logo_dark.png';
import logoSmall from '../../assets/logo-small.png';
import maleUserDefault from '../../assets/male-user.png';
import { resolveImageUrl } from '../../utils/url.util';

const ACADEMIC_ROUTE_PREFIXES = [
  '/student/timetable',
  '/student/routine',
  '/student/attendance',
  '/student/results',
  '/student/exam-results',
  '/student/result',
  '/student/syllabus',
  '/student/my-syllabus',
  '/student/study-materials',
  '/student/studymaterial',
  '/student/assignments',
  '/student/assignment',
];

const StudentSidebar = ({
  isCollapsed,
  isHovered,
  onMouseEnter,
  onMouseLeave,
  onToggleSidebar,
  onCloseMobileMenu,
}) => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { student } = useSelector((state) => state.studentAuth);
  const messageUnreadCount = useSelector((state) => state.messageNotification?.unreadCount || 0);

  const isAcademicActive = ACADEMIC_ROUTE_PREFIXES.some((prefix) =>
    location.pathname.startsWith(prefix)
  );

  const [academicOpen, setAcademicOpen] = useState(true);
  const isAcademicExpanded = academicOpen || isAcademicActive;

  const toggleAcademicMenu = () => {
    setAcademicOpen((prev) => !prev);
  };

  const handleLogout = async (e) => {
    e.preventDefault();
    if (onCloseMobileMenu) onCloseMobileMenu();
    const confirmed = await confirmLogout('Student Portal');
    if (!confirmed) return;
    dispatch(logoutStudent());
    navigate('/studentaccount/studentlogin', { replace: true });
  };

  const showFullLogo = !isCollapsed || isHovered;

  const studentPhoto = resolveImageUrl(student?.picture) || maleUserDefault;
  const studentName =
    student?.full_name ||
    student?.fullName ||
    (student?.first_name || student?.firstName
      ? `${student.first_name || student.firstName} ${student.last_name || student.lastName || ''}`.trim()
      : student?.name || 'Student');
  const admissionNo =
    student?.admission_number ||
    student?.admissionNumber ||
    student?.roll_number ||
    student?.rollNumber ||
    'N/A';

  return (
    <div
      className="sidebar"
      id="sidebar"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {/* Sidebar Top Header Element */}
      <div className="sidebar-logo d-flex align-items-center justify-content-between ps-3 pe-2">
        <Link to="/student/dashboard" className="d-flex align-items-center text-decoration-none">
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

        {/* Desktop Collapse Toggle Button */}
        <a
          id="toggle_btn"
          href="#toggle-sidebar"
          onClick={(e) => {
            e.preventDefault();
            if (onToggleSidebar) onToggleSidebar();
          }}
          className={`d-none d-lg-flex text-dark fs-5 align-items-center justify-content-center ${
            isCollapsed ? 'active' : ''
          }`}
          title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          <i className="ti ti-menu-deep fs-5 text-dark"></i>
        </a>

        {/* Mobile Close Button */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            if (onCloseMobileMenu) onCloseMobileMenu();
          }}
          className="d-flex d-lg-none btn btn-sm btn-outline-secondary rounded-circle align-items-center justify-content-center"
          style={{ width: '32px', height: '32px' }}
          title="Close Sidebar"
        >
          <i className="ti ti-x"></i>
        </button>
      </div>

      {/* Sidebar Scrollable Menu Body */}
      <div className="sidebar-inner slimscroll flex-fill">
        <div id="sidebar-menu" className="sidebar-menu">
          {/* Student Profile Widget */}
          <ul>
            <li className="text-center">
              <Link
                to="/student/profile"
                onClick={onCloseMobileMenu}
                className="d-flex align-items-center border bg-white rounded p-2 mb-4 text-decoration-none student-sidebar-profile"
                title={`${studentName} (Adm: ${admissionNo})`}
              >
                <img
                  src={studentPhoto}
                  className="rounded-circle flex-shrink-0 object-fit-cover border"
                  style={{ width: '36px', height: '36px' }}
                  alt={studentName}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = maleUserDefault;
                  }}
                />
                <div className="ms-2 overflow-hidden text-start flex-grow-1 student-profile-info">
                  <span className="text-dark fw-bold d-block text-truncate small">{studentName}</span>
                  <small className="text-muted d-block">Adm: {admissionNo}</small>
                </div>
              </Link>
            </li>
          </ul>

          <ul>
            <li>
              <ul>
                <li>
                  <NavLink
                    to="/student/dashboard"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-dashboard"></i>
                    <span>Dashboard</span>
                  </NavLink>
                </li>

                <li>
                  <NavLink
                    to="/student/profile"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-user-circle"></i>
                    <span>My Profile</span>
                  </NavLink>
                </li>

                <li className={`submenu ${isAcademicExpanded ? 'active' : ''}`}>
                  <a
                    href="#academic-menu"
                    className={isAcademicExpanded ? 'subdrop active' : ''}
                    onClick={(e) => {
                      e.preventDefault();
                      toggleAcademicMenu();
                    }}
                  >
                    <i className="ti ti-school"></i>
                    <span>Academic</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${isAcademicExpanded ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/student/timetable"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                        onClick={onCloseMobileMenu}
                      >
                        Class Routine
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/student/attendance"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                        onClick={onCloseMobileMenu}
                      >
                        My Attendance
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/student/results"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                        onClick={onCloseMobileMenu}
                      >
                        Exam Results
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/student/syllabus"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                        onClick={onCloseMobileMenu}
                      >
                        My Syllabus
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/student/study-materials"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                        onClick={onCloseMobileMenu}
                      >
                        Study Material
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/student/assignments"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                        onClick={onCloseMobileMenu}
                      >
                        Assignments
                      </NavLink>
                    </li>
                  </ul>
                </li>

                <li>
                  <NavLink
                    to="/student/library"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-books"></i>
                    <span>Library</span>
                  </NavLink>
                </li>

                <li>
                  <NavLink
                    to="/student/transport"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-bus"></i>
                    <span>Transport</span>
                  </NavLink>
                </li>

                <li>
                  <NavLink
                    to="/student/hostel"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-building-community"></i>
                    <span>Hostel</span>
                  </NavLink>
                </li>

                <li>
                  <NavLink
                    to="/student/notices"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-speakerphone"></i>
                    <span>Notice Board</span>
                  </NavLink>
                </li>

                <li>
                  <NavLink
                    to="/student/holidays"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-calendar-event"></i>
                    <span>Holidays</span>
                  </NavLink>
                </li>

                <li>
                  <NavLink
                    to="/student/messages"
                    className={({ isActive }) =>
                      isActive ? 'active position-relative' : 'position-relative'
                    }
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-message-dots"></i>
                    <span>Messages</span>
                    {messageUnreadCount > 0 && (
                      <Badge
                        bg="danger"
                        pill
                        className="position-absolute top-50 end-0 translate-middle-y me-2"
                      >
                        {messageUnreadCount > 99 ? '99+' : messageUnreadCount}
                      </Badge>
                    )}
                  </NavLink>
                </li>

                <li>
                  <NavLink
                    to="/student/change-password"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={onCloseMobileMenu}
                  >
                    <i className="ti ti-lock"></i>
                    <span>Change Password</span>
                  </NavLink>
                </li>

                <li>
                  <a href="#logout" onClick={handleLogout} className="text-danger">
                    <i className="ti ti-logout text-danger"></i>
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

export default StudentSidebar;
