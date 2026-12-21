import { useEffect, useRef } from 'react';

/**
 * Shown on protected routes when a valid token exists in localStorage but session
 * verification failed due to a transient network/server-restart error (not 401/403).
 * Automatically retries up to 3 times before leaving manual retry available.
 */
const SessionReconnectScreen = ({ message, onRetry }) => {
  const attemptsRef = useRef(0);

  useEffect(() => {
    if (attemptsRef.current >= 3) return undefined;
    const delayMs = 3000 * (attemptsRef.current + 1);
    const timer = setTimeout(() => {
      attemptsRef.current += 1;
      if (typeof onRetry === 'function') {
        onRetry();
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [onRetry]);

  return (
    <div className="container mt-5 py-5 text-center">
      <div className="card shadow-sm border-0 p-5 mx-auto" style={{ maxWidth: '520px' }}>
        <div className="mb-3">
          <div className="spinner-border text-primary" role="status" aria-hidden="true" />
        </div>
        <h4 className="fw-bold text-dark mb-2">Reconnecting to Server</h4>
        <p className="text-muted mb-4">
          {message || 'Unable to reach the server right now. Your session has been preserved and will resume automatically.'}
        </p>
        <div>
          <button
            type="button"
            className="btn btn-primary px-4"
            onClick={() => {
              if (typeof onRetry === 'function') onRetry();
            }}
          >
            Retry Now
          </button>
        </div>
      </div>
    </div>
  );
};

export default SessionReconnectScreen;
