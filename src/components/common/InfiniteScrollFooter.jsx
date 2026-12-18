import { Button, Spinner } from 'react-bootstrap';

/**
 * Standardized sentinel & status footer for server-level infinite scroll card grids.
 */
const InfiniteScrollFooter = ({
  sentinelRef,
  loading = false,
  loadingMore = false,
  hasMore = false,
  total = 0,
  loadedCount = 0,
  itemLabel = 'records',
  loadMoreError = null,
  onRetry = null,
  onLoadMore = null,
  className = 'my-4',
}) => {
  if (loading || (loadedCount === 0 && !loadingMore && !loadMoreError)) {
    return null;
  }

  const displayTotal = total > 0 ? total : loadedCount;

  return (
    <div className={`text-center ${className}`}>
      {hasMore && !loadMoreError && (
        <div ref={sentinelRef} aria-hidden="true" style={{ height: '1px', width: '100%' }} />
      )}

      {loadingMore ? (
        <div className="d-inline-flex align-items-center justify-content-center gap-2 py-2 text-muted small">
          <Spinner animation="border" size="sm" variant="primary" role="status" />
          <span>Loading more {itemLabel}...</span>
        </div>
      ) : loadMoreError ? (
        <div className="d-inline-flex flex-column flex-sm-row align-items-center justify-content-center gap-2 py-2">
          <span className="text-danger small">{loadMoreError}</span>
          {typeof onRetry === 'function' && (
            <Button type="button" variant="outline-primary" size="sm" onClick={onRetry}>
              <i className="ti ti-refresh me-1"></i>Retry
            </Button>
          )}
        </div>
      ) : hasMore ? (
        <div className="d-inline-flex flex-column align-items-center gap-2 py-1">
          <span className="text-muted small">
            Showing {loadedCount} of {displayTotal} {itemLabel}
          </span>
          {typeof onLoadMore === 'function' && (
            <Button type="button" variant="outline-primary" size="sm" onClick={onLoadMore}>
              Load More
            </Button>
          )}
        </div>
      ) : (
        <div className="text-muted small py-1">
          Showing all {displayTotal} {itemLabel}
        </div>
      )}
    </div>
  );
};

export default InfiniteScrollFooter;
