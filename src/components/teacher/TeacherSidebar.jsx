import React, { useState, useEffect } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { logoutTeacher } from '../../store/slices/teacherAuthSlice';
import { confirmLogout } from '../../utils/confirmModal';
import logoLight from '../../assets/logo_light.png';
import logoSmall from '../../assets/logo-small.png';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../common/Avatar';

const TeacherSidebar = ({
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
  const { teacher } = useSelector((state) => state.teacherAuth);
  const messageUnreadCount = useSelector((state) => state.messageNotification?.unreadCount || 0);

  const rawSchoolLogo = resolveImageUrl(teacher?.schoolLogo || teacher?.school_logo || teacher?.school?.school_logo);
  const [logoError, setLogoError] = useState(false);
  useEffect(() => {
    setLogoError(false);
  }, [rawSchoolLogo]);
  const schoolLogoSrc = !logoError ? rawSchoolLogo : '';
  const branchName = teacher?.branchName || teacher?.branch_name || teacher?.schoolName || teacher?.school_name || '';

  // Helper to determine the active submenu key from current URL path
  const getActiveMenuFromPath = (path) => {
    if (path.includes('/teacher/students') || path.includes('/teacher/ward')) return 'ward';
    if (path.includes('/teacher/academics') || path.includes('/teacher/routine')) return 'academic';
    if (path.includes('/teacher/attendance')) return 'attendance';
    if (path.includes('/teacher/examinations')) return 'examination';
    if (path.includes('/teacher/payroll')) return 'payroll';
    if (path.includes('/teacher/leaves')) return 'leaves';
    if (path.includes('/teacher/transport')) return 'transport';
    if (path.includes('/teacher/hostel')) return 'hostel';
    if (path.includes('/teacher/announcements')) return 'announcement';
    return null;
  };

  const [openSubmenu, setOpenSubmenu] = useState(() => {
    const active = getActiveMenuFromPath(location.pathname);
    return active ? { [active]: true } : {};
  });

  useEffect(() => {
    const active = getActiveMenuFromPath(location.pathname);
    if (active) {
      setOpenSubmenu({ [active]: true });
    } else {
      setOpenSubmenu({});
    }
  }, [location.pathname]);

  const toggleSubmenu = (menuKey) => {
    setOpenSubmenu((prev) => {
      const isCurrentlyOpen = Boolean(prev[menuKey]);
      return isCurrentlyOpen ? {} : { [menuKey]: true };
    });
  };

  const handleLogout = async (e) => {
    e.preventDefault();
    if (onCloseMobileMenu) onCloseMobileMenu();
    const confirmed = await confirmLogout('Teacher Portal');
    if (!confirmed) return;
    dispatch(logoutTeacher());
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
        <Link to="/teacher/dashboard" className="d-flex align-items-center text-decoration-none">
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
            onToggleSidebar();
          }}
          className={`d-none d-lg-flex text-white fs-5 align-items-center justify-content-center ${isCollapsed ? 'active' : ''}`}
          title={isCollapsed ? 'Permanently Expand Sidebar' : 'Collapse Sidebar'}
        >
          <i className="ti ti-menu-deep fs-5 text-white"></i>
        </a>

        {/* Mobile Close Button */}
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
          {/* 1. Profile / School Header Link */}
          <ul className="mb-3">
            <li>
              <a
                href="#school"
                onClick={(e) => e.preventDefault()}
                className="sidebar-brand-card d-flex align-items-center border bg-white rounded p-2 text-decoration-none mb-2"
              >
                <span
                  className={`${schoolLogoSrc ? 'bg-transparent' : 'bg-primary-subtle text-primary fw-bold'} rounded flex-shrink-0 d-inline-flex align-items-center justify-content-center overflow-hidden`}
                  style={{ width: '32px', height: '32px', minWidth: '32px' }}
                >
                  {schoolLogoSrc ? (
                    <img
                      src={schoolLogoSrc}
                      alt={branchName}
                      className="img-fluid rounded"
                      style={{ maxHeight: '32px', maxWidth: '32px', objectFit: 'contain' }}
                      onError={() => setLogoError(true)}
                    />
                  ) : (
                    <span>{(branchName || 'S').charAt(0).toUpperCase()}</span>
                  )}
                </span>
                <span className="sidebar-brand-label text-dark ms-2 fw-semibold text-truncate">{branchName}</span>
              </a>
            </li>
          </ul>

          {/* 2. Main Navigation List */}
          <ul>
            <li>
              <ul>
                {/* Dashboard */}
                <li>
                  <NavLink
                    to="/teacher/dashboard"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                  >
                    <i className="ti ti-dashboard"></i>
                    <span>Dashboard</span>
                  </NavLink>
                </li>

                {/* Ward */}
                <li className={`submenu ${openSubmenu.ward ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('ward');
                    }}
                    className={openSubmenu.ward ? 'active' : ''}
                  >
                    <i className="ti ti-user-bolt"></i>
                    <span>Ward</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.ward ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/students"
                        end
                        className={({ isActive }) =>
                          isActive ||
                          (location.pathname.includes('/teacher/students') &&
                            !location.pathname.includes('/teacher/students/activities'))
                            ? 'active'
                            : ''
                        }
                      >
                        Students
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/teacher/students/activities"
                        className={({ isActive }) =>
                          isActive || location.pathname.includes('/teacher/students/activities')
                            ? 'active'
                            : ''
                        }
                      >
                        Student Activities
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Academic */}
                <li className={`submenu ${openSubmenu.academic ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('academic');
                    }}
                    className={openSubmenu.academic ? 'active' : ''}
                  >
                    <i className="ti ti-school"></i>
                    <span>Academic</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.academic ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/academics/routine"
                        className={({ isActive }) =>
                          isActive || location.pathname === '/teacher/routine' ? 'active' : ''
                        }
                      >
                        Routine
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/teacher/academics/syllabus"
                        className={({ isActive }) =>
                          isActive || location.pathname.startsWith('/teacher/academics/syllabus') ? 'active' : ''
                        }
                      >
                        Syllabus
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/teacher/academics/assignments"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        Assignment
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/teacher/academics/study-materials"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        Study Material
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Attendance */}
                <li className={`submenu ${openSubmenu.attendance ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('attendance');
                    }}
                    className={openSubmenu.attendance ? 'active' : ''}
                  >
                    <i className="ti ti-clipboard-list"></i>
                    <span>Attendance</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.attendance ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/attendance/student"
                        className={({ isActive }) =>
                          isActive || location.pathname.includes('/teacher/attendance') ? 'active' : ''
                        }
                      >
                        Student Attendance
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Examination */}
                <li className={`submenu ${openSubmenu.examination ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('examination');
                    }}
                    className={openSubmenu.examination ? 'active' : ''}
                  >
                    <i className="ti ti-file-text"></i>
                    <span>Examination</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.examination ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/examinations/schedules"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        Exam Schedule
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/teacher/examinations/attendance"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        Exam Attendance
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/teacher/examinations/results"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        Exam Results
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Payroll */}
                <li className={`submenu ${openSubmenu.payroll ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('payroll');
                    }}
                    className={openSubmenu.payroll ? 'active' : ''}
                  >
                    <i className="ti ti-school"></i>
                    <span>Payroll</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.payroll ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/payroll/salary"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        My Salary
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Leaves Application */}
                <li className={`submenu ${openSubmenu.leaves ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('leaves');
                    }}
                    className={openSubmenu.leaves ? 'active' : ''}
                  >
                    <i className="ti ti-beach"></i>
                    <span>Leaves Application</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.leaves ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/leaves/my-leaves"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        My Leave
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Transport */}
                <li className={`submenu ${openSubmenu.transport ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('transport');
                    }}
                    className={openSubmenu.transport ? 'active' : ''}
                  >
                    <i className="ti ti-calendar-repeat"></i>
                    <span>Transport</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.transport ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/transport/my-transport"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        My Transport
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Hostel */}
                <li className={`submenu ${openSubmenu.hostel ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('hostel');
                    }}
                    className={openSubmenu.hostel ? 'active' : ''}
                  >
                    <i className="ti ti-calendar-repeat"></i>
                    <span>Hostel</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.hostel ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/hostel/my-hostel"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        My Hostel
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Inventory Requisitions & Custody */}
                <li>
                  <NavLink
                    to="/teacher/inventory"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                  >
                    <i className="ti ti-package"></i>
                    <span>Requisitions &amp; Custody</span>
                  </NavLink>
                </li>

                {/* Library OPAC & Borrowed Books */}
                <li>
                  <NavLink
                    to="/teacher/library"
                    className={({ isActive }) => (isActive ? 'active' : '')}
                  >
                    <i className="ti ti-books"></i>
                    <span>Library &amp; Borrowed Books</span>
                  </NavLink>
                </li>

                {/* Message */}
                <li>
                  <NavLink
                    to="/teacher/messages"
                    className={({ isActive }) =>
                      isActive ? 'active d-flex align-items-center position-relative' : 'd-flex align-items-center position-relative'
                    }
                  >
                    <i className="ti ti-message"></i>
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

                {/* Announcement */}
                <li className={`submenu ${openSubmenu.announcement ? 'subdrop' : ''}`}>
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      toggleSubmenu('announcement');
                    }}
                    className={openSubmenu.announcement ? 'active' : ''}
                  >
                    <i className="ti ti-calendar-repeat"></i>
                    <span>Announcement</span>
                    <span className="menu-arrow"></span>
                  </a>
                  <ul className={`sidebar-submenu-list ${openSubmenu.announcement ? 'submenu-open' : ''}`}>
                    <li>
                      <NavLink
                        to="/teacher/announcements/notices"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        Notice
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/teacher/announcements/events"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        Event
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/teacher/announcements/holidays"
                        className={({ isActive }) => (isActive ? 'active' : '')}
                      >
                        Holiday
                      </NavLink>
                    </li>
                  </ul>
                </li>

                {/* Logout */}
                <li>
                  <a
                    href="#logout"
                    onClick={handleLogout}
                    className="text-danger fw-semibold"
                  >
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

export default TeacherSidebar;
