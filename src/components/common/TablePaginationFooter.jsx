import { useMemo } from 'react';
import { Card, Form, Pagination, Stack } from 'react-bootstrap';
import { getPaginationRange } from '../../utils/pagination.util';

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/**
 * Unified pure React Bootstrap pagination footer matching the Library Management UI.
 */
const TablePaginationFooter = ({
  page = 1,
  limit = 10,
  total = 0,
  totalPages = 1,
  onPageChange,
  onLimitChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  itemLabel = 'records',
  loading = false,
  asCardFooter = true,
  className = '',
}) => {
  const safeTotal = Number(total) || 0;
  const safeLimit = Math.max(1, Number(limit) || 10);
  const safeTotalPages = Math.max(1, Number(totalPages) || Math.ceil(safeTotal / safeLimit) || 1);
  const safePage = Math.min(Math.max(1, Number(page) || 1), safeTotalPages);

  const startRecord = safeTotal === 0 ? 0 : (safePage - 1) * safeLimit + 1;
  const endRecord = Math.min(safePage * safeLimit, safeTotal);

  const pageRange = useMemo(
    () => getPaginationRange(safePage, safeTotalPages),
    [safePage, safeTotalPages]
  );

  const content = (
    <>
      <Stack direction="horizontal" gap={3} className="flex-wrap">
        <span className="text-muted small">
          {safeTotal === 0 ? (
            `Showing 0 of 0 ${itemLabel}`
          ) : (
            <>
              Showing <strong>{startRecord}</strong>–<strong>{endRecord}</strong> of{' '}
              <strong>{safeTotal}</strong> {itemLabel}
            </>
          )}
        </span>

        {onLimitChange && (
          <Stack direction="horizontal" gap={2}>
            <span className="text-muted small">Rows:</span>
            <Form.Select
              size="sm"
              aria-label="Rows per page"
              style={{ width: 'auto' }}
              value={safeLimit}
              disabled={loading}
              onChange={(e) => onLimitChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </Form.Select>
          </Stack>
        )}
      </Stack>

      {safeTotal > 0 && (
        <Pagination size="sm" className="mb-0">
          <Pagination.Prev
            disabled={loading || safePage <= 1}
            onClick={() => onPageChange && onPageChange(Math.max(1, safePage - 1))}
          >
            Prev
          </Pagination.Prev>

          {pageRange.map((p, idx) =>
            p === '...' ? (
              <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
            ) : (
              <Pagination.Item
                key={p}
                active={Number(p) === safePage}
                disabled={loading}
                onClick={() => onPageChange && Number(p) !== safePage && onPageChange(Number(p))}
              >
                {p}
              </Pagination.Item>
            )
          )}

          <Pagination.Next
            disabled={loading || safePage >= safeTotalPages}
            onClick={() => onPageChange && onPageChange(Math.min(safeTotalPages, safePage + 1))}
          >
            Next
          </Pagination.Next>
        </Pagination>
      )}
    </>
  );

  if (!asCardFooter) {
    return (
      <div
        className={`d-flex flex-wrap justify-content-between align-items-center gap-3 ${className}`.trim()}
      >
        {content}
      </div>
    );
  }

  return (
    <Card.Footer
      className={`bg-white d-flex flex-wrap justify-content-between align-items-center gap-3 py-3 ${className}`.trim()}
    >
      {content}
    </Card.Footer>
  );
};

export default TablePaginationFooter;
