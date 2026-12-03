import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Spinner } from 'react-bootstrap';
import {
  fetchStudentLibraryOverviewApi,
  fetchParentChildLibraryOverviewApi,
} from '../../../api/studentLibrary.api';

const EMPTY_LIBRARY_DATA = {
  studentId: null,
  isParentPortal: false,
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
      return { label: 'Borrowed', badgeClass: 'bg-primary-transparent text-primary border border-primary' };
    case 'OVERDUE':
      return { label: 'Overdue', badgeClass: 'bg-danger text-white' };
    case 'RETURNED':
      return { label: 'Returned', badgeClass: 'bg-success-transparent text-success border border-success' };
    case 'DAMAGED_RETURN':
      return { label: 'Returned Damaged', badgeClass: 'bg-danger-transparent text-danger border border-danger' };
    case 'LOST_REPORTED':
      return { label: 'Lost Reported', badgeClass: 'bg-dark text-white' };
    default:
      return { label: status || '-', badgeClass: 'bg-light text-dark border' };
  }
};

const getConditionMeta = (condition) => {
  switch (String(condition || '').toUpperCase()) {
    case 'GOOD':
      return { label: 'Good', badgeClass: 'bg-success-transparent text-success' };
    case 'FAIR':
      return { label: 'Fair', badgeClass: 'bg-info-transparent text-info' };
    case 'DAMAGED':
      return { label: 'Damaged', badgeClass: 'bg-danger-transparent text-danger' };
    case 'LOST':
      return { label: 'Lost', badgeClass: 'bg-dark text-white' };
    default:
      return { label: '-', badgeClass: 'bg-light text-muted' };
  }
};

const getFineTypeMeta = (fineType) => {
  switch (String(fineType || '').toUpperCase()) {
    case 'DAMAGE':
      return { label: 'Book Damaged', badgeClass: 'bg-danger-transparent text-danger border border-danger' };
    case 'LOST_BOOK':
      return { label: 'Book Lost', badgeClass: 'bg-dark text-white' };
    case 'OVERDUE':
      return { label: 'Late Return Fine', badgeClass: 'bg-warning-transparent text-warning border border-warning' };
    default:
      return { label: fineType || 'Library Fine', badgeClass: 'bg-light text-dark border' };
  }
};

