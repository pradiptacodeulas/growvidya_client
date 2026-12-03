import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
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
import Table from 'react-bootstrap/Table';
import { Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryCirculationByIdApi,
  renewLibraryLoanApi,
  returnLibraryBookApi,
  fetchLibraryOptionsApi,
} from '../../../api/adminLibrary.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
};

const formatStatusLabel = (code) =>
  String(code || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

const formatDate = (val) => {
  if (!val) return '-';
  const str = String(val).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(val);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (val) => {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getLoanBadgeVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'RETURNED') return 'success';
  if (s === 'OVERDUE' || s === 'LOST_REPORTED') return 'danger';
  if (s === 'ISSUED') return 'info';
  return 'secondary';
};

const getFineBadgeVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'PAID') return 'success';
  if (s === 'WAIVED') return 'info';
  if (s === 'PARTIAL') return 'warning';
  return 'danger';
};

const CirculationDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEditCirculation = can('library/circulation', 'edit');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  // Core circulation loan state
  const [loan, setLoan] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');

  // Dynamic return conditions from API
  const [returnConditions, setReturnConditions] = useState([]);

  // Inline action panels (no modals): 'renew' | 'return' | null
  const [activeAction, setActiveAction] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [renewRemarks, setRenewRemarks] = useState('');
  const [returnForm, setReturnForm] = useState({
    return_condition: '',
    damage_fine_amount: '',
    remarks: '',
  });

  const [branchVersion, setBranchVersion] = useState(0);

  // Sequence & double-submit guards
  const loanReqSeq = useRef(0);
  const submittingRef = useRef(false);

  // Reset state cleanly when route :id changes
  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setLoan(null);
    setLoadError('');
    setLoading(isValidId);
    setActiveAction(null);
    setRenewRemarks('');
  }

  const loadSchemaOptions = useCallback(async () => {
    try {
      const optRes = await fetchLibraryOptionsApi();
      const raw = optRes?.data?.returnConditions || [];
      const norm = Array.isArray(raw)
        ? raw.map((x) => (typeof x === 'object' && x !== null ? x.code : x))
        : [];
      setReturnConditions(norm);
      const defaultCond = norm.includes('GOOD') ? 'GOOD' : norm[0] || '';
      setReturnForm((prev) => ({
        ...prev,
        return_condition: prev.return_condition || defaultCond,
      }));
    } catch (err) {
      toast.error(err?.message || 'Failed to load return condition options.');
    }
  }, []);

  const loadLoan = useCallback(async () => {
    if (!isValidId) {
      setLoan(null);
      setLoadError('Invalid circulation loan identifier.');
      setLoading(false);
      return;
    }
    const seq = ++loanReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryCirculationByIdApi(decodedId);
      if (seq !== loanReqSeq.current) return;
      setLoan(res?.data || null);
    } catch (err) {
      if (seq !== loanReqSeq.current) return;
      setLoan(null);
      setLoadError(err?.message || 'Circulation loan not found.');
    } finally {
      if (seq === loanReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadSchemaOptions();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSchemaOptions]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadLoan();
    }, 0);
    return () => clearTimeout(t);
  }, [loadLoan, branchVersion]);

  useEffect(() => {
    const onBranchChange = () => {
      setActiveAction(null);
      setLoan(null);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const returnConditionOptions = useMemo(
    () => returnConditions.map((c) => ({ id: c, label: formatStatusLabel(c) })),
    [returnConditions]
  );

  const selectedReturnCondition = useMemo(() => {
    if (!returnForm.return_condition) return [];
    const found = returnConditionOptions.find((o) => o.id === returnForm.return_condition);
    return found
      ? [found]
      : [{ id: returnForm.return_condition, label: formatStatusLabel(returnForm.return_condition) }];
  }, [returnForm.return_condition, returnConditionOptions]);

  const handleBack = () => {
    navigate('/admin/library/circulation');
  };

  const handleToggleRenew = () => {
    setRenewRemarks('');
    setActiveAction((prev) => (prev === 'renew' ? null : 'renew'));
  };

  const handleToggleReturn = () => {
    const defaultCond = returnConditions.includes('GOOD') ? 'GOOD' : returnConditions[0] || '';
    setReturnForm({
      return_condition: defaultCond,
      damage_fine_amount: '',
      remarks: '',
    });
    setActiveAction((prev) => (prev === 'return' ? null : 'return'));
  };

  const handleRenewSubmit = async (e) => {
    e.preventDefault();
    if (!loan || submitting || submittingRef.current) return;
    try {
      submittingRef.current = true;
      setSubmitting(true);
      await renewLibraryLoanApi(loan.id, {
        remarks: renewRemarks.trim() || undefined,
      });
      toast.success('Loan renewed successfully.');
      setActiveAction(null);
      setRenewRemarks('');
      await loadLoan();
    } catch (err) {
      toast.error(err?.message || 'Failed to renew loan.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    if (!loan || submitting || submittingRef.current) return;
    if (!returnForm.return_condition) {
      toast.warning('Please select a return condition.');
      return;
    }
    try {
      submittingRef.current = true;
      setSubmitting(true);
      const payload = {
        return_condition: returnForm.return_condition,
        remarks: returnForm.remarks.trim() || undefined,
      };
      const isDamagedOrLost = ['DAMAGED', 'LOST'].includes(
        String(returnForm.return_condition || '').toUpperCase()
      );
      if (isDamagedOrLost && returnForm.damage_fine_amount !== '') {
        const parsedFine = Number(returnForm.damage_fine_amount);
        if (!Number.isFinite(parsedFine) || parsedFine < 0) {
          toast.warning('Damage / Lost fine amount must be zero or greater.');
          return;
        }
        payload.damage_fine_amount = parsedFine;
      }
      const res = await returnLibraryBookApi(loan.id, payload);
      const assessedFine = Number(res?.data?.fine_amount || 0);
      toast.success(
        assessedFine > 0
          ? `Book return processed. Fine assessed: ₹${assessedFine.toFixed(2)}.`
          : 'Book return processed successfully.'
      );
      setActiveAction(null);
      await loadLoan();
    } catch (err) {
      toast.error(err?.message || 'Failed to process book return.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading && !loan) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading circulation loan details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!loan) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Circulation Loan Not Found:</strong>{' '}
            {loadError || 'This circulation loan does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Circulation
          </Button>
        </Alert>
      </div>
    );
  }

  const effectiveStatus = loan.effective_loan_status || loan.loan_status;
  const isActiveLoan =
    !loan.returned_at && (effectiveStatus === 'ISSUED' || effectiveStatus === 'OVERDUE');
  const isOverdue = effectiveStatus === 'OVERDUE';
  const renewalsUsed = Number(loan.renewal_count || 0);
  const maxRenewals = Number(loan.max_renewals || 0);
  const canRenewThis =
    isActiveLoan &&
    !isOverdue &&
    renewalsUsed < maxRenewals &&
    String(loan.membership_status || '').toUpperCase() === 'ACTIVE';
  const renewals = Array.isArray(loan.renewals) ? loan.renewals : [];
  const fines = Array.isArray(loan.fines) ? loan.fines : [];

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
                <span>{loan.circulation_no || loan.loan_no}</span>
                <Badge bg={getLoanBadgeVariant(effectiveStatus)}>
                  {formatStatusLabel(effectiveStatus)}
                </Badge>
              </h3>
              <div className="text-muted">Circulation Loan Details, Renewal Audit &amp; Fines</div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            {isActiveLoan && canEditCirculation && (
              <>
                <Button
                  variant={activeAction === 'return' ? 'secondary' : 'outline-success'}
                  onClick={handleToggleReturn}
                  disabled={submitting}
                >
                  {activeAction === 'return' ? 'Cancel Return' : 'Return Book'}
                </Button>
                <Button
                  variant={activeAction === 'renew' ? 'secondary' : 'outline-info'}
                  onClick={handleToggleRenew}
                  disabled={submitting || !canRenewThis}
                  title={
                    isOverdue
                      ? 'Overdue loans cannot be renewed; please return the book first'
                      : loan.membership_status !== 'ACTIVE'
                      ? `Member is ${loan.membership_status}`
                      : renewalsUsed >= maxRenewals
                      ? 'Maximum renewals reached'
                      : 'Renew Loan'
                  }
                >
                  {activeAction === 'renew' ? 'Cancel Renew' : 'Renew Loan'}
                </Button>
              </>
            )}
            <Button variant="outline-secondary" onClick={loadLoan} disabled={loading}>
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

      {/* Inline Renew Loan Card (No Modal) */}
      {activeAction === 'renew' && isActiveLoan && canEditCirculation && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Renew Circulation Loan
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleRenewSubmit}>
              <Row className="g-3 align-items-end">
                <Col md={8}>
                  <Form.Group controlId="renewLoanRemarks">
                    <Form.Label className="fw-semibold">Renewal Remarks (Optional)</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={255}
                      placeholder="Optional note for this renewal..."
                      disabled={submitting}
                      value={renewRemarks}
                      onChange={(e) => setRenewRemarks(e.target.value)}
                    />
                    <Form.Text className="text-muted">
                      Extends due date by {loan.renewal_days ?? 0} day(s) ({renewalsUsed}/
                      {maxRenewals} renewals used).
                    </Form.Text>
                  </Form.Group>
                </Col>
                <Col md={4} className="d-flex justify-content-end gap-2">
                  <Button
                    variant="outline-secondary"
                    type="button"
                    onClick={() => setActiveAction(null)}
                    disabled={submitting}
                  >
                    Cancel
                  </Button>
                  <Button variant="info" type="submit" disabled={submitting}>
                    {submitting && <Spinner animation="border" size="sm" className="me-2" />}
                    Confirm Renewal
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        </Card>
      )}

      {/* Inline Return Book Card (No Modal) */}
      {activeAction === 'return' && isActiveLoan && canEditCirculation && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Process Book Return
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleReturnSubmit}>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="returnBookCondition">
                    <Form.Label className="fw-semibold">
                      Return Condition <span className="text-danger">*</span>
                    </Form.Label>
                    <Typeahead
                      id="circulation-return-condition"
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      disabled={submitting}
                      options={returnConditionOptions}
                      selected={selectedReturnCondition}
                      placeholder="Select return condition..."
                      onChange={(sel) =>
                        setReturnForm((prev) => ({
                          ...prev,
                          return_condition: sel[0]?.id || '',
                        }))
                      }
                    />
                  </Form.Group>
                </Col>

                {['DAMAGED', 'LOST'].includes(
                  String(returnForm.return_condition || '').toUpperCase()
                ) && (
                  <Col md={3}>
                    <Form.Group controlId="returnDamageFine">
                      <Form.Label className="fw-semibold">
                        {String(returnForm.return_condition || '').toUpperCase() === 'LOST'
                          ? 'Replacement Fine (0 = Waive)'
                          : 'Damage Fine (Optional)'}
                      </Form.Label>
                      <InputGroup>
                        <InputGroup.Text>₹</InputGroup.Text>
                        <Form.Control
                          type="number"
                          min={0}
                          step="0.01"
                          placeholder={
                            String(returnForm.return_condition || '').toUpperCase() === 'LOST'
                              ? 'Leave blank for book price'
                              : '0.00'
                          }
                          disabled={submitting}
                          value={returnForm.damage_fine_amount}
                          onChange={(e) =>
                            setReturnForm({ ...returnForm, damage_fine_amount: e.target.value })
                          }
                        />
                      </InputGroup>
                    </Form.Group>
                  </Col>
                )}

                <Col
                  md={
                    ['DAMAGED', 'LOST'].includes(
                      String(returnForm.return_condition || '').toUpperCase()
                    )
                      ? 5
                      : 8
                  }
                >
                  <Form.Group controlId="returnRemarks">
                    <Form.Label className="fw-semibold">Return Remarks (Optional)</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={255}
                      placeholder="Condition notes or remarks..."
                      disabled={submitting}
                      value={returnForm.remarks}
                      onChange={(e) => setReturnForm({ ...returnForm, remarks: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} className="d-flex justify-content-end gap-2">
                  <Button
                    variant="outline-secondary"
                    type="button"
                    onClick={() => setActiveAction(null)}
                    disabled={submitting}
                  >
                    Cancel
                  </Button>
                  <Button variant="success" type="submit" disabled={submitting}>
                    {submitting && <Spinner animation="border" size="sm" className="me-2" />}
                    Confirm Return
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        </Card>
      )}

      {/* Loan Overview Summary Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Loan Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={4}>
              <div className="text-muted small">Book Title</div>
              <div className="fw-bold">
                {loan.book_id ? (
                  <Link
                    to={`/admin/library/details/book/${encodeParam(loan.book_id)}`}
                    className="text-decoration-none"
                  >
                    {loan.book_title}
                  </Link>
                ) : (
                  loan.book_title || '-'
                )}
              </div>
              {loan.isbn_13 && <small className="text-muted d-block">ISBN: {loan.isbn_13}</small>}
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Accession No. / Barcode</div>
              <div className="fw-semibold">
                {loan.accession_no || '-'}
                {loan.barcode_code ? ` / ${loan.barcode_code}` : ''}
              </div>
              {loan.copy_condition && (
                <small className="text-muted d-block">
                  Copy Condition: {formatStatusLabel(loan.copy_condition)}
                </small>
              )}
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Campus Library &amp; Branch</div>
              <div className="fw-semibold">
                {loan.library_id ? (
                  <Link
                    to={`/admin/library/details/library/${encodeParam(loan.library_id)}`}
                    className="text-decoration-none"
                  >
                    {loan.library_name}
                  </Link>
                ) : (
                  loan.library_name || '-'
                )}
              </div>
              {loan.branch_name && <small className="text-muted d-block">{loan.branch_name}</small>}
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Library Member</div>
              <div className="fw-semibold">
                {loan.member_id ? (
                  <Link
                    to={`/admin/library/details/member/${encodeParam(loan.member_id)}`}
                    className="text-decoration-none"
                  >
                    {loan.member_name}
                  </Link>
                ) : (
                  loan.member_name || '-'
                )}
              </div>
              <small className="text-muted d-block">
                {loan.library_card_no} ({formatStatusLabel(loan.member_type)})
              </small>
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Borrowing Policy</div>
              <div className="fw-semibold">{loan.policy_name || '-'}</div>
              <small className="text-muted d-block">
                Renewals: {renewalsUsed} / {maxRenewals} &bull; Fine: ₹
                {Number(loan.fine_per_day ?? 0).toFixed(2)}/day
              </small>
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Total Assessed Fine</div>
              <div className="fw-bold">
                {Number(loan.fine_amount || 0) > 0 ? (
                  <span className="text-danger">₹{Number(loan.fine_amount).toFixed(2)}</span>
                ) : (
                  <span className="text-success">₹0.00</span>
                )}
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Issued Date</div>
              <div className="fw-semibold">{formatDateTime(loan.issued_at)}</div>
              <small className="text-muted d-block">By: {loan.issued_by_name || '-'}</small>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Due Date</div>
              <div className={`fw-bold ${isOverdue ? 'text-danger' : ''}`}>
                {formatDate(loan.due_date)}
              </div>
              {isOverdue && Number(loan.current_days_past_due) > 0 && (
                <Badge bg="danger">{loan.current_days_past_due} day(s) overdue</Badge>
              )}
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Returned Date</div>
              <div className="fw-semibold">
                {loan.returned_at ? formatDateTime(loan.returned_at) : 'Not Returned Yet'}
              </div>
              {loan.returned_at && (
                <small className="text-muted d-block">To: {loan.returned_to_name || '-'}</small>
              )}
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Return Condition</div>
              <div className="fw-semibold">
                {loan.return_condition ? (
                  <Badge bg="light" text="dark" className="border">
                    {formatStatusLabel(loan.return_condition)}
                  </Badge>
                ) : (
                  '-'
                )}
              </div>
            </Col>

            {loan.remarks && (
              <Col xs={12}>
                <div className="text-muted small">Remarks</div>
                <div>{loan.remarks}</div>
              </Col>
            )}
          </Row>
        </Card.Body>
      </Card>

      {/* Renewal History Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Renewal History
          </Card.Title>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Old Due Date</th>
                <th>New Due Date</th>
                <th>Channel</th>
                <th>Renewed By</th>
                <th>Renewed At</th>
              </tr>
            </thead>
            <tbody>
              {renewals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-muted">
                    No renewals recorded for this loan.
                  </td>
                </tr>
              ) : (
                renewals.map((rn, idx) => (
                  <tr key={rn.id}>
                    <td>{idx + 1}</td>
                    <td>{formatDate(rn.old_due_date)}</td>
                    <td className="fw-semibold">{formatDate(rn.new_due_date)}</td>
                    <td>
                      <Badge bg="light" text="dark" className="border">
                        {formatStatusLabel(rn.renewal_channel)}
                      </Badge>
                    </td>
                    <td>{rn.renewed_by_name || '-'}</td>
                    <td>{formatDateTime(rn.renewed_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      {/* Assessed Fines Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Assessed Fines
          </Card.Title>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead>
              <tr>
                <th>Fine No.</th>
                <th>Fine Type</th>
                <th className="text-end">Assessed</th>
                <th className="text-end">Paid</th>
                <th className="text-end">Waived</th>
                <th className="text-end">Balance</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {fines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-muted">
                    No fines have been assessed on this loan.
                  </td>
                </tr>
              ) : (
                fines.map((fn) => (
                  <tr key={fn.id}>
                    <td className="fw-semibold text-primary">{fn.fine_no || '-'}</td>
                    <td>
                      <Badge bg="light" text="dark" className="border">
                        {formatStatusLabel(fn.fine_type)}
                      </Badge>
                    </td>
                    <td className="text-end fw-semibold">
                      ₹{Number(fn.assessed_amount ?? fn.fine_amount ?? 0).toFixed(2)}
                    </td>
                    <td className="text-end text-success fw-semibold">
                      ₹{Number(fn.paid_amount ?? 0).toFixed(2)}
                    </td>
                    <td className="text-end text-info fw-semibold">
                      ₹{Number(fn.waived_amount ?? 0).toFixed(2)}
                    </td>
                    <td className="text-end text-danger fw-semibold">
                      ₹{Number(fn.balance_amount ?? 0).toFixed(2)}
                    </td>
                    <td className="text-center">
                      <Badge
                        bg={getFineBadgeVariant(fn.fine_status)}
                        text={
                          String(fn.fine_status || '').toUpperCase() === 'PARTIAL'
                            ? 'dark'
                            : undefined
                        }
                      >
                        {formatStatusLabel(fn.fine_status)}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>
      </Card>
    </div>
  );
};

export default CirculationDetails;
