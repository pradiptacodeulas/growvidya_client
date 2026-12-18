import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import {
  fetchLibraryFineByIdApi,
  settleOrWaiveLibraryFineApi,
  fetchLibraryOptionsApi,
} from '../../../api/adminLibrary.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { openLibraryFineReceiptInTab } from '../../../pdf/libraryAndPayrollPdf';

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

const getFineStatusVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'PAID') return 'success';
  if (s === 'WAIVED') return 'info';
  if (s === 'PARTIAL') return 'warning';
  return 'danger';
};

const getInvoiceStatusVariant = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'paid') return 'success';
  if (s === 'partial') return 'warning';
  if (s === 'pending verification') return 'info';
  return 'danger';
};

const FineDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEditFine = can('library/fines', 'edit');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  const [fine, setFine] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');
  const [paymentMethods, setPaymentMethods] = useState([]);

  // Inline panels (no modals): 'PAY' | 'WAIVE' | null
  const [activeAction, setActiveAction] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [payForm, setPayForm] = useState({
    amount: '',
    payment_method: '',
    reference_no: '',
    remarks: '',
  });

  const [waiveForm, setWaiveForm] = useState({
    amount: '',
    waiver_reason: '',
  });

  const [branchVersion, setBranchVersion] = useState(0);

  const reqSeq = useRef(0);
  const submittingRef = useRef(false);

  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setFine(null);
    setLoadError('');
    setLoading(isValidId);
    setActiveAction(null);
  }

  useEffect(() => {
    let active = true;
    fetchLibraryOptionsApi()
      .then((res) => {
        if (!active) return;
        const raw = res?.data?.paymentMethods || [];
        const norm = Array.isArray(raw)
          ? raw.map((x) => (typeof x === 'object' && x !== null ? x.code : x)).filter(Boolean)
          : [];
        setPaymentMethods(norm);
      })
      .catch(() => {
        if (active) setPaymentMethods([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadFine = useCallback(async () => {
    if (!isValidId) {
      setFine(null);
      setLoadError('Invalid library fine identifier.');
      setLoading(false);
      return;
    }
    const seq = ++reqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryFineByIdApi(decodedId);
      if (seq !== reqSeq.current) return;
      setFine(res?.data || null);
    } catch (err) {
      if (seq !== reqSeq.current) return;
      setFine(null);
      setLoadError(err?.message || 'Library fine not found.');
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadFine();
    }, 0);
    return () => clearTimeout(t);
  }, [loadFine, branchVersion]);

  useEffect(() => {
    const onBranchChange = () => {
      setActiveAction(null);
      setFine(null);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const remainingBalance = useMemo(() => {
    if (!fine) return 0;
    const assessed = Number(fine.assessed_amount ?? fine.fine_amount ?? 0);
    const paid = Number(fine.paid_amount ?? 0);
    const waived = Number(fine.waived_amount ?? 0);
    return Number(Math.max(0, assessed - paid - waived).toFixed(2));
  }, [fine]);

  const handleBack = () => navigate('/admin/library/fines');

  const handleTogglePay = () => {
    setPayForm({
      amount: remainingBalance > 0 ? remainingBalance.toFixed(2) : '',
      payment_method: paymentMethods[0] || '',
      reference_no: '',
      remarks: '',
    });
    setActiveAction((prev) => (prev === 'PAY' ? null : 'PAY'));
  };

  const handleToggleWaive = () => {
    setWaiveForm({
      amount: remainingBalance > 0 ? remainingBalance.toFixed(2) : '',
      waiver_reason: '',
    });
    setActiveAction((prev) => (prev === 'WAIVE' ? null : 'WAIVE'));
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!fine || submitting || submittingRef.current) return;
    const amt = Number(payForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.warning('Payment amount must be greater than zero.');
      return;
    }
    if (amt > remainingBalance + 0.001) {
      toast.warning(
        `Payment amount cannot exceed the remaining balance (${formatCurrency(remainingBalance)}).`
      );
      return;
    }

    try {
      submittingRef.current = true;
      setSubmitting(true);
      await settleOrWaiveLibraryFineApi(fine.id, {
        action: 'PAY',
        amount: amt,
        payment_method: payForm.payment_method.trim() || undefined,
        reference_no: payForm.reference_no.trim() || undefined,
        remarks: payForm.remarks.trim() || undefined,
      });
      toast.success(`Collected ${formatCurrency(amt)} towards ${fine.fine_no}.`);
      setActiveAction(null);
      await loadFine();
    } catch (err) {
      toast.error(err?.message || 'Failed to record fine payment.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleWaiveSubmit = async (e) => {
    e.preventDefault();
    if (!fine || submitting || submittingRef.current) return;
    const amt = Number(waiveForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.warning('Waiver amount must be greater than zero.');
      return;
    }
    if (amt > remainingBalance + 0.001) {
      toast.warning(
        `Waiver amount cannot exceed the remaining balance (${formatCurrency(remainingBalance)}).`
      );
      return;
    }
    const cleanWaiverReason = waiveForm.waiver_reason.trim();
    if (!cleanWaiverReason) {
      toast.warning('Please enter a valid waiver reason.');
      return;
    }

    try {
      submittingRef.current = true;
      setSubmitting(true);
      await settleOrWaiveLibraryFineApi(fine.id, {
        action: 'WAIVE',
        amount: amt,
        waiver_reason: cleanWaiverReason,
      });
      toast.success(`Waived ${formatCurrency(amt)} on ${fine.fine_no}.`);
      setActiveAction(null);
      await loadFine();
    } catch (err) {
      toast.error(err?.message || 'Failed to waive library fine.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading && !fine) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading library fine details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!fine) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Library Fine Not Found:</strong>{' '}
            {loadError || 'This fine record does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Fines
          </Button>
        </Alert>
      </div>
    );
  }

  const isSettleable =
    remainingBalance > 0 && !['PAID', 'WAIVED'].includes(String(fine.fine_status || '').toUpperCase());
  const isPendingVerification =
    String(fine.invoice_status || '').toLowerCase() === 'pending verification';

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
                <span>{fine.fine_no}</span>
                <Badge
                  bg={getFineStatusVariant(fine.fine_status)}
                  text={String(fine.fine_status || '').toUpperCase() === 'PARTIAL' ? 'dark' : undefined}
                >
                  {formatLabel(fine.fine_status)}
                </Badge>
                <Badge bg="light" text="dark" className="border">
                  {formatLabel(fine.fine_type)}
                </Badge>
              </h3>
              <div className="text-muted">Library Fine Assessment, Settlement &amp; Fee Sync</div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              onClick={async () => {
                try {
                  await openLibraryFineReceiptInTab(fine);
                } catch (err) {
                  console.error('Failed to open library fine receipt PDF:', err);
                  toast.error('Failed to open fine receipt PDF.');
                }
              }}
            >
              <i className="ti ti-file-type-pdf me-1"></i>Fine Receipt PDF
            </Button>
            {isSettleable && Boolean(fine.fee_invoice_id) && (
              <Button
                variant="primary"
                onClick={() =>
                  navigate(`/admin/fees/invoices/view/${encodeParam(fine.fee_invoice_id)}`)
                }
              >
                Collect in Fees Management
              </Button>
            )}
            {isSettleable && canEditFine && (
              <>
                {!fine.fee_invoice_id && (
                  <Button
                    variant={activeAction === 'PAY' ? 'secondary' : 'success'}
                    disabled={submitting || isPendingVerification}
                    title="Collect Fine Payment"
                    onClick={handleTogglePay}
                  >
                    {activeAction === 'PAY' ? 'Cancel Payment' : 'Collect Payment'}
                  </Button>
                )}
                <Button
                  variant={activeAction === 'WAIVE' ? 'secondary' : 'outline-info'}
                  disabled={submitting || isPendingVerification}
                  title={
                    isPendingVerification
                      ? 'Linked Fee Invoice is Pending Verification'
                      : 'Waive Fine'
                  }
                  onClick={handleToggleWaive}
                >
                  {activeAction === 'WAIVE' ? 'Cancel Waiver' : 'Waive Fine'}
                </Button>
              </>
            )}
            <Button variant="outline-secondary" onClick={loadFine} disabled={loading}>
              {loading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
          </Stack>
        </Col>
      </Row>

      {isPendingVerification ? (
        <Alert variant="warning" className="mb-4 d-flex align-items-start gap-2">
          <i className="ti ti-alert-triangle"></i>
          <div>
            The linked Student Fee Invoice (<strong>{fine.invoice_no}</strong>) currently has a
            payment <strong>Pending Verification</strong>. Waivers are paused until that fee payment
            is verified or rejected in the Fees Management module.
          </div>
        </Alert>
      ) : (
        isSettleable &&
        Boolean(fine.fee_invoice_id) && (
          <Alert variant="info" className="mb-4 d-flex align-items-start gap-2">
            <i className="ti ti-info-circle"></i>
            <div>
              This student fine is linked to Fee Invoice{' '}
              <strong>{fine.invoice_no || `#${fine.fee_invoice_id}`}</strong>. Collect payment from{' '}
              <strong>Fees Management</strong> (or Parent App) — payment status automatically
              syncs back here and updates No-Dues Clearance.
            </div>
          </Alert>
        )
      )}

      {/* Inline Collect Payment Card (Non-invoiced Teacher/Staff fines only) */}
      {activeAction === 'PAY' && isSettleable && canEditFine && !fine.fee_invoice_id && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Collect Fine Payment (Max: {formatCurrency(remainingBalance)})
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handlePaySubmit}>
              <Row className="g-3">
                <Col md={3}>
                  <Form.Group controlId="payFineAmount">
                    <Form.Label className="fw-semibold">
                      Payment Amount (₹) <span className="text-danger">*</span>
                    </Form.Label>
                    <InputGroup>
                      <InputGroup.Text>₹</InputGroup.Text>
                      <Form.Control
                        type="number"
                        min="0.01"
                        max={remainingBalance}
                        step="0.01"
                        required
                        disabled={submitting}
                        value={payForm.amount}
                        onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                      />
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="payFineMethod">
                    <Form.Label className="fw-semibold">Payment Method</Form.Label>
                    <Form.Control
                      type="text"
                      list="lib-payment-methods-list"
                      maxLength={50}
                      placeholder="e.g. Cash, UPI, Card"
                      disabled={submitting}
                      value={payForm.payment_method}
                      onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                    />
                    {paymentMethods.length > 0 && (
                      <datalist id="lib-payment-methods-list">
                        {paymentMethods.map((pm) => (
                          <option key={pm} value={pm} />
                        ))}
                      </datalist>
                    )}
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="payFineRef">
                    <Form.Label className="fw-semibold">Reference / Receipt No.</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={100}
                      placeholder="Optional UTR / Ref"
                      disabled={submitting}
                      value={payForm.reference_no}
                      onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="payFineRemarks">
                    <Form.Label className="fw-semibold">Remarks</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={255}
                      placeholder="Optional notes"
                      disabled={submitting}
                      value={payForm.remarks}
                      onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} className="d-flex justify-content-end gap-2">
                  <Button
                    variant="outline-secondary"
                    type="button"
                    disabled={submitting}
                    onClick={() => setActiveAction(null)}
                  >
                    Cancel
                  </Button>
                  <Button variant="success" type="submit" disabled={submitting}>
                    {submitting && <Spinner animation="border" size="sm" className="me-2" />}
                    Confirm Payment
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        </Card>
      )}

      {/* Inline Waive Fine Card (No Modal) */}
      {activeAction === 'WAIVE' && isSettleable && canEditFine && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Waive Library Fine (Max: {formatCurrency(remainingBalance)})
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleWaiveSubmit}>
              <Row className="g-3 align-items-end">
                <Col md={3}>
                  <Form.Group controlId="waiveFineAmount">
                    <Form.Label className="fw-semibold">
                      Waiver Amount (₹) <span className="text-danger">*</span>
                    </Form.Label>
                    <InputGroup>
                      <InputGroup.Text>₹</InputGroup.Text>
                      <Form.Control
                        type="number"
                        min="0.01"
                        max={remainingBalance}
                        step="0.01"
                        required
                        disabled={submitting}
                        value={waiveForm.amount}
                        onChange={(e) => setWaiveForm({ ...waiveForm, amount: e.target.value })}
                      />
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="waiveFineReason">
                    <Form.Label className="fw-semibold">
                      Waiver Reason <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={255}
                      required
                      placeholder="Approval reason for waiving this fine..."
                      disabled={submitting}
                      value={waiveForm.waiver_reason}
                      onChange={(e) =>
                        setWaiveForm({ ...waiveForm, waiver_reason: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={3} className="d-flex justify-content-end gap-2">
                  <Button
                    variant="outline-secondary"
                    type="button"
                    disabled={submitting}
                    onClick={() => setActiveAction(null)}
                  >
                    Cancel
                  </Button>
                  <Button variant="info" type="submit" disabled={submitting}>
                    {submitting && <Spinner animation="border" size="sm" className="me-2" />}
                    Confirm Waiver
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        </Card>
      )}

      {/* Financial Summary Cards */}
      <Row className="g-3 mb-4">
        {[
          { label: 'Assessed Amount', value: formatCurrency(fine.assessed_amount), variant: 'dark' },
          { label: 'Paid Amount', value: formatCurrency(fine.paid_amount), variant: 'success' },
          { label: 'Waived Amount', value: formatCurrency(fine.waived_amount), variant: 'info' },
          {
            label: 'Remaining Balance',
            value: formatCurrency(remainingBalance),
            variant: remainingBalance > 0 ? 'danger' : 'success',
          },
        ].map((item) => (
          <Col sm={6} lg={3} key={item.label}>
            <Card className="shadow-sm h-100">
              <Card.Body>
                <div className="text-muted small">{item.label}</div>
                <h4 className={`mb-0 fw-bold text-${item.variant}`}>{item.value}</h4>
              </Card.Body>
            </Card>
          </Col>
        ))}
      </Row>

      {/* Fine Overview Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Fine Assessment Details
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={4}>
              <div className="text-muted small">Library Member</div>
              <div className="fw-semibold">
                {fine.member_id ? (
                  <Link
                    to={`/admin/library/details/member/${encodeParam(fine.member_id)}`}
                    className="text-decoration-none"
                  >
                    {fine.member_name || `Member #${fine.member_id}`}
                  </Link>
                ) : (
                  fine.member_name || '-'
                )}
              </div>
              <small className="text-muted d-block">
                {fine.library_card_no} ({formatLabel(fine.member_type)})
                {fine.identifier_info ? ` • ${fine.identifier_info}` : ''}
              </small>
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Related Loan &amp; Book</div>
              <div className="fw-semibold">
                {fine.circulation_id ? (
                  <Link
                    to={`/admin/library/details/circulation/${encodeParam(fine.circulation_id)}`}
                    className="text-decoration-none"
                  >
                    {fine.circulation_no || `Loan #${fine.circulation_id}`}
                  </Link>
                ) : (
                  'Manual Fine (No Loan)'
                )}
              </div>
              {fine.book_title && (
                <small className="text-muted d-block">
                  {fine.book_title}
                  {fine.accession_no ? ` (${fine.accession_no})` : ''}
                </small>
              )}
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Campus Branch &amp; Created Date</div>
              <div className="fw-semibold">{fine.branch_name || '-'}</div>
              <small className="text-muted d-block">Assessed: {formatDate(fine.created_at)}</small>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Overdue Days</div>
              <div className="fw-semibold">{fine.overdue_days ?? 0} Day(s)</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Waived By</div>
              <div className="fw-semibold">{fine.waived_by_name || '-'}</div>
            </Col>

            <Col sm={12} md={6}>
              <div className="text-muted small">Waiver Reason</div>
              <div className="fw-semibold">{fine.waiver_reason || '-'}</div>
            </Col>

            {fine.remarks && (
              <Col xs={12}>
                <div className="text-muted small">Remarks</div>
                <div>{fine.remarks}</div>
              </Col>
            )}
          </Row>
        </Card.Body>
      </Card>

      {/* Linked 1:1 Student Fee Invoice Card */}
      {fine.fee_invoice_id && fine.invoice_no && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Linked 1:1 Student Fee Invoice
            </Card.Title>
            <Button
              variant="outline-primary"
              size="sm"
              onClick={() =>
                navigate(`/admin/fees/invoices/view/${encodeParam(fine.fee_invoice_id)}`)
              }
            >
              Open Fee Invoice
            </Button>
          </Card.Header>
          <Card.Body>
            <Row className="g-3">
              <Col sm={6} md={3}>
                <div className="text-muted small">Invoice No.</div>
                <div className="fw-bold text-primary">{fine.invoice_no}</div>
                <small className="text-muted">{fine.invoice_title}</small>
              </Col>
              <Col sm={6} md={2}>
                <div className="text-muted small">Invoice Status</div>
                <Badge bg={getInvoiceStatusVariant(fine.invoice_status)}>
                  {fine.invoice_status}
                </Badge>
              </Col>
              <Col sm={6} md={2}>
                <div className="text-muted small">Subtotal / Waiver</div>
                <div className="fw-semibold">{formatCurrency(fine.invoice_subtotal)}</div>
                <small className="text-info">
                  Concession: {formatCurrency(fine.invoice_concession_amount)}
                </small>
              </Col>
              <Col sm={6} md={2}>
                <div className="text-muted small">Net Total / Paid</div>
                <div className="fw-semibold">{formatCurrency(fine.invoice_total_amount)}</div>
                <small className="text-success">
                  Paid: {formatCurrency(fine.invoice_paid_amount)}
                </small>
              </Col>
              <Col sm={6} md={3}>
                <div className="text-muted small">Invoice Due / Due Date</div>
                <div className="fw-bold text-danger">
                  {formatCurrency(fine.invoice_due_amount)}
                </div>
                <small className="text-muted">Due: {formatDate(fine.invoice_due_date)}</small>
              </Col>
            </Row>
          </Card.Body>
        </Card>
      )}
    </div>
  );
};

export default FineDetails;
