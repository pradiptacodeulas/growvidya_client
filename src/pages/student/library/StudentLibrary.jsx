import { useEffect, useState, useCallback, useRef } from 'react';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Spinner, Table } from 'react-bootstrap';
import { fetchStudentLibraryOverviewApi } from '../../../api/studentLibrary.api';
import StudentPagination from '../../../components/student/StudentPagination';

const EMPTY_LIBRARY_DATA = {
  studentId: null,
  member: null,
  activeCirculations: [],
  historyCirculations: [],
  counts: { active: 0, history: 0, overdue: 0 },
  pagination: { total: 0, page: 1, limit: 10, totalPages: 1 },
};

const parseLocalDateOnly = (val) => {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      const [y, m, d] = trimmed.slice(0, 10).split('-').map(Number);
      const localDt = new Date(y, m - 1, d);
      return Number.isNaN(localDt.getTime()) ? null : localDt;
    }
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};

const formatDate = (val) => {
  if (!val) return '-';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val.trim())) {
    const localDt = parseLocalDateOnly(val);
    if (localDt) {
      return localDt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getEffectiveLoanStatus = (c) => {
  const rawStatus = String(c?.effective_loan_status || c?.loan_status || '').toUpperCase();
  if (rawStatus === 'ISSUED' && c?.due_date) {
    const due = parseLocalDateOnly(c.due_date);
    if (due) {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (due.getTime() < today.getTime()) return 'OVERDUE';
    }
  }
  return rawStatus;
};

const getLoanStatusMeta = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'ISSUED':
      return { label: 'Borrowed', bg: 'primary' };
    case 'OVERDUE':
      return { label: 'Overdue', bg: 'danger' };
    case 'RETURNED':
      return { label: 'Returned', bg: 'success' };
    case 'DAMAGED_RETURN':
      return { label: 'Returned Damaged', bg: 'danger' };
    case 'LOST_REPORTED':
      return { label: 'Lost Reported', bg: 'dark' };
    default:
      return { label: status || '-', bg: 'light', text: 'dark' };
  }
};

const getConditionMeta = (condition) => {
  switch (String(condition || '').toUpperCase()) {
    case 'GOOD':
      return { label: 'Good', bg: 'success' };
    case 'FAIR':
      return { label: 'Fair', bg: 'info' };
    case 'DAMAGED':
      return { label: 'Damaged', bg: 'danger' };
    case 'LOST':
      return { label: 'Lost', bg: 'dark' };
    default:
      return { label: '-', bg: 'light', text: 'dark' };
  }
};

const getDueHelperText = (dueDate, effectiveStatus) => {
  const due = parseLocalDateOnly(dueDate);
  if (!due) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const statusUpper = String(effectiveStatus || '').toUpperCase();

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      text: `${overdueDays} day${overdueDays === 1 ? '' : 's'} overdue`,
      className: 'text-danger fw-semibold',
    };
  }
  if (diffDays === 0) {
    return {
      text: statusUpper === 'OVERDUE' ? 'Overdue' : 'Due today',
      className: statusUpper === 'OVERDUE' ? 'text-danger fw-semibold' : 'text-warning fw-semibold',
    };
  }
  if (statusUpper === 'OVERDUE') {
    return { text: 'Overdue', className: 'text-danger fw-semibold' };
  }
  return {
    text: `Due in ${diffDays} day${diffDays === 1 ? '' : 's'}`,
    className: diffDays <= 3 ? 'text-warning' : 'text-muted',
  };
};

