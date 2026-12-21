import { useEffect, useRef, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import { Provider, useDispatch, useSelector } from 'react-redux';

import { store } from './store/store';
import { checkAdminAuth, resetAdminAuthState } from './store/slices/authSlice';
import { checkTeacherAuth, resetTeacherAuthState } from './store/slices/teacherAuthSlice';
import { checkParentAuth, resetParentAuthState } from './store/slices/parentAuthSlice';
import { checkStudentAuth, resetStudentAuthState } from './store/slices/studentAuthSlice';
import { clearAllUnread } from './store/slices/messageNotificationSlice';
import { disconnectSocket } from './services/socket.service';
import { setupVisibilityRefresh, subscribeAuthSync } from './utils/sessionManager';
import { SubscriptionProvider } from './context/SubscriptionContext';
import LoadingScreen from './components/common/LoadingScreen';
import GlobalConfirmModal from './components/common/GlobalConfirmModal';
import AppToastContainer from './components/common/AppToastContainer';
import RouteErrorBoundary from './components/common/RouteErrorBoundary';

import { publicRoutes } from './routes/public.routes';
import { adminRoutes } from './routes/admin.routes';
import { teacherRoutes } from './routes/teacher.routes';
import { parentRoutes } from './routes/parent.routes';
import { studentRoutes } from './routes/student.routes';
import { legacyRedirectRoutes } from './routes/legacyRedirects.routes';

const NotFound = lazy(() => import('./pages/NotFound'));

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname]);

  return null;
}

function PortalAuthBootstrap() {
  const dispatch = useDispatch();
  const location = useLocation();
  const adminAuthenticated = useSelector((state) => state.auth.isAuthenticated);
  const teacherAuthenticated = useSelector((state) => state.teacherAuth.isAuthenticated);
  const parentAuthenticated = useSelector((state) => state.parentAuth.isAuthenticated);
  const studentAuthenticated = useSelector((state) => state.studentAuth.isAuthenticated);

  const bootstrappedRef = useRef({
    admin: false,
    teacher: false,
    parent: false,
    student: false,
  });

  useEffect(() => {
    const currentPath = location.pathname || '';
    const searchParams = new URLSearchParams(location.search || '');
    const isOnboardingOrCallback =
      currentPath.startsWith('/auth/callback') ||
      currentPath.startsWith('/register') ||
      currentPath.startsWith('/configure') ||
      currentPath.startsWith('/pricing') ||
      Boolean(searchParams.get('registered') === '1');

    const isAdminRoute =
      currentPath.startsWith('/admin') ||
      currentPath.startsWith('/account/login/adminlogin') ||
      currentPath.startsWith('/account/login/stafflogin') ||
      currentPath.startsWith('/records/') ||
      currentPath.startsWith('/dev/records/');
    const isProtectedAdminPath =
      currentPath.startsWith('/admin') && !currentPath.startsWith('/admin/login');

    const isTeacherRoute =
      currentPath.startsWith('/teacher') || currentPath.startsWith('/teacheraccount');
    const isProtectedTeacherPath =
      currentPath.startsWith('/teacher') &&
      !currentPath.startsWith('/teacheraccount') &&
      !currentPath.startsWith('/teacher/login');

    const isParentRoute =
      currentPath.startsWith('/parent') || currentPath.startsWith('/parentaccount');
    const isProtectedParentPath =
      currentPath.startsWith('/parent') &&
      !currentPath.startsWith('/parentaccount') &&
      !currentPath.startsWith('/parent/login');

    const isStudentRoute =
      currentPath.startsWith('/student') || currentPath.startsWith('/studentaccount');
    const isProtectedStudentPath =
      currentPath.startsWith('/student') &&
      !currentPath.startsWith('/studentaccount') &&
      !currentPath.startsWith('/student/login');

    if (
      isAdminRoute &&
      !isOnboardingOrCallback &&
      !adminAuthenticated &&
      !bootstrappedRef.current.admin &&
      (localStorage.getItem('admin_token') || isProtectedAdminPath)
    ) {
      bootstrappedRef.current.admin = true;
      dispatch(checkAdminAuth());
    } else if (
      isTeacherRoute &&
      !teacherAuthenticated &&
      !bootstrappedRef.current.teacher &&
      (localStorage.getItem('teacher_token') || isProtectedTeacherPath)
    ) {
      bootstrappedRef.current.teacher = true;
      dispatch(checkTeacherAuth());
    } else if (
      isParentRoute &&
      !parentAuthenticated &&
      !bootstrappedRef.current.parent &&
      (localStorage.getItem('parent_token') || isProtectedParentPath)
    ) {
      bootstrappedRef.current.parent = true;
      dispatch(checkParentAuth());
    } else if (
      isStudentRoute &&
      !studentAuthenticated &&
      !bootstrappedRef.current.student &&
      (localStorage.getItem('student_token') || isProtectedStudentPath)
    ) {
      bootstrappedRef.current.student = true;
      dispatch(checkStudentAuth());
    }
  }, [
    dispatch,
    location.pathname,
    location.search,
    adminAuthenticated,
    teacherAuthenticated,
    parentAuthenticated,
    studentAuthenticated,
  ]);

  return null;
}

