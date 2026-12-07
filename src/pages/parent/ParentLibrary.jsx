import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Col, Row, Spinner, Tab, Table, Tabs } from 'react-bootstrap';
import { fetchParentChildLibraryOverviewApi } from '../../api/parentLibrary.api';
import TablePaginationFooter from '../../components/common/TablePaginationFooter';

const EMPTY_LIBRARY_DATA = {
  studentId: null,
  member: null,
  circulations: [],
  activeCirculations: [],
  historyCirculations: [],
  fines: [],
  noDues: null,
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

const formatCurrency = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const getLoanStatusMeta = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'ISSUED':
      return { label: 'Borrowed', tone: 'primary' };
    case 'OVERDUE':
      return { label: 'Overdue', tone: 'danger' };
    case 'RETURNED':
      return { label: 'Returned', tone: 'success' };
    case 'DAMAGED_RETURN':
      return { label: 'Returned Damaged', tone: 'danger' };
    case 'LOST_REPORTED':
      return { label: 'Lost Reported', tone: 'dark' };
    default:
      return { label: status || '-', tone: 'secondary' };
  }
};

const getConditionMeta = (condition) => {
  switch (String(condition || '').toUpperCase()) {
    case 'GOOD':
      return { label: 'Good', tone: 'success' };
    case 'FAIR':
      return { label: 'Fair', tone: 'info' };
    case 'DAMAGED':
      return { label: 'Damaged', tone: 'danger' };
    case 'LOST':
      return { label: 'Lost', tone: 'dark' };
    default:
      return { label: '-', tone: 'secondary' };
  }
};

const getFineTypeMeta = (fineType) => {
  switch (String(fineType || '').toUpperCase()) {
    case 'DAMAGE':
      return { label: 'Book Damaged', tone: 'danger' };
    case 'LOST_BOOK':
      return { label: 'Book Lost', tone: 'dark' };
    case 'OVERDUE':
      return { label: 'Late Return Fine', tone: 'warning' };
    default:
      return { label: fineType || 'Library Fine', tone: 'secondary' };
  }
};

