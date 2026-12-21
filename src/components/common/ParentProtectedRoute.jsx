import { useCallback } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { checkParentAuth } from '../../store/slices/parentAuthSlice';
import LoadingScreen from './LoadingScreen';
import SessionReconnectScreen from './SessionReconnectScreen';

const ParentProtectedRoute = () => {
  const dispatch = useDispatch();
  const { parent, isAuthenticated, loading, checkingAuth, transientError } = useSelector((state) => state.parentAuth);
  const token = typeof window !== 'undefined' ? localStorage.getItem('parent_token') : null;

  const handleRetryAuth = useCallback(() => {
    dispatch(checkParentAuth());
  }, [dispatch]);

  if (token && transientError && !loading && !checkingAuth && (!parent || !isAuthenticated)) {
    return <SessionReconnectScreen message={transientError} onRetry={handleRetryAuth} />;
  }

  // While validating an existing parent session, always show loading screen and prevent redirection flicker
  if (token && (loading || checkingAuth || !parent || !isAuthenticated)) {
    return <LoadingScreen message="Validating parent session..." />;
  }

  if (loading || checkingAuth) {
    return <LoadingScreen message="Validating parent session..." />;
  }

  if (!isAuthenticated || !parent) {
    return <Navigate to="/parentaccount/parentlogin" replace />;
  }

  return <Outlet />;
};

export default ParentProtectedRoute;
