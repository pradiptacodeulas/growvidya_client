import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import StudentNavbar from '../components/student/StudentNavbar';
import StudentSidebar from '../components/student/StudentSidebar';
import Footer from '../components/common/Footer';
import PageLoader from '../components/common/PageLoader';
import RouteErrorBoundary from '../components/common/RouteErrorBoundary';
import NotificationPermissionBanner from '../components/common/NotificationPermissionBanner';
import { useMessageNotificationSync } from '../hooks/useMessageNotificationSync';

const StudentLayout = () => {
  useMessageNotificationSync();
  const location = useLocation();

  const [isCollapsed, setIsCollapsed] = useState(() => {
    const savedState = localStorage.getItem('student_sidebar_collapsed');
    return savedState === 'true';
  });
  const [isHovered, setIsHovered] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) setIsMobileMenuOpen(false);
    });
    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  const toggleSidebar = () => {
    setIsCollapsed((prev) => {
      const nextState = !prev;
      localStorage.setItem('student_sidebar_collapsed', String(nextState));
      return nextState;
    });
    setIsHovered(false);
  };

  const toggleMobileMenu = () => {
    setIsMobileMenuOpen((prev) => !prev);
  };

  const closeMobileMenu = () => {
    setIsMobileMenuOpen(false);
  };

  const handleMouseEnter = () => {
    if (isCollapsed) {
      setIsHovered(true);
    }
  };

  const handleMouseLeave = () => {
    if (isCollapsed) {
      setIsHovered(false);
    }
  };

  useEffect(() => {
    if (isCollapsed) {
      document.body.classList.add('mini-sidebar');
    } else {
      document.body.classList.remove('mini-sidebar');
    }
  }, [isCollapsed]);

  useEffect(() => {
    if (isCollapsed && isHovered) {
      document.body.classList.add('expand-menu');
    } else {
      document.body.classList.remove('expand-menu');
    }
  }, [isCollapsed, isHovered]);

  return (
    <div
      className={`main-wrapper ${isCollapsed ? 'mini-sidebar' : ''} ${
        isCollapsed && isHovered ? 'expand-menu' : ''
      } ${isMobileMenuOpen ? 'slide-nav' : ''}`}
    >
      <StudentNavbar
        onToggleMobileMenu={toggleMobileMenu}
        isMobileMenuOpen={isMobileMenuOpen}
      />
      <StudentSidebar
        isCollapsed={isCollapsed}
        isHovered={isHovered}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onToggleSidebar={toggleSidebar}
        isMobileMenuOpen={isMobileMenuOpen}
        onCloseMobileMenu={closeMobileMenu}
      />
      <div className="page-wrapper d-flex flex-column justify-content-between">
        <NotificationPermissionBanner />
        <div className="flex-grow-1">
          <RouteErrorBoundary resetKey={location.pathname}>
            <React.Suspense fallback={<PageLoader />}>
              <Outlet />
            </React.Suspense>
          </RouteErrorBoundary>
        </div>
        <Footer />
      </div>

      {isMobileMenuOpen && (
        <div
          className="sidebar-overlay opened"
          onClick={closeMobileMenu}
        ></div>
      )}
    </div>
  );
};

export default StudentLayout;