const getFineStatusMeta = (fine) => {
  const invStatus = String(fine?.invoice_status || '').toLowerCase();
  const fineStatus = String(fine?.fine_status || '').toUpperCase();

  if (fineStatus === 'PAID') {
    return { label: 'Paid', tone: 'success', isPendingVerification: false, isSettled: true };
  }
  if (fineStatus === 'WAIVED') {
    return { label: 'Waived', tone: 'info', isPendingVerification: false, isSettled: true };
  }
  if (invStatus === 'pending verification' || invStatus === 'pending') {
    return {
      label: 'Pending Verification',
      tone: 'warning',
      isPendingVerification: true,
      isSettled: false,
    };
  }
  if (fineStatus === 'PARTIAL') {
    return {
      label: 'Partially Paid',
      tone: 'warning',
      isPendingVerification: false,
      isSettled: false,
    };
  }
  return { label: 'Unpaid', tone: 'danger', isPendingVerification: false, isSettled: false };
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
      className:
        statusUpper === 'OVERDUE' ? 'text-danger fw-semibold' : 'text-warning fw-semibold',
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

const SoftBadge = ({ tone = 'secondary', children, className = '' }) => (
  <Badge
    bg={`${tone}-subtle`}
    text={`${tone}-emphasis`}
    className={`border border-${tone}-subtle ${className}`.trim()}
  >
    {children}
  </Badge>
);

const ParentLibrary = () => {
  const navigate = useNavigate();
  const parentActiveChild = useSelector((state) => state.parentAuth?.activeChild);
  const parentChildId = parentActiveChild?.id || '';

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('borrowed');
  const [data, setData] = useState(EMPTY_LIBRARY_DATA);
  const reqSeqRef = useRef(0);

  // Client-side pagination state per tab
  const [borrowedPage, setBorrowedPage] = useState(1);
  const [borrowedLimit, setBorrowedLimit] = useState(10);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLimit, setHistoryLimit] = useState(10);
  const [finesPage, setFinesPage] = useState(1);
  const [finesLimit, setFinesLimit] = useState(10);

  const loadData = useCallback(
    async ({ resetBeforeFetch = false } = {}) => {
      const seq = ++reqSeqRef.current;
      try {
        setLoading(true);
        if (resetBeforeFetch) {
          setData(EMPTY_LIBRARY_DATA);
        }
        const res = await fetchParentChildLibraryOverviewApi(parentChildId);

        if (seq !== reqSeqRef.current) return;

        if (res?.data) {
          setData({
            studentId: res.data.studentId || null,
            member: res.data.member || null,
            circulations: Array.isArray(res.data.circulations) ? res.data.circulations : [],
            activeCirculations: Array.isArray(res.data.activeCirculations)
              ? res.data.activeCirculations
              : [],
            historyCirculations: Array.isArray(res.data.historyCirculations)
              ? res.data.historyCirculations
              : [],
            fines: Array.isArray(res.data.fines) ? res.data.fines : [],
            noDues: res.data.noDues || null,
          });
          setBorrowedPage(1);
          setHistoryPage(1);
          setFinesPage(1);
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
    },
    [parentChildId]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadData({ resetBeforeFetch: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const activeCirculations = useMemo(() => {
    if (Array.isArray(data.activeCirculations) && data.activeCirculations.length > 0) {
      return data.activeCirculations;
    }
    return (data.circulations || []).filter((c) =>
      ['ISSUED', 'OVERDUE'].includes(getEffectiveLoanStatus(c))
    );
  }, [data.activeCirculations, data.circulations]);

  const historyCirculations = useMemo(() => {
    if (Array.isArray(data.historyCirculations) && data.historyCirculations.length > 0) {
      return data.historyCirculations;
    }
    return (data.circulations || []).filter(
      (c) => !['ISSUED', 'OVERDUE'].includes(getEffectiveLoanStatus(c))
    );
  }, [data.historyCirculations, data.circulations]);

  const overdueCount = useMemo(
    () => activeCirculations.filter((c) => getEffectiveLoanStatus(c) === 'OVERDUE').length,
    [activeCirculations]
  );

  const unpaidFines = useMemo(
    () =>
      (data.fines || []).filter((f) => {
        const st = String(f.fine_status || '').toUpperCase();
        return st === 'UNPAID' || st === 'PARTIAL';
      }),
    [data.fines]
  );

  const unpaidFinesTotal = useMemo(() => {
    if (data.noDues && data.noDues.unpaidFinesTotal !== undefined) {
      return Number(data.noDues.unpaidFinesTotal) || 0;
    }
    return unpaidFines.reduce((sum, f) => sum + (Number(f.balance_amount) || 0), 0);
  }, [data.noDues, unpaidFines]);

  const allFines = useMemo(() => data.fines || [], [data.fines]);

  const borrowedTotalPages = Math.max(1, Math.ceil(activeCirculations.length / borrowedLimit));
  const safeBorrowedPage = Math.min(borrowedPage, borrowedTotalPages);
  const paginatedBorrowed = useMemo(
    () =>
      activeCirculations.slice(
        (safeBorrowedPage - 1) * borrowedLimit,
        safeBorrowedPage * borrowedLimit
      ),
    [activeCirculations, safeBorrowedPage, borrowedLimit]
  );

  const historyTotalPages = Math.max(1, Math.ceil(historyCirculations.length / historyLimit));
  const safeHistoryPage = Math.min(historyPage, historyTotalPages);
  const paginatedHistory = useMemo(
    () =>
      historyCirculations.slice(
        (safeHistoryPage - 1) * historyLimit,
        safeHistoryPage * historyLimit
      ),
    [historyCirculations, safeHistoryPage, historyLimit]
  );

  const finesTotalPages = Math.max(1, Math.ceil(allFines.length / finesLimit));
  const safeFinesPage = Math.min(finesPage, finesTotalPages);
  const paginatedFines = useMemo(
    () => allFines.slice((safeFinesPage - 1) * finesLimit, safeFinesPage * finesLimit),
    [allFines, safeFinesPage, finesLimit]
  );

  const handlePayFine = (fine) => {
    if (fine?.fee_invoice_id) {
      navigate('/parent/fees', {
        state: {
          payInvoiceId: fine.fee_invoice_id,
          source: 'library_fine',
        },
      });
    } else {
      navigate('/parent/fees');
    }
  };

  return (
    <div className="content">
      {/* Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col md>
          <h3 className="mb-1 fw-bold">School Library — Borrowed Books &amp; Dues</h3>
          <p className="text-muted small mb-0">
            Track your child&apos;s currently borrowed books, past borrowing history, and any book
            damage or fine dues.
          </p>
        </Col>
        <Col md="auto" className="d-flex align-items-center gap-2 flex-wrap">
          {data.member ? (
            <div className="d-flex flex-column align-items-md-end">
              <SoftBadge tone="primary" className="px-3 py-2">
                <i className="ti ti-id-badge-2 me-1"></i>
                Library Card: {data.member.library_card_no}
              </SoftBadge>
              <small className="text-muted mt-1">
                Limit: {data.member.max_books_allowed || 0} books &middot;{' '}
                {data.member.max_loan_days || 0} days loan
              </small>
            </div>
          ) : (
            !loading && (
              <SoftBadge tone="secondary" className="px-3 py-2">
                <i className="ti ti-info-circle me-1"></i>
                No Library Card Issued Yet
              </SoftBadge>
            )
          )}
          <Button
            variant="outline-primary"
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
        </Col>
      </Row>

      {/* Summary KPI Cards */}
      <Row className="g-3 mb-4">
        <Col xl={3} sm={6}>
          <Card className="shadow-sm mb-0 h-100">
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted small mb-1">Currently Borrowed</p>
                <h4 className="fw-bold mb-0 text-primary">
                  {activeCirculations.length}
                  {data.member?.max_books_allowed ? (
                    <span className="text-muted fw-normal"> / {data.member.max_books_allowed}</span>
                  ) : null}
                </h4>
                {overdueCount > 0 && (
                  <small className="text-danger fw-semibold">{overdueCount} overdue</small>
                )}
              </div>
              <span
                className="d-inline-flex align-items-center justify-content-center bg-primary-subtle text-primary-emphasis rounded-circle flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-books fs-5"></i>
              </span>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6}>
          <Card className="shadow-sm mb-0 h-100">
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted small mb-1">Past Loans &amp; History</p>
                <h4 className="fw-bold mb-0 text-dark">{historyCirculations.length}</h4>
                <small className="text-muted">Returned, damaged or lost history</small>
              </div>
              <span
                className="d-inline-flex align-items-center justify-content-center bg-info-subtle text-info-emphasis rounded-circle flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-history fs-5"></i>
              </span>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6}>
          <Card className="shadow-sm mb-0 h-100">
            <Card.Body className="d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted small mb-1">Unpaid Fines / Damages</p>
                <h4
                  className={`fw-bold mb-0 ${
                    unpaidFinesTotal > 0 ? 'text-danger' : 'text-success'
                  }`}
                >
                  ₹{formatCurrency(unpaidFinesTotal)}
                </h4>
                <small className="text-muted">
                  {unpaidFines.length > 0
                    ? `${unpaidFines.length} pending issue${unpaidFines.length === 1 ? '' : 's'}`
                    : 'No pending dues'}
                </small>
              </div>
              <span
                className="d-inline-flex align-items-center justify-content-center bg-danger-subtle text-danger-emphasis rounded-circle flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-receipt-2 fs-5"></i>
              </span>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6}>
          <Card className="shadow-sm mb-0 h-100">
            <Card.Body className="d-flex align-items-center justify-content-between">
              {loading && data.noDues === null ? (
                <>
                  <div>
                    <p className="text-muted small mb-1">TC Library No-Dues</p>
                    <h5 className="fw-bold mb-0 text-muted">Checking status...</h5>
                    <small className="text-muted">Verifying clearance status</small>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-circle bg-secondary-subtle text-secondary-emphasis flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-clock fs-5"></i>
                  </span>
                </>
              ) : data.noDues === null ? (
                <>
                  <div>
                    <p className="text-muted small mb-1">TC Library No-Dues</p>
                    <h5 className="fw-bold mb-0 text-muted">Unavailable</h5>
                    <small className="text-muted">Refresh to retry</small>
                  </div>
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-circle bg-secondary-subtle text-secondary-emphasis flex-shrink-0"
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i className="ti ti-info-circle fs-5"></i>
                  </span>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-muted small mb-1">TC Library No-Dues</p>
                    <h5
                      className={`fw-bold mb-0 ${
                        data.noDues.isCleared ? 'text-success' : 'text-warning'
                      }`}
                    >
                      {data.noDues.isCleared ? 'Cleared (No Dues)' : 'Pending Return / Fine'}
                    </h5>
                    <small className="text-muted">
                      {data.noDues.isCleared
                        ? 'Eligible for TC clearance'
                        : 'Clear books & fines first'}
                    </small>
                  </div>
                  <span
                    className={`d-inline-flex align-items-center justify-content-center rounded-circle flex-shrink-0 ${
                      data.noDues.isCleared
                        ? 'bg-success-subtle text-success-emphasis'
                        : 'bg-warning-subtle text-warning-emphasis'
                    }`}
                    style={{ width: '44px', height: '44px' }}
                  >
                    <i
                      className={`ti fs-5 ${
                        data.noDues.isCleared ? 'ti-circle-check' : 'ti-alert-circle'
                      }`}
                    ></i>
                  </span>
                </>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Pending Fines Alert Card */}
      {unpaidFines.length > 0 && (
        <Card className="border-danger-subtle shadow-sm mb-4">
          <Card.Header className="bg-danger-subtle border-danger-subtle py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div className="d-flex align-items-center gap-2">
              <i className="ti ti-alert-triangle text-danger fs-5"></i>
              <div>
                <Card.Title as="h5" className="mb-0 fw-bold text-danger-emphasis">
                  Book Problems, Damages &amp; Pending Fines ({unpaidFines.length})
                </Card.Title>
                <small className="text-muted">
                  Please review the librarian remarks below and clear any pending fine via the Fees
                  &amp; Payments portal.
                </small>
              </div>
            </div>
            <Button
              variant="outline-danger"
              size="sm"
              onClick={() => navigate('/parent/fees')}
            >
              Go to Fees &amp; Payments
            </Button>
          </Card.Header>
          <Card.Body className="p-0">
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr className="small text-muted text-uppercase">
                  <th>Issue Type</th>
                  <th>Book &amp; Accession</th>
                  <th>Problem / Librarian Remarks</th>
                  <th className="text-end">Balance Due</th>
                  <th>Status</th>
                  <th className="text-end">Payment</th>
                </tr>
              </thead>
              <tbody>
                {unpaidFines.map((fine) => {
                  const typeMeta = getFineTypeMeta(fine.fine_type);
                  const statusMeta = getFineStatusMeta(fine);
                  const remarkText =
                    fine.remarks || fine.circulation_remarks || 'Assessed by school librarian.';
                  return (
                    <tr key={fine.id}>
                      <td>
                        <SoftBadge tone={typeMeta.tone}>{typeMeta.label}</SoftBadge>
                        {fine.fine_no && (
                          <small className="d-block text-muted mt-1">{fine.fine_no}</small>
                        )}
                      </td>
                      <td>
                        <span className="fw-semibold text-dark d-block">
                          {fine.book_title || '-'}
                        </span>
                        <small className="text-primary">{fine.accession_no || '-'}</small>
                        {fine.invoice_no && (
                          <small className="d-block text-muted">Invoice: {fine.invoice_no}</small>
                        )}
                      </td>
                      <td className="small text-dark" style={{ maxWidth: 280 }}>
                        {remarkText}
                      </td>
                      <td className="text-end">
                        <span className="fw-bold text-danger d-block">
                          ₹{formatCurrency(fine.balance_amount)}
                        </span>
                        <small className="text-muted">
                          Assessed: ₹{formatCurrency(fine.assessed_amount)}
                          {Number(fine.paid_amount) > 0
                            ? ` · Paid: ₹${formatCurrency(fine.paid_amount)}`
                            : ''}
                          {Number(fine.waived_amount) > 0
                            ? ` · Waived: ₹${formatCurrency(fine.waived_amount)}`
                            : ''}
                        </small>
                      </td>
                      <td>
                        <SoftBadge tone={statusMeta.tone}>{statusMeta.label}</SoftBadge>
                      </td>
                      <td className="text-end">
                        {statusMeta.isPendingVerification ? (
                          <Button
                            variant="outline-warning"
                            size="sm"
                            onClick={() => navigate('/parent/fees')}
                          >
                            View Status
                          </Button>
                        ) : fine.fee_invoice_id ? (
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handlePayFine(fine)}
                          >
                            Pay Fine
                          </Button>
                        ) : (
                          <SoftBadge tone="secondary">Pay at School Office</SoftBadge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      )}

      {/* Official React-Bootstrap Tabs */}
      <Tabs
        id="parent-library-tabs"
        activeKey={activeTab}
        onSelect={(key) => key && setActiveTab(key)}
        className="mb-3"
      >
        {/* Tab 1: Currently Borrowed */}
        <Tab
          eventKey="borrowed"
          title={`Currently Borrowed (${activeCirculations.length})`}
        >
          <Card className="shadow-sm">
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted text-uppercase">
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
                      <td colSpan={5} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" className="me-2 text-primary" />
                        Loading borrowed books...
                      </td>
                    </tr>
                  ) : paginatedBorrowed.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-5 text-muted">
                        No books are currently borrowed.
                      </td>
                    </tr>
                  ) : (
                    paginatedBorrowed.map((c) => {
                      const effectiveStatus = getEffectiveLoanStatus(c);
                      const statusMeta = getLoanStatusMeta(effectiveStatus);
                      const dueHelper = getDueHelperText(c.due_date, effectiveStatus);
                      return (
                        <tr key={c.id}>
                          <td>
                            <span className="fw-semibold text-dark d-block">
                              {c.book_title || '-'}
                            </span>
                            <small className="text-primary">{c.accession_no || '-'}</small>
                            {c.isbn && <small className="text-muted ms-2">ISBN: {c.isbn}</small>}
                          </td>
                          <td className="small">
                            <span className="d-block text-dark">
                              {c.library_name || 'School Library'}
                            </span>
                            <small className="text-muted">{c.loan_no || '-'}</small>
                          </td>
                          <td className="small">{formatDate(c.issue_date || c.issued_at)}</td>
                          <td className="small">
                            <span className="d-block fw-medium text-dark">
                              {formatDate(c.due_date)}
                            </span>
                            {dueHelper && (
                              <small className={dueHelper.className}>{dueHelper.text}</small>
                            )}
                          </td>
                          <td>
                            <SoftBadge tone={statusMeta.tone}>{statusMeta.label}</SoftBadge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={safeBorrowedPage}
              limit={borrowedLimit}
              total={activeCirculations.length}
              totalPages={borrowedTotalPages}
              onPageChange={setBorrowedPage}
              onLimitChange={(nextLimit) => {
                setBorrowedLimit(nextLimit);
                setBorrowedPage(1);
              }}
              itemLabel="books"
              loading={loading}
            />
          </Card>
        </Tab>

        {/* Tab 2: Past Borrowed History */}
        <Tab
          eventKey="history"
          title={`Past Borrowed History (${historyCirculations.length})`}
        >
          <Card className="shadow-sm">
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted text-uppercase">
                    <th>Book Title &amp; Accession</th>
                    <th>Issued On</th>
                    <th>Returned On</th>
                    <th>Condition</th>
                    <th>Status</th>
                    <th>Remarks &amp; Fine</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" className="me-2 text-primary" />
                        Loading past borrowing history...
                      </td>
                    </tr>
                  ) : paginatedHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-5 text-muted">
                        No past borrowed book history yet.
                      </td>
                    </tr>
                  ) : (
                    paginatedHistory.map((c) => {
                      const statusMeta = getLoanStatusMeta(
                        c.effective_loan_status || c.loan_status
                      );
                      const condMeta = getConditionMeta(c.return_condition);
                      return (
                        <tr key={c.id}>
                          <td>
                            <span className="fw-semibold text-dark d-block">
                              {c.book_title || '-'}
                            </span>
                            <small className="text-primary">{c.accession_no || '-'}</small>
                            {c.loan_no && <small className="text-muted ms-2">{c.loan_no}</small>}
                          </td>
                          <td className="small">{formatDate(c.issue_date || c.issued_at)}</td>
                          <td className="small">{formatDate(c.return_date || c.returned_at)}</td>
                          <td>
                            <SoftBadge tone={condMeta.tone}>{condMeta.label}</SoftBadge>
                          </td>
                          <td>
                            <SoftBadge tone={statusMeta.tone}>{statusMeta.label}</SoftBadge>
                          </td>
                          <td className="small" style={{ maxWidth: 260 }}>
                            {c.remarks ? (
                              <span className="d-block text-dark">{c.remarks}</span>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                            {Number(c.fine_amount) > 0 && (
                              <small className="text-danger fw-semibold d-block mt-1">
                                Fine: ₹{formatCurrency(c.fine_amount)}
                              </small>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={safeHistoryPage}
              limit={historyLimit}
              total={historyCirculations.length}
              totalPages={historyTotalPages}
              onPageChange={setHistoryPage}
              onLimitChange={(nextLimit) => {
                setHistoryLimit(nextLimit);
                setHistoryPage(1);
              }}
              itemLabel="records"
              loading={loading}
            />
          </Card>
        </Tab>

        {/* Tab 3: Damages & Fines */}
        <Tab
          eventKey="fines"
          title={
            <span>
              Damages &amp; Fines ({allFines.length})
              {unpaidFines.length > 0 && (
                <SoftBadge tone="danger" className="ms-1">
                  {unpaidFines.length}
                </SoftBadge>
              )}
            </span>
          }
        >
          <Card className="shadow-sm">
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted text-uppercase">
                    <th>Issue Type</th>
                    <th>Book &amp; Reference</th>
                    <th>Problem / Librarian Remarks</th>
                    <th className="text-end">Assessed</th>
                    <th className="text-end">Paid / Waived</th>
                    <th className="text-end">Balance Due</th>
                    <th>Status</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" className="me-2 text-primary" />
                        Loading damages &amp; fines...
                      </td>
                    </tr>
                  ) : paginatedFines.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-5 text-muted">
                        No book damage, lost book, or overdue fine records.
                      </td>
                    </tr>
                  ) : (
                    paginatedFines.map((fine) => {
                      const typeMeta = getFineTypeMeta(fine.fine_type);
                      const statusMeta = getFineStatusMeta(fine);
                      const remarkText = fine.remarks || fine.circulation_remarks || '-';
                      return (
                        <tr key={fine.id}>
                          <td>
                            <SoftBadge tone={typeMeta.tone}>{typeMeta.label}</SoftBadge>
                            {fine.fine_no && (
                              <small className="d-block text-muted mt-1">{fine.fine_no}</small>
                            )}
                          </td>
                          <td>
                            <span className="fw-semibold text-dark d-block">
                              {fine.book_title || '-'}
                            </span>
                            <small className="text-primary">{fine.accession_no || '-'}</small>
                            {fine.invoice_no && (
                              <small className="d-block text-muted">Inv: {fine.invoice_no}</small>
                            )}
                          </td>
                          <td className="small" style={{ maxWidth: 260 }}>
                            <span className="d-block text-dark">{remarkText}</span>
                            {fine.waiver_reason && (
                              <small className="text-info d-block mt-1">
                                Waiver: {fine.waiver_reason}
                              </small>
                            )}
                          </td>
                          <td className="text-end small fw-medium">
                            ₹{formatCurrency(fine.assessed_amount)}
                          </td>
                          <td className="text-end small">
                            <span className="text-success d-block">
                              Paid: ₹{formatCurrency(fine.paid_amount)}
                            </span>
                            {Number(fine.waived_amount) > 0 && (
                              <small className="text-info">
                                Waived: ₹{formatCurrency(fine.waived_amount)}
                              </small>
                            )}
                          </td>
                          <td className="text-end fw-bold">
                            <span
                              className={
                                Number(fine.balance_amount) > 0 ? 'text-danger' : 'text-success'
                              }
                            >
                              ₹{formatCurrency(fine.balance_amount)}
                            </span>
                          </td>
                          <td>
                            <SoftBadge tone={statusMeta.tone}>{statusMeta.label}</SoftBadge>
                          </td>
                          <td className="text-end">
                            {statusMeta.isSettled ? (
                              <span className="text-muted small">Settled</span>
                            ) : statusMeta.isPendingVerification ? (
                              <Button
                                variant="outline-warning"
                                size="sm"
                                onClick={() => navigate('/parent/fees')}
                              >
                                View in Fees
                              </Button>
                            ) : fine.fee_invoice_id ? (
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => handlePayFine(fine)}
                              >
                                Pay Fine
                              </Button>
                            ) : (
                              <SoftBadge tone="secondary">Pay at Office</SoftBadge>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={safeFinesPage}
              limit={finesLimit}
              total={allFines.length}
              totalPages={finesTotalPages}
              onPageChange={setFinesPage}
              onLimitChange={(nextLimit) => {
                setFinesLimit(nextLimit);
                setFinesPage(1);
              }}
              itemLabel="fines"
              loading={loading}
            />
          </Card>
        </Tab>
      </Tabs>
    </div>
  );
};

export default ParentLibrary;