const getFineStatusMeta = (fine) => {
  const invStatus = String(fine?.invoice_status || '').toLowerCase();
  const fineStatus = String(fine?.fine_status || '').toUpperCase();

  if (fineStatus === 'PAID') {
    return { label: 'Paid', badgeClass: 'bg-success text-white', isPendingVerification: false, isSettled: true };
  }
  if (fineStatus === 'WAIVED') {
    return { label: 'Waived', badgeClass: 'bg-info text-white', isPendingVerification: false, isSettled: true };
  }
  if (invStatus === 'pending verification' || invStatus === 'pending') {
    return {
      label: 'Pending Verification',
      badgeClass: 'bg-warning text-dark',
      isPendingVerification: true,
      isSettled: false,
    };
  }
  if (fineStatus === 'PARTIAL') {
    return { label: 'Partially Paid', badgeClass: 'bg-warning-transparent text-warning border border-warning', isPendingVerification: false, isSettled: false };
  }
  return { label: 'Unpaid', badgeClass: 'bg-danger text-white', isPendingVerification: false, isSettled: false };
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
  const location = useLocation();
  const navigate = useNavigate();
  const isParentRoute = location.pathname.startsWith('/parent');
  const parentActiveChild = useSelector((state) => state.parentAuth?.activeChild);
  const parentChildId = parentActiveChild?.id || '';

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('borrowed'); // 'borrowed' | 'history' | 'fines'
  const [data, setData] = useState({
    ...EMPTY_LIBRARY_DATA,
    isParentPortal: isParentRoute,
  });
  const reqSeqRef = useRef(0);

  const isParentPortal = isParentRoute || Boolean(data.isParentPortal);

  const loadData = useCallback(
    async ({ resetBeforeFetch = false } = {}) => {
      const seq = ++reqSeqRef.current;
      try {
        setLoading(true);
        if (resetBeforeFetch) {
          setData({ ...EMPTY_LIBRARY_DATA, isParentPortal: isParentRoute });
        }
        let res;
        if (isParentRoute) {
          res = await fetchParentChildLibraryOverviewApi(parentChildId);
        } else {
          res = await fetchStudentLibraryOverviewApi();
        }

        if (seq !== reqSeqRef.current) return;

        if (res?.data) {
          setData({
            studentId: res.data.studentId || null,
            isParentPortal: Boolean(res.data.isParentPortal),
            member: res.data.member || null,
            circulations: Array.isArray(res.data.circulations) ? res.data.circulations : [],
            activeCirculations: Array.isArray(res.data.activeCirculations) ? res.data.activeCirculations : [],
            historyCirculations: Array.isArray(res.data.historyCirculations) ? res.data.historyCirculations : [],
            fines: Array.isArray(res.data.fines) ? res.data.fines : [],
            noDues: res.data.noDues || null,
          });
        } else {
          setData({ ...EMPTY_LIBRARY_DATA, isParentPortal: isParentRoute });
        }
      } catch (err) {
        if (seq !== reqSeqRef.current) return;
        setData({ ...EMPTY_LIBRARY_DATA, isParentPortal: isParentRoute });
        toast.error(err?.message || 'Failed to load library records.');
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [isParentRoute, parentChildId]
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

  const handlePayFine = (fine) => {
    if (!isParentPortal) return;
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
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">School Library — Borrowed Books &amp; Dues</h3>
          <p className="text-muted small mb-0">
            {isParentPortal
              ? "Track your child's currently borrowed books, past borrowing history, and any book damage or fine dues. Book issuing and returns are managed by the school librarian."
              : 'View your currently borrowed books, past borrowing history, and library dues status. Book issuing, returns, and renewals are handled by the school librarian.'}
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          {data.member ? (
            <div className="d-flex flex-column align-items-md-end">
              <span className="badge bg-primary-transparent text-primary border border-primary px-3 py-2">
                <i className="ti ti-id-badge-2 me-1"></i>
                Library Card: {data.member.library_card_no}
              </span>
              <small className="text-muted mt-1">
                Limit: {data.member.max_books_allowed || 0} books &middot; {data.member.max_loan_days || 0} days loan
              </small>
            </div>
          ) : (
            !loading && (
              <span className="badge bg-light text-muted border px-3 py-2">
                <i className="ti ti-info-circle me-1"></i>
                No Library Card Issued Yet
              </span>
            )
          )}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="row g-3 mb-4">
        <div className="col-xl-3 col-sm-6">
          <div className="card border-0 shadow-sm mb-0 h-100">
            <div className="card-body d-flex align-items-center justify-content-between">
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
              <span className="avatar avatar-md bg-primary-transparent text-primary rounded-circle">
                <i className="ti ti-books"></i>
              </span>
            </div>
          </div>
        </div>

        <div className="col-xl-3 col-sm-6">
          <div className="card border-0 shadow-sm mb-0 h-100">
            <div className="card-body d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted small mb-1">Past Loans &amp; History</p>
                <h4 className="fw-bold mb-0 text-dark">{historyCirculations.length}</h4>
                <small className="text-muted">Returned, damaged or lost history</small>
              </div>
              <span className="avatar avatar-md bg-info-transparent text-info rounded-circle">
                <i className="ti ti-history"></i>
              </span>
            </div>
          </div>
        </div>

        <div className="col-xl-3 col-sm-6">
          <div className="card border-0 shadow-sm mb-0 h-100">
            <div className="card-body d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted small mb-1">Unpaid Fines / Damages</p>
                <h4 className={`fw-bold mb-0 ${unpaidFinesTotal > 0 ? 'text-danger' : 'text-success'}`}>
                  ₹{formatCurrency(unpaidFinesTotal)}
                </h4>
                <small className="text-muted">
                  {unpaidFines.length > 0
                    ? `${unpaidFines.length} pending issue${unpaidFines.length === 1 ? '' : 's'}`
                    : 'No pending dues'}
                </small>
              </div>
              <span className="avatar avatar-md bg-danger-transparent text-danger rounded-circle">
                <i className="ti ti-receipt-2"></i>
              </span>
            </div>
          </div>
        </div>

        <div className="col-xl-3 col-sm-6">
          <div className="card border-0 shadow-sm mb-0 h-100">
            <div className="card-body d-flex align-items-center justify-content-between">
              {loading && data.noDues === null ? (
                <>
                  <div>
                    <p className="text-muted small mb-1">TC Library No-Dues</p>
                    <h5 className="fw-bold mb-0 text-muted">Checking status...</h5>
                    <small className="text-muted">Verifying clearance status</small>
                  </div>
                  <span className="avatar avatar-md rounded-circle bg-light text-muted">
                    <i className="ti ti-clock"></i>
                  </span>
                </>
              ) : data.noDues === null ? (
                <>
                  <div>
                    <p className="text-muted small mb-1">TC Library No-Dues</p>
                    <h5 className="fw-bold mb-0 text-muted">Unavailable</h5>
                    <small className="text-muted">Refresh to retry</small>
                  </div>
                  <span className="avatar avatar-md rounded-circle bg-light text-muted">
                    <i className="ti ti-info-circle"></i>
                  </span>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-muted small mb-1">TC Library No-Dues</p>
                    <h5 className={`fw-bold mb-0 ${data.noDues.isCleared ? 'text-success' : 'text-warning'}`}>
                      {data.noDues.isCleared ? 'Cleared (No Dues)' : 'Pending Return / Fine'}
                    </h5>
                    <small className="text-muted">
                      {data.noDues.isCleared ? 'Eligible for TC clearance' : 'Clear books & fines first'}
                    </small>
                  </div>
                  <span
                    className={`avatar avatar-md rounded-circle ${
                      data.noDues.isCleared
                        ? 'bg-success-transparent text-success'
                        : 'bg-warning-transparent text-warning'
                    }`}
                  >
                    <i className={`ti ${data.noDues.isCleared ? 'ti-circle-check' : 'ti-alert-circle'}`}></i>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Prominent Alert Card for Pending Book Damages / Lost Books / Unpaid Fines */}
      {unpaidFines.length > 0 && (
        <div className="card border border-danger shadow-sm mb-4">
          <div className="card-header bg-danger-transparent border-bottom border-danger py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div className="d-flex align-items-center gap-2">
              <i className="ti ti-alert-triangle text-danger"></i>
              <div>
                <h5 className="card-title mb-0 fw-bold text-danger">
                  Book Problems, Damages &amp; Pending Fines ({unpaidFines.length})
                </h5>
                <small className="text-muted">
                  {isParentPortal
                    ? 'Please review the librarian remarks below and clear any pending fine via the Fees & Payments portal.'
                    : 'Please ask your parent/guardian to settle pending library fines via the Parent Portal or at the school office.'}
                </small>
              </div>
            </div>
            {isParentPortal && (
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={() => navigate('/parent/fees')}
              >
                Go to Fees &amp; Payments
              </button>
            )}
          </div>
          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted text-uppercase">
                    <th>Issue Type</th>
                    <th>Book &amp; Accession</th>
                    <th>Problem / Librarian Remarks</th>
                    <th className="text-end">Balance Due</th>
                    <th>Status</th>
                    {isParentPortal && <th className="text-end">Payment</th>}
                  </tr>
                </thead>
                <tbody>
                  {unpaidFines.map((fine) => {
                    const typeMeta = getFineTypeMeta(fine.fine_type);
                    const statusMeta = getFineStatusMeta(fine);
                    const remarkText = fine.remarks || fine.circulation_remarks || 'Assessed by school librarian.';
                    return (
                      <tr key={fine.id}>
                        <td>
                          <span className={`badge ${typeMeta.badgeClass}`}>{typeMeta.label}</span>
                          {fine.fine_no && (
                            <small className="d-block text-muted mt-1">{fine.fine_no}</small>
                          )}
                        </td>
                        <td>
                          <span className="fw-semibold text-dark d-block">{fine.book_title || '-'}</span>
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
                            {Number(fine.paid_amount) > 0 ? ` · Paid: ₹${formatCurrency(fine.paid_amount)}` : ''}
                            {Number(fine.waived_amount) > 0 ? ` · Waived: ₹${formatCurrency(fine.waived_amount)}` : ''}
                          </small>
                        </td>
                        <td>
                          <span className={`badge ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
                        </td>
                        {isParentPortal && (
                          <td className="text-end">
                            {statusMeta.isPendingVerification ? (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-warning text-dark"
                                onClick={() => navigate('/parent/fees')}
                              >
                                View Status
                              </button>
                            ) : fine.fee_invoice_id ? (
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                onClick={() => handlePayFine(fine)}
                              >
                                Pay Fine
                              </button>
                            ) : (
                              <span className="badge bg-light text-muted border">Pay at School Office</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Main Tabbed Card: Currently Borrowed | Past History | All Damages & Fines */}
      <div className="card border-0 shadow-sm">
        <div className="card-header bg-white border-bottom pt-3 pb-0">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <ul className="nav nav-tabs nav-tabs-bottom border-bottom-0 mb-0">
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link fw-semibold ${activeTab === 'borrowed' ? 'active text-primary' : 'text-muted'}`}
                  onClick={() => setActiveTab('borrowed')}
                >
                  Currently Borrowed ({activeCirculations.length})
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link fw-semibold ${activeTab === 'history' ? 'active text-primary' : 'text-muted'}`}
                  onClick={() => setActiveTab('history')}
                >
                  Past Borrowed History ({historyCirculations.length})
                </button>
              </li>
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link fw-semibold ${activeTab === 'fines' ? 'active text-primary' : 'text-muted'}`}
                  onClick={() => setActiveTab('fines')}
                >
                  Damages &amp; Fines ({(data.fines || []).length})
                  {unpaidFines.length > 0 && (
                    <span className="badge bg-danger ms-1">{unpaidFines.length}</span>
                  )}
                </button>
              </li>
            </ul>
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary mb-2"
              onClick={() => loadData()}
              disabled={loading}
            >
              {loading ? (
                <Spinner animation="border" size="sm" className="me-1" />
              ) : (
                <i className="ti ti-refresh me-1"></i>
              )}
              Refresh
            </button>
          </div>
        </div>

        <div className="card-body p-0">
          {/* Tab 1: Currently Borrowed */}
          {activeTab === 'borrowed' && (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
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
                      <td colSpan="5" className="text-center py-5 text-muted">
                        Loading borrowed books...
                      </td>
                    </tr>
                  ) : activeCirculations.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-5 text-muted">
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
                            <span className="fw-semibold text-dark d-block">{c.book_title || '-'}</span>
                            <small className="text-primary">{c.accession_no || '-'}</small>
                            {c.isbn && <small className="text-muted ms-2">ISBN: {c.isbn}</small>}
                          </td>
                          <td className="small">
                            <span className="d-block text-dark">{c.library_name || 'School Library'}</span>
                            <small className="text-muted">{c.loan_no || '-'}</small>
                          </td>
                          <td className="small">{formatDate(c.issue_date || c.issued_at)}</td>
                          <td className="small">
                            <span className="d-block fw-medium text-dark">{formatDate(c.due_date)}</span>
                            {dueHelper && <small className={dueHelper.className}>{dueHelper.text}</small>}
                          </td>
                          <td>
                            <span className={`badge ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Tab 2: Past Borrowed History */}
          {activeTab === 'history' && (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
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
                      <td colSpan="6" className="text-center py-5 text-muted">
                        Loading past borrowing history...
                      </td>
                    </tr>
                  ) : historyCirculations.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="text-center py-5 text-muted">
                        No past borrowed book history yet.
                      </td>
                    </tr>
                  ) : (
                    historyCirculations.map((c) => {
                      const statusMeta = getLoanStatusMeta(c.effective_loan_status || c.loan_status);
                      const condMeta = getConditionMeta(c.return_condition);
                      return (
                        <tr key={c.id}>
                          <td>
                            <span className="fw-semibold text-dark d-block">{c.book_title || '-'}</span>
                            <small className="text-primary">{c.accession_no || '-'}</small>
                            {c.loan_no && <small className="text-muted ms-2">{c.loan_no}</small>}
                          </td>
                          <td className="small">{formatDate(c.issue_date || c.issued_at)}</td>
                          <td className="small">{formatDate(c.return_date || c.returned_at)}</td>
                          <td>
                            <span className={`badge ${condMeta.badgeClass}`}>{condMeta.label}</span>
                          </td>
                          <td>
                            <span className={`badge ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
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
              </table>
            </div>
          )}

          {/* Tab 3: All Damages & Fines */}
          {activeTab === 'fines' && (
            <div>
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted text-uppercase">
                      <th>Issue Type</th>
                      <th>Book &amp; Reference</th>
                      <th>Problem / Librarian Remarks</th>
                      <th className="text-end">Assessed</th>
                      <th className="text-end">Paid / Waived</th>
                      <th className="text-end">Balance Due</th>
                      <th>Status</th>
                      {isParentPortal && <th className="text-end">Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={isParentPortal ? 8 : 7} className="text-center py-5 text-muted">
                          Loading damages &amp; fines...
                        </td>
                      </tr>
                    ) : (data.fines || []).length === 0 ? (
                      <tr>
                        <td colSpan={isParentPortal ? 8 : 7} className="text-center py-5 text-muted">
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
                              <span className={`badge ${typeMeta.badgeClass}`}>{typeMeta.label}</span>
                              {fine.fine_no && (
                                <small className="d-block text-muted mt-1">{fine.fine_no}</small>
                              )}
                            </td>
                            <td>
                              <span className="fw-semibold text-dark d-block">{fine.book_title || '-'}</span>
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
                            <td className="text-end small fw-medium">₹{formatCurrency(fine.assessed_amount)}</td>
                            <td className="text-end small">
                              <span className="text-success d-block">Paid: ₹{formatCurrency(fine.paid_amount)}</span>
                              {Number(fine.waived_amount) > 0 && (
                                <small className="text-info">Waived: ₹{formatCurrency(fine.waived_amount)}</small>
                              )}
                            </td>
                            <td className="text-end fw-bold">
                              <span className={Number(fine.balance_amount) > 0 ? 'text-danger' : 'text-success'}>
                                ₹{formatCurrency(fine.balance_amount)}
                              </span>
                            </td>
                            <td>
                              <span className={`badge ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
                            </td>
                            {isParentPortal && (
                              <td className="text-end">
                                {statusMeta.isSettled ? (
                                  <span className="text-muted small">Settled</span>
                                ) : statusMeta.isPendingVerification ? (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-warning text-dark"
                                    onClick={() => navigate('/parent/fees')}
                                  >
                                    View in Fees
                                  </button>
                                ) : fine.fee_invoice_id ? (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger"
                                    onClick={() => handlePayFine(fine)}
                                  >
                                    Pay Fine
                                  </button>
                                ) : (
                                  <span className="badge bg-light text-muted border">Pay at Office</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {!isParentPortal && unpaidFines.length > 0 && (
                <div className="p-3 bg-light border-top small text-muted">
                  <i className="ti ti-info-circle me-1 text-primary"></i>
                  Online fine payment is available from the <strong>Parent Portal</strong> or directly at the school office.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudentLibrary;
