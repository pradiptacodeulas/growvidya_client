import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  ButtonGroup,
  Card,
  Col,
  Form,
  InputGroup,
  Pagination,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import Table from 'react-bootstrap/Table';
import { Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryAuditDetailsApi,
  fetchLibraryOptionsApi,
} from '../../../api/adminLibrary.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';
import { exportAuditMemberLedgerToExcel } from '../../../utils/excelExport.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
};

const formatDate = (val) => {
  if (!val) return '-';
  const str = String(val).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(val);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatCurrency = (val) => `₹${Number(val || 0).toFixed(2)}`;

const formatLabel = (code) =>
  String(code || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

const getScanBadgeVariant = (res) => {
  const s = String(res || '').toUpperCase();
  if (s === 'PRESENT') return 'success';
  if (s === 'MISSING') return 'danger';
  if (s === 'DAMAGED_FOUND' || s === 'MISPLACED_SHELF') return 'warning';
  return 'secondary';
};

const getLoanBadgeVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'RETURNED') return 'success';
  if (s === 'OVERDUE' || s === 'LOST_REPORTED') return 'danger';
  if (s === 'ISSUED') return 'info';
  return 'secondary';
};

const ServerPaginationFooter = ({ pagination, loading, onPageChange, onLimitChange, label }) => {
  const total = Number(pagination?.total || 0);
  const page = Number(pagination?.page || 1);
  const limit = Number(pagination?.limit || 10);
  const totalPages = Number(pagination?.totalPages || 1);
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);
  const pages = getPaginationRange(page, totalPages);

  return (
    <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
      <Stack direction="horizontal" gap={2} className="text-muted flex-wrap">
        <span>
          Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
          <strong>{total}</strong> {label}
        </span>
        <span className="text-muted">|</span>
        <span>Rows:</span>
        <Form.Select
          className="w-auto"
          value={limit}
          disabled={loading}
          aria-label={`Rows per page for ${label}`}
          onChange={(e) => onLimitChange(Number(e.target.value))}
        >
          {PAGE_SIZE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </Form.Select>
      </Stack>

      <Pagination className="mb-0">
        <Pagination.Prev
          disabled={loading || page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        />
        {pages.map((p, idx) =>
          p === '...' ? (
            <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
          ) : (
            <Pagination.Item
              key={p}
              active={p === page}
              disabled={loading}
              onClick={() => onPageChange(p)}
            >
              {p}
            </Pagination.Item>
          )
        )}
        <Pagination.Next
          disabled={loading || page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        />
      </Pagination>
    </Card.Footer>
  );
};

const AuditDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  const [auditData, setAuditData] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [tableLoading, setTableLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);

  // Dynamic schema options
  const [loanStatuses, setLoanStatuses] = useState([]);
  const [scanResults, setScanResults] = useState([]);

  // Member Borrowing Ledger filters & pagination
  const [circSearchInput, setCircSearchInput] = useState('');
  const [circSearch, setCircSearch] = useState('');
  const [circStatusFilter, setCircStatusFilter] = useState(null);
  const [circQuickFilter, setCircQuickFilter] = useState('ALL');
  const [circPage, setCircPage] = useState(1);
  const [circLimit, setCircLimit] = useState(10);

  // Physical Copies Verification Breakdown filters & pagination
  const [copySearchInput, setCopySearchInput] = useState('');
  const [copySearch, setCopySearch] = useState('');
  const [copyStatusFilter, setCopyStatusFilter] = useState(null);
  const [copyPage, setCopyPage] = useState(1);
  const [copyLimit, setCopyLimit] = useState(10);

  const [branchVersion, setBranchVersion] = useState(0);

  const reqSeq = useRef(0);
  const loadedKeyRef = useRef(null);
  const exportingRef = useRef(false);
  const circSearchMountedRef = useRef(false);
  const copySearchMountedRef = useRef(false);

  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setAuditData(null);
    setLoadError('');
    setLoading(isValidId);
    setCircSearchInput('');
    setCircSearch('');
    setCircStatusFilter(null);
    setCircQuickFilter('ALL');
    setCircPage(1);
    setCopySearchInput('');
    setCopySearch('');
    setCopyStatusFilter(null);
    setCopyPage(1);
  }

  useEffect(() => {
    loadedKeyRef.current = null;
  }, [rawId]);

  useEffect(() => {
    let active = true;
    fetchLibraryOptionsApi()
      .then((res) => {
        if (!active) return;
        const norm = (arr) =>
          Array.isArray(arr)
            ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x))
            : [];
        setLoanStatuses(norm(res?.data?.loanStatuses));
        setScanResults(norm(res?.data?.scanResults));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!circSearchMountedRef.current) {
      circSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = circSearchInput.trim();
    const t = setTimeout(() => {
      setCircSearch((prev) => {
        if (prev !== trimmed) {
          setCircPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [circSearchInput]);

  useEffect(() => {
    if (!copySearchMountedRef.current) {
      copySearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = copySearchInput.trim();
    const t = setTimeout(() => {
      setCopySearch((prev) => {
        if (prev !== trimmed) {
          setCopyPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [copySearchInput]);

  const loadAuditDetails = useCallback(async () => {
    if (!isValidId) {
      setAuditData(null);
      setLoadError('Invalid stock audit identifier.');
      setLoading(false);
      return;
    }
    const seq = ++reqSeq.current;
    const key = `${decodedId}:${branchVersion}`;
    const isInitial = loadedKeyRef.current !== key;
    try {
      if (isInitial) setLoading(true);
      else setTableLoading(true);
      setLoadError('');
      const res = await fetchLibraryAuditDetailsApi(decodedId, {
        circ_page: circPage,
        circ_limit: circLimit,
        circ_search: circSearch || undefined,
        circ_status: circStatusFilter?.id || undefined,
        circ_quick_filter: circQuickFilter !== 'ALL' ? circQuickFilter : undefined,
        copy_page: copyPage,
        copy_limit: copyLimit,
        copy_search: copySearch || undefined,
        copy_status: copyStatusFilter?.id || undefined,
      });
      if (seq !== reqSeq.current) return;
      loadedKeyRef.current = key;
      setAuditData(res?.data || null);
    } catch (err) {
      if (seq !== reqSeq.current) return;
      if (isInitial) setAuditData(null);
      setLoadError(err?.message || 'Failed to load stock audit details.');
    } finally {
      if (seq === reqSeq.current) {
        setLoading(false);
        setTableLoading(false);
      }
    }
  }, [
    decodedId,
    isValidId,
    branchVersion,
    circPage,
    circLimit,
    circSearch,
    circStatusFilter,
    circQuickFilter,
    copyPage,
    copyLimit,
    copySearch,
    copyStatusFilter,
  ]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadAuditDetails();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAuditDetails]);

  useEffect(() => {
    const onBranchChange = () => {
      loadedKeyRef.current = null;
      setAuditData(null);
      setCircPage(1);
      setCopyPage(1);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const loanStatusOptions = useMemo(
    () => loanStatuses.map((s) => ({ id: s, label: formatLabel(s) })),
    [loanStatuses]
  );
  const scanResultOptions = useMemo(
    () => scanResults.map((s) => ({ id: s, label: formatLabel(s) })),
    [scanResults]
  );

  const handleBack = () => navigate('/admin/library/audits');

  const handleExportExcel = async () => {
    if (!auditData?.audit || !isValidId || exportingExcel || exportingRef.current) return;
    try {
      exportingRef.current = true;
      setExportingExcel(true);
      const res = await fetchLibraryAuditDetailsApi(decodedId, {
        circ_page: 1,
        circ_limit: 500,
        circ_search: circSearch || undefined,
        circ_status: circStatusFilter?.id || undefined,
        circ_quick_filter: circQuickFilter !== 'ALL' ? circQuickFilter : undefined,
      });
      const fullData = res?.data || auditData;
      const logs = Array.isArray(fullData?.circulationLogs)
        ? fullData.circulationLogs
        : auditData.circulationLogs || [];
      if (logs.length === 0) {
        toast.info('No member borrowing records available to export.');
        return;
      }
      exportAuditMemberLedgerToExcel({
        audit: fullData.audit || auditData.audit,
        summaryMetrics: fullData.summaryMetrics || auditData.summaryMetrics || {},
        logs,
      });
      const totalMatched = Number(fullData?.circulationPagination?.total || logs.length);
      if (totalMatched > logs.length) {
        toast.warning(
          `Exported the latest ${logs.length} of ${totalMatched} matching records (500-row export limit).`
        );
      } else {
        toast.success(`Exported ${logs.length} member ledger record(s) to Excel.`);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to export audit ledger to Excel.');
    } finally {
      exportingRef.current = false;
      setExportingExcel(false);
    }
  };

  if (loading && !auditData) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading stock verification report...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!auditData?.audit) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Stock Audit Not Found:</strong>{' '}
            {loadError || 'This stock verification audit does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Audits
          </Button>
        </Alert>
      </div>
    );
  }

  const { audit, summaryMetrics = {}, copyItems = [], copyPagination, circulationLogs = [], circulationPagination } = auditData;

  return (
    <div className="content">
      {/* Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <Stack direction="horizontal" gap={2} className="flex-wrap align-items-center">
            <Button variant="outline-secondary" onClick={handleBack}>
              Back
            </Button>
            <div>
              <h3 className="mb-0 fw-bold d-inline-flex align-items-center gap-2 flex-wrap">
                <span>{audit.audit_no}</span>
                {audit.audit_status && (
                  <Badge bg={audit.audit_status === 'COMPLETED' ? 'success' : 'info'}>
                    {formatLabel(audit.audit_status)}
                  </Badge>
                )}
              </h3>
              <div className="text-muted">
                {audit.library_name}
                {audit.library_code ? ` (${audit.library_code})` : ''} &mdash; Shelf Stock
                Verification Report ({formatDate(audit.audit_date)})
              </div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button variant="success" onClick={handleExportExcel} disabled={exportingExcel}>
              {exportingExcel && <Spinner animation="border" size="sm" className="me-2" />}
              {exportingExcel ? 'Exporting...' : 'Export Ledger (Excel)'}
            </Button>
            <Button
              variant="outline-secondary"
              onClick={loadAuditDetails}
              disabled={loading || tableLoading}
            >
              {loading || tableLoading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
          </Stack>
        </Col>
      </Row>

      {loadError && (
        <Alert variant="danger">
          <i className="ti ti-alert-circle me-2"></i>
          {loadError}
        </Alert>
      )}

      {/* Audit Summary Overview & KPI Cards */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Audit Summary
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3 mb-3">
            <Col sm={6} md={3}>
              <div className="text-muted small">Campus Library</div>
              <div className="fw-semibold">
                {audit.library_id ? (
                  <Link
                    to={`/admin/library/details/library/${encodeParam(audit.library_id)}`}
                    className="text-decoration-none"
                  >
                    {audit.library_name}
                  </Link>
                ) : (
                  audit.library_name || '-'
                )}
              </div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Audit Date</div>
              <div className="fw-semibold">{formatDate(audit.audit_date)}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Conducted By</div>
              <div className="fw-semibold">
                {audit.conducted_by_name || audit.started_by_name || '-'}
              </div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Shelf Reconciliation</div>
              <Stack direction="horizontal" gap={1} className="flex-wrap">
                <Badge bg="primary">{audit.total_expected_copies ?? 0} Expected</Badge>
                <Badge bg="success">{audit.total_scanned_copies ?? 0} Found</Badge>
                <Badge bg="danger">{audit.total_missing_copies ?? 0} Missing</Badge>
              </Stack>
            </Col>
            {audit.remarks && (
              <Col xs={12}>
                <div className="text-muted small">Remarks</div>
                <div>{audit.remarks}</div>
              </Col>
            )}
          </Row>

          <Row className="g-3 border-top pt-3">
            {[
              { label: 'Total Library Loans', value: summaryMetrics.totalLoansCount ?? 0, variant: 'primary' },
              { label: 'Active Issued', value: summaryMetrics.activeLoansCount ?? 0, variant: 'info' },
              { label: 'Overdue Loans', value: summaryMetrics.overdueLoansCount ?? 0, variant: 'danger' },
              { label: 'Lost Reported', value: summaryMetrics.lostLoansCount ?? 0, variant: 'danger' },
              {
                label: 'Fines Assessed / Balance',
                value: `${formatCurrency(summaryMetrics.totalFinesAssessed)} / ${formatCurrency(
                  summaryMetrics.totalFinesBalance
                )}`,
                variant: Number(summaryMetrics.totalFinesBalance || 0) > 0 ? 'danger' : 'success',
              },
            ].map((stat) => (
              <Col sm={6} lg key={stat.label}>
                <div className="border rounded p-2 h-100 bg-light">
                  <div className="text-muted small">{stat.label}</div>
                  <div className={`fw-bold text-${stat.variant}`}>{stat.value}</div>
                </div>
              </Col>
            ))}
          </Row>
        </Card.Body>
      </Card>

      {/* Member Borrowing, Return & Fine Ledger Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Library Member Borrowing &amp; Fine Ledger
              </Card.Title>
            </Col>
            <Col xs={12} xl={8}>
              <Row className="g-2 align-items-center justify-content-xl-end">
                <Col xs="auto">
                  <ButtonGroup size="sm">
                    {[
                      { id: 'ALL', label: 'All' },
                      { id: 'ACTIVE', label: 'Active' },
                      { id: 'OVERDUE', label: 'Overdue' },
                      { id: 'LOST', label: 'Lost' },
                      { id: 'FINED', label: 'Fined' },
                      { id: 'RETURNED', label: 'Returned' },
                    ].map((qf) => (
                      <Button
                        key={qf.id}
                        variant={circQuickFilter === qf.id ? 'primary' : 'outline-secondary'}
                        onClick={() => {
                          setCircQuickFilter(qf.id);
                          setCircPage(1);
                        }}
                      >
                        {qf.label}
                      </Button>
                    ))}
                  </ButtonGroup>
                </Col>
                <Col sm={4} md={3}>
                  <Typeahead
                    id="audit-circ-status-filter"
                    clearButton
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={loanStatusOptions}
                    selected={circStatusFilter ? [circStatusFilter] : []}
                    placeholder="Loan status..."
                    onChange={(sel) => {
                      setCircStatusFilter(sel[0] || null);
                      setCircPage(1);
                    }}
                  />
                </Col>
                <Col sm={6} md={4}>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-search"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="text"
                      placeholder="Search loan, copy, book, member..."
                      value={circSearchInput}
                      onChange={(e) => setCircSearchInput(e.target.value)}
                    />
                    {circSearchInput && (
                      <Button
                        variant="outline-secondary"
                        title="Clear search"
                        onClick={() => setCircSearchInput('')}
                      >
                        <i className="ti ti-x"></i>
                      </Button>
                    )}
                  </InputGroup>
                </Col>
              </Row>
            </Col>
          </Row>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead>
              <tr>
                <th>Loan No. / Copy</th>
                <th>Book Title</th>
                <th>Member</th>
                <th>Issued / Due</th>
                <th>Returned</th>
                <th className="text-end">Fine (Assessed / Bal)</th>
                <th className="text-center">Status</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {tableLoading && circulationLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" className="me-2" />
                    Loading borrowing ledger...
                  </td>
                </tr>
              ) : circulationLogs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    No matching borrowing ledger records found.
                  </td>
                </tr>
              ) : (
                circulationLogs.map((log) => {
                  const isLost =
                    log.loan_status === 'LOST_REPORTED' || log.return_condition === 'LOST';
                  const fineStatuses = String(log.fine_statuses || '')
                    .split(',')
                    .map((s) => s.trim().toUpperCase())
                    .filter(Boolean);
                  const allFinesSettled =
                    fineStatuses.length > 0 &&
                    fineStatuses.every((st) => st === 'PAID' || st === 'WAIVED');

                  return (
                    <tr key={log.id}>
                      <td>
                        <Link
                          to={`/admin/library/details/circulation/${encodeParam(log.id)}`}
                          className="fw-semibold text-decoration-none d-block"
                        >
                          {log.circulation_no}
                        </Link>
                        <small className="text-primary">{log.accession_no}</small>
                      </td>
                      <td>
                        {log.book_id ? (
                          <Link
                            to={`/admin/library/details/book/${encodeParam(log.book_id)}`}
                            className="fw-semibold text-decoration-none"
                          >
                            {log.book_title}
                          </Link>
                        ) : (
                          log.book_title
                        )}
                        <small className="text-muted d-block">{log.category_name}</small>
                      </td>
                      <td>
                        <div className="fw-semibold">{log.member_name}</div>
                        <small className="text-muted">
                          {log.library_card_no}
                          {log.class_name
                            ? ` • Class ${log.class_name}${
                                log.section_name ? `-${log.section_name}` : ''
                              }`
                            : ''}
                        </small>
                      </td>
                      <td>
                        <div>Issued: {formatDate(log.issued_at)}</div>
                        <small
                          className={
                            Number(log.days_past_due || 0) > 0 && !log.returned_at
                              ? 'text-danger fw-semibold'
                              : 'text-muted'
                          }
                        >
                          Due: {formatDate(log.due_date)}
                        </small>
                      </td>
                      <td>
                        {isLost ? (
                          <Badge bg="danger">Lost — Not Returned</Badge>
                        ) : log.returned_at ? (
                          <span className="text-success fw-semibold">
                            {formatDate(log.returned_at)}
                          </span>
                        ) : (
                          <Badge bg="warning" text="dark">
                            Not Returned
                          </Badge>
                        )}
                      </td>
                      <td className="text-end">
                        {Number(log.fine_assessed || 0) > 0 ? (
                          <div>
                            <div className="fw-semibold">{formatCurrency(log.fine_assessed)}</div>
                            <small
                              className={
                                allFinesSettled || Number(log.fine_balance || 0) <= 0
                                  ? 'text-success'
                                  : 'text-danger fw-semibold'
                              }
                            >
                              Bal: {formatCurrency(log.fine_balance)}
                            </small>
                          </div>
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </td>
                      <td className="text-center">
                        <Badge bg={getLoanBadgeVariant(log.loan_status)}>
                          {formatLabel(log.loan_status)}
                        </Badge>
                      </td>
                      <td className="text-end">
                        <Button
                          variant="outline-primary"
                          size="sm"
                          title="View Circulation Loan Details"
                          onClick={() =>
                            navigate(`/admin/library/details/circulation/${encodeParam(log.id)}`)
                          }
                        >
                          <i className="ti ti-eye"></i>
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>
        <ServerPaginationFooter
          pagination={circulationPagination}
          loading={tableLoading}
          onPageChange={setCircPage}
          onLimitChange={(sz) => {
            setCircLimit(sz);
            setCircPage(1);
          }}
          label="borrowing records"
        />
      </Card>

      {/* Physical Copies Verification Breakdown Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Physical Copies Verification Breakdown
              </Card.Title>
            </Col>
            <Col md={7} lg={6}>
              <Row className="g-2 justify-content-end">
                <Col sm={5}>
                  <Typeahead
                    id="audit-copy-scan-filter"
                    clearButton
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={scanResultOptions}
                    selected={copyStatusFilter ? [copyStatusFilter] : []}
                    placeholder="Filter scan result..."
                    onChange={(sel) => {
                      setCopyStatusFilter(sel[0] || null);
                      setCopyPage(1);
                    }}
                  />
                </Col>
                <Col sm={7}>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-search"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="text"
                      placeholder="Search accession, barcode, book, category..."
                      value={copySearchInput}
                      onChange={(e) => setCopySearchInput(e.target.value)}
                    />
                    {copySearchInput && (
                      <Button
                        variant="outline-secondary"
                        title="Clear search"
                        onClick={() => setCopySearchInput('')}
                      >
                        <i className="ti ti-x"></i>
                      </Button>
                    )}
                  </InputGroup>
                </Col>
              </Row>
            </Col>
          </Row>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead>
              <tr>
                <th>Accession / Barcode</th>
                <th>Book Title &amp; Category</th>
                <th>Rack / Shelf</th>
                <th className="text-center">Expected Status</th>
                <th className="text-center">Scan Result</th>
                <th className="text-center">Current Status</th>
                <th className="text-center">Borrows</th>
              </tr>
            </thead>
            <tbody>
              {tableLoading && copyItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" className="me-2" />
                    Loading scanned copies...
                  </td>
                </tr>
              ) : copyItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    No matching physical copy verification rows found.
                  </td>
                </tr>
              ) : (
                copyItems.map((cp) => (
                  <tr key={cp.id}>
                    <td>
                      <div className="fw-bold text-primary">{cp.accession_no}</div>
                      {cp.barcode_code && (
                        <small className="text-muted">BC: {cp.barcode_code}</small>
                      )}
                    </td>
                    <td>
                      <Link
                        to={`/admin/library/details/book/${encodeParam(cp.book_id)}`}
                        className="fw-semibold text-decoration-none"
                      >
                        {cp.book_title}
                      </Link>
                      <small className="text-muted d-block">{cp.category_name}</small>
                    </td>
                    <td>
                      {cp.rack_code ? `Rack ${cp.rack_code} / ${cp.shelf_code || '-'}` : '-'}
                    </td>
                    <td className="text-center">
                      <Badge bg="light" text="dark" className="border">
                        {formatLabel(cp.expected_status)}
                      </Badge>
                    </td>
                    <td className="text-center">
                      <Badge
                        bg={getScanBadgeVariant(cp.scan_result)}
                        text={
                          ['DAMAGED_FOUND', 'MISPLACED_SHELF'].includes(cp.scan_result)
                            ? 'dark'
                            : undefined
                        }
                      >
                        {formatLabel(cp.scan_result)}
                      </Badge>
                    </td>
                    <td className="text-center">
                      <Badge bg="light" text="dark" className="border">
                        {formatLabel(cp.current_availability_status)}
                      </Badge>
                    </td>
                    <td className="text-center fw-semibold">{cp.copy_borrow_count ?? 0}</td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>
        <ServerPaginationFooter
          pagination={copyPagination}
          loading={tableLoading}
          onPageChange={setCopyPage}
          onLimitChange={(sz) => {
            setCopyLimit(sz);
            setCopyPage(1);
          }}
          label="physical copies"
        />
      </Card>
    </div>
  );
};

export default AuditDetails;
