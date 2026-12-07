import React from 'react';
import { Alert, Button, Card } from 'react-bootstrap';

const CHUNK_RELOAD_KEY = 'gv_chunk_reload_attempted';

const isChunkLoadError = (error) => {
  const msg = String(error?.message || error || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Outdated Optimize Dep') ||
    msg.includes('Loading chunk') ||
    error?.name === 'ChunkLoadError'
  );
};

class RouteErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('RouteErrorBoundary caught error:', error, info);
    if (isChunkLoadError(error) && typeof window !== 'undefined') {
      const alreadyReloaded = sessionStorage.getItem(CHUNK_RELOAD_KEY);
      if (!alreadyReloaded) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
        window.location.reload();
      }
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleReload = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      window.location.reload();
    }
  };

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const chunkError = isChunkLoadError(this.state.error);

    return (
      <div className="content py-5 d-flex justify-content-center">
        <Card className="shadow-sm" style={{ maxWidth: '520px', width: '100%' }}>
          <Card.Body className="p-4 text-center">
            <div
              className="rounded-circle bg-danger-subtle text-danger d-inline-flex align-items-center justify-content-center mb-3"
              style={{ width: '56px', height: '56px' }}
            >
              <i className="ti ti-alert-triangle fs-2"></i>
            </div>
            <h5 className="fw-bold mb-2">
              {chunkError ? 'Page Needs a Fresh Reload' : 'Something went wrong'}
            </h5>
            <p className="text-muted small mb-3">
              {chunkError
                ? 'A newly updated module could not be loaded from cache. Reload the page to fetch the latest bundle.'
                : 'An unexpected error occurred while rendering this view.'}
            </p>
            {this.state.error?.message && (
              <Alert variant="light" className="border text-start small font-monospace py-2 mb-3">
                {this.state.error.message}
              </Alert>
            )}
            <div className="d-flex justify-content-center gap-2">
              <Button variant="primary" size="sm" onClick={this.handleReload}>
                <i className="ti ti-refresh me-1"></i>Reload Page
              </Button>
              <Button variant="outline-secondary" size="sm" onClick={this.handleRetry}>
                Try Again
              </Button>
            </div>
          </Card.Body>
        </Card>
      </div>
    );
  }
}

export default RouteErrorBoundary;
