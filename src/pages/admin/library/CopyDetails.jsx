import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Alert, Badge, Button, Card, Col, Row, Spinner, Stack, Table } from 'react-bootstrap';
import { fetchBookCopyByIdApi } from '../../../api/adminLibrary.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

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
  String(code || '-')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

const getAvailabilityVariant = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'AVAILABLE':
      return 'success';
    case 'ISSUED':
      return 'primary';
    case 'RESERVED_HOLD':
      return 'info';
    case 'UNDER_REPAIR':
      return 'warning';
    case 'LOST':
    case 'WEEDED':
      return 'danger';
    default:
      return 'secondary';
  }
};

const getLoanVariant = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'RETURNED':
      return 'success';
    case 'OVERDUE':
    case 'LOST_REPORTED':
      return 'danger';
    case 'DAMAGED_RETURN':
      return 'warning';
    case 'ISSUED':
      return 'primary';
    default:
      return 'secondary';
  }
};

const getFineVariant = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'PAID':
      return 'success';
    case 'WAIVED':
      return 'info';
    case 'PARTIAL':
      return 'warning';
    default:
      return 'danger';
  }
};

const CopyDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  const [copy, setCopy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [branchVersion, setBranchVersion] = useState(0);
  const reqSeqRef = useRef(0);

  const loadCopy = useCallback(async () => {
    if (!isValidId) {
      setCopy(null);
      setLoadError('Invalid physical copy identifier.');
      setLoading(false);
      return;
    }
    const seq = ++reqSeqRef.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchBookCopyByIdApi(decodedId);
      if (seq !== reqSeqRef.current) return;
      setCopy(res?.data || null);
    } catch (err) {
      if (seq !== reqSeqRef.current) return;
      setCopy(null);
      const msg = err?.message || 'Failed to load physical book copy details.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === reqSeqRef.current) setLoading(false);
    }
  }, [decodedId, isValidId]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadCopy();
    }, 0);
    return () => clearTimeout(t);
  }, [loadCopy, branchVersion]);

  useEffect(() => {
    const onBranchChange = () => setBranchVersion((v) => v + 1);
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (copy?.book_id) {
      navigate(`/admin/library/details/book/${encodeParam(copy.book_id)}`);
    } else {
      navigate('/admin/library/catalog');
    }
  };

  if (loading && !copy) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading physical book copy details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!copy) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Book Copy Not Found:</strong>{' '}
            {loadError || 'This physical copy does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back
          </Button>
        </Alert>
      </div>
    );
  }

  const circulations = Array.isArray(copy.circulations) ? copy.circulations : [];
  const fines = Array.isArray(copy.fines) ? copy.fines : [];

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
                <span>{copy.accession_no}</span>
                <Badge
                  bg={getAvailabilityVariant(copy.availability_status)}
                  text={copy.availability_status === 'UNDER_REPAIR' ? 'dark' : undefined}
                >
                  {formatLabel(copy.availability_status)}
                </Badge>
              </h3>
              <div className="text-muted">
                {copy.book_title || 'Physical Book Copy'} — Accession Details &amp; Loan History
              </div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2}>
            {copy.book_id && (
              <Button
                variant="outline-primary"
                onClick={() => navigate(`/admin/library/details/book/${encodeParam(copy.book_id)}`)}
              >
                Open Book Title
              </Button>
            )}
            <Button variant="outline-secondary" onClick={loadCopy} disabled={loading}>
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

      {/* Summary Details */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Physical Copy Information
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col md={4}>
              <div className="text-muted small">Book Title</div>
              <div className="fw-semibold">
                {copy.book_id ? (
                  <Link to={`/admin/library/details/book/${encodeParam(copy.book_id)}`}>
                    {copy.book_title}
                  </Link>
                ) : (
                  copy.book_title || '-'
                )}
              </div>
              {copy.authors_list && <div className="text-muted small">{copy.authors_list}</div>}
            </Col>
            <Col md={4}>
              <div className="text-muted small">Accession No. / Barcode</div>
              <div className="fw-semibold text-primary">{copy.accession_no}</div>
              <div className="text-muted small">
                Barcode: {copy.barcode_code || '-'}
                {copy.rfid_epc ? ` • RFID: ${copy.rfid_epc}` : ''}
              </div>
            </Col>
            <Col md={4}>
              <div className="text-muted small">Campus Library &amp; Location</div>
              <div className="fw-semibold">
                {copy.library_name || '-'}
                {copy.branch_name ? ` (${copy.branch_name})` : ''}
              </div>
              <div className="text-muted small">
                Rack/Shelf:{' '}
                {copy.rack_code
                  ? `${copy.rack_code}${copy.shelf_label ? ` — ${copy.shelf_label}` : ''}`
                  : 'Unassigned'}
              </div>
            </Col>
            <Col md={3}>
              <div className="text-muted small">Condition</div>
              <div className="fw-semibold">{formatLabel(copy.copy_condition)}</div>
            </Col>
            <Col md={3}>
              <div className="text-muted small">Circulation Type</div>
              <div className="fw-semibold">
                {Number(copy.is_reference_only) === 1 ? 'Reference Only' : 'Circulating Copy'}
              </div>
            </Col>
            <Col md={3}>
              <div className="text-muted small">Purchase / Replacement Price</div>
              <div className="fw-semibold">
                {formatCurrency(copy.purchase_price ?? copy.replacement_price)}
              </div>
            </Col>
            <Col md={3}>
              <div className="text-muted small">Acquired Date</div>
              <div className="fw-semibold">{formatDate(copy.acquired_date)}</div>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Circulation History */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Circulation History
          </Card.Title>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Loan No.</th>
                <th>Member</th>
                <th>Issued</th>
                <th>Due Date</th>
                <th>Returned</th>
                <th className="text-center">Status</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {circulations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-muted py-4">
                    No circulation history recorded for this copy.
                  </td>
                </tr>
              ) : (
                circulations.map((ln) => {
                  const st = ln.effective_loan_status || ln.loan_status;
                  return (
                    <tr key={ln.id}>
                      <td className="fw-semibold">{ln.loan_no}</td>
                      <td>
                        <div className="fw-semibold">{ln.member_name || '-'}</div>
                        <div className="text-muted small">{ln.library_card_no || '-'}</div>
                      </td>
                      <td>{formatDate(ln.issued_at)}</td>
                      <td>{formatDate(ln.due_date)}</td>
                      <td>{ln.returned_at ? formatDate(ln.returned_at) : '-'}</td>
                      <td className="text-center">
                        <Badge
                          bg={getLoanVariant(st)}
                          text={String(st).toUpperCase() === 'DAMAGED_RETURN' ? 'dark' : undefined}
                        >
                          {formatLabel(st)}
                        </Badge>
                      </td>
                      <td className="text-end">
                        <Button
                          variant="outline-primary"
                          title="View Circulation Loan"
                          onClick={() =>
                            navigate(`/admin/library/details/circulation/${encodeParam(ln.id)}`)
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
      </Card>

      {/* Associated Fines */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Associated Fines
          </Card.Title>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Fine No.</th>
                <th>Member</th>
                <th>Type</th>
                <th className="text-end">Assessed</th>
                <th className="text-end">Balance</th>
                <th className="text-center">Status</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {fines.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-muted py-4">
                    No fines linked to this copy.
                  </td>
                </tr>
              ) : (
                fines.map((fn) => (
                  <tr key={fn.id}>
                    <td className="fw-semibold">{fn.fine_no}</td>
                    <td>
                      <div className="fw-semibold">{fn.member_name || '-'}</div>
                      <div className="text-muted small">{fn.library_card_no || '-'}</div>
                    </td>
                    <td>{formatLabel(fn.fine_type)}</td>
                    <td className="text-end">{formatCurrency(fn.assessed_amount)}</td>
                    <td className="text-end fw-bold">{formatCurrency(fn.balance_amount)}</td>
                    <td className="text-center">
                      <Badge
                        bg={getFineVariant(fn.fine_status)}
                        text={String(fn.fine_status).toUpperCase() === 'PARTIAL' ? 'dark' : undefined}
                      >
                        {formatLabel(fn.fine_status)}
                      </Badge>
                    </td>
                    <td className="text-end">
                      <Button
                        variant="outline-primary"
                        title="View Fine"
                        onClick={() => navigate(`/admin/library/details/fine/${encodeParam(fn.id)}`)}
                      >
                        <i className="ti ti-eye"></i>
                      </Button>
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

export default CopyDetails;
