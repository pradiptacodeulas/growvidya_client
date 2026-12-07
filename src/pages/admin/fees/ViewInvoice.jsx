import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import adminFeesApi from '../../../api/adminFees.api';
import {
  downloadFeeInvoicePdf,
  openFeeInvoicePdfInTab,
  printFeeInvoicePdf,
} from '../../../pdf/feeInvoicePdf';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { resolveImageUrl } from '../../../utils/url.util';
import NoData from '../../../components/common/NoData';

const ViewInvoice = () => {
  const { user } = useSelector((state) => state.auth);
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const id = decodeParam(rawId);
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  // If rawId is unencoded (e.g. raw numeric ID "2"), replace the URL with encoded ID
  useEffect(() => {
    if (rawId && /^\d+$/.test(String(rawId).trim())) {
      const encoded = encodeParam(rawId);
      const newPath = location.pathname.replace(new RegExp(`/${rawId}$`), `/${encoded}`);
      navigate(newPath, { replace: true });
    }
  }, [rawId, navigate, location.pathname]);

  useEffect(() => {
    fetchInvoiceDetails();
  }, [id]);

  const fetchInvoiceDetails = async () => {
    try {
      setLoading(true);
      const res = await adminFeesApi.getInvoiceById(id);
      setInvoice(res?.data || null);
    } catch (err) {
      console.error('Failed to load invoice details:', err);
      toast.error('Failed to load invoice details');
    } finally {
      setLoading(false);
    }
  };

  const buildInvoiceFallback = () => ({
    schoolName: user?.school_name || user?.schoolName || '',
    schoolAddress: user?.school_address || user?.address || '',
    schoolPhone: user?.school_phone || user?.phone_number || '',
    schoolEmail: user?.school_email || user?.email || '',
    schoolCode: user?.school_code || '',
  });

  const handleOpenPdfInTab = async () => {
    if (!invoice) return;
    try {
      await openFeeInvoicePdfInTab(invoice, buildInvoiceFallback(), {
        title: `Fee Invoice - ${invoice.invoice_no}`,
      });
    } catch (err) {
      console.error('Failed to open invoice PDF:', err);
      toast.error('Failed to open invoice PDF');
    }
  };

  const handleDownloadPDF = async () => {
    if (!invoice) return;
    try {
      setDownloading(true);
      await downloadFeeInvoicePdf(invoice, buildInvoiceFallback(), `Invoice_${invoice.invoice_no}.pdf`);
      toast.success('Invoice PDF downloaded successfully!');
    } catch (err) {
      console.error('Failed to download invoice PDF:', err);
      toast.error('Failed to download invoice PDF');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintInvoice = async () => {
    if (!invoice) return;
    try {
      await printFeeInvoicePdf(invoice, buildInvoiceFallback());
    } catch (err) {
      console.error('Failed to print invoice PDF:', err);
      toast.error('Failed to print invoice PDF');
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  if (loading) {
    return (
      <div className="content">
        <Card className="border-0 shadow-sm p-5 text-center">
          <Spinner animation="border" variant="primary" className="mx-auto mb-3" />
          <p className="text-muted mb-0">Loading invoice details...</p>
        </Card>
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="content">
        <Card className="border-0 shadow-sm p-5 text-center">
          <NoData
            title="Invoice Not Found"
            message="The requested invoice could not be found or has been removed."
            action={
              <Button as={Link} to="/admin/fees/invoices" variant="primary" className="mx-auto">
                <i className="ti ti-arrow-left me-1"></i> Back to Invoices
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  const subtotal = (invoice.items || []).reduce(
    (sum, item) => sum + (parseFloat(item.amount) || 0),
    0
  );

  const verifiedPayments = (invoice.payments || []).filter((p) =>
    ['success', 'verified', 'paid', 'completed', '1'].includes(
      String(p?.status ?? '').trim().toLowerCase()
    )
  );

  const schoolName = invoice?.school_name || user?.school_name || user?.schoolName || '';
  const schoolAddress = invoice?.school_address || user?.school_address || user?.address || '';
  const schoolPhone = invoice?.school_phone || user?.school_phone || user?.phone_number || '';
  const schoolEmail = invoice?.school_email || user?.school_email || user?.email || '';
  const schoolCode = invoice?.school_code || user?.school_code || '';
  const schoolLogoSrc = resolveImageUrl(invoice?.school_logo || user?.schoolLogo || user?.school_logo);

  const statusLower = String(invoice.status || '').toLowerCase();
  const statusBg =
    statusLower === 'paid'
      ? 'success'
      : ['partial', 'pending verification'].includes(statusLower)
      ? 'warning'
      : 'danger';
  const statusText = statusBg === 'warning' ? 'dark' : undefined;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2 no-print d-print-none">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            <i className="ti ti-file-invoice me-2 text-primary"></i>Invoice Details
          </h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/invoices' }}>
              Invoices
            </Breadcrumb.Item>
            <Breadcrumb.Item active>View Invoice</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button type="button" variant="outline-primary" onClick={handleOpenPdfInTab}>
              <i className="ti ti-external-link me-1"></i>View PDF (New Tab)
            </Button>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={handleDownloadPDF}
              disabled={downloading}
            >
              {downloading ? (
                <Spinner animation="border" size="sm" className="me-1" />
              ) : (
                <i className="ti ti-download me-1"></i>
              )}
              Download PDF
            </Button>
            <Button type="button" variant="primary" onClick={handlePrintInvoice}>
              <i className="ti ti-printer me-1"></i>Print Invoice
            </Button>
            <Button as={Link} to="/admin/fees/invoices" variant="outline-secondary">
              <i className="ti ti-arrow-left me-1"></i>Back to Invoices
            </Button>
          </Stack>
        </Col>
      </Row>

      <Card className="border-0 shadow-sm" id="printable_area">
        <Card.Body className="p-5">
          {/* School & Invoice Header */}
          <Row className="align-items-center mb-4 border-bottom pb-4">
            <Col sm={6}>
              <div className="d-flex align-items-center gap-3">
                {schoolLogoSrc && (
                  <img
                    src={schoolLogoSrc}
                    alt={schoolName}
                    style={{ maxHeight: '65px', maxWidth: '100px', objectFit: 'contain' }}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
                <div>
                  <h2 className="fw-bold text-primary mb-1">{schoolName}</h2>
                  {schoolAddress && <p className="text-muted mb-0 small">{schoolAddress}</p>}
                  {(schoolPhone || schoolEmail || schoolCode) && (
                    <p className="text-muted mb-0 small mt-1">
                      {schoolCode && (
                        <span className="me-2">
                          <strong>Code:</strong> {schoolCode}
                        </span>
                      )}
                      {schoolPhone && (
                        <span className="me-2">
                          <strong>Phone:</strong> {schoolPhone}
                        </span>
                      )}
                      {schoolEmail && (
                        <span>
                          <strong>Email:</strong> {schoolEmail}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            </Col>
            <Col sm={6} className="text-sm-end mt-3 mt-sm-0">
              <h3 className="text-dark fw-bold mb-1">INVOICE</h3>
              <h5 className="text-primary fw-bold mb-1"># {invoice.invoice_no}</h5>
              <Badge bg={statusBg} text={statusText} className="px-3 py-2">
                {(invoice.status || 'UNPAID').toUpperCase()}
              </Badge>
            </Col>
          </Row>

          {/* Student & Invoice Info */}
          <Row className="mb-4">
            <Col sm={6}>
              <h6 className="text-uppercase text-muted small fw-bold mb-2">Billed To (Student):</h6>
              <h5 className="fw-bold text-dark mb-1">
                {invoice.first_name} {invoice.last_name || ''}
              </h5>
              <p className="mb-1 text-muted">
                <strong>Class:</strong> {invoice.class_name}{' '}
                {invoice.section_name && `- Section ${invoice.section_name}`}
              </p>
              <p className="mb-1 text-muted">
                <strong>Admission No:</strong> {invoice.admission_number || '-'} |{' '}
                <strong>Roll No:</strong> {invoice.roll_number || '-'}
              </p>
              <p className="mb-0 text-muted">
                <strong>Mobile:</strong> {invoice.primary_contact_number || '-'}
              </p>
            </Col>
            <Col sm={6} className="text-sm-end mt-3 mt-sm-0">
              <h6 className="text-uppercase text-muted small fw-bold mb-2">Invoice Summary:</h6>
              <p className="mb-1 text-muted">
                <strong>Title:</strong> {invoice.title}
              </p>
              <p className="mb-1 text-muted">
                <strong>Issue Date:</strong> {formatDate(invoice.issue_date)}
              </p>
              <p className="mb-0 text-muted">
                <strong>Due Date:</strong>{' '}
                <span className="text-danger fw-bold">{formatDate(invoice.due_date)}</span>
              </p>
            </Col>
          </Row>

          {/* Line Items Table */}
          <div className="mb-4">
            <Table bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th style={{ width: '60px' }}>#</th>
                  <th>Fee Component / Item Description</th>
                  <th className="text-end" style={{ width: '200px' }}>
                    Amount (₹)
                  </th>
                </tr>
              </thead>
              <tbody>
                {(invoice.items || []).length === 0 ? (
                  <tr>
                    <td colSpan={3} className="text-center py-4">
                      <NoData
                        title="No Items Found"
                        message="No line items specified for this invoice."
                        imageHeight={80}
                        py={2}
                      />
                    </td>
                  </tr>
                ) : (
                  invoice.items.map((item, idx) => (
                    <tr key={`item-${item.id || idx}`}>
                      <td>{idx + 1}</td>
                      <td className="fw-semibold text-dark">{item.component_name}</td>
                      <td className="text-end fw-bold">
                        ₹{Number(item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </div>

          {/* Financial Calculation Summary */}
          <Row className="justify-content-end mb-4">
            <Col md={5}>
              <div className="border rounded p-3 bg-light">
                <div className="d-flex justify-content-between mb-2">
                  <span className="text-muted">Subtotal Components:</span>
                  <span className="fw-bold">
                    ₹
                    {Number(subtotal || invoice.subtotal || invoice.total_amount || 0).toLocaleString(
                      'en-IN',
                      { minimumFractionDigits: 2 }
                    )}
                  </span>
                </div>
                {Number(invoice.concession_amount || 0) > 0 && (
                  <div className="d-flex justify-content-between mb-2 text-info">
                    <span>Concession / Waiver:</span>
                    <span className="fw-bold">
                      -₹
                      {Number(invoice.concession_amount).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}
                <hr className="my-2" />
                <div className="d-flex justify-content-between mb-2 fs-6">
                  <span className="fw-bold text-dark">Total Amount Due:</span>
                  <span className="fw-bold text-dark">
                    ₹
                    {Number(invoice.total_amount || 0).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="d-flex justify-content-between mb-2 text-success">
                  <span>Paid Amount:</span>
                  <span className="fw-bold">
                    ₹
                    {Number(invoice.paid_amount || 0).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="d-flex justify-content-between fs-5 border-top pt-2">
                  <span className="fw-bold text-danger">Remaining Balance:</span>
                  <span className="fw-bold text-danger">
                    ₹
                    {Number(invoice.due_amount || 0).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>
            </Col>
          </Row>

          {/* Payments Made History */}
          {verifiedPayments.length > 0 && (
            <div className="mb-4">
              <h6 className="text-uppercase text-muted small fw-bold mb-2">Payment History:</h6>
              <Table bordered hover size="sm" responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Receipt #</th>
                    <th>Txn #</th>
                    <th>Date</th>
                    <th>Method</th>
                    <th>Ref / Cheque #</th>
                    <th className="text-end">Amount Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {verifiedPayments.map((p) => (
                    <tr key={`p-${p.id}`}>
                      <td className="fw-bold text-primary">{p.receipt_no}</td>
                      <td>
                        <small className="text-muted">{p.txn_no}</small>
                      </td>
                      <td>{formatDate(p.payment_date)}</td>
                      <td>{p.payment_method}</td>
                      <td>{p.reference_no || '-'}</td>
                      <td className="text-end fw-bold text-success">
                        ₹{Number(p.amount_paid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}

          {/* Footer Signatures */}
          <Row className="pt-5 mt-5 border-top text-center">
            <Col xs={6}>
              <br />
              <br />
              <p className="border-top d-inline-block px-4 pt-1 mb-0 text-muted">
                Accounts Officer Signature
              </p>
            </Col>
            <Col xs={6}>
              <br />
              <br />
              <p className="border-top d-inline-block px-4 pt-1 mb-0 text-muted">
                Parent / Guardian Signature
              </p>
            </Col>
          </Row>
        </Card.Body>
      </Card>
    </div>
  );
};

export default ViewInvoice;
