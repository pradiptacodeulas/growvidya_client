import { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import { fetchChildFeesApi, payChildFeeApi } from '../../api/parentChild.api';
import { uploadFileApi } from '../../api/upload.api';
import { resolveImageUrl } from '../../utils/url.util';
import {
  downloadFeeReceiptPdf,
  openFeeReceiptPdfInTab,
  printFeeReceiptPdf,
} from '../../pdf/feeReceiptPdf';
import Avatar from '../../components/common/Avatar';
import NoData from '../../components/common/NoData';
import TablePaginationFooter from '../../components/common/TablePaginationFooter';

const formatCurrency = (val) => {
  const num = parseFloat(val) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatDate = (dateVal) => {
  if (!dateVal) return '-';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return dateVal;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateVal;
  }
};

const getCurrentMonthName = () => {
  const d = new Date();
  return d.toLocaleString('en-US', { month: 'short', year: 'numeric' });
};

const ParentFees = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { activeChild, parent } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('due_month'); // 'due_month' | 'all_due' | 'paid'
  const [feesData, setFeesData] = useState({
    invoices: [],
    dueFees: [],
    paidFees: [],
    bank_details: null,
    summary: {
      totalDue: 0,
      totalOutstandingDue: 0,
      totalDueThisMonth: 0,
      totalPaid: 0,
      totalAmount: 0,
    },
  });

  // Pagination states for tables
  const [duePage, setDuePage] = useState(1);
  const [dueLimit, setDueLimit] = useState(10);
  const [paidPage, setPaidPage] = useState(1);
  const [paidLimit, setPaidLimit] = useState(10);

  // Modal States
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  const [payingInvoice, setPayingInvoice] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('UPI / QR Code');
  const [referenceNo, setReferenceNo] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [copiedField, setCopiedField] = useState(null);
  const [qrZoom, setQrZoom] = useState(false);
  const [submittingPayment, setSubmittingPayment] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);

  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  const loadFees = async () => {
    if (!activeChild?.id) return;
    try {
      setLoading(true);
      const res = await fetchChildFeesApi(activeChild.id);
      const data = res?.data?.data || res?.data || {};
      setFeesData({
        invoices: data.invoices || data.dueFees || [],
        dueFees: data.dueFees || [],
        paidFees: data.paidFees || [],
        bank_details: data.bank_details || null,
        summary: data.summary || {
          totalDue: 0,
          totalOutstandingDue: 0,
          totalDueThisMonth: 0,
          totalPaid: 0,
          totalAmount: 0,
        },
      });
      setDuePage(1);
      setPaidPage(1);
    } catch (e) {
      console.error('Failed to load child fees:', e);
      toast.error('Failed to load fee records from database.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFees();
  }, [activeChild?.id]);

  // If navigated here from Parent Library ("Pay Fine"), switch to All Due and open the invoice payment modal
  useEffect(() => {
    const targetInvoiceId = location.state?.payInvoiceId;
    if (!targetInvoiceId || loading) return;

    const matchedInv = (feesData.invoices || []).find(
      (inv) => Number(inv.id) === Number(targetInvoiceId)
    );
    if (matchedInv) {
      setActiveTab('all_due');
      const statusLower = String(matchedInv.status || '').toLowerCase();
      if (
        statusLower !== 'paid' &&
        statusLower !== 'pending verification' &&
        statusLower !== 'pending' &&
        parseFloat(matchedInv.due_amount || 0) > 0
      ) {
        handleOpenPayModal(matchedInv);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, loading, feesData.invoices]);

  const handleCopy = (text, fieldName) => {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(text));
    } else {
      const ta = document.createElement('textarea');
      ta.value = String(text);
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedField(fieldName);
    toast.info(`${fieldName} copied to clipboard!`, { autoClose: 1500 });
    setTimeout(() => {
      setCopiedField((prev) => (prev === fieldName ? null : prev));
    }, 2500);
  };

  const handleReceiptChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Receipt file size must be less than 5MB.');
      return;
    }

    const validTypes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      toast.error('Please upload an image (JPG, PNG) or PDF document.');
      return;
    }

    if (receiptPreview) {
      URL.revokeObjectURL(receiptPreview);
    }

    setReceiptFile(file);
    if (file.type.startsWith('image/')) {
      setReceiptPreview(URL.createObjectURL(file));
    } else {
      setReceiptPreview(null);
    }
  };

  const handleRemoveReceipt = () => {
    if (receiptPreview) {
      URL.revokeObjectURL(receiptPreview);
    }
    setReceiptFile(null);
    setReceiptPreview(null);
  };

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || activeChild?.admission_no || '-';
  const className = activeChild?.class_name || activeChild?.class || '-';
  const sectionName = activeChild?.section_name || activeChild?.section || '';
  const rollNumber = activeChild?.roll_number || activeChild?.roll_no || '-';

  const summary = feesData.summary || {};
  const dueInvoices = useMemo(() => {
    return (feesData.invoices || []).filter(
      (inv) =>
        inv.status?.toLowerCase() !== 'paid' &&
        parseFloat(inv.due_amount || 0) > 0
    );
  }, [feesData.invoices]);

  const paidReceipts = useMemo(() => feesData.paidFees || [], [feesData.paidFees]);

  const dueTotalPages = Math.max(1, Math.ceil(dueInvoices.length / dueLimit));
  const safeDuePage = Math.min(duePage, dueTotalPages);
  const paginatedDueInvoices = useMemo(
    () => dueInvoices.slice((safeDuePage - 1) * dueLimit, safeDuePage * dueLimit),
    [dueInvoices, safeDuePage, dueLimit]
  );

  const paidTotalPages = Math.max(1, Math.ceil(paidReceipts.length / paidLimit));
  const safePaidPage = Math.min(paidPage, paidTotalPages);
  const paginatedPaidReceipts = useMemo(
    () => paidReceipts.slice((safePaidPage - 1) * paidLimit, safePaidPage * paidLimit),
    [paidReceipts, safePaidPage, paidLimit]
  );

  const isPartialPaymentAllowed = (inv) => Boolean(inv && Number(inv.allow_partial_payment) === 1);

  const handlePayAmountInputChange = (e) => {
    if (!isPartialPaymentAllowed(payingInvoice)) {
      setPayAmount(String(payingInvoice?.due_amount));
      return;
    }

    const raw = e.target.value.replace(/[^0-9.]/g, '');
    const parts = raw.split('.');
    if (parts.length > 2) return;
    if (parts[1] && parts[1].length > 2) return;

    if (raw === '') {
      setPayAmount('');
      return;
    }

    const maxDue = parseFloat(payingInvoice?.due_amount);
    const num = parseFloat(raw);
    if (!isNaN(num) && maxDue > 0 && num > maxDue) {
      setPayAmount(String(maxDue));
      return;
    }
    setPayAmount(raw);
  };

  const handleAdjustPayAmount = (delta) => {
    if (!isPartialPaymentAllowed(payingInvoice)) {
      return;
    }
    const maxDue = parseFloat(payingInvoice?.due_amount);
    const current = parseFloat(payAmount) || 0;
    const next = Math.min(maxDue, Math.max(0, Number((current + delta).toFixed(2))));
    setPayAmount(String(next));
  };

  const handleOpenInvoiceModal = (inv) => {
    setSelectedInvoice(inv);
    setShowInvoiceModal(true);
  };

  const handleOpenPayModal = (inv) => {
    setPayingInvoice(inv);
    setPayAmount(String(inv.due_amount));
    setPayMethod('UPI / QR Code');
    setReferenceNo('');
    setPayNotes('');
    handleRemoveReceipt();
    setCopiedField(null);
    setShowPayModal(true);
  };

  const handleOpenReceiptModal = (receipt) => {
    setSelectedReceipt(receipt);
    setShowReceiptModal(true);
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    if (!payingInvoice) return;

    const numAmount = parseFloat(payAmount);
    if (isNaN(numAmount) || numAmount <= 0) {
      toast.warning('Please enter a valid payment amount.');
      return;
    }

    const dueNum = Math.round(parseFloat(payingInvoice.due_amount) * 100) / 100;
    const roundedAmount = Math.round(numAmount * 100) / 100;
    if (roundedAmount > dueNum + 0.001) {
      toast.warning(`Amount cannot exceed the balance due of ₹${formatCurrency(dueNum)}.`);
      return;
    }

    if (!isPartialPaymentAllowed(payingInvoice) && Math.abs(roundedAmount - dueNum) > 0.001) {
      toast.error(
        `Partial payment is not allowed for this fee structure. You must pay the full outstanding amount of ₹${formatCurrency(dueNum)}.`
      );
      setPayAmount(String(dueNum));
      return;
    }

    if (!receiptFile) {
      toast.warning('Please upload payment receipt screenshot / photo before submitting.');
      return;
    }

    try {
      setSubmittingPayment(true);

      // 1. Upload receipt to server
      const uploadRes = await uploadFileApi(receiptFile, 'fees');
      const uploadedPath =
        uploadRes?.data?.file_path ||
        uploadRes?.data?.url ||
        uploadRes?.file_path ||
        uploadRes?.url;

      if (!uploadedPath) {
        throw new Error(uploadRes?.message || 'Failed to upload payment receipt file.');
      }

      const bankDetails = feesData.bank_details;

      // 2. Submit payment record with receipt proof
      const payRes = await payChildFeeApi(activeChild.id, {
        invoiceId: payingInvoice.id,
        amountPaid: numAmount,
        paymentMethod: payMethod || 'UPI / QR Code',
        referenceNo: referenceNo.trim() || `TXN-P-${Date.now()}`,
        bankName: bankDetails?.bank_name || null,
        receiptFile: uploadedPath,
        receipt_file: uploadedPath,
        notes: payNotes.trim() || `Receipt uploaded for ${payingInvoice.title || 'School Fees'}`,
      });

      if (!payRes || payRes?.data?.success === false) {
        throw new Error(payRes?.data?.message || 'Payment processing failed.');
      }

      toast.success('Payment receipt submitted successfully! Pending school verification.');
      handleRemoveReceipt();
      setShowPayModal(false);
      setPayingInvoice(null);
      await loadFees();
      setActiveTab('paid');
    } catch (err) {
      console.error('Payment error:', err);
      toast.error(err.response?.data?.message || err.message || 'Payment processing failed.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const buildParentReceiptFallbackContext = () => ({
    schoolName: parent?.school_name || parent?.schoolName || '',
    schoolAddress: parent?.school_address || parent?.address || '',
    schoolPhone: parent?.school_phone || '',
    schoolEmail: parent?.school_email || '',
    studentName: fullName,
    admissionNumber: admNo,
    className,
    sectionName: sectionName || '',
    rollNumber: activeChild?.roll_number || activeChild?.roll_no || '-',
  });

  const handleOpenReceiptInTab = async (receipt) => {
    try {
      await openFeeReceiptPdfInTab(receipt, buildParentReceiptFallbackContext(), {
        title: `Fee Receipt - ${receipt?.receipt_no || ''}`,
      });
    } catch (err) {
      console.error('Failed to open parent receipt PDF:', err);
      toast.error('Failed to open receipt PDF.');
    }
  };

  const handleDownloadReceiptPdf = async (receipt) => {
    try {
      await downloadFeeReceiptPdf(receipt, buildParentReceiptFallbackContext());
      toast.success('Fee receipt PDF downloaded successfully.');
    } catch (err) {
      console.error('Failed to download parent receipt PDF:', err);
      toast.error('Failed to generate receipt PDF.');
    }
  };

  const handlePrintReceipt = async (receipt) => {
    try {
      await printFeeReceiptPdf(receipt, buildParentReceiptFallbackContext());
    } catch (err) {
      console.error('Failed to print parent receipt PDF:', err);
      toast.error('Failed to prepare receipt for printing.');
    }
  };

  const getInvoiceStatusBadge = (status, dueDate, latestPaymentStatus) => {
    const s = String(status || '').toLowerCase();
    const latestPay = String(latestPaymentStatus || '').toLowerCase();
    if (s === 'paid') {
      return (
        <Badge bg="success" className="px-2 py-1">
          <i className="ti ti-circle-check me-1"></i>Paid
        </Badge>
      );
    }
    if (s.includes('pending') || s.includes('verification')) {
      return (
        <Badge
          bg="warning-subtle"
          text="warning-emphasis"
          className="border border-warning-subtle px-2 py-1"
        >
          <i className="ti ti-hourglass me-1"></i>Pending Verification
        </Badge>
      );
    }
    if (latestPay === 'rejected') {
      return (
        <Badge
          bg="danger-subtle"
          text="danger-emphasis"
          className="border border-danger-subtle px-2 py-1"
        >
          <i className="ti ti-circle-x me-1"></i>Payment Rejected
        </Badge>
      );
    }
    if (s === 'partial') {
      return (
        <Badge bg="info" text="dark" className="px-2 py-1">
          <i className="ti ti-hourglass-low me-1"></i>Partially Paid
        </Badge>
      );
    }
    const isOverdue = dueDate && new Date(dueDate) < new Date();
    if (isOverdue) {
      return (
        <Badge bg="danger" className="px-2 py-1">
          <i className="ti ti-alert-circle me-1"></i>Overdue
        </Badge>
      );
    }
    return (
      <Badge bg="warning" text="dark" className="px-2 py-1">
        <i className="ti ti-clock me-1"></i>Unpaid
      </Badge>
    );
  };

  const getPaymentStatusBadge = (rec) => {
    const st = String(rec?.status || '').toLowerCase();
    if (st === 'rejected') {
      return (
        <div>
          <Badge
            bg="danger-subtle"
            text="danger-emphasis"
            className="border border-danger-subtle px-2 py-1"
          >
            <i className="ti ti-circle-x me-1"></i>Rejected
          </Badge>
          {rec?.rejection_reason && (
            <div className="small text-danger mt-1 fw-medium" style={{ maxWidth: '200px', margin: '0 auto' }}>
              Reason: {rec.rejection_reason}
            </div>
          )}
        </div>
      );
    }
    if (st.includes('pending') || st.includes('verification')) {
      return (
        <Badge
          bg="warning-subtle"
          text="warning-emphasis"
          className="border border-warning-subtle px-2 py-1"
        >
          <i className="ti ti-hourglass me-1"></i>Pending Verification
        </Badge>
      );
    }
    return (
      <Badge
        bg="success-subtle"
        text="success-emphasis"
        className="border border-success-subtle px-2 py-1"
      >
        <i className="ti ti-circle-check me-1"></i>Verified / Paid
      </Badge>
    );
  };

  const handleClosePayModal = () => {
    if (submittingPayment) return;
    handleRemoveReceipt();
    setShowPayModal(false);
  };

  return (
    <div className="content">
      {/* Student Profile Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3 p-md-4">
          <div className="d-md-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center mb-3 mb-md-0">
              <Avatar
                src={photo}
                name={fullName}
                size={60}
                rounded={true}
                className="rounded-circle border border-2 border-primary border-opacity-25 flex-shrink-0 me-3"
              />
              <div>
                <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                  <h5 className="fw-bold text-dark mb-0">{fullName}</h5>
                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                    <i className="ti ti-id-badge me-1"></i>Adm: {admNo}
                  </Badge>
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 small text-muted">
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-school me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName ? `(${sectionName})` : ''}
                    </strong>
                  </span>
                  <span className="text-muted opacity-50">&bull;</span>
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-list-numbers me-1 text-info"></i>
                    Roll No: <strong className="text-dark ms-1">{rollNumber}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="d-flex gap-2">
              <Link
                to="/parent/dashboard"
                className="btn btn-outline-secondary btn-sm fw-semibold d-inline-flex align-items-center"
              >
                <i className="ti ti-arrow-left me-1"></i> Back to Dashboard
              </Link>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Fee Metric Overview Cards */}
      <Row className="g-3 mb-4">
        <Col md={4}>
          <Card
            className="border-0 shadow-sm text-white h-100"
            style={{ background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)' }}
          >
            <Card.Body className="p-3 d-flex align-items-center justify-content-between">
              <div>
                <small className="text-white-50 text-uppercase fw-bold d-block">
                  Total Outstanding Due
                </small>
                <h2 className="fw-bold text-white mb-0 mt-1">
                  ₹{formatCurrency(summary.totalOutstandingDue || summary.totalDue || 0)}
                </h2>
                <small className="text-white text-opacity-75 mt-1 d-block">
                  <i className="ti ti-info-circle me-1"></i>Accumulated pending invoices
                </small>
              </div>
              <div
                className="rounded-circle shadow-sm d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{
                  width: '54px',
                  height: '54px',
                  backgroundColor: '#ffffff',
                  color: '#dc2626',
                }}
              >
                <i className="ti ti-currency-rupee fs-3"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col md={4}>
          <Card
            className="border-0 shadow-sm text-white h-100"
            style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)' }}
          >
            <Card.Body className="p-3 d-flex align-items-center justify-content-between">
              <div>
                <small className="text-white-50 text-uppercase fw-bold d-block">
                  Due This Month ({getCurrentMonthName()})
                </small>
                <h2 className="fw-bold text-white mb-0 mt-1">
                  ₹{formatCurrency(summary.totalDueThisMonth || 0)}
                </h2>
                <small className="text-white text-opacity-75 mt-1 d-block">
                  <i className="ti ti-calendar me-1"></i>Immediate month payment
                </small>
              </div>
              <div
                className="rounded-circle shadow-sm d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{
                  width: '54px',
                  height: '54px',
                  backgroundColor: '#ffffff',
                  color: '#d97706',
                }}
              >
                <i className="ti ti-bell fs-3"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col md={4}>
          <Card
            className="border-0 shadow-sm text-white h-100"
            style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}
          >
            <Card.Body className="p-3 d-flex align-items-center justify-content-between">
              <div>
                <small className="text-white-50 text-uppercase fw-bold d-block">
                  Total Fees Paid
                </small>
                <h2 className="fw-bold text-white mb-0 mt-1">
                  ₹{formatCurrency(summary.totalPaid || 0)}
                </h2>
                <small className="text-white text-opacity-75 mt-1 d-block">
                  <i className="ti ti-checks me-1"></i>Cleared fee payments
                </small>
              </div>
              <div
                className="rounded-circle shadow-sm d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{
                  width: '54px',
                  height: '54px',
                  backgroundColor: '#ffffff',
                  color: '#059669',
                }}
              >
                <i className="ti ti-circle-check fs-3"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Official React-Bootstrap Tabs */}
      {loading ? (
        <Card className="shadow-sm text-center py-5">
          <Card.Body className="text-muted">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span>Loading fee records...</span>
          </Card.Body>
        </Card>
      ) : (
        <Tabs
          id="parent-fees-tabs"
          activeKey={activeTab}
          onSelect={(k) => k && setActiveTab(k)}
          className="mb-3"
        >
          {/* Tab 1: Due This Month */}
          <Tab
            eventKey="due_month"
            title={
              <span>
                <i className="ti ti-alert-circle me-1 text-warning"></i> Due This Month
                {dueInvoices.length > 0 && (
                  <Badge pill bg="warning" text="dark" className="ms-1">
                    {dueInvoices.length}
                  </Badge>
                )}
              </span>
            }
          >
            <Card className="shadow-sm mb-4">
              <Card.Body className="p-4">
                {dueInvoices.length === 0 ? (
                  <NoData
                    title="All Dues Cleared!"
                    message="There are no outstanding invoices due for your child at this time."
                    imageHeight={120}
                    py={4}
                  />
                ) : (
                  <Row className="g-3">
                    {dueInvoices.map((inv) => (
                      <Col key={inv.id} md={6} lg={4}>
                        <Card className="border-warning border-2 shadow-sm h-100">
                          <Card.Header className="bg-warning-subtle d-flex align-items-center justify-content-between py-2 border-bottom-0">
                            <Badge bg="warning" text="dark" className="fw-bold px-2 py-1">
                              <i className="ti ti-flame me-1"></i>Due This Month
                            </Badge>
                            <small className="text-muted fw-semibold">
                              <i className="ti ti-calendar me-1"></i>Last Date:{' '}
                              {formatDate(inv.due_date)}
                            </small>
                          </Card.Header>
                          <Card.Body className="p-3 d-flex flex-column justify-content-between">
                            <div>
                              <h5 className="fw-bold text-dark mb-1">{inv.title}</h5>
                              <p className="text-muted small mb-3">
                                Invoice Ref:{' '}
                                <span className="fw-medium text-dark">{inv.invoice_no}</span>
                              </p>

                              {String(inv.latest_payment_status || '').toLowerCase() ===
                                'rejected' && (
                                <Alert variant="danger" className="py-2 px-3 mb-3 small">
                                  <div className="fw-bold">
                                    <i className="ti ti-circle-x me-1"></i>Last Payment Rejected
                                  </div>
                                  {inv.latest_rejection_reason && (
                                    <div className="mt-1">
                                      Reason: {inv.latest_rejection_reason}
                                    </div>
                                  )}
                                </Alert>
                              )}

                              <div className="d-flex align-items-center justify-content-between bg-light p-3 rounded-2 mb-3 border">
                                <span className="text-muted small fw-semibold">
                                  Payable Amount:
                                </span>
                                <span className="fs-5 fw-bold text-danger">
                                  ₹{formatCurrency(inv.due_amount || inv.total_amount)}
                                </span>
                              </div>
                            </div>

                            <div className="d-flex gap-2">
                              <Button
                                type="button"
                                variant="outline-info"
                                className="w-50 fw-semibold"
                                onClick={() => handleOpenInvoiceModal(inv)}
                              >
                                <i className="ti ti-eye me-1"></i> Details
                              </Button>
                              {String(inv.status || '').toLowerCase().includes('pending') ? (
                                <Button
                                  type="button"
                                  variant="outline-warning"
                                  className="w-50 fw-semibold text-truncate"
                                  disabled
                                  title="Payment proof submitted, awaiting school verification"
                                >
                                  <i className="ti ti-clock me-1"></i> Under Review
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  variant="primary"
                                  className="w-50 fw-semibold"
                                  onClick={() => handleOpenPayModal(inv)}
                                >
                                  <i className="ti ti-wallet me-1"></i>{' '}
                                  {String(inv.latest_payment_status || '').toLowerCase() ===
                                  'rejected'
                                    ? 'Re-submit'
                                    : 'Pay Now'}
                                </Button>
                              )}
                            </div>
                          </Card.Body>
                        </Card>
                      </Col>
                    ))}
                  </Row>
                )}
              </Card.Body>
            </Card>
          </Tab>

          {/* Tab 2: All Pending Invoices */}
          <Tab
            eventKey="all_due"
            title={
              <span>
                <i className="ti ti-list-details me-1 text-danger"></i> All Pending Invoices
                {dueInvoices.length > 0 && (
                  <Badge pill bg="danger" className="ms-1">
                    {dueInvoices.length}
                  </Badge>
                )}
              </span>
            }
          >
            <Card className="shadow-sm mb-4">
              <Card.Body className="p-0">
                {dueInvoices.length === 0 ? (
                  <div className="p-4">
                    <NoData
                      title="No Pending Invoices"
                      message="All invoices are settled."
                      imageHeight={120}
                      py={4}
                    />
                  </div>
                ) : (
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-3 py-3">Invoice Details</th>
                        <th className="text-center py-3">Due Date</th>
                        <th className="text-center py-3">Status</th>
                        <th className="text-end py-3">Total Amount</th>
                        <th className="text-end py-3">Balance Due</th>
                        <th className="text-center pe-3 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedDueInvoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="ps-3">
                            <span className="fw-bold text-dark d-block">{inv.title}</span>
                            <small className="text-muted">{inv.invoice_no}</small>
                          </td>
                          <td className="text-center small">
                            <span className="fw-medium text-dark">
                              {formatDate(inv.due_date)}
                            </span>
                          </td>
                          <td className="text-center">
                            {getInvoiceStatusBadge(
                              inv.status,
                              inv.due_date,
                              inv.latest_payment_status
                            )}
                            {String(inv.latest_payment_status || '').toLowerCase() ===
                              'rejected' &&
                              inv.latest_rejection_reason && (
                                <div className="small text-danger mt-1 fw-medium">
                                  Reason: {inv.latest_rejection_reason}
                                </div>
                              )}
                          </td>
                          <td className="text-end fw-medium text-muted">
                            ₹{formatCurrency(inv.total_amount)}
                          </td>
                          <td className="text-end fw-bold text-danger">
                            ₹{formatCurrency(inv.due_amount)}
                          </td>
                          <td className="text-center pe-3">
                            <div className="d-inline-flex gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline-info"
                                className="fw-semibold"
                                onClick={() => handleOpenInvoiceModal(inv)}
                              >
                                <i className="ti ti-eye me-1"></i> View Details
                              </Button>
                              {String(inv.status || '').toLowerCase().includes('pending') ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline-warning"
                                  className="fw-semibold"
                                  disabled
                                  title="Payment proof submitted, awaiting school verification"
                                >
                                  <i className="ti ti-clock me-1"></i> Under Review
                                </Button>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="primary"
                                  className="fw-semibold"
                                  onClick={() => handleOpenPayModal(inv)}
                                >
                                  <i className="ti ti-credit-card me-1"></i>{' '}
                                  {String(inv.latest_payment_status || '').toLowerCase() ===
                                  'rejected'
                                    ? 'Re-submit Fee'
                                    : 'Pay Fee'}
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card.Body>
              {dueInvoices.length > 0 && (
                <TablePaginationFooter
                  page={safeDuePage}
                  limit={dueLimit}
                  total={dueInvoices.length}
                  totalPages={dueTotalPages}
                  onPageChange={setDuePage}
                  onLimitChange={(nextLimit) => {
                    setDueLimit(nextLimit);
                    setDuePage(1);
                  }}
                  itemLabel="invoices"
                  loading={loading}
                />
              )}
            </Card>
          </Tab>

          {/* Tab 3: Payment History & Receipts */}
          <Tab
            eventKey="paid"
            title={
              <span>
                <i className="ti ti-history me-1 text-success"></i> Payment History &amp; Receipts
              </span>
            }
          >
            <Card className="shadow-sm mb-4">
              <Card.Body className="p-0">
                {paidReceipts.length === 0 ? (
                  <div className="p-4">
                    <NoData
                      title="No Payment Receipts Found"
                      message="When you make fee payments, verified receipts will appear here."
                      imageHeight={120}
                      py={4}
                    />
                  </div>
                ) : (
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-3 py-3">Receipt No</th>
                        <th className="py-3">Txn Ref No</th>
                        <th className="py-3">Fee Description</th>
                        <th className="text-center py-3">Payment Date</th>
                        <th className="text-center py-3">Payment Mode</th>
                        <th className="text-center py-3">Status</th>
                        <th className="text-end py-3">Amount Paid</th>
                        <th className="text-center pe-3 py-3">Receipt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedPaidReceipts.map((rec) => {
                        const isRejected = String(rec.status || '').toLowerCase() === 'rejected';
                        const isPending =
                          String(rec.status || '').toLowerCase().includes('pending') ||
                          String(rec.status || '').toLowerCase().includes('verification');
                        return (
                          <tr key={rec.id}>
                            <td className="ps-3 fw-bold text-primary">
                              <i className="ti ti-receipt me-1"></i>
                              {rec.receipt_no || `REC-${rec.id}`}
                            </td>
                            <td className="small text-muted fw-medium">
                              {rec.txn_no || rec.reference_no || '-'}
                            </td>
                            <td className="fw-medium text-dark">
                              {rec.fee_title || rec.invoice_title || 'Fee Payment'}
                            </td>
                            <td className="text-center small">
                              {formatDate(rec.payment_date || rec.created_at)}
                            </td>
                            <td className="text-center">
                              <Badge bg="light" text="dark" className="border px-2 py-1 fw-normal">
                                <i className="ti ti-wallet me-1"></i>
                                {rec.payment_mode_name || rec.payment_method || 'Online'}
                              </Badge>
                            </td>
                            <td className="text-center">{getPaymentStatusBadge(rec)}</td>
                            <td
                              className={`text-end fw-bold ${
                                isRejected
                                  ? 'text-danger text-decoration-line-through'
                                  : isPending
                                  ? 'text-warning-emphasis'
                                  : 'text-success'
                              }`}
                            >
                              ₹{formatCurrency(rec.amount || rec.amount_paid)}
                            </td>
                            <td className="text-center pe-3">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline-secondary"
                                className="fw-semibold"
                                onClick={() => handleOpenReceiptModal(rec)}
                              >
                                <i className="ti ti-file-text me-1"></i> Details
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                )}
              </Card.Body>
              {paidReceipts.length > 0 && (
                <TablePaginationFooter
                  page={safePaidPage}
                  limit={paidLimit}
                  total={paidReceipts.length}
                  totalPages={paidTotalPages}
                  onPageChange={setPaidPage}
                  onLimitChange={(nextLimit) => {
                    setPaidLimit(nextLimit);
                    setPaidPage(1);
                  }}
                  itemLabel="receipts"
                  loading={loading}
                />
              )}
            </Card>
          </Tab>
        </Tabs>
      )}

      {/* MODAL 1: Invoice Details Modal */}
      <Modal
        show={showInvoiceModal && Boolean(selectedInvoice)}
        onHide={() => setShowInvoiceModal(false)}
        centered
        size="lg"
        scrollable
      >
        <Modal.Header closeButton className="bg-light">
          <div>
            <Modal.Title as="h5" className="fw-bold text-dark">
              Invoice Details - {selectedInvoice?.invoice_no}
            </Modal.Title>
            <small className="text-muted">{selectedInvoice?.title}</small>
          </div>
        </Modal.Header>

        <Modal.Body className="p-4">
          {selectedInvoice && (
            <>
              <Row className="g-3 mb-4">
                <Col sm={6} md={3}>
                  <small className="text-muted d-block">Issue Date</small>
                  <strong className="text-dark">{formatDate(selectedInvoice.issue_date)}</strong>
                </Col>
                <Col sm={6} md={3}>
                  <small className="text-muted d-block">Due Date</small>
                  <strong className="text-danger">{formatDate(selectedInvoice.due_date)}</strong>
                </Col>
                <Col sm={6} md={3}>
                  <small className="text-muted d-block">Total Invoice Amount</small>
                  <strong className="text-dark">
                    ₹{formatCurrency(selectedInvoice.total_amount)}
                  </strong>
                </Col>
                <Col sm={6} md={3}>
                  <small className="text-muted d-block">Remaining Balance</small>
                  <strong className="text-danger">
                    ₹{formatCurrency(selectedInvoice.due_amount)}
                  </strong>
                </Col>
              </Row>

              <h6 className="fw-bold text-dark mb-3">Itemized Fee Components Breakdown</h6>
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="py-2">Component Name</th>
                    <th className="text-end py-2" style={{ width: '140px' }}>
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {selectedInvoice.items && selectedInvoice.items.length > 0 ? (
                    selectedInvoice.items.map((it) => (
                      <tr key={it.id}>
                        <td>{it.component_name}</td>
                        <td className="text-end fw-semibold">₹{formatCurrency(it.amount)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td>{selectedInvoice.title}</td>
                      <td className="text-end fw-semibold">
                        ₹{formatCurrency(selectedInvoice.total_amount)}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="table-light fw-bold">
                  <tr>
                    <td>Total Amount</td>
                    <td className="text-end">₹{formatCurrency(selectedInvoice.total_amount)}</td>
                  </tr>
                  {parseFloat(selectedInvoice.paid_amount || 0) > 0 && (
                    <tr>
                      <td className="text-success">Paid Amount</td>
                      <td className="text-end text-success">
                        - ₹{formatCurrency(selectedInvoice.paid_amount)}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td className="text-danger">Balance Payable</td>
                    <td className="text-end text-danger">
                      ₹{formatCurrency(selectedInvoice.due_amount)}
                    </td>
                  </tr>
                </tfoot>
              </Table>
            </>
          )}
        </Modal.Body>

        <Modal.Footer>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowInvoiceModal(false)}
          >
            Close
          </Button>
          {selectedInvoice &&
            (String(selectedInvoice.status || '').toLowerCase().includes('pending') ? (
              <Button type="button" variant="warning" className="text-dark fw-bold px-4" disabled>
                <i className="ti ti-clock me-1"></i> Verification Pending
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                className="fw-bold"
                onClick={() => {
                  setShowInvoiceModal(false);
                  handleOpenPayModal(selectedInvoice);
                }}
              >
                <i className="ti ti-wallet me-1"></i> Proceed to Pay
              </Button>
            ))}
        </Modal.Footer>
      </Modal>

      {/* MODAL 2: Pay Fee Modal (School Bank Details, QR Code & Receipt Upload Verification) */}
      <Modal
        show={showPayModal && Boolean(payingInvoice)}
        onHide={handleClosePayModal}
        centered
        size="lg"
        scrollable
        backdrop={submittingPayment ? 'static' : true}
      >
        <Modal.Header closeButton={!submittingPayment} closeVariant="white" className="bg-primary text-white">
          <div>
            <Modal.Title as="h5" className="fw-bold text-white mb-0">
              <i className="ti ti-wallet me-2"></i>Pay School Fee
            </Modal.Title>
            <small className="text-white text-opacity-75">
              {parent?.school_name || parent?.schoolName || 'Official School Fee Portal'} &bull;
              Invoice #{payingInvoice?.invoice_no}
            </small>
          </div>
        </Modal.Header>

        <Modal.Body className="p-4">
          {payingInvoice && (
            <Form id="parent-fee-pay-form" onSubmit={handleSubmitPayment}>
              {/* Invoice Summary Banner */}
              <div className="p-3 rounded-3 mb-4 border bg-light d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  <Badge
                    bg="primary-subtle"
                    text="primary-emphasis"
                    className="border border-primary-subtle px-2 py-1 mb-1 d-inline-block"
                  >
                    {payingInvoice.fee_structure_name || 'Academic Fee'}
                  </Badge>
                  <h6 className="fw-bold text-dark mb-1">{payingInvoice.title}</h6>
                  <small className="text-muted">
                    <span>
                      Student: <strong className="text-dark">{fullName}</strong>
                    </span>
                    <span className="mx-2">&bull;</span>
                    <span>
                      Due Date:{' '}
                      <strong className="text-dark">{formatDate(payingInvoice.due_date)}</strong>
                    </span>
                  </small>
                </div>
                <div className="text-end bg-white px-3 py-2 rounded-2 border">
                  <small className="text-muted text-uppercase fw-bold d-block">Amount Due</small>
                  <span className="fs-5 fw-bold text-danger">
                    ₹{formatCurrency(payingInvoice.due_amount || payingInvoice.total_amount)}
                  </span>
                </div>
              </div>

              {/* STEP 1: School Bank Details & QR Code */}
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white py-2 px-3 d-flex align-items-center justify-content-between">
                  <h6 className="fw-bold text-dark mb-0 d-flex align-items-center">
                    <span
                      className="badge bg-primary text-white rounded-circle me-2 d-inline-flex align-items-center justify-content-center"
                      style={{ width: '22px', height: '22px' }}
                    >
                      1
                    </span>
                    School Bank Details &amp; QR Code
                  </h6>
                  <small className="text-muted">
                    <i className="ti ti-shield-check text-success me-1"></i>Official School Account
                  </small>
                </Card.Header>

                <Card.Body className="p-3">
                  {feesData.bank_details ? (
                    <Row className="g-3">
                      {/* Left Column: QR Code & UPI */}
                      <Col md={5} className="d-flex flex-column align-items-center justify-content-center">
                        {feesData.bank_details.qr_code ? (
                          <div className="text-center w-100">
                            <div
                              className="position-relative d-inline-block p-2 bg-white border rounded-3 shadow-sm mb-2"
                              style={{ cursor: 'pointer' }}
                              onClick={() => setQrZoom(true)}
                              title="Click to zoom QR code"
                            >
                              <img
                                src={resolveImageUrl(feesData.bank_details.qr_code)}
                                alt="School Payment QR Code"
                                style={{ width: '160px', height: '160px', objectFit: 'contain' }}
                                className="rounded"
                              />
                              <Badge
                                bg="dark"
                                className="position-absolute bottom-0 end-0 m-2 bg-opacity-75 text-white"
                              >
                                <i className="ti ti-zoom-in me-1"></i>Zoom
                              </Badge>
                            </div>
                            <div className="small text-muted fw-semibold mb-1">
                              <i className="ti ti-qrcode text-primary me-1"></i>Scan to Pay
                            </div>
                            <small className="text-muted d-block">
                              Supports GPay, PhonePe, Paytm &amp; BHIM
                            </small>
                          </div>
                        ) : (
                          <div className="text-center py-4 px-2 w-100 bg-light rounded-3 border">
                            <i className="ti ti-qrcode fs-1 text-muted mb-2 d-block"></i>
                            <div className="small fw-semibold text-dark">Scan &amp; Pay QR Code</div>
                            <small className="text-muted d-block">
                              Use the bank details on the right to transfer directly via Net Banking
                              or UPI.
                            </small>
                          </div>
                        )}

                        {feesData.bank_details.upi_id && (
                          <div className="mt-2 w-100 bg-light p-2 rounded-2 border d-flex align-items-center justify-content-between">
                            <div className="text-truncate me-2">
                              <small className="text-muted d-block fw-semibold text-uppercase">
                                UPI ID
                              </small>
                              <span className="small font-monospace fw-bold text-dark text-truncate d-block">
                                {feesData.bank_details.upi_id}
                              </span>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant={copiedField === 'upi' ? 'success' : 'outline-primary'}
                              onClick={() => handleCopy(feesData.bank_details.upi_id, 'UPI ID')}
                            >
                              {copiedField === 'upi' ? (
                                <>
                                  <i className="ti ti-check me-1"></i>Copied
                                </>
                              ) : (
                                <>
                                  <i className="ti ti-copy me-1"></i>Copy
                                </>
                              )}
                            </Button>
                          </div>
                        )}
                      </Col>

                      {/* Right Column: Bank Details Stack */}
                      <Col md={7}>
                        <div
                          className="d-flex flex-column gap-2 pe-1"
                          style={{ maxHeight: '280px', overflowY: 'auto' }}
                        >
                          {feesData.bank_details.bank_name && (
                            <div className="p-2 px-3 rounded-2 border bg-light d-flex align-items-center justify-content-between">
                              <div className="d-flex align-items-center">
                                <i className="ti ti-building-bank text-primary me-2"></i>
                                <div>
                                  <small className="text-uppercase text-muted fw-bold d-block">
                                    Bank Name
                                  </small>
                                  <strong className="small text-dark">
                                    {feesData.bank_details.bank_name}
                                  </strong>
                                </div>
                              </div>
                            </div>
                          )}

                          {feesData.bank_details.account_holder_name && (
                            <div className="p-2 px-3 rounded-2 border bg-light d-flex align-items-center justify-content-between">
                              <div className="d-flex align-items-center text-truncate me-2">
                                <i className="ti ti-user-check text-primary me-2"></i>
                                <div className="text-truncate">
                                  <small className="text-uppercase text-muted fw-bold d-block">
                                    Account Holder
                                  </small>
                                  <strong className="small text-dark text-truncate d-block">
                                    {feesData.bank_details.account_holder_name}
                                  </strong>
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant={copiedField === 'holder' ? 'success' : 'outline-primary'}
                                className="flex-shrink-0"
                                onClick={() =>
                                  handleCopy(
                                    feesData.bank_details.account_holder_name,
                                    'Account Holder Name'
                                  )
                                }
                              >
                                {copiedField === 'holder' ? (
                                  <>
                                    <i className="ti ti-check me-1"></i>Copied
                                  </>
                                ) : (
                                  <>
                                    <i className="ti ti-copy me-1"></i>Copy
                                  </>
                                )}
                              </Button>
                            </div>
                          )}

                          {feesData.bank_details.account_number && (
                            <div className="p-2 px-3 rounded-2 border border-primary border-opacity-50 bg-primary-subtle d-flex align-items-center justify-content-between">
                              <div className="d-flex align-items-center">
                                <i className="ti ti-credit-card text-primary me-2"></i>
                                <div>
                                  <small className="text-uppercase text-primary fw-bold d-block">
                                    Account Number
                                  </small>
                                  <span className="font-monospace fw-bold text-dark">
                                    {feesData.bank_details.account_number}
                                  </span>
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant={copiedField === 'acc' ? 'success' : 'primary'}
                                onClick={() =>
                                  handleCopy(
                                    feesData.bank_details.account_number,
                                    'Account Number'
                                  )
                                }
                              >
                                {copiedField === 'acc' ? (
                                  <>
                                    <i className="ti ti-check me-1"></i>Copied
                                  </>
                                ) : (
                                  <>
                                    <i className="ti ti-copy me-1"></i>Copy
                                  </>
                                )}
                              </Button>
                            </div>
                          )}

                          {feesData.bank_details.ifsc_code && (
                            <div className="p-2 px-3 rounded-2 border bg-light d-flex align-items-center justify-content-between">
                              <div className="d-flex align-items-center">
                                <i className="ti ti-id text-primary me-2"></i>
                                <div>
                                  <small className="text-uppercase text-muted fw-bold d-block">
                                    IFSC Code
                                  </small>
                                  <span className="font-monospace small fw-bold text-dark">
                                    {feesData.bank_details.ifsc_code}
                                  </span>
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant={copiedField === 'ifsc' ? 'success' : 'outline-primary'}
                                onClick={() =>
                                  handleCopy(feesData.bank_details.ifsc_code, 'IFSC Code')
                                }
                              >
                                {copiedField === 'ifsc' ? (
                                  <>
                                    <i className="ti ti-check me-1"></i>Copied
                                  </>
                                ) : (
                                  <>
                                    <i className="ti ti-copy me-1"></i>Copy
                                  </>
                                )}
                              </Button>
                            </div>
                          )}

                          {feesData.bank_details.branch_name && (
                            <div className="p-2 px-3 rounded-2 border bg-light d-flex align-items-center">
                              <i className="ti ti-map-pin text-primary me-2"></i>
                              <div>
                                <small className="text-uppercase text-muted fw-bold d-block">
                                  Branch
                                </small>
                                <span className="small text-dark">
                                  {feesData.bank_details.branch_name}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </Col>
                    </Row>
                  ) : (
                    <Alert variant="warning" className="d-flex align-items-center mb-0 py-3">
                      <i className="ti ti-alert-circle fs-3 me-3 text-warning"></i>
                      <div>
                        <strong className="d-block">School Bank Details Not Configured</strong>
                        <small className="text-muted">
                          The school administrative office has not configured official bank account
                          or QR code details in the system yet. Please contact the school office to
                          get payment instructions.
                        </small>
                      </div>
                    </Alert>
                  )}
                </Card.Body>
              </Card>

              {/* STEP 2: Submit Proof of Payment & Receipt Upload */}
              <Card className="shadow-sm mb-0">
                <Card.Header className="bg-white py-2 px-3 d-flex align-items-center justify-content-between">
                  <h6 className="fw-bold text-dark mb-0 d-flex align-items-center">
                    <span
                      className="badge bg-primary text-white rounded-circle me-2 d-inline-flex align-items-center justify-content-center"
                      style={{ width: '22px', height: '22px' }}
                    >
                      2
                    </span>
                    Submit Proof of Payment for Verification
                  </h6>
                  <small className="text-danger fw-semibold">* Required for verification</small>
                </Card.Header>

                <Card.Body className="p-3">
                  <Row className="g-3 mb-3">
                    {/* Payment Amount */}
                    <Col md={4}>
                      <Form.Label className="fw-bold text-dark small mb-1">
                        Amount Paid (₹) <span className="text-danger">*</span>
                      </Form.Label>
                      {isPartialPaymentAllowed(payingInvoice) ? (
                        <>
                          <InputGroup>
                            <Button
                              type="button"
                              variant="outline-secondary"
                              onClick={() => handleAdjustPayAmount(-1)}
                              disabled={(parseFloat(payAmount) || 0) <= 0}
                              title="Decrease amount by 1"
                            >
                              <i className="ti ti-minus"></i>
                            </Button>
                            <Form.Control
                              type="text"
                              inputMode="decimal"
                              className="text-center fw-semibold"
                              value={payAmount}
                              onChange={handlePayAmountInputChange}
                              required
                            />
                            <Button
                              type="button"
                              variant="outline-secondary"
                              onClick={() => handleAdjustPayAmount(1)}
                              disabled={
                                (parseFloat(payAmount) || 0) >=
                                parseFloat(payingInvoice.due_amount)
                              }
                              title="Increase amount by 1"
                            >
                              <i className="ti ti-plus"></i>
                            </Button>
                          </InputGroup>
                          <small className="text-muted">
                            Max: ₹{formatCurrency(payingInvoice.due_amount)}
                          </small>
                        </>
                      ) : (
                        <>
                          <Form.Control
                            type="text"
                            className="text-center fw-bold bg-light"
                            value={payAmount}
                            readOnly
                            disabled
                            required
                          />
                          <small className="text-danger fw-semibold d-block mt-1">
                            <i className="ti ti-lock me-1"></i>Full payment only
                          </small>
                        </>
                      )}
                    </Col>

                    {/* Payment Mode (Tiny static enum -> Form.Select) */}
                    <Col md={4}>
                      <Form.Label className="fw-bold text-dark small mb-1">
                        Payment Mode <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value)}
                      >
                        <option value="UPI / QR Code">UPI / QR Code</option>
                        <option value="Net Banking (NEFT/RTGS/IMPS)">
                          Net Banking (NEFT/RTGS/IMPS)
                        </option>
                        <option value="Direct Bank Deposit">Direct Bank Deposit</option>
                        <option value="Debit / Credit Card">Debit / Credit Card</option>
                      </Form.Select>
                    </Col>

                    {/* Transaction Reference / UTR */}
                    <Col md={4}>
                      <Form.Label className="fw-bold text-dark small mb-1">
                        Transaction / UTR No.
                      </Form.Label>
                      <Form.Control
                        type="text"
                        placeholder="e.g. UPI Ref / UTR / Txn ID"
                        value={referenceNo}
                        onChange={(e) => setReferenceNo(e.target.value)}
                      />
                      <small className="text-muted">Helps school verify faster</small>
                    </Col>
                  </Row>

                  {/* Payment Receipt Upload Box */}
                  <div className="mb-3">
                    <Form.Label className="fw-bold text-dark small mb-1">
                      Payment Receipt Screenshot / Photo <span className="text-danger">*</span>
                    </Form.Label>

                    {receiptFile ? (
                      <div className="p-3 rounded-3 border border-success border-2 bg-success-subtle d-flex align-items-center justify-content-between gap-2">
                        <div className="d-flex align-items-center text-truncate me-3">
                          {receiptPreview ? (
                            <img
                              src={receiptPreview}
                              alt="Receipt Preview"
                              className="rounded border me-3"
                              style={{ width: '60px', height: '60px', objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              className="rounded bg-white border d-inline-flex align-items-center justify-content-center me-3 flex-shrink-0"
                              style={{ width: '60px', height: '60px' }}
                            >
                              <i className="ti ti-file-type-pdf fs-3 text-danger"></i>
                            </div>
                          )}
                          <div className="text-truncate">
                            <div className="d-flex align-items-center gap-1 mb-1">
                              <i className="ti ti-circle-check text-success"></i>
                              <small className="fw-bold text-success">Receipt Attached</small>
                            </div>
                            <span className="fw-bold text-dark small text-truncate d-block">
                              {receiptFile.name}
                            </span>
                            <small className="text-muted">
                              {(receiptFile.size / 1024).toFixed(1)} KB
                            </small>
                          </div>
                        </div>

                        <div className="d-flex gap-2 flex-shrink-0">
                          <label
                            className="btn btn-sm btn-outline-primary mb-0"
                            style={{ cursor: 'pointer' }}
                          >
                            <i className="ti ti-refresh me-1"></i>Change
                            <input
                              type="file"
                              hidden
                              accept="image/jpeg,image/png,image/jpg,image/webp,application/pdf"
                              onChange={handleReceiptChange}
                            />
                          </label>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-danger"
                            onClick={handleRemoveReceipt}
                          >
                            <i className="ti ti-trash me-1"></i>Remove
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <label
                        className="w-100 p-4 rounded-3 border border-2 border-primary border-opacity-50 text-center d-block bg-light"
                        style={{
                          borderStyle: 'dashed',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="file"
                          hidden
                          accept="image/jpeg,image/png,image/jpg,image/webp,application/pdf"
                          onChange={handleReceiptChange}
                        />
                        <div
                          className="rounded-circle bg-primary-subtle text-primary-emphasis mx-auto mb-2 d-inline-flex align-items-center justify-content-center"
                          style={{ width: '48px', height: '48px' }}
                        >
                          <i className="ti ti-cloud-upload fs-4"></i>
                        </div>
                        <h6 className="fw-bold text-dark mb-1">
                          Click to Upload Payment Receipt
                        </h6>
                        <p className="text-muted small mb-2">
                          Attach screenshot or photo of transaction confirmation from your bank or
                          UPI app
                        </p>
                        <Badge bg="light" text="primary" className="border px-3 py-2 fw-bold">
                          <i className="ti ti-photo me-1"></i> Choose from Files / Gallery
                        </Badge>
                        <div className="text-muted small mt-2">
                          Supported formats: JPG, PNG, WEBP, PDF (Max 5MB)
                        </div>
                      </label>
                    )}
                  </div>

                  {/* Remarks / Notes */}
                  <Form.Group className="mb-3" controlId="parentPayNotes">
                    <Form.Label className="fw-bold text-dark small mb-1">
                      Remarks / Notes (Optional)
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="e.g. Paid via GPay from father's account"
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                    />
                  </Form.Group>

                  <Alert variant="info" className="py-2 px-3 small mb-0 d-flex align-items-center">
                    <i className="ti ti-info-circle fs-5 text-info me-2"></i>
                    <span>
                      After submitting, the school accounts office will verify your payment receipt.
                      The invoice status will show <strong>Pending Verification</strong> until
                      approved.
                    </span>
                  </Alert>
                </Card.Body>
              </Card>
            </Form>
          )}
        </Modal.Body>

        <Modal.Footer className="bg-light">
          <Button
            type="button"
            variant="secondary"
            className="px-3"
            onClick={handleClosePayModal}
            disabled={submittingPayment}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="parent-fee-pay-form"
            variant="primary"
            className="fw-bold px-4"
            disabled={submittingPayment || !receiptFile}
          >
            {submittingPayment ? (
              <>
                <Spinner animation="border" size="sm" className="me-2" />
                Uploading &amp; Submitting...
              </>
            ) : (
              <>
                <i className="ti ti-circle-check me-2"></i>Submit Payment for Verification
              </>
            )}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* QR ZOOM MODAL */}
      <Modal
        show={qrZoom && Boolean(feesData.bank_details?.qr_code)}
        onHide={() => setQrZoom(false)}
        centered
        style={{ zIndex: 1065 }}
      >
        <Modal.Header closeButton>
          <Modal.Title as="h6" className="fw-bold mb-0 text-dark">
            <i className="ti ti-qrcode text-primary me-2"></i>School Payment QR Code
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center p-4">
          {feesData.bank_details?.qr_code && (
            <div className="p-2 border rounded bg-white shadow-sm mb-3">
              <img
                src={resolveImageUrl(feesData.bank_details.qr_code)}
                alt="School Payment QR Code"
                className="img-fluid rounded"
                style={{ maxHeight: '320px', objectFit: 'contain' }}
              />
            </div>
          )}
          {feesData.bank_details?.upi_id && (
            <div className="d-flex align-items-center justify-content-between p-2 bg-light rounded border mb-2">
              <span className="small text-muted font-monospace text-truncate me-2">
                UPI: <strong>{feesData.bank_details.upi_id}</strong>
              </span>
              <Button
                type="button"
                size="sm"
                variant={copiedField === 'zoom_upi' ? 'success' : 'outline-primary'}
                onClick={() => handleCopy(feesData.bank_details.upi_id, 'zoom_upi')}
              >
                {copiedField === 'zoom_upi' ? 'Copied' : 'Copy'}
              </Button>
            </div>
          )}
          <p className="small text-muted mb-0">
            Scan with Google Pay, PhonePe, Paytm, BHIM or any banking UPI app
          </p>
        </Modal.Body>
      </Modal>

      {/* MODAL 3: Receipt Modal */}
      <Modal
        show={showReceiptModal && Boolean(selectedReceipt)}
        onHide={() => setShowReceiptModal(false)}
        centered
        size="lg"
        scrollable
      >
        <Modal.Header closeButton className="bg-light">
          <Modal.Title as="h5" className="fw-bold text-dark">
            <i className="ti ti-receipt me-2 text-primary"></i>Fee Payment Receipt
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="p-4">
          {selectedReceipt && (
            <div className="border rounded-3 p-4 bg-white shadow-sm">
              <div className="text-center border-bottom pb-3 mb-3">
                <h4 className="fw-bold text-dark mb-1">
                  {parent?.school_name || parent?.schoolName || ''}
                </h4>
                {String(selectedReceipt.status || '').toLowerCase() === 'rejected' ? (
                  <Badge
                    pill
                    bg="danger-subtle"
                    text="danger-emphasis"
                    className="border border-danger-subtle fw-bold px-3 py-2"
                  >
                    PAYMENT REJECTED
                  </Badge>
                ) : String(selectedReceipt.status || '').toLowerCase().includes('pending') ||
                  String(selectedReceipt.status || '').toLowerCase().includes('verification') ? (
                  <Badge
                    pill
                    bg="warning-subtle"
                    text="warning-emphasis"
                    className="border border-warning-subtle fw-bold px-3 py-2"
                  >
                    PENDING VERIFICATION
                  </Badge>
                ) : (
                  <Badge
                    pill
                    bg="success-subtle"
                    text="success-emphasis"
                    className="border border-success-subtle fw-bold px-3 py-2"
                  >
                    PAYMENT SUCCESSFUL
                  </Badge>
                )}
              </div>

              {String(selectedReceipt.status || '').toLowerCase() === 'rejected' &&
                (selectedReceipt.rejection_reason || selectedReceipt.notes) && (
                  <Alert variant="danger" className="py-2 px-3 mb-3 small">
                    <strong>Rejection Reason: </strong>
                    {selectedReceipt.rejection_reason || selectedReceipt.notes}
                  </Alert>
                )}

              <Row className="g-3 mb-3">
                <Col sm={6}>
                  <small className="text-muted d-block">Receipt Number</small>
                  <strong className="text-primary font-monospace">
                    {selectedReceipt.receipt_no || `REC-${selectedReceipt.id}`}
                  </strong>
                </Col>
                <Col sm={6} className="text-sm-end">
                  <small className="text-muted d-block">Payment Date</small>
                  <strong className="text-dark">
                    {formatDate(selectedReceipt.payment_date || selectedReceipt.created_at)}
                  </strong>
                </Col>
                <Col sm={6}>
                  <small className="text-muted d-block">Student Name</small>
                  <strong className="text-dark">{fullName}</strong>
                </Col>
                <Col sm={6} className="text-sm-end">
                  <small className="text-muted d-block">Class / Section</small>
                  <strong className="text-dark">
                    {className} ({sectionName || 'A'})
                  </strong>
                </Col>
                <Col sm={6}>
                  <small className="text-muted d-block">Fee Description</small>
                  <strong className="text-dark">
                    {selectedReceipt.fee_title || selectedReceipt.invoice_title || 'Fee Payment'}
                  </strong>
                </Col>
                <Col sm={6} className="text-sm-end">
                  <small className="text-muted d-block">Payment Mode</small>
                  <strong className="text-dark">
                    {selectedReceipt.payment_mode_name || selectedReceipt.payment_method || 'Online'}
                  </strong>
                </Col>
              </Row>

              {selectedReceipt.items && selectedReceipt.items.length > 0 && (
                <div className="mb-3">
                  <Table striped bordered hover responsive size="sm" className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Fee Component</th>
                        <th className="text-end">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedReceipt.items.map((it) => (
                        <tr key={it.id}>
                          <td>{it.component_name}</td>
                          <td className="text-end">₹{formatCurrency(it.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              )}

              <div className="bg-light p-3 rounded-2 d-flex justify-content-between align-items-center">
                <span className="fw-bold text-dark">Amount Paid:</span>
                <span className="fs-4 fw-bold text-success">
                  ₹{formatCurrency(selectedReceipt.amount || selectedReceipt.amount_paid)}
                </span>
              </div>
            </div>
          )}
        </Modal.Body>

        <Modal.Footer>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowReceiptModal(false)}
          >
            Close
          </Button>
          <Button
            type="button"
            variant="outline-secondary"
            className="fw-semibold"
            onClick={() => handleOpenReceiptInTab(selectedReceipt)}
          >
            <i className="ti ti-external-link me-1"></i> View PDF
          </Button>
          <Button
            type="button"
            variant="outline-primary"
            className="fw-semibold"
            onClick={() => handlePrintReceipt(selectedReceipt)}
          >
            <i className="ti ti-printer me-1"></i> Print Receipt
          </Button>
          <Button
            type="button"
            variant="primary"
            className="fw-bold"
            onClick={() => handleDownloadReceiptPdf(selectedReceipt)}
          >
            <i className="ti ti-download me-1"></i> Download PDF
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ParentFees;
