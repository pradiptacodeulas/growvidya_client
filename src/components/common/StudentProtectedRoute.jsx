import { useCallback } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { checkStudentAuth } from '../../store/slices/studentAuthSlice';
import LoadingScreen from './LoadingScreen';
import SessionReconnectScreen from './SessionReconnectScreen';

const StudentProtectedRoute = () => {
  const dispatch = useDispatch();
  const { student, isAuthenticated, loading, checkingAuth, transientError } = useSelector((state) => state.studentAuth);
  const token = typeof window !== 'undefined' ? localStorage.getItem('student_token') : null;

  const handleRetryAuth = useCallback(() => {
    dispatch(checkStudentAuth());
  }, [dispatch]);

  if (token && transientError && !loading && !checkingAuth && (!student || !isAuthenticated)) {
    return <SessionReconnectScreen message={transientError} onRetry={handleRetryAuth} />;
  }

  if (token && (loading || checkingAuth || !student || !isAuthenticated)) {
    return <LoadingScreen message="Validating student session..." />;
  }

  if (loading || checkingAuth) {
    return <LoadingScreen message="Validating student session..." />;
  }

  if (!isAuthenticated || !student) {
    return <Navigate to="/studentaccount/studentlogin" replace />;
  }

  return <Outlet />;
};

export default StudentProtectedRoute;