function AppContent() {
  const dispatch = useDispatch();

  useEffect(() => {
    const handleNumberInputWheel = (event) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement &&
        target.type === 'number' &&
        document.activeElement === target
      ) {
        event.preventDefault();
        target.blur();
      }
    };

    document.addEventListener('wheel', handleNumberInputWheel, {
      capture: true,
      passive: false,
    });

    return () => {
      document.removeEventListener('wheel', handleNumberInputWheel, {
        capture: true,
      });
    };
  }, []);

  // Synchronize forced 401 session expiry (axios + apiFetch) and cross-tab logouts into Redux
  useEffect(() => {
    const resetPortalAuth = (portal) => {
      if (portal === 'teacher') {
        dispatch(resetTeacherAuthState());
      } else if (portal === 'parent') {
        dispatch(resetParentAuthState());
      } else if (portal === 'student') {
        dispatch(resetStudentAuthState());
      } else {
        dispatch(resetAdminAuthState());
      }
      dispatch(clearAllUnread());
      disconnectSocket();
    };

    const handleUnauthorized = (event) => {
      const detail = event?.detail || {};
      const pathname = detail.pathname || window.location.pathname || '';
      const portal =
        detail.portal ||
        (pathname.startsWith('/teacher')
          ? 'teacher'
          : pathname.startsWith('/parent')
            ? 'parent'
            : pathname.startsWith('/student')
              ? 'student'
              : 'admin');
      resetPortalAuth(portal);
    };

    const handleStorageSync = (event) => {
      // Only react when a portal token is removed (logged out in another tab) or storage is cleared
      if (event.newValue !== null) return;
      if (event.key === null) {
        dispatch(resetAdminAuthState());
        dispatch(resetTeacherAuthState());
        dispatch(resetParentAuthState());
        dispatch(resetStudentAuthState());
        dispatch(clearAllUnread());
        disconnectSocket();
        return;
      }
      if (event.key === 'admin_token' || event.key === 'token') resetPortalAuth('admin');
      else if (event.key === 'teacher_token') resetPortalAuth('teacher');
      else if (event.key === 'parent_token') resetPortalAuth('parent');
      else if (event.key === 'student_token') resetPortalAuth('student');
    };

    const unsubscribeBroadcast = subscribeAuthSync({
      onLogout: (portal) => resetPortalAuth(portal),
    });
    const teardownVisibilityRefresh = setupVisibilityRefresh();

    window.addEventListener('auth_unauthorized', handleUnauthorized);
    window.addEventListener('storage', handleStorageSync);
    return () => {
      unsubscribeBroadcast();
      teardownVisibilityRefresh();
      window.removeEventListener('auth_unauthorized', handleUnauthorized);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [dispatch]);

  return (
    <Router>
      <ScrollToTop />
      <PortalAuthBootstrap />
      <SubscriptionProvider>
        <RouteErrorBoundary>
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
            {publicRoutes}
            {adminRoutes}
            {teacherRoutes}
            {parentRoutes}
            {studentRoutes}
            {legacyRedirectRoutes}

            {/* 404 Not Found Page */}
            <Route path="/404" element={<NotFound />} />
            <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </RouteErrorBoundary>

        <GlobalConfirmModal />

        <AppToastContainer />
      </SubscriptionProvider>
    </Router>
  );
}

function App() {
  return (
    <Provider store={store}>
      <AppContent />
    </Provider>
  );
}

export default App;
