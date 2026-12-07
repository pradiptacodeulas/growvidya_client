import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
  Stack,
  Tab,
  Tabs,
} from 'react-bootstrap';
import adminFeesApi from '../../../api/adminFees.api';
import AppSelect from '../../../components/common/AppSelect';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { resolveImageUrl } from '../../../utils/url.util';
import {
  openFeeReceiptByIdInTab,
  downloadFeeReceiptById,
  printFeeReceiptById,
} from '../../../pdf/feeReceiptPdf';

const FeesPaymentsList = () => {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMethod, setSelectedMethod] = useState('');
  const [selectedStatus, setSelectedStatus] = useState(''); // '' | 'Pending Verification' | 'Success' | 'Rejected'

  // Verification Modal State
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [copiedField, setCopiedField] = useState(null);

  useEffect(() => {
    fetchPayments();

    const handleBranchChanged = () => {
      fetchPayments();
    };
    window.addEventListener('branch_changed', handleBranchChanged);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChanged);
    };
  }, []);

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const res = await adminFeesApi.getAllPayments();
      const list = res?.data?.payments || [];
      setPayments(list);
    } catch (err) {
      toast.error('Failed to load payment history');
    } finally {
      setLoading(false);
    }
  };

  const pendingCount = useMemo(() => {
    return payments.filter(
      (p) =>
        p.status === 'Pending Verification' ||
        p.status === 'pending' ||
        String(p.status || '').toLowerCase().includes('pending')
    ).length;
  }, [payments]);

  const verifiedCount = useMemo(() => {
    return payments.filter(
      (p) =>
        p.status === 'Success' ||
        p.status === 'success' ||
        p.status === 'Verified' ||
        p.status === 'verified'
    ).length;
  }, [payments]);

  const rejectedCount = useMemo(() => {
    return payments.filter((p) => (p.status || '').toLowerCase() === 'rejected').length;
  }, [payments]);

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  const formatCurrency = (amt) => {
    const val = parseFloat(amt || 0);
    return `₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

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
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleOpenVerifyModal = (payment) => {
    setSelectedPayment(payment);
    setRejectionReason('');
    setVerifyModalOpen(true);
  };

  const handleCloseVerifyModal = () => {
    setVerifyModalOpen(false);
    setSelectedPayment(null);
    setRejectionReason('');
  };

  const handleVerifySubmit = async (action) => {
    if (!selectedPayment) return;
    if (action === 'reject' && !rejectionReason.trim()) {
      toast.warning('Please enter a reason for rejecting this payment.');
      return;
    }

    try {
      setVerifying(true);
      await adminFeesApi.verifyPayment(selectedPayment.id, {
        action,
        reason: rejectionReason.trim(),
      });

      toast.success(
        action === 'approve'
          ? 'Payment verified & approved! Student fee balances updated.'
          : 'Payment marked as rejected.'
      );
      handleCloseVerifyModal();
      await fetchPayments();
    } catch (err) {
      console.error('Verification error:', err);
      toast.error(err?.response?.data?.message || err.message || 'Failed to update payment status');
    } finally {
      setVerifying(false);
    }
  };

  const availablePaymentMethods = useMemo(() => {
    const defaultMethods = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Debit / Credit Card', 'Net Banking'];
    const seen = new Set(defaultMethods.map((m) => m.toLowerCase()));
    const list = [...defaultMethods];

    (payments || []).forEach((p) => {
      const method = p.payment_method || p.method;
      if (method && typeof method === 'string' && !seen.has(method.trim().toLowerCase())) {
        seen.add(method.trim().toLowerCase());
        list.push(method.trim());
      }
    });

    return list;
  }, [payments]);

  const paymentMethodOptions = useMemo(
    () => availablePaymentMethods.map((method) => ({ value: method, label: method })),
    [availablePaymentMethods]
  );

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const matchMethod = !selectedMethod || (p.payment_method || '').toLowerCase() === selectedMethod.toLowerCase();
      const statusLower = (p.status || '').toLowerCase();
      let matchStatus = true;
      if (selectedStatus === 'Pending Verification') {
        matchStatus = statusLower.includes('pending');
      } else if (selectedStatus === 'Success') {
        matchStatus = statusLower === 'success' || statusLower === 'verified';
      } else if (selectedStatus === 'Rejected') {
        matchStatus = statusLower === 'rejected';
      }
      return matchMethod && matchStatus;
    });
  }, [payments, selectedMethod, selectedStatus]);

  const handleOpenReceiptInNewTab = async (row) => {
    try {
      await openFeeReceiptByIdInTab(row.id, { receiptNo: row.receipt_no || '' });
    } catch (err) {
      console.error('Failed to open fee receipt PDF:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to open fee receipt PDF.');
    }
  };

  const handleDownloadReceiptPdf = async (row) => {
    try {
      await downloadFeeReceiptById(row.id);
      toast.success('Fee receipt PDF downloaded successfully.');
    } catch (err) {
      console.error('Failed to download fee receipt PDF:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to download fee receipt PDF.');
    }
  };

  const handlePrintReceiptPdf = async (row) => {
    try {
      await printFeeReceiptById(row.id);
    } catch (err) {
      console.error('Failed to print fee receipt PDF:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to print fee receipt PDF.');
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'index',
        header: 'Sl No.',
        width: '60px',
        align: 'center',
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'receipt_no',
        header: 'Receipt #',
        sortable: true,
        cell: ({ value, row }) => (
          <Button
            type="button"
            variant="link"
            onClick={() => handleOpenReceiptInNewTab(row)}
            className="p-0 fw-bold text-primary text-decoration-none"
            title="Open Fee Receipt PDF in new tab"
          >
            {value}
          </Button>
        ),
      },
      {
        accessorKey: 'transaction_id',
        header: 'Txn / UTR #',
        sortable: true,
        cell: ({ row }) => (
          <div className="d-flex align-items-center gap-1">
            <span className="font-monospace text-muted small">
              {row.transaction_id || row.reference_no || '-'}
            </span>
            {(row.reference_no || row.transaction_id) && (
              <Button
                type="button"
                size="sm"
                variant="link"
                className="p-0 text-muted"
                title="Copy Reference / UTR"
                onClick={() => handleCopy(row.reference_no || row.transaction_id, 'UTR')}
              >
                <i className="ti ti-copy small"></i>
              </Button>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'first_name',
        header: 'Student Name',
        sortable: true,
        cell: ({ row }) => (
          <div>
            <span className="fw-semibold text-dark d-block">
              {row.first_name} {row.last_name || ''}
            </span>
            <small className="text-muted d-block">
              Adm: {row.admission_number || 'N/A'}
            </small>
          </div>
        ),
      },
      {
        accessorKey: 'class_name',
        header: 'Class & Sec',
        sortable: true,
        cell: ({ row }) => (
          <Badge bg="light" text="dark" className="border">
            {row.class_name || '-'}
            {row.section_name ? ` (${row.section_name})` : ''}
          </Badge>
        ),
      },
      {
        accessorKey: 'payment_method',
        header: 'Method',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border">
            {value === 'UPI' ? 'UPI / Online' : value || '-'}
          </Badge>
        ),
      },
      {
        accessorKey: 'payment_date',
        header: 'Date',
        sortable: true,
        cell: ({ row }) => (
          <span className="text-muted small">
            {formatDate(row.payment_date || row.created_at)}
          </span>
        ),
      },
      {
        accessorKey: 'amount_paid',
        header: 'Amount Paid',
        sortable: true,
        align: 'right',
        cell: ({ value }) => (
          <span className="fw-bold text-success">{formatCurrency(value)}</span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '140px',
        align: 'center',
        sortable: true,
        cell: ({ row }) => {
          const s = (row.status || '').toLowerCase();
          if (s.includes('pending')) {
            return (
              <Badge
                bg=""
                className="bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1"
              >
                <i className="ti ti-clock me-1"></i>Pending Verification
              </Badge>
            );
          }
          if (s === 'rejected') {
            return (
              <Badge
                bg=""
                className="bg-danger-subtle text-danger-emphasis border border-danger-subtle px-2 py-1"
              >
                <i className="ti ti-circle-x me-1"></i>Rejected
              </Badge>
            );
          }
          return (
            <Badge
              bg=""
              className="bg-success-subtle text-success-emphasis border border-success-subtle px-2 py-1"
            >
              <i className="ti ti-circle-check me-1"></i>Verified
            </Badge>
          );
        },
      },
      {
        key: 'actions',
        header: 'Action',
        width: '120px',
        align: 'center',
        sortable: false,
        cell: ({ row }) => {
          const isPending = (row.status || '').toLowerCase().includes('pending');
          return (
            <Stack direction="horizontal" gap={1} className="justify-content-center">
              {isPending && (
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  className="fw-semibold d-inline-flex align-items-center gap-1"
                  onClick={() => handleOpenVerifyModal(row)}
                  title="Audit and verify receipt proof"
                >
                  <i className="ti ti-checklist"></i> Verify
                </Button>
              )}
              <TableActionMenu
                items={[
                  ...(isPending
                    ? [
                        {
                          label: 'Review & Verify',
                          icon: 'ti ti-checklist',
                          variant: 'primary',
                          onClick: () => handleOpenVerifyModal(row),
                        },
                      ]
                    : []),
                  {
                    label: 'View Receipt (New Tab)',
                    icon: 'ti ti-external-link',
                    variant: 'primary',
                    onClick: () => handleOpenReceiptInNewTab(row),
                  },
                  {
                    label: 'Download PDF',
                    icon: 'ti ti-download',
                    variant: 'success',
                    onClick: () => handleDownloadReceiptPdf(row),
                  },
                  {
                    label: 'Print Receipt',
                    icon: 'ti ti-printer',
                    variant: 'secondary',
                    onClick: () => handlePrintReceiptPdf(row),
                  },
                ]}
              />
            </Stack>
          );
        },
      },
    ],
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Fee Payments &amp; Verification</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Payments</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-primary"
              onClick={fetchPayments}
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>

            <Button as={Link} to="/admin/fees/invoices" variant="primary">
              <i className="ti ti-file-invoice me-2"></i>Collect / Invoices
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Quick Status Filter Tabs */}
      <Tabs
        id="fee-payments-status-tabs"
        activeKey={selectedStatus || 'all'}
        onSelect={(key) => setSelectedStatus(key === 'all' ? '' : key)}
        className="mb-3"
      >
        <Tab
          eventKey="all"
          title={
            <span>
              All Transactions{' '}
              <Badge bg="secondary" pill className="ms-1">
                {payments.length}
              </Badge>
            </span>
          }
        />
        <Tab
          eventKey="Pending Verification"
          title={
            <span>
              <i className="ti ti-clock me-1"></i>Verification Pending
              {pendingCount > 0 && (
                <Badge bg="danger" pill className="ms-1">
                  {pendingCount}
                </Badge>
              )}
            </span>
          }
        />
        <Tab
          eventKey="Success"
          title={
            <span>
              <i className="ti ti-circle-check me-1"></i>Verified{' '}
              <Badge bg="success" pill className="ms-1">
                {verifiedCount}
              </Badge>
            </span>
          }
        />
        <Tab
          eventKey="Rejected"
          title={
            <span>
              <i className="ti ti-circle-x me-1"></i>Rejected{' '}
              <Badge bg="danger" pill className="ms-1">
                {rejectedCount}
              </Badge>
            </span>
          }
        />
      </Tabs>

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="py-3">
          <Row className="g-3 align-items-end">
            <Col md={3}>
              <Form.Group controlId="filter_payment_method">
                <Form.Label className="fw-semibold small mb-1">Payment Method</Form.Label>
                <AppSelect
                  id="filter_payment_method"
                  size="sm"
                  options={paymentMethodOptions}
                  value={
                    paymentMethodOptions.find((o) => String(o.value) === String(selectedMethod)) ||
                    null
                  }
                  onChange={(opt) => setSelectedMethod(opt ? opt.value : '')}
                  placeholder="All Payment Methods"
                  isClearable
                />
              </Form.Group>
            </Col>
            <Col md={3}>
              <Form.Group controlId="filter_verification_status">
                <Form.Label className="fw-semibold small mb-1">Verification Status</Form.Label>
                <Form.Select
                  size="sm"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                >
                  <option value="">All Statuses</option>
                  <option value="Pending Verification">Pending Verification</option>
                  <option value="Success">Verified / Success</option>
                  <option value="Rejected">Rejected</option>
                </Form.Select>
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Main DataTable */}
      <DataTable
        title="Fee Payment Logs"
        subtitle="Complete ledger of student fee receipts and collection transactions."
        columns={columns}
        data={filteredPayments}
        loading={loading}
        searchPlaceholder="Search by receipt, student, or txn..."
        emptyMessage="No payment transactions found in the system."
      />

      {/* MODAL: Payment Verification & Approval Audit Modal */}
      <Modal
        show={verifyModalOpen && Boolean(selectedPayment)}
        onHide={() => !verifying && handleCloseVerifyModal()}
        centered
        size="lg"
        scrollable
      >
        {selectedPayment && (
          <>
            <Modal.Header closeButton={!verifying} closeVariant="white" className="bg-primary text-white">
              <div>
                <Modal.Title as="h5" className="fw-bold text-white mb-0">
                  <i className="ti ti-checklist me-2"></i>Verify Fee Payment Receipt
                </Modal.Title>
                <div className="small text-white opacity-75">
                  Receipt #{selectedPayment.receipt_no} &bull; Student: {selectedPayment.first_name}{' '}
                  {selectedPayment.last_name || ''}
                </div>
              </div>
            </Modal.Header>

            <Modal.Body className="p-4">
              {/* 1. Student Summary Banner */}
              <div className="p-3 bg-light rounded-3 border mb-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
                <div>
                  <Badge
                    bg=""
                    className="bg-primary-subtle text-primary border border-primary-subtle fw-semibold mb-1"
                  >
                    Adm No: {selectedPayment.admission_number || 'N/A'}
                  </Badge>
                  <h5 className="fw-bold text-dark mb-0">
                    {selectedPayment.first_name} {selectedPayment.last_name || ''}
                  </h5>
                  <span className="small text-muted">
                    Class: {selectedPayment.class_name || '-'}
                    {selectedPayment.section_name ? ` (${selectedPayment.section_name})` : ''}
                    {selectedPayment.branch_name && ` • Campus: ${selectedPayment.branch_name}`}
                  </span>
                </div>

                <div className="text-end bg-white p-2 px-3 rounded-2 border shadow-sm">
                  <span
                    className="text-muted text-uppercase fw-bold d-block"
                    style={{ fontSize: '0.7rem' }}
                  >
                    Submitted Payment
                  </span>
                  <span className="fs-4 fw-bold text-success">
                    {formatCurrency(selectedPayment.amount_paid)}
                  </span>
                </div>
              </div>

              {/* 2. Fee Invoice & Partial Payment Calculation Card */}
              <Card className="mb-3 shadow-sm">
                <Card.Header className="bg-white py-2 px-3 d-flex justify-content-between align-items-center">
                  <span className="fw-bold text-dark small">
                    <i className="ti ti-file-invoice text-primary me-1"></i>Fee Invoice Breakdown
                  </span>
                  <span className="small text-muted">
                    Invoice #{selectedPayment.invoice_no || selectedPayment.invoice_id || 'N/A'}
                  </span>
                </Card.Header>
                <Card.Body className="p-3">
                  <Row className="g-2 mb-2">
                    <Col sm={4}>
                      <span className="text-muted small d-block">Fee Title</span>
                      <strong className="text-dark small">
                        {selectedPayment.invoice_title || selectedPayment.title || '-'}
                      </strong>
                    </Col>
                    <Col sm={4}>
                      <span className="text-muted small d-block">Total Invoice Amount</span>
                      <strong className="text-dark small">
                        {formatCurrency(selectedPayment.invoice_total || selectedPayment.amount_paid)}
                      </strong>
                    </Col>
                    <Col sm={4}>
                      <span className="text-muted small d-block">This Payment</span>
                      <strong className="text-success">
                        {formatCurrency(selectedPayment.amount_paid)}
                      </strong>
                    </Col>
                  </Row>

                  {/* Partial Payment Calculation Notice */}
                  {parseFloat(selectedPayment.invoice_total || 0) >
                  parseFloat(selectedPayment.amount_paid || 0) ? (
                    <Alert variant="info" className="py-2 px-3 small mb-0 d-flex align-items-center">
                      <i className="ti ti-info-circle fs-5 text-info me-2 flex-shrink-0"></i>
                      <span>
                        <strong>Partial Payment Detected:</strong> Upon approval,{' '}
                        {formatCurrency(selectedPayment.amount_paid)} will be credited. The remaining
                        balance of{' '}
                        <strong>
                          {formatCurrency(
                            parseFloat(selectedPayment.invoice_total || 0) -
                              parseFloat(selectedPayment.amount_paid || 0)
                          )}
                        </strong>{' '}
                        will remain due under <strong>Partially Paid</strong> status.
                      </span>
                    </Alert>
                  ) : (
                    <Alert variant="success" className="py-2 px-3 small mb-0 d-flex align-items-center">
                      <i className="ti ti-circle-check fs-5 text-success me-2 flex-shrink-0"></i>
                      <span>
                        <strong>Full Clearance Payment:</strong> Approving this payment will settle the
                        invoice completely (₹0.00 balance).
                      </span>
                    </Alert>
                  )}
                </Card.Body>
              </Card>

              {/* 3. Transaction Details & UTR Matching */}
              <Card className="mb-3 shadow-sm">
                <Card.Header className="bg-white py-2 px-3">
                  <span className="fw-bold text-dark small">
                    <i className="ti ti-credit-card text-primary me-1"></i>Bank &amp; Transaction
                    Details (For Bank Reconciliation)
                  </span>
                </Card.Header>
                <Card.Body className="p-3">
                  <Row className="g-3">
                    <Col md={6}>
                      <span className="text-muted small d-block">Payment Method</span>
                      <Badge bg="light" text="dark" className="border px-2 py-1 fw-medium">
                        {selectedPayment.payment_method || '-'}
                      </Badge>
                    </Col>
                    <Col md={6}>
                      <span className="text-muted small d-block">Transaction Date</span>
                      <strong className="text-dark small">
                        {formatDate(selectedPayment.payment_date || selectedPayment.created_at)}
                      </strong>
                    </Col>
                    <Col xs={12}>
                      <div className="p-2 px-3 bg-light rounded-2 border d-flex align-items-center justify-content-between">
                        <div>
                          <span
                            className="text-muted text-uppercase fw-bold d-block"
                            style={{ fontSize: '0.7rem' }}
                          >
                            Transaction Ref / UTR No.
                          </span>
                          <span className="font-monospace fw-bold text-dark">
                            {selectedPayment.reference_no || selectedPayment.transaction_id || '-'}
                          </span>
                        </div>
                        {(selectedPayment.reference_no || selectedPayment.transaction_id) && (
                          <Button
                            type="button"
                            size="sm"
                            variant={copiedField === 'modal_utr' ? 'success' : 'outline-primary'}
                            onClick={() =>
                              handleCopy(
                                selectedPayment.reference_no || selectedPayment.transaction_id,
                                'modal_utr'
                              )
                            }
                          >
                            {copiedField === 'modal_utr' ? 'Copied!' : 'Copy UTR'}
                          </Button>
                        )}
                      </div>
                    </Col>
                    {selectedPayment.notes && (
                      <Col xs={12}>
                        <span className="text-muted small d-block">Parent Notes</span>
                        <span className="small text-dark fst-italic">"{selectedPayment.notes}"</span>
                      </Col>
                    )}
                  </Row>
                </Card.Body>
              </Card>

              {/* 4. Uploaded Receipt Proof Inspection */}
              <Card className="mb-3 shadow-sm">
                <Card.Header className="bg-white py-2 px-3 d-flex justify-content-between align-items-center">
                  <span className="fw-bold text-dark small">
                    <i className="ti ti-photo text-primary me-1"></i>Uploaded Payment Receipt Proof
                  </span>
                  {selectedPayment.receipt_file && (
                    <Button
                      as="a"
                      href={resolveImageUrl(selectedPayment.receipt_file)}
                      target="_blank"
                      rel="noreferrer"
                      size="sm"
                      variant="outline-primary"
                    >
                      <i className="ti ti-external-link me-1"></i>Open Full Size
                    </Button>
                  )}
                </Card.Header>
                <Card.Body className="p-3 text-center">
                  {selectedPayment.receipt_file ? (
                    selectedPayment.receipt_file.toLowerCase().endsWith('.pdf') ? (
                      <div className="p-4 bg-light rounded-3 border text-center">
                        <i className="ti ti-file-type-pdf fs-1 text-danger mb-2 d-block"></i>
                        <h6 className="fw-bold text-dark mb-2">PDF Document Attached</h6>
                        <Button
                          as="a"
                          href={resolveImageUrl(selectedPayment.receipt_file)}
                          target="_blank"
                          rel="noreferrer"
                          size="sm"
                          variant="outline-danger"
                          className="px-3"
                        >
                          <i className="ti ti-file-text me-1"></i>View / Download PDF Receipt
                        </Button>
                      </div>
                    ) : (
                      <div className="border rounded-2 p-2 bg-light d-inline-block">
                        <img
                          src={resolveImageUrl(selectedPayment.receipt_file)}
                          alt="Payment Receipt Proof"
                          className="rounded img-fluid"
                          style={{ maxHeight: '280px', objectFit: 'contain' }}
                        />
                      </div>
                    )
                  ) : (
                    <div className="p-4 bg-light rounded-3 border text-muted">
                      <i className="ti ti-photo-off fs-2 mb-2 d-block opacity-50"></i>
                      <span className="small">No receipt document attached with this transaction.</span>
                    </div>
                  )}
                </Card.Body>
              </Card>

              {/* 5. Rejection Reason Box (Optional unless rejecting) */}
              <Form.Group className="mb-1" controlId="verify_rejection_reason">
                <Form.Label className="fw-bold text-dark small mb-1">
                  Rejection Reason / Auditor Remarks{' '}
                  <span className="text-muted fw-normal">(Required only if rejecting)</span>
                </Form.Label>
                <Form.Control
                  type="text"
                  placeholder="e.g. UTR not found in bank statement, amount mismatch, illegible screenshot"
                  value={rejectionReason}
                  disabled={verifying}
                  onChange={(e) => setRejectionReason(e.target.value)}
                />
              </Form.Group>
            </Modal.Body>

            <Modal.Footer className="bg-light d-flex justify-content-between flex-wrap gap-2">
              <Button
                type="button"
                variant="outline-secondary"
                className="px-3"
                onClick={handleCloseVerifyModal}
                disabled={verifying}
              >
                Cancel
              </Button>
              <Stack direction="horizontal" gap={2}>
                <Button
                  type="button"
                  variant="outline-danger"
                  className="fw-semibold px-3"
                  onClick={() => handleVerifySubmit('reject')}
                  disabled={verifying}
                >
                  {verifying ? (
                    <Spinner animation="border" size="sm" className="me-1" />
                  ) : (
                    <i className="ti ti-circle-x me-1"></i>
                  )}
                  Reject Payment
                </Button>
                <Button
                  type="button"
                  variant="success"
                  className="fw-bold px-4 shadow-sm"
                  onClick={() => handleVerifySubmit('approve')}
                  disabled={verifying}
                >
                  {verifying ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-1" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <i className="ti ti-circle-check me-1"></i>Approve &amp; Mark Verified
                    </>
                  )}
                </Button>
              </Stack>
            </Modal.Footer>
          </>
        )}
      </Modal>
    </div>
  );
};

export default FeesPaymentsList;
