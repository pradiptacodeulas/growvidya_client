import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentAssignmentsApi } from '../../api/studentPortal.api';
import { encodeParam } from '../../utils/idHelper';
import NoData from '../../components/common/NoData';
import StudentPagination from '../../components/student/StudentPagination';

const formatTime12h = (timeStr) => {
  if (!timeStr) return '';
  const parts = String(timeStr).trim().split(':');
  if (parts.length < 2) return timeStr;
  const h = parseInt(parts[0], 10);
  const m = parts[1];
  if (Number.isNaN(h)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${m} ${suffix}`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return String(dateStr);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const StudentAssignments = () => {
  const [assignments, setAssignments] = useState([]);
  const [counts, setCounts] = useState({ total: 0, pending: 0, attempted: 0, expired: 0 });
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [statusTab, setStatusTab] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadAssignments = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const res = await fetchStudentAssignmentsApi({
          page,
          limit,
          status: statusTab,
          search: debouncedSearch,
        });
        const payload = res?.data?.data ?? res?.data ?? {};
        if (Array.isArray(payload)) {
          setAssignments(payload);
          setPagination({ total: payload.length, page: 1, limit, totalPages: 1 });
        } else {
          const items = Array.isArray(payload.items) ? payload.items : [];
          setAssignments(items);
          if (payload.counts) {
            setCounts(payload.counts);
          }
          setPagination(
            payload.pagination || { total: items.length, page, limit, totalPages: 1 }
          );
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load assignments.');
        }
        setAssignments([]);
        setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      } finally {
        setLoading(false);
      }
    },
    [page, limit, statusTab, debouncedSearch]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadAssignments({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadAssignments]);

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">My Assignments</h3>
          <p className="text-muted fs-14 mb-0">
            Attempt published assignments, track deadlines, and review your submitted results.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          <Badge bg="primary" className="fs-13 px-3 py-2">
            {counts.total} Total
          </Badge>
          {counts.pending > 0 && (
            <Badge bg="warning" text="dark" className="fs-13 px-3 py-2">
              {counts.pending} Pending
            </Badge>
          )}
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadAssignments()}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* Single Unified Assignments Card with Status Tabs & Server Pagination */}
      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-white border-bottom pt-3 pb-0">
          <ul className="nav nav-tabs nav-tabs-bottom border-bottom-0 mb-0 flex-wrap">
            {[
              { key: 'all', label: 'All' },
              { key: 'pending', label: 'Pending / Active' },
              { key: 'attempted', label: 'Attempted' },
              { key: 'expired', label: 'Expired' },
            ].map((tab) => (
              <li key={tab.key} className="nav-item">
                <button
                  type="button"
                  className={`nav-link fw-semibold ${
                    statusTab === tab.key ? 'active text-primary' : 'text-muted'
                  }`}
                  onClick={() => {
                    setStatusTab(tab.key);
                    setPage(1);
                  }}
                >
                  {tab.label}
                </button>
              </li>
            ))}
          </ul>
        </Card.Header>

        {/* Search Toolbar */}
        <div className="px-3 py-3 border-bottom bg-white">
          <Row className="g-2 align-items-center justify-content-end">
            <Col sm={6} md={4}>
              <Form.Control
                size="sm"
                type="search"
                placeholder="Search assignments or subjects..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </Col>
          </Row>
        </div>

        <Card.Body className="p-0">
          <div className="table-responsive">
            <Table hover className="align-middle mb-0 text-nowrap">
              <thead className="table-light">
                <tr className="fs-13 text-muted text-uppercase">
                  <th>#</th>
                  <th>Assignment Title</th>
                  <th>Subject</th>
                  <th>Start Date &amp; Time</th>
                  <th>End Date &amp; Time</th>
                  <th className="text-center">Duration &amp; Marks</th>
                  <th className="text-center">Questions</th>
                  <th className="text-center">Status / Score</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center py-5 text-muted fs-14">
                      <Spinner animation="border" size="sm" className="me-2 text-primary" />
                      Loading assignments...
                    </td>
                  </tr>
                ) : assignments.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4">
                      <NoData
                        title="No Assignments Found"
                        message="No assignments found matching your criteria."
                        imageHeight={100}
                        py={2}
                      />
                    </td>
                  </tr>
                ) : (
                  assignments.map((item, idx) => {
                    const rowNumber = (pagination.page - 1) * pagination.limit + idx + 1;
                    const title = item.title || item.name || 'Assignment';
                    const subject = item.subject_name || item.subject || '-';
                    const assignedDate = formatDate(item.assigned_date || item.created_on);
                    const dueDate = formatDate(item.due_date);
                    const questionsCount = item.total_questions || 0;

                    const isNotStarted =
                      Boolean(item.is_not_started) || item.status === 'Scheduled';
                    const hasInProgress =
                      Boolean(item.has_in_progress) || item.status === 'In Progress';
                    const isAttempted =
                      item.status === 'Attempted' ||
                      (item.attempt_id != null && !hasInProgress);
                    const isExpired =
                      item.status === 'Expired' ||
                      (Boolean(item.is_expired) && !isAttempted);
                    const canReattempt = Boolean(item.can_reattempt);

                    const scorePercentage =
                      item.score_percentage != null
                        ? `${Number(item.score_percentage).toFixed(2)}%`
                        : 'Submitted';

                    const cellClass = idx === assignments.length - 1 ? 'border-bottom-0' : '';

                    return (
                      <tr key={item.id || idx}>
                        <td className={`text-muted fs-14 ${cellClass}`}>{rowNumber}</td>
                        <td className={cellClass}>
                          <span className="fw-semibold text-dark fs-14 d-block">{title}</span>
                          {item.max_attempts != null && (
                            <span className="text-muted fs-12">
                              Attempts: {item.attempts_used || 0} / {item.max_attempts}
                            </span>
                          )}
                        </td>
                        <td className={cellClass}>
                          <Badge bg="info" className="fs-12 px-2 py-1">
                            {subject}
                          </Badge>
                        </td>
                        <td className={`fs-14 ${cellClass}`}>
                          <span className="text-success fw-medium d-block">{assignedDate}</span>
                          {item.start_time && (
                            <span className="text-muted fs-12">
                              {formatTime12h(item.start_time)}
                            </span>
                          )}
                        </td>
                        <td className={`fs-14 ${cellClass}`}>
                          <span className="text-danger fw-medium d-block">{dueDate}</span>
                          {item.end_time && (
                            <span className="text-muted fs-12">{formatTime12h(item.end_time)}</span>
                          )}
                        </td>
                        <td className={`text-center ${cellClass}`}>
                          <div className="d-inline-flex flex-column align-items-center gap-1">
                            <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                              {item.duration_minutes ? `${item.duration_minutes} mins` : 'Untimed'}
                            </Badge>
                            {item.total_marks != null && (
                              <Badge bg="warning" text="dark" className="fs-12 px-2 py-1">
                                {Number(item.total_marks)} Marks
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className={`text-center ${cellClass}`}>
                          <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                            {questionsCount} Qs
                          </Badge>
                        </td>
                        <td className={`text-center ${cellClass}`}>
                          {hasInProgress ? (
                            <Badge bg="primary" className="fs-12 px-3 py-2">
                              In Progress
                            </Badge>
                          ) : isAttempted ? (
                            <div className="d-inline-flex flex-column align-items-center gap-1">
                              <Badge bg="success" className="fs-12 px-3 py-2">
                                Attempted ({scorePercentage})
                              </Badge>
                              {item.obtained_marks != null && item.total_marks != null && (
                                <span className="text-muted fs-12">
                                  Marks: {Number(item.obtained_marks)} / {Number(item.total_marks)}
                                </span>
                              )}
                            </div>
                          ) : isNotStarted ? (
                            <Badge bg="info" className="fs-12 px-3 py-2">
                              Scheduled
                            </Badge>
                          ) : isExpired ? (
                            <Badge bg="danger" className="fs-12 px-3 py-2">
                              Expired
                            </Badge>
                          ) : (
                            <Badge bg="warning" text="dark" className="fs-12 px-3 py-2">
                              Pending
                            </Badge>
                          )}
                        </td>
                        <td className={`text-end ${cellClass}`}>
                          <div className="d-inline-flex align-items-center gap-1">
                            {hasInProgress ? (
                              <Link
                                to={`/student/assignments/attempt/${encodeParam(item.id)}`}
                                className="btn btn-sm btn-warning text-dark"
                              >
                                Resume
                              </Link>
                            ) : isAttempted ? (
                              <>
                                <Link
                                  to={`/student/assignments/result/${encodeParam(item.id)}`}
                                  className="btn btn-sm btn-outline-success"
                                >
                                  Result
                                </Link>
                                {canReattempt && (
                                  <Link
                                    to={`/student/assignments/attempt/${encodeParam(item.id)}`}
                                    className="btn btn-sm btn-primary"
                                    title="Start another attempt"
                                  >
                                    Retry
                                  </Link>
                                )}
                              </>
                            ) : isNotStarted ? (
                              <Button
                                variant="light"
                                size="sm"
                                className="border text-muted"
                                disabled
                                title={`Available on ${assignedDate} ${formatTime12h(item.start_time)}`}
                              >
                                Scheduled
                              </Button>
                            ) : isExpired ? (
                              <Button variant="light" size="sm" className="border text-muted" disabled>
                                Closed
                              </Button>
                            ) : (
                              <Link
                                to={`/student/assignments/attempt/${encodeParam(item.id)}`}
                                className="btn btn-sm btn-primary"
                              >
                                Start
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </Table>
          </div>
        </Card.Body>

        {pagination.total > 0 && (
          <Card.Footer className="bg-white border-top py-3">
            <StudentPagination
              pagination={pagination}
              onPageChange={(nextPage) => setPage(nextPage)}
              onLimitChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              limitOptions={[10, 25, 50, 100]}
              disabled={loading}
            />
          </Card.Footer>
        )}
      </Card>
    </div>
  );
};

export default StudentAssignments;
