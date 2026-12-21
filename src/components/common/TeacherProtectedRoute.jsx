import { useCallback } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { checkTeacherAuth } from '../../store/slices/teacherAuthSlice';
import LoadingScreen from './LoadingScreen';
import SessionReconnectScreen from './SessionReconnectScreen';

const TeacherProtectedRoute = () => {
  const dispatch = useDispatch();
  const { teacher, isAuthenticated, loading, checkingAuth, transientError } = useSelector((state) => state.teacherAuth);
  const token = typeof window !== 'undefined' ? localStorage.getItem('teacher_token') : null;

  const handleRetryAuth = useCallback(() => {
    dispatch(checkTeacherAuth());
  }, [dispatch]);

  if (token && transientError && !loading && !checkingAuth && (!teacher || !isAuthenticated)) {
    return <SessionReconnectScreen message={transientError} onRetry={handleRetryAuth} />;
  }

  // While validating an existing teacher session, always show loading screen and prevent redirection flicker
  if (token && (loading || checkingAuth || !teacher || !isAuthenticated)) {
    return <LoadingScreen message="Validating teacher session..." />;
  }

  if (loading || checkingAuth) {
    return <LoadingScreen message="Validating teacher session..." />;
  }

  if (!isAuthenticated || !teacher) {
    return <Navigate to="/teacheraccount/teacherlogin" replace />;
  }

  return <Outlet />;
};

export default TeacherProtectedRoute;
