import { Col, Form, Pagination, Row } from 'react-bootstrap';

const buildPageRange = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis-start');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('ellipsis-end');
  pages.push(totalPages);
  return pages;
};

const StudentPagination = ({
  pagination,
  onPageChange,
  onLimitChange,
  limitOptions = [10, 25, 50],
  disabled = false,
}) => {
  const total = Number(pagination?.total ?? 0);
  const page = Number(pagination?.page ?? 1);
  const limit = Number(pagination?.limit ?? 10);
  const totalPages = Math.max(1, Number(pagination?.totalPages ?? Math.ceil(total / limit)));

  if (total === 0) return null;

  const startItem = (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);
  const pageNumbers = buildPageRange(page, totalPages);

  return (
    <Row className="g-2 align-items-center justify-content-between">
      <Col md={6} className="d-flex align-items-center flex-wrap gap-3">
        <span className="text-muted fs-13">
          Showing <strong className="text-dark">{startItem}</strong> to{' '}
          <strong className="text-dark">{endItem}</strong> of{' '}
          <strong className="text-dark">{total}</strong> entries
        </span>
        {onLimitChange && (
          <div className="d-flex align-items-center gap-2 fs-13 text-muted">
            <span>Rows:</span>
            <Form.Select
              size="sm"
              className="w-auto"
              aria-label="Rows per page"
              value={limit}
              disabled={disabled}
              onChange={(e) => onLimitChange(Number(e.target.value))}
            >
              {limitOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </Form.Select>
          </div>
        )}
      </Col>

      <Col md={6} className="d-flex justify-content-md-end">
        <Pagination size="sm" className="mb-0">
          <Pagination.Prev
            disabled={disabled || page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
          />
          {pageNumbers.map((entry) =>
            typeof entry === 'string' ? (
              <Pagination.Ellipsis key={entry} disabled />
            ) : (
              <Pagination.Item
                key={entry}
                active={entry === page}
                disabled={disabled}
                onClick={() => entry !== page && onPageChange(entry)}
              >
                {entry}
              </Pagination.Item>
            )
          )}
          <Pagination.Next
            disabled={disabled || page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          />
        </Pagination>
      </Col>
    </Row>
  );
};

export default StudentPagination;