const StudentLibrary = () => {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('borrowed');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [data, setData] = useState(EMPTY_LIBRARY_DATA);
  const reqSeqRef = useRef(0);

  const loadData = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    try {
      setLoading(true);
      const res = await fetchStudentLibraryOverviewApi({
        tab: activeTab,
        page,
        limit,
      });
      if (seq !== reqSeqRef.current) return;

      if (res?.data) {
        const activeItems = Array.isArray(res.data.activeCirculations)
          ? res.data.activeCirculations
          : [];
        const historyItems = Array.isArray(res.data.historyCirculations)
          ? res.data.historyCirculations
          : [];
        const counts = res.data.counts || {
          active: activeItems.length,
          history: historyItems.length,
          overdue: activeItems.filter((c) => getEffectiveLoanStatus(c) === 'OVERDUE').length,
        };
        const pagination = res.data.pagination || {
          total: activeTab === 'borrowed' ? counts.active : counts.history,
          page,
          limit,
          totalPages: 1,
        };
        setData({
          studentId: res.data.studentId || null,
          member: res.data.member || null,
          activeCirculations: activeItems,
          historyCirculations: historyItems,
          counts,
          pagination,
        });
      } else {
        setData(EMPTY_LIBRARY_DATA);
      }
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setData(EMPTY_LIBRARY_DATA);
      toast.error(err?.message || 'Failed to load library records.');
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [activeTab, page, limit]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadData();
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  return (
    <div className="content">
      {/* Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">School Library</h3>
          <p className="text-muted fs-14 mb-0">
            View your library card, currently borrowed books, and reading history.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          {data.member ? (
            <Badge bg="primary" className="fs-13 px-3 py-2">
              Card: {data.member.library_card_no}
            </Badge>
          ) : (
            !loading && (
              <Badge bg="light" text="dark" className="fs-13 px-3 py-2">
                No Library Card Issued Yet
              </Badge>
            )
          )}
          {data.counts.overdue > 0 && (
            <Badge bg="danger" className="fs-13 px-3 py-2">
              {data.counts.overdue} Overdue
            </Badge>
          )}
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadData()}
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

      {/* Single Clean Library Card with Server Pagination */}
      <Card className="border-0 shadow-sm">
        {data.member && (
          <div className="bg-light border-bottom px-3 py-2 d-flex flex-wrap align-items-center justify-content-between gap-2 fs-14">
            <span className="text-dark fw-semibold">
              Borrowed: {data.counts.active}
              {data.member.max_books_allowed
                ? ` / ${data.member.max_books_allowed} books`
                : ' books'}
            </span>
            <span className="text-muted">
              Loan Period:{' '}
              <strong className="text-dark">{data.member.max_loan_days || 0} days</strong>
              {data.member.policy_name ? ` · Policy: ${data.member.policy_name}` : ''}
            </span>
          </div>
        )}

        <Card.Header className="bg-white border-bottom pt-3 pb-0">
          <ul className="nav nav-tabs nav-tabs-bottom border-bottom-0 mb-0">
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link fw-semibold ${
                  activeTab === 'borrowed' ? 'active text-primary' : 'text-muted'
                }`}
                onClick={() => {
                  setActiveTab('borrowed');
                  setPage(1);
                }}
              >
                Currently Borrowed
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link fw-semibold ${
                  activeTab === 'history' ? 'active text-primary' : 'text-muted'
                }`}
                onClick={() => {
                  setActiveTab('history');
                  setPage(1);
                }}
              >
                Reading History
              </button>
            </li>
          </ul>
        </Card.Header>

        <Card.Body className="p-0">
          {activeTab === 'borrowed' && (
            <div className="table-responsive">
              <Table hover className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="fs-13 text-muted text-uppercase">
                    <th>Book Title &amp; Accession</th>
                    <th>Library / Loan No.</th>
                    <th>Issued On</th>
                    <th>Due Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="text-center py-5 text-muted fs-14">
                        <Spinner animation="border" size="sm" className="me-2 text-primary" />
                        Loading borrowed books...
                      </td>
                    </tr>
                  ) : data.activeCirculations.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-5 text-muted fs-14">
                        No books are currently borrowed.
                      </td>
                    </tr>
                  ) : (
                    data.activeCirculations.map((c, idx) => {
                      const effectiveStatus = getEffectiveLoanStatus(c);
                      const statusMeta = getLoanStatusMeta(effectiveStatus);
                      const dueHelper = getDueHelperText(c.due_date, effectiveStatus);
                      const cellClass =
                        idx === data.activeCirculations.length - 1 ? 'border-bottom-0' : '';
                      return (
                        <tr key={c.id}>
                          <td className={cellClass}>
                            <span className="fw-semibold text-dark fs-14 d-block">
                              {c.book_title || '-'}
                            </span>
                            <span className="text-primary fs-12">{c.accession_no || '-'}</span>
                            {c.isbn && <span className="text-muted fs-12 ms-2">ISBN: {c.isbn}</span>}
                          </td>
                          <td className={`fs-14 ${cellClass}`}>
                            <span className="d-block text-dark">
                              {c.library_name || 'School Library'}
                            </span>
                            <span className="text-muted fs-12">{c.loan_no || '-'}</span>
                          </td>
                          <td className={`fs-14 ${cellClass}`}>
                            {formatDate(c.issue_date || c.issued_at)}
                          </td>
                          <td className={`fs-14 ${cellClass}`}>
                            <span className="d-block fw-medium text-dark">
                              {formatDate(c.due_date)}
                            </span>
                            {dueHelper && (
                              <span className={`fs-12 ${dueHelper.className}`}>
                                {dueHelper.text}
                              </span>
                            )}
                          </td>
                          <td className={cellClass}>
                            <Badge
                              bg={statusMeta.bg}
                              text={statusMeta.text}
                              className="fs-12 px-3 py-2"
                            >
                              {statusMeta.label}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="table-responsive">
              <Table hover className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="fs-13 text-muted text-uppercase">
                    <th>Book Title &amp; Accession</th>
                    <th>Issued On</th>
                    <th>Returned On</th>
                    <th>Condition</th>
                    <th>Status</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-5 text-muted fs-14">
                        <Spinner animation="border" size="sm" className="me-2 text-primary" />
                        Loading reading history...
                      </td>
                    </tr>
                  ) : data.historyCirculations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-5 text-muted fs-14">
                        No past borrowed book history yet.
                      </td>
                    </tr>
                  ) : (
                    data.historyCirculations.map((c, idx) => {
                      const statusMeta = getLoanStatusMeta(c.effective_loan_status || c.loan_status);
                      const condMeta = getConditionMeta(c.return_condition);
                      const cellClass =
                        idx === data.historyCirculations.length - 1 ? 'border-bottom-0' : '';
                      return (
                        <tr key={c.id}>
                          <td className={cellClass}>
                            <span className="fw-semibold text-dark fs-14 d-block">
                              {c.book_title || '-'}
                            </span>
                            <span className="text-primary fs-12">{c.accession_no || '-'}</span>
                            {c.loan_no && <span className="text-muted fs-12 ms-2">{c.loan_no}</span>}
                          </td>
                          <td className={`fs-14 ${cellClass}`}>
                            {formatDate(c.issue_date || c.issued_at)}
                          </td>
                          <td className={`fs-14 ${cellClass}`}>
                            {formatDate(c.return_date || c.returned_at)}
                          </td>
                          <td className={cellClass}>
                            <Badge
                              bg={condMeta.bg}
                              text={condMeta.text}
                              className="fs-12 px-2 py-1"
                            >
                              {condMeta.label}
                            </Badge>
                          </td>
                          <td className={cellClass}>
                            <Badge
                              bg={statusMeta.bg}
                              text={statusMeta.text}
                              className="fs-12 px-2 py-1"
                            >
                              {statusMeta.label}
                            </Badge>
                          </td>
                          <td className={`fs-14 text-muted ${cellClass}`} style={{ maxWidth: 260 }}>
                            {c.remarks || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </div>
          )}
        </Card.Body>

        {data.pagination.total > 0 && (
          <Card.Footer className="bg-white border-top py-3">
            <StudentPagination
              pagination={data.pagination}
              onPageChange={(nextPage) => setPage(nextPage)}
              onLimitChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              disabled={loading}
            />
          </Card.Footer>
        )}
      </Card>
    </div>
  );
};

export default StudentLibrary;
