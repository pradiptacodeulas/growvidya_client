import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import Table from 'react-bootstrap/Table';
import { fetchLibraryAcquisitionByIdApi } from '../../../api/adminLibrary.api';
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
  String(code || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

const getAcqStatusVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'RECEIVED') return 'success';
  if (s === 'PARTIALLY_RECEIVED' || s === 'ORDERED') return 'info';
  if (s === 'APPROVED') return 'primary';
  if (s === 'CANCELLED') return 'danger';
  return 'warning';
};

const getCopyStatusVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'AVAILABLE') return 'success';
  if (s === 'LOST' || s === 'WEEDED') return 'danger';
  return 'warning';
};

const AcquisitionDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  const [acq, setAcq] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');
  const [branchVersion, setBranchVersion] = useState(0);

  const reqSeq = useRef(0);

  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setAcq(null);
    setLoadError('');
    setLoading(isValidId);
  }

  const loadAcquisition = useCallback(async () => {
    if (!isValidId) {
      setAcq(null);
      setLoadError('Invalid acquisition batch identifier.');
      setLoading(false);
      return;
    }
    const seq = ++reqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryAcquisitionByIdApi(decodedId);
      if (seq !== reqSeq.current) return;
      setAcq(res?.data || null);
    } catch (err) {
      if (seq !== reqSeq.current) return;
      setAcq(null);
      setLoadError(err?.message || 'Acquisition batch not found.');
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadAcquisition();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAcquisition, branchVersion]);

  useEffect(() => {
    const onBranchChange = () => {
      setAcq(null);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const handleBack = () => navigate('/admin/library/acquisitions');

  if (loading && !acq) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading acquisition batch details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!acq) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Acquisition Batch Not Found:</strong>{' '}
            {loadError || 'This acquisition batch does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Acquisitions
          </Button>
        </Alert>
      </div>
    );
  }

  const items = Array.isArray(acq.items) ? acq.items : [];
  const generatedCopies = Array.isArray(acq.generated_copies) ? acq.generated_copies : [];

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
                <span>{acq.acq_number || acq.accession_batch_no}</span>
                <Badge bg={getAcqStatusVariant(acq.acq_status)}>
                  {formatLabel(acq.acq_status)}
                </Badge>
                <Badge bg="light" text="dark" className="border">
                  {formatLabel(acq.acq_type || acq.acquisition_type)}
                </Badge>
              </h3>
              <div className="text-muted">Book Acquisition Batch, Line Items &amp; Auto-Accessioned Copies</div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Button variant="outline-secondary" onClick={loadAcquisition} disabled={loading}>
            {loading ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      {/* Overview Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Acquisition Batch Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={3}>
              <div className="text-muted small">Campus Library</div>
              <div className="fw-semibold">
                {acq.library_id ? (
                  <Link
                    to={`/admin/library/details/library/${encodeParam(acq.library_id)}`}
                    className="text-decoration-none"
                  >
                    {acq.library_name}
                    {acq.library_code ? ` (${acq.library_code})` : ''}
                  </Link>
                ) : (
                  acq.library_name || '-'
                )}
              </div>
              {acq.branch_name && <small className="text-muted">{acq.branch_name}</small>}
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Vendor / Donor</div>
              <div className="fw-semibold">
                {acq.vendor_id ? (
                  <Link
                    to={`/admin/library/details/vendor/${encodeParam(acq.vendor_id)}`}
                    className="text-decoration-none"
                  >
                    {acq.vendor_name}
                    {acq.vendor_code ? ` (${acq.vendor_code})` : ''}
                  </Link>
                ) : (
                  acq.donor_name || '-'
                )}
              </div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Invoice / Bill No.</div>
              <div className="fw-semibold">{acq.invoice_no || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Total Batch Amount</div>
              <h5 className="mb-0 fw-bold text-primary">{formatCurrency(acq.total_amount)}</h5>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Order Date</div>
              <div className="fw-semibold">{formatDate(acq.order_date)}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Received Date</div>
              <div className="fw-semibold">{formatDate(acq.received_date)}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Recorded By</div>
              <div className="fw-semibold">{acq.received_by_name || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Copies Generated</div>
              <div>
                <Badge bg="success">{acq.generated_copies_count ?? generatedCopies.length} Copies</Badge>
              </div>
            </Col>

            {acq.remarks && (
              <Col xs={12}>
                <div className="text-muted small">Remarks</div>
                <div>{acq.remarks}</div>
              </Col>
            )}
          </Row>
        </Card.Body>
      </Card>

      {/* Acquired Line Items Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Acquired Book Line Items
          </Card.Title>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Book Title</th>
                <th>Category</th>
                <th>ISBN-13</th>
                <th className="text-center">Ordered Qty</th>
                <th className="text-center">Received Qty</th>
                <th className="text-end">Unit Price</th>
                <th className="text-end">Discount</th>
                <th className="text-end">Line Total</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-4 text-muted">
                    No line items recorded for this batch.
                  </td>
                </tr>
              ) : (
                items.map((it, idx) => (
                  <tr key={it.id}>
                    <td>{idx + 1}</td>
                    <td>
                      <Link
                        to={`/admin/library/details/book/${encodeParam(it.book_id)}`}
                        className="fw-semibold text-decoration-none"
                      >
                        {it.book_title}
                      </Link>
                    </td>
                    <td>{it.category_name || '-'}</td>
                    <td>{it.isbn_13 || '-'}</td>
                    <td className="text-center fw-semibold">{it.ordered_qty}</td>
                    <td className="text-center">
                      <Badge bg="success">{it.received_qty}</Badge>
                    </td>
                    <td className="text-end">{formatCurrency(it.unit_price)}</td>
                    <td className="text-end">{Number(it.discount_pct || 0).toFixed(2)}%</td>
                    <td className="text-end fw-bold">{formatCurrency(it.line_total)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      {/* Auto-Accessioned Physical Copies Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Auto-Accessioned Physical Copies
          </Card.Title>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Accession No.</th>
                <th>Barcode</th>
                <th>Book Title</th>
                <th>Rack / Shelf</th>
                <th className="text-end">Unit Cost</th>
                <th className="text-center">Condition</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {generatedCopies.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-4 text-muted">
                    No physical copies were generated for this batch.
                  </td>
                </tr>
              ) : (
                generatedCopies.map((cp, idx) => (
                  <tr key={cp.id}>
                    <td>{idx + 1}</td>
                    <td className="fw-bold text-primary">{cp.accession_no}</td>
                    <td>{cp.barcode_code || '-'}</td>
                    <td>
                      <Link
                        to={`/admin/library/details/book/${encodeParam(cp.book_id)}`}
                        className="fw-semibold text-decoration-none"
                      >
                        {cp.book_title}
                      </Link>
                    </td>
                    <td>
                      {cp.rack_code ? `Rack ${cp.rack_code} / ${cp.shelf_code || '-'}` : '-'}
                    </td>
                    <td className="text-end">{formatCurrency(cp.purchase_price)}</td>
                    <td className="text-center">
                      <Badge bg="light" text="dark" className="border">
                        {formatLabel(cp.copy_condition)}
                      </Badge>
                    </td>
                    <td className="text-center">
                      <Badge
                        bg={getCopyStatusVariant(cp.availability_status)}
                        text={
                          ['AVAILABLE', 'LOST', 'WEEDED'].includes(cp.availability_status)
                            ? undefined
                            : 'dark'
                        }
                      >
                        {formatLabel(cp.availability_status)}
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

export default AcquisitionDetails;
