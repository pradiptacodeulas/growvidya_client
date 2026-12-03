import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import { toast } from 'react-toastify';
import { Alert, Badge, Button, Card, Col, Row, Spinner, Tab, Table, Tabs } from 'react-bootstrap';
import { fetchTeacherLibraryOverviewApi } from '../../../api/teacherLibrary.api';

const EMPTY_LIBRARY_DATA = {
  member: null,
  circulations: [],
  activeCirculations: [],
  historyCirculations: [],
  reservations: [],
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
  const localDt = parseLocalDateOnly(val);
  if (localDt) {
    return localDt.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return String(val);
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateTime = (val) => {
  if (!val) return '-';
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return '-';
  return `${dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} ${dt.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
};

const formatCurrency = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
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
      return { label: 'Returned Damaged', bg: 'warning', text: 'dark' };
    case 'LOST_REPORTED':
      return { label: 'Lost Reported', bg: 'dark' };
    default:
      return { label: status || '-', bg: 'secondary' };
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

const getFineTypeMeta = (fineType) => {
  switch (String(fineType || '').toUpperCase()) {
    case 'DAMAGE':
      return { label: 'Book Damaged', bg: 'danger' };
    case 'LOST_BOOK':
      return { label: 'Book Lost', bg: 'dark' };
    case 'OVERDUE':
      return { label: 'Late Return Fine', bg: 'warning', text: 'dark' };
    default:
      return { label: fineType || 'Library Fine', bg: 'secondary' };
  }
};

const getFineStatusMeta = (fine) => {
  const fineStatus = String(fine?.fine_status || '').toUpperCase();
  if (fineStatus === 'PAID') return { label: 'Paid', bg: 'success' };
  if (fineStatus === 'WAIVED') return { label: 'Waived', bg: 'info' };
  if (fineStatus === 'PARTIAL') return { label: 'Partially Paid', bg: 'warning', text: 'dark' };
  return { label: 'Unpaid', bg: 'danger' };
};

const getReservationBadgeMeta = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'QUEUED':
      return { label: 'Queued', bg: 'info' };
    case 'READY_FOR_PICKUP':
      return { label: 'Ready for Pickup', bg: 'success' };
    case 'FULFILLED':
      return { label: 'Fulfilled', bg: 'primary' };
    case 'EXPIRED':
      return { label: 'Expired', bg: 'secondary' };
    case 'CANCELLED':
      return { label: 'Cancelled', bg: 'danger' };
    default:
      return { label: status || '-', bg: 'secondary' };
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

const TeacherLibrary = () => {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('borrowed');
  const [data, setData] = useState(EMPTY_LIBRARY_DATA);
  const reqSeqRef = useRef(0);

  const loadData = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    try {
      setLoading(true);
      const res = await fetchTeacherLibraryOverviewApi();
      if (seq !== reqSeqRef.current) return;
      if (res?.data) {
        const nextReservations = Array.isArray(res.data.reservations) ? res.data.reservations : [];
        setData({
          member: res.data.member || null,
          circulations: Array.isArray(res.data.circulations) ? res.data.circulations : [],
          activeCirculations: Array.isArray(res.data.activeCirculations)
            ? res.data.activeCirculations
            : [],
          historyCirculations: Array.isArray(res.data.historyCirculations)
            ? res.data.historyCirculations
            : [],
          reservations: nextReservations,
          fines: Array.isArray(res.data.fines) ? res.data.fines : [],
          noDues: res.data.noDues || null,
        });
        if (nextReservations.length === 0) {
          setActiveTab((prev) => (prev === 'reservations' ? 'borrowed' : prev));
        }
      } else {
        setData(EMPTY_LIBRARY_DATA);
      }
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      toast.error(err?.message || 'Failed to load library records.');
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadData();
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

  const clearanceDisplay = useMemo(() => {
    if (loading && !data.noDues) {
      return {
        title: 'Checking...',
        subtitle: 'Verifying clearance status',
        titleClass: 'text-muted',
      };
    }
    if (!data.noDues) {
      return {
        title: 'Unavailable',
        subtitle: 'Refresh to retry',
        titleClass: 'text-muted',
      };
    }
    if (data.noDues.isCleared) {
      return {
        title: 'Cleared — No Dues',
        subtitle: 'Zero unreturned books & fines',
        titleClass: 'text-success',
      };
    }
    const unpaidTotal = Number(data.noDues.unpaidFinesTotal || 0);
    const unreturnedCount = Number(data.noDues.unreturnedBooksCount || 0);
    if (unpaidTotal > 0) {
      return {
        title: `₹${formatCurrency(unpaidTotal)} Fine Due`,
        subtitle:
          unreturnedCount > 0
            ? `${unreturnedCount} book${unreturnedCount === 1 ? '' : 's'} checked out`
            : 'Pending fine clearance',
        titleClass: 'text-danger',
      };
    }
    if (unreturnedCount > 0) {
      return {
        title: `${unreturnedCount} Book${unreturnedCount === 1 ? '' : 's'} Checked Out`,
        subtitle: 'Zero unpaid fines',
        titleClass: 'text-warning',
      };
    }
    return {
      title: 'Cleared — No Dues',
      subtitle: 'Zero pending dues',
      titleClass: 'text-success',
    };
  }, [loading, data.noDues]);

  return (
    <div className="content">
      {/* Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col md>
          <h3 className="page-title mb-1 fw-bold">School Library — Borrowed Books &amp; Dues</h3>
          <p className="text-muted small mb-0">
            View your currently borrowed books, past borrowing history, fines, and library clearance
            status. Book issuing, returns, and renewals are handled by the school librarian.
          </p>
        </Col>
        <Col md="auto" className="d-flex align-items-center gap-2 flex-wrap">
          {data.member ? (
            <div className="d-flex flex-column align-items-md-end">
              <Badge bg="primary" className="px-3 py-2">
                Library Card: {data.member.library_card_no}
                {data.member.policy_name ? ` (${data.member.policy_name})` : ''}
              </Badge>
              <small className="text-muted mt-1">
                Limit: {data.member.max_books_allowed || 0} books &middot;{' '}
                {data.member.max_loan_days || 0} days loan
              </small>
            </div>
          ) : (
            !loading && (
              <Badge bg="light" text="dark" className="border px-3 py-2">
                No Library Card Issued Yet
              </Badge>
            )
          )}
          <Button variant="outline-primary" size="sm" onClick={loadData} disabled={loading}>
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
          <Card className="border-0 shadow-sm h-100 mb-0">
            <Card.Body>
              <div className="text-muted small mb-1">Currently Borrowed</div>
              <h4 className="fw-bold mb-0 text-primary">
                {activeCirculations.length}
                {data.member?.max_books_allowed ? (
                  <span className="text-muted fw-normal"> / {data.member.max_books_allowed}</span>
                ) : null}
              </h4>
              {overdueCount > 0 ? (
                <small className="text-danger fw-semibold">{overdueCount} overdue</small>
              ) : (
                <small className="text-muted">Active checked-out books</small>
              )}
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6}>
          <Card className="border-0 shadow-sm h-100 mb-0">
            <Card.Body>
              <div className="text-muted small mb-1">Past Loans &amp; History</div>
              <h4 className="fw-bold mb-0 text-dark">{historyCirculations.length}</h4>
              <small className="text-muted">Returned, damaged or lost history</small>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6}>
          <Card className="border-0 shadow-sm h-100 mb-0">
            <Card.Body>
              <div className="text-muted small mb-1">Unpaid Fines / Damages</div>
              <h4 className={`fw-bold mb-0 ${unpaidFinesTotal > 0 ? 'text-danger' : 'text-success'}`}>
                ₹{formatCurrency(unpaidFinesTotal)}
              </h4>
              <small className="text-muted">
                {unpaidFines.length > 0
                  ? `${unpaidFines.length} pending issue${unpaidFines.length === 1 ? '' : 's'}`
                  : 'No pending dues'}
              </small>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6}>
          <Card className="border-0 shadow-sm h-100 mb-0">
            <Card.Body>
              <div className="text-muted small mb-1">Library Clearance Status</div>
              <h5 className={`fw-bold mb-0 ${clearanceDisplay.titleClass}`}>
                {clearanceDisplay.title}
              </h5>
              {clearanceDisplay.subtitle && (
                <small className="text-muted">{clearanceDisplay.subtitle}</small>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Prominent Alert Card for Pending Fines / Damages */}
      {unpaidFines.length > 0 && (
        <Card className="border-danger shadow-sm mb-4">
          <Card.Header className="bg-white border-bottom border-danger py-3">
            <Card.Title as="h5" className="mb-1 fw-bold text-danger">
              Book Problems, Damages &amp; Pending Fines
            </Card.Title>
            <Alert variant="warning" className="mb-0 mt-2 py-2">
              <i className="ti ti-alert-triangle me-2"></i>
              Please review the librarian remarks below and settle any pending library dues at the
              school library desk or office.
            </Alert>
          </Card.Header>
          <Card.Body className="p-0">
            <Table hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr className="small text-muted text-uppercase">
                  <th>Issue Type</th>
                  <th>Book &amp; Accession</th>
                  <th>Problem / Librarian Remarks</th>
                  <th className="text-end">Balance Due</th>
                  <th>Status</th>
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
                        <Badge bg={typeMeta.bg} text={typeMeta.text}>
                          {typeMeta.label}
                        </Badge>
                        {fine.fine_no && (
                          <small className="d-block text-muted mt-1">{fine.fine_no}</small>
                        )}
                      </td>
                      <td>
                        <span className="fw-semibold text-dark d-block">
                          {fine.book_title || '-'}
                        </span>
                        <small className="text-primary">{fine.accession_no || '-'}</small>
                      </td>
                      <td className="small text-dark">{remarkText}</td>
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
                        <Badge bg={statusMeta.bg} text={statusMeta.text}>
                          {statusMeta.label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      )}

      {/* Main Tabbed Read-Only Card */}
      <Card className="border-0 shadow-sm">
        <Card.Body>
          <Tabs
            id="teacher-library-tabs"
            activeKey={activeTab}
            onSelect={(k) => k && setActiveTab(k)}
            className="mb-3"
          >
            {/* Tab 1: Currently Borrowed */}
            <Tab eventKey="borrowed" title={`Currently Borrowed (${activeCirculations.length})`}>
              <Table hover responsive className="align-middle mb-0">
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
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading borrowed books...
                      </td>
                    </tr>
                  ) : activeCirculations.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-5 text-muted">
                        No books are currently borrowed.
                      </td>
                    </tr>
                  ) : (
                    activeCirculations.map((c) => {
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
                            <Badge bg={statusMeta.bg} text={statusMeta.text}>
                              {statusMeta.label}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Tab>

            {/* Tab 2: Past Borrowed History */}
            <Tab eventKey="history" title={`Past Borrowed History (${historyCirculations.length})`}>
              <Table hover responsive className="align-middle mb-0">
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
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading past borrowing history...
                      </td>
                    </tr>
                  ) : historyCirculations.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-5 text-muted">
                        No past borrowed book history yet.
                      </td>
                    </tr>
                  ) : (
                    historyCirculations.map((c) => {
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
                            <Badge bg={condMeta.bg} text={condMeta.text}>
                              {condMeta.label}
                            </Badge>
                          </td>
                          <td>
                            <Badge bg={statusMeta.bg} text={statusMeta.text}>
                              {statusMeta.label}
                            </Badge>
                          </td>
                          <td className="small">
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
            </Tab>

            {/* Tab 3: Damages & Fines */}
            <Tab eventKey="fines" title={`Damages & Fines (${(data.fines || []).length})`}>
              <Table hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted text-uppercase">
                    <th>Issue Type</th>
                    <th>Book &amp; Reference</th>
                    <th>Problem / Librarian Remarks</th>
                    <th className="text-end">Assessed</th>
                    <th className="text-end">Paid / Waived</th>
                    <th className="text-end">Balance Due</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading damages &amp; fines...
                      </td>
                    </tr>
                  ) : (data.fines || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-5 text-muted">
                        No book damage, lost book, or overdue fine records.
                      </td>
                    </tr>
                  ) : (
                    (data.fines || []).map((fine) => {
                      const typeMeta = getFineTypeMeta(fine.fine_type);
                      const statusMeta = getFineStatusMeta(fine);
                      const remarkText = fine.remarks || fine.circulation_remarks || '-';
                      return (
                        <tr key={fine.id}>
                          <td>
                            <Badge bg={typeMeta.bg} text={typeMeta.text}>
                              {typeMeta.label}
                            </Badge>
                            {fine.fine_no && (
                              <small className="d-block text-muted mt-1">{fine.fine_no}</small>
                            )}
                          </td>
                          <td>
                            <span className="fw-semibold text-dark d-block">
                              {fine.book_title || '-'}
                            </span>
                            <small className="text-primary">{fine.accession_no || '-'}</small>
                          </td>
                          <td className="small">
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
                            <Badge bg={statusMeta.bg} text={statusMeta.text}>
                              {statusMeta.label}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
              {unpaidFines.length > 0 && (
                <Alert variant="info" className="mt-3 mb-0 py-2">
                  <i className="ti ti-info-circle me-2"></i>
                  Please settle pending library fines directly at the school library desk or office.
                </Alert>
              )}
            </Tab>

            {/* Conditional Read-Only Tab 4: Librarian-Queued Reservations (only shown if any exist) */}
            {data.reservations.length > 0 && (
              <Tab eventKey="reservations" title={`Reservations (${data.reservations.length})`}>
                <Table hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted text-uppercase">
                      <th>Reservation No.</th>
                      <th>Book Title</th>
                      <th>Campus Library</th>
                      <th>Status</th>
                      <th className="text-center">Queue Pos.</th>
                      <th>Allocated Copy</th>
                      <th>Hold Expires</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.reservations.map((r) => {
                      const statusMeta = getReservationBadgeMeta(r.reservation_status);
                      return (
                        <tr key={r.id}>
                          <td className="fw-semibold text-dark">{r.reservation_no || '-'}</td>
                          <td>
                            <span className="fw-semibold text-dark d-block">
                              {r.book_title || '-'}
                            </span>
                            {r.isbn_13 && <small className="text-muted">ISBN: {r.isbn_13}</small>}
                          </td>
                          <td className="small">{r.library_name || '-'}</td>
                          <td>
                            <Badge bg={statusMeta.bg}>{statusMeta.label}</Badge>
                          </td>
                          <td className="text-center small">
                            {r.queue_position ? `#${r.queue_position}` : '-'}
                          </td>
                          <td className="small">
                            {r.allocated_accession_no ? (
                              <span className="text-primary fw-medium">
                                {r.allocated_accession_no}
                              </span>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                          </td>
                          <td className="small">{formatDateTime(r.hold_expires_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </Tab>
            )}
          </Tabs>
        </Card.Body>
      </Card>
    </div>
  );
};

export default TeacherLibrary;
