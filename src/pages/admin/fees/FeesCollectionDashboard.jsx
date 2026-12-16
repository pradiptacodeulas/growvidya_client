import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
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
  Table,
} from 'react-bootstrap';
import adminFeesApi from '../../../api/adminFees.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import adminStudentApi from '../../../api/adminStudent.api';
import {
  downloadFeeReceiptPdf,
  openFeeReceiptByIdInTab,
  openFeeReceiptPdfInTab,
  printFeeReceiptPdf,
} from '../../../pdf/feeReceiptPdf';
import AppSelect from '../../../components/common/AppSelect';
import NoData from '../../../components/common/NoData';
import { encodeParam } from '../../../utils/idHelper';

const PAYMENT_METHOD_OPTIONS = [
  { value: 'Cash', label: 'Cash' },
  { value: 'Cheque', label: 'Cheque' },
  { value: 'DD', label: 'Demand Draft (DD)' },
  { value: 'Bank Transfer', label: 'Bank Transfer (NEFT/RTGS)' },
  { value: 'UPI', label: 'UPI / GPay / PhonePe' },
  { value: 'Online', label: 'Online Card' },
];

const FeesCollectionDashboard = () => {
  const { user } = useSelector((state) => state.auth);
  const [stats, setStats] = useState({
    totalInvoiced: 0,
    totalCollected: 0,
    totalDue: 0,
  });
  const [academicYears, setAcademicYears] = useState([]);
  const [selectedAcademicYear, setSelectedAcademicYear] = useState('');
  const [loadingYears, setLoadingYears] = useState(false);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [students, setStudents] = useState([]);
  const [loadingSections, setLoadingSections] = useState(false);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [recentPayments, setRecentPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  const selectedYearRef = useRef('');
  const dashboardReqIdRef = useRef(0);
  const studentsReqIdRef = useRef(0);
  const invoicesReqIdRef = useRef(0);

  // Quick Select State
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedStudentObj, setSelectedStudentObj] = useState(null);

  // Student Invoices State
  const [studentInvoices, setStudentInvoices] = useState([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);

  // Pay Fee Modal State
  const [showPayModal, setShowPayModal] = useState(false);
  const [paying, setPaying] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [payFormData, setPayFormData] = useState({
    amount_paid: '',
    payment_method: 'Cash',
    payment_date: new Date().toISOString().split('T')[0],
    reference_no: '',
    bank_name: '',
    late_fee_paid: 0,
    notes: '',
  });

  // Invoice View Modal State
  const [showViewInvoiceModal, setShowViewInvoiceModal] = useState(false);
  const [viewInvoiceData, setViewInvoiceData] = useState(null);
  const [loadingInvoiceDetail, setLoadingInvoiceDetail] = useState(false);

  // Receipt Modal State
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [receiptData, setReceiptData] = useState(null);
  const [loadingReceipt, setLoadingReceipt] = useState(false);

  useEffect(() => {
    fetchInitialData();

    const handleBranchChange = () => {
      fetchInitialData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, []);

  const loadDashboardMetrics = async (academicYearId = '') => {
    const reqId = ++dashboardReqIdRef.current;
    try {
      setLoading(true);
      const params = academicYearId ? { academic_year_id: academicYearId } : {};
      const [statsRes, payRes] = await Promise.all([
        adminFeesApi.getCollectionStats(params),
        adminFeesApi.getAllPayments(params),
      ]);
      if (reqId !== dashboardReqIdRef.current) return;

      setStats(statsRes?.data || { totalInvoiced: 0, totalCollected: 0, totalDue: 0 });
      setRecentPayments(payRes?.data?.payments || []);
    } catch (err) {
      if (reqId !== dashboardReqIdRef.current) return;
      console.error('Failed to load fees dashboard data:', err);
      toast.error('Failed to load fees collection overview');
    } finally {
      if (reqId === dashboardReqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      setLoadingYears(true);

      // Reset quick-collect selections on initial load / branch switch
      setSelectedClass('');
      setSelectedSection('');
      setSelectedStudentId('');
      setSelectedStudentObj(null);
      setSections([]);
      setStudents([]);
      setStudentInvoices([]);

      const [yearRes, classRes] = await Promise.all([
        adminAcademicApi.getAllAcademicYears({ status: 1 }).catch(() => ({ data: [] })),
        adminAcademicApi.getAllClasses({ status: 1 }),
      ]);

      const yearsList = Array.isArray(yearRes?.data?.academicYears)
        ? yearRes.data.academicYears
        : Array.isArray(yearRes?.data?.academic_years)
        ? yearRes.data.academic_years
        : Array.isArray(yearRes?.data)
        ? yearRes.data
        : Array.isArray(yearRes)
        ? yearRes
        : [];
      setAcademicYears(yearsList);

      const currentYear =
        yearsList.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
        yearsList[0];
      const defaultYearId = currentYear ? String(currentYear.id) : '';
      setSelectedAcademicYear(defaultYearId);
      selectedYearRef.current = defaultYearId;

      const classesList = Array.isArray(classRes?.data)
        ? classRes.data
        : Array.isArray(classRes?.data?.classes)
        ? classRes.data.classes
        : Array.isArray(classRes)
        ? classRes
        : [];
      setClasses(classesList);

      await loadDashboardMetrics(defaultYearId);
    } catch (err) {
      console.error('Failed to load fees dashboard initial data:', err);
      toast.error('Failed to load fees collection overview');
      setLoading(false);
    } finally {
      setLoadingYears(false);
    }
  };

  const handleAcademicYearChange = (yearId) => {
    const nextYear = yearId ? String(yearId) : '';
    setSelectedAcademicYear(nextYear);
    selectedYearRef.current = nextYear;
    setSelectedStudentId('');
    setSelectedStudentObj(null);
    setStudentInvoices([]);

    loadDashboardMetrics(nextYear);

    if (selectedClass) {
      loadStudentsList(selectedClass, selectedSection, nextYear);
    }
  };

  const handleClassChange = async (classId) => {
    setSelectedClass(classId);
    setSelectedSection('');
    setSelectedStudentId('');
    setSelectedStudentObj(null);
    setStudents([]);
    setStudentInvoices([]);

    if (!classId) {
      setSections([]);
      return;
    }

    try {
      setLoadingSections(true);
      const secRes = await adminAcademicApi.getAllSections(classId);
      const secList = Array.isArray(secRes?.data)
        ? secRes.data
        : Array.isArray(secRes?.data?.sections)
        ? secRes.data.sections
        : Array.isArray(secRes)
        ? secRes
        : [];
      setSections(secList);

      // Load all students for this class directly for the selected academic year
      loadStudentsList(classId, '', selectedYearRef.current);
    } catch (err) {
      console.error('Failed to load sections:', err);
    } finally {
      setLoadingSections(false);
    }
  };

  const handleSectionChange = (sectionId) => {
    setSelectedSection(sectionId);
    setSelectedStudentId('');
    setSelectedStudentObj(null);
    setStudentInvoices([]);
    loadStudentsList(selectedClass, sectionId, selectedYearRef.current);
  };

  const loadStudentsList = async (classId, sectionId, academicYearId = selectedYearRef.current) => {
    if (!classId) return;
    const reqId = ++studentsReqIdRef.current;
    try {
      setLoadingStudents(true);
      const params = { classId, class_id: classId, limit: 500 };
      if (sectionId) {
        params.sectionId = sectionId;
        params.section_id = sectionId;
      }
      if (academicYearId) {
        params.academicYear = academicYearId;
        params.academic_year = academicYearId;
        params.academicYearId = academicYearId;
        params.academic_year_id = academicYearId;
      } else {
        params.status = 1;
      }
      const res = await adminStudentApi.getAllStudents(params);
      if (reqId !== studentsReqIdRef.current) return;
      const rawList = res?.data?.students || (Array.isArray(res?.data) ? res.data : []);
      // Deduplicate student records by ID
      const uniqueList = Array.from(new Map(rawList.map((st) => [st.id, st])).values());
      setStudents(uniqueList);
    } catch (err) {
      if (reqId !== studentsReqIdRef.current) return;
      console.error('Failed to load students for selection:', err);
    } finally {
      if (reqId === studentsReqIdRef.current) {
        setLoadingStudents(false);
      }
    }
  };

  const handleStudentChange = async (studentId, academicYearId = selectedYearRef.current) => {
    setSelectedStudentId(studentId);
    if (!studentId) {
      setSelectedStudentObj(null);
      setStudentInvoices([]);
      return;
    }

    const stObj = students.find((s) => String(s.id) === String(studentId));
    setSelectedStudentObj(stObj || null);

    const reqId = ++invoicesReqIdRef.current;
    try {
      setLoadingInvoices(true);
      const params = { student_id: studentId };
      if (academicYearId) {
        params.academic_year_id = academicYearId;
      }
      const res = await adminFeesApi.getAllInvoices(params);
      if (reqId !== invoicesReqIdRef.current) return;
      setStudentInvoices(res?.data?.invoices || []);
    } catch (err) {
      if (reqId !== invoicesReqIdRef.current) return;
      console.error('Failed to load student invoices:', err);
      toast.error('Failed to load student pending invoices');
    } finally {
      if (reqId === invoicesReqIdRef.current) {
        setLoadingInvoices(false);
      }
    }
  };

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => {
        const rawLabel = String(ay.academic_year || ay.name || '').trim();
        const hasCurrentTag = /\(current\)/i.test(rawLabel);
        const isCurrent = Number(ay.is_current) === 1 || String(ay.is_current) === '1' || ay.isCurrent;
        return {
          value: String(ay.id),
          label: isCurrent && !hasCurrentTag ? `${rawLabel} (Current)` : rawLabel,
        };
      }),
    [academicYears]
  );

  const activeAcademicYearLabel = useMemo(() => {
    if (!selectedAcademicYear) return 'All Academic Years';
    const match = academicYears.find((ay) => String(ay.id) === String(selectedAcademicYear));
    return match ? match.academic_year : 'Selected Academic Year';
  }, [academicYears, selectedAcademicYear]);

  const classOptions = useMemo(
    () => classes.map((cls) => ({ value: String(cls.id), label: cls.class_name })),
    [classes]
  );

  const sectionOptions = useMemo(
    () => sections.map((sec) => ({ value: String(sec.id), label: sec.section_name })),
    [sections]
  );

  const studentOptions = useMemo(
    () =>
      students.map((st) => ({
        value: String(st.id),
        label: `${st.first_name} ${st.last_name || ''} (Adm: ${st.admission_number || '-'})`.trim(),
      })),
    [students]
  );

  const handleOpenPayModal = (invoice) => {
    setSelectedInvoice(invoice);
    setPayFormData({
      amount_paid: invoice.due_amount || '',
      payment_method: 'Cash',
      payment_date: new Date().toISOString().split('T')[0],
      reference_no: '',
      bank_name: '',
      late_fee_paid: 0,
      notes: '',
    });
    setShowPayModal(true);
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    if (!selectedInvoice || !selectedStudentId) {
      toast.warning('Please select student and invoice.');
      return;
    }

    const amountNum = parseFloat(payFormData.amount_paid);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.warning('Please enter a valid payment amount.');
      return;
    }

    const dueNum = Math.round(parseFloat(selectedInvoice.due_amount) * 100) / 100;
    const roundedAmount = Math.round(amountNum * 100) / 100;
    const isPartialAllowed = Number(selectedInvoice.allow_partial_payment) === 1;

    if (!isPartialAllowed && Math.abs(roundedAmount - dueNum) > 0.001) {
      toast.error(
        `Partial payment is not allowed for this fee structure. Full outstanding amount of ₹${dueNum.toFixed(2)} is required.`
      );
      setPayFormData((prev) => ({ ...prev, amount_paid: selectedInvoice.due_amount }));
      return;
    }

    try {
      setPaying(true);
      const res = await adminFeesApi.recordPayment({
        invoice_id: selectedInvoice.id,
        student_id: selectedStudentId,
        amount_paid: amountNum,
        payment_method: payFormData.payment_method,
        payment_date: payFormData.payment_date,
        reference_no: payFormData.reference_no,
        bank_name: payFormData.bank_name,
        late_fee_paid: parseFloat(payFormData.late_fee_paid) || 0,
        notes: payFormData.notes,
      });

      toast.success(res?.message || 'Payment recorded successfully!');
      setShowPayModal(false);

      // Show receipt modal
      if (res?.data?.paymentId) {
        handleViewReceipt(res.data.paymentId);
      }

      // Refresh dashboard data and reload student invoices for the active academic year
      const activeYearId = selectedYearRef.current;
      loadDashboardMetrics(activeYearId);
      handleStudentChange(selectedStudentId, activeYearId);
    } catch (err) {
      console.error('Failed to record payment:', err);
      toast.error(err.response?.data?.message || err.message || 'Payment recording failed');
    } finally {
      setPaying(false);
    }
  };

  const handleOpenViewInvoice = async (invoiceId) => {
    try {
      setShowViewInvoiceModal(true);
      setLoadingInvoiceDetail(true);
      const res = await adminFeesApi.getInvoiceById(invoiceId);
      setViewInvoiceData(res?.data || null);
    } catch (err) {
      console.error('Failed to load invoice details:', err);
      toast.error('Failed to load invoice details');
    } finally {
      setLoadingInvoiceDetail(false);
    }
  };

  const handleViewReceipt = async (paymentId) => {
    try {
      setShowReceiptModal(true);
      setLoadingReceipt(true);
      const res = await adminFeesApi.getPaymentById(paymentId);
      setReceiptData(res?.data || null);
    } catch (err) {
      console.error('Failed to load receipt:', err);
      toast.error('Failed to load payment receipt');
    } finally {
      setLoadingReceipt(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toISOString().split('T')[0];
    } catch (e) {
      return dateStr;
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            <i className="ti ti-receipt-tax me-2 text-primary"></i>Fees Collection &amp; Management
          </h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Fees Collection</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button as={Link} to="/admin/fees/invoices" variant="outline-primary">
              <i className="ti ti-file-text me-1"></i>View Invoices
            </Button>
            <Button as={Link} to="/admin/fees/allocations" variant="outline-success">
              <i className="ti ti-user-check me-1"></i>Assign Fees
            </Button>
            <Button as={Link} to="/admin/fees/structures" variant="primary">
              <i className="ti ti-plus me-1"></i>Fee Setup
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Statistics / Top Summary Cards */}
      <Row className="g-3 mb-4">
        <Col xl={4} sm={6} xs={12}>
          <Card bg="primary" text="white" className="border-0 shadow-sm h-100">
            <Card.Body className="p-3">
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <span className="small text-white-50 text-uppercase fw-semibold d-block">
                    Total Invoiced
                  </span>
                  <h3 className="mb-0 text-white fw-bold">
                    ₹{Number(stats.totalInvoiced || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div
                  className="rounded-circle text-white d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '48px', height: '48px', backgroundColor: 'rgba(255, 255, 255, 0.15)' }}
                >
                  <i className="ti ti-file-invoice fs-4"></i>
                </div>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={4} sm={6} xs={12}>
          <Card bg="success" text="white" className="border-0 shadow-sm h-100">
            <Card.Body className="p-3">
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <span className="small text-white-50 text-uppercase fw-semibold d-block">
                    Total Collected
                  </span>
                  <h3 className="mb-0 text-white fw-bold">
                    ₹{Number(stats.totalCollected || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div
                  className="rounded-circle text-white d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '48px', height: '48px', backgroundColor: 'rgba(255, 255, 255, 0.15)' }}
                >
                  <i className="ti ti-wallet fs-4"></i>
                </div>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={4} sm={6} xs={12}>
          <Card bg="danger" text="white" className="border-0 shadow-sm h-100">
            <Card.Body className="p-3">
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <span className="small text-white-50 text-uppercase fw-semibold d-block">
                    Total Pending / Due
                  </span>
                  <h3 className="mb-0 text-white fw-bold">
                    ₹{Number(stats.totalDue || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </h3>
                </div>
                <div
                  className="rounded-circle text-white d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '48px', height: '48px', backgroundColor: 'rgba(255, 255, 255, 0.15)' }}
                >
                  <i className="ti ti-alert-triangle fs-4"></i>
                </div>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Quick Fee Collection Panel */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="mb-0 fw-bold">
            <i className="ti ti-cash me-2 text-success"></i>Quick Collect Fee
          </Card.Title>
          <Stack direction="horizontal" gap={2}>
            <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
              <i className="ti ti-calendar me-1"></i>
              {activeAcademicYearLabel}
            </Badge>
            <Badge bg="light" text="dark" className="border">
              Select Student to Collect
            </Badge>
          </Stack>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col md={3}>
              <Form.Group controlId="quick_academic_year">
                <Form.Label className="fw-semibold">Academic Year</Form.Label>
                <AppSelect
                  id="quick_academic_year"
                  options={academicYearOptions}
                  value={academicYearOptions.find((o) => String(o.value) === String(selectedAcademicYear)) || null}
                  onChange={(opt) => handleAcademicYearChange(opt ? opt.value : '')}
                  placeholder="All Academic Years"
                  isLoading={loadingYears}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="quick_class">
                <Form.Label className="fw-semibold">
                  Select Class <span className="text-danger">*</span>
                </Form.Label>
                <AppSelect
                  id="quick_class"
                  options={classOptions}
                  value={classOptions.find((o) => String(o.value) === String(selectedClass)) || null}
                  onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                  placeholder="-- Choose Class --"
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="quick_section">
                <Form.Label className="fw-semibold">Select Section</Form.Label>
                <AppSelect
                  id="quick_section"
                  options={sectionOptions}
                  value={sectionOptions.find((o) => String(o.value) === String(selectedSection)) || null}
                  onChange={(opt) => handleSectionChange(opt ? opt.value : '')}
                  placeholder="All Sections"
                  isDisabled={!selectedClass}
                  isLoading={loadingSections}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="quick_student">
                <Form.Label className="fw-semibold">
                  Select Student <span className="text-danger">*</span>
                </Form.Label>
                <AppSelect
                  id="quick_student"
                  options={studentOptions}
                  value={studentOptions.find((o) => String(o.value) === String(selectedStudentId)) || null}
                  onChange={(opt) => handleStudentChange(opt ? opt.value : '')}
                  placeholder="-- Select Student --"
                  isDisabled={!selectedClass}
                  isLoading={loadingStudents}
                  isClearable
                />
              </Form.Group>
            </Col>
          </Row>

          {/* Student Pending Invoices Section */}
          {selectedStudentId && (
            <div id="student_fee_container" className="mt-4">
              <hr />
              <h5 className="fw-bold text-primary mb-3">
                <i className="ti ti-receipt me-2"></i>Pending Invoices &amp; Balance
              </h5>

              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Invoice #</th>
                    <th>Title</th>
                    <th>Issue Date</th>
                    <th>Due Date</th>
                    <th>Total Amount</th>
                    <th>Paid</th>
                    <th>Balance Due</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody id="student_invoices_tbody">
                  {loadingInvoices ? (
                    <tr>
                      <td colSpan={9} className="text-center py-4 text-muted">
                        <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                        Loading student invoices...
                      </td>
                    </tr>
                  ) : studentInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-4">
                        <NoData
                          title="No Invoices Found"
                          message="No pending fee invoices found for this student."
                          imageHeight={90}
                          py={2}
                        />
                      </td>
                    </tr>
                  ) : (
                    studentInvoices.map((inv) => (
                      <tr key={`inv-${inv.id}`}>
                        <td className="fw-bold">{inv.invoice_no}</td>
                        <td>{inv.title}</td>
                        <td>{formatDate(inv.issue_date)}</td>
                        <td>{formatDate(inv.due_date)}</td>
                        <td>₹{parseFloat(inv.total_amount || 0).toFixed(2)}</td>
                        <td className="text-success">₹{parseFloat(inv.paid_amount || 0).toFixed(2)}</td>
                        <td className="text-danger fw-bold">₹{parseFloat(inv.due_amount || 0).toFixed(2)}</td>
                        <td>
                          {inv.status === 'Paid' ? (
                            <Badge bg="success">PAID</Badge>
                          ) : inv.status === 'Partial' ? (
                            <Badge bg="warning" text="dark">
                              PARTIAL
                            </Badge>
                          ) : (
                            <Badge bg="danger">UNPAID</Badge>
                          )}
                        </td>
                        <td>
                          <Stack direction="horizontal" gap={1}>
                            {parseFloat(inv.due_amount) > 0 ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="success"
                                onClick={() => handleOpenPayModal(inv)}
                              >
                                <i className="ti ti-cash me-1"></i>Collect
                              </Button>
                            ) : (
                              <Badge
                                bg=""
                                className="bg-success-subtle text-success border border-success-subtle"
                              >
                                <i className="ti ti-check me-1"></i>Paid
                              </Badge>
                            )}
                            <Button
                              as={Link}
                              to={`/admin/fees/invoices/view/${encodeParam(inv.id)}`}
                              size="sm"
                              variant="outline-secondary"
                              title="View Invoice"
                            >
                              <i className="ti ti-eye"></i>
                            </Button>
                          </Stack>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Recent Payments Log */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="mb-0 fw-bold">
            <i className="ti ti-history me-2 text-info"></i>Recent Fee Collections
            <Badge bg="info-subtle" text="info" className="ms-2 border border-info-subtle fw-normal fs-12">
              {activeAcademicYearLabel}
            </Badge>
          </Card.Title>
          <Button as={Link} to="/admin/fees/payments" variant="link" size="sm" className="text-decoration-none">
            View All Collections &rarr;
          </Button>
        </Card.Header>
        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Receipt #</th>
                <th>Txn #</th>
                <th>Student</th>
                <th>Class &amp; Sec</th>
                <th>Payment Method</th>
                <th>Date</th>
                <th>Amount Paid</th>
                <th>Status</th>
                <th>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-4 text-muted">
                    <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                    Loading recent collections...
                  </td>
                </tr>
              ) : recentPayments.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-4">
                    <NoData
                      title="No Payment Records Found"
                      message="No fee payment records found."
                      imageHeight={90}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                recentPayments.slice(0, 10).map((pay) => (
                  <tr key={`pay-${pay.id}`}>
                    <td className="fw-bold text-primary">{pay.receipt_no}</td>
                    <td>
                      <small className="text-muted">{pay.txn_no}</small>
                    </td>
                    <td className="fw-semibold">
                      {pay.first_name || pay.student_name} {pay.last_name || ''}
                      <br />
                      <small className="text-muted">Adm: {pay.admission_number || pay.admission_no || '-'}</small>
                    </td>
                    <td>
                      {pay.class_name || '-'} {pay.section_name && `- ${pay.section_name}`}
                    </td>
                    <td>
                      <Badge bg="light" text="dark" className="border">
                        {pay.payment_method === 'UPI' ? 'UPI / Online Transfer' : pay.payment_method}
                      </Badge>
                    </td>
                    <td>
                      {new Date(pay.payment_date).toLocaleDateString('en-GB', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="fw-bold text-success">
                      ₹{Number(pay.amount_paid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td>
                      {(() => {
                        const s = (pay.status || '').toLowerCase();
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
                        if (s.includes('reject')) {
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
                            <i className="ti ti-circle-check me-1"></i>Success
                          </Badge>
                        );
                      })()}
                    </td>
                    <td>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline-secondary"
                        onClick={async () => {
                          try {
                            await openFeeReceiptByIdInTab(pay.id, {
                              receiptNo: pay.receipt_no || '',
                              fallbackContext: {
                                schoolName: user?.schoolName || user?.school_name || '',
                              },
                            });
                          } catch (err) {
                            console.error('Failed to open receipt PDF:', err);
                            toast.error(
                              err?.response?.data?.message || err?.message || 'Failed to open receipt PDF.'
                            );
                          }
                        }}
                      >
                        <i className="ti ti-file-text me-1"></i>Receipt
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      {/* Pay Fee Modal */}
      <Modal
        show={showPayModal && Boolean(selectedInvoice)}
        onHide={() => !paying && setShowPayModal(false)}
        centered
      >
        {selectedInvoice && (
          <Form onSubmit={handlePaySubmit}>
            <Modal.Header closeButton={!paying}>
              <Modal.Title as="h5" className="fw-bold">
                <i className="ti ti-cash me-2 text-primary"></i>Receive Fee Payment
              </Modal.Title>
            </Modal.Header>

            <Modal.Body className="p-4">
              <div className="mb-3 p-3 bg-light rounded border">
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Invoice No:</span>
                  <span className="fw-bold text-dark">{selectedInvoice.invoice_no}</span>
                </div>
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Title:</span>
                  <span className="fw-medium">{selectedInvoice.title}</span>
                </div>
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Total Amount:</span>
                  <span>
                    ₹{Number(selectedInvoice.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="fw-bold text-danger">Balance Due:</span>
                  <span className="fw-bold text-danger fs-6">
                    ₹{Number(selectedInvoice.due_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <Form.Group className="mb-3" controlId="payAmount">
                <Form.Label className="fw-semibold">
                  Payment Amount (₹) <span className="text-danger">*</span>
                </Form.Label>
                <Form.Control
                  type="number"
                  size="lg"
                  step="0.01"
                  min={Number(selectedInvoice.allow_partial_payment) === 1 ? '1' : selectedInvoice.due_amount}
                  max={selectedInvoice.due_amount}
                  className="fw-bold text-success"
                  required
                  readOnly={Number(selectedInvoice.allow_partial_payment) !== 1}
                  value={payFormData.amount_paid}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => {
                    if (Number(selectedInvoice.allow_partial_payment) !== 1) return;
                    setPayFormData({ ...payFormData, amount_paid: e.target.value });
                  }}
                />
                {Number(selectedInvoice.allow_partial_payment) !== 1 && (
                  <small className="text-danger fw-semibold d-block mt-1">
                    Full payment only (Partial payment is disabled for this fee structure)
                  </small>
                )}
              </Form.Group>

              <Row className="g-2 mb-3">
                <Col md={6}>
                  <Form.Group controlId="payMethod">
                    <Form.Label className="fw-semibold">
                      Payment Method <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="payMethod"
                      name="payment_method"
                      options={PAYMENT_METHOD_OPTIONS}
                      value={
                        PAYMENT_METHOD_OPTIONS.find(
                          (o) => o.value === payFormData.payment_method
                        ) || null
                      }
                      onChange={(opt) =>
                        setPayFormData({
                          ...payFormData,
                          payment_method: opt ? opt.value : 'Cash',
                        })
                      }
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="payDate">
                    <Form.Label className="fw-semibold">
                      Payment Date <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="date"
                      value={payFormData.payment_date}
                      onChange={(e) => setPayFormData({ ...payFormData, payment_date: e.target.value })}
                      required
                    />
                  </Form.Group>
                </Col>
              </Row>

              <Row className="g-2 mb-3">
                <Col md={6}>
                  <Form.Group controlId="payRef">
                    <Form.Label className="fw-semibold">Reference / Cheque #</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Ref No / UTR / Cheque No"
                      value={payFormData.reference_no}
                      onChange={(e) => setPayFormData({ ...payFormData, reference_no: e.target.value })}
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group controlId="payBank">
                    <Form.Label className="fw-semibold">Bank Name (If Cheque/DD)</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Bank Name"
                      value={payFormData.bank_name}
                      onChange={(e) => setPayFormData({ ...payFormData, bank_name: e.target.value })}
                    />
                  </Form.Group>
                </Col>
              </Row>

              <Form.Group controlId="payNotes">
                <Form.Label className="fw-semibold">Remarks / Notes</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={2}
                  placeholder="Optional payment notes..."
                  value={payFormData.notes}
                  onChange={(e) => setPayFormData({ ...payFormData, notes: e.target.value })}
                />
              </Form.Group>
            </Modal.Body>

            <Modal.Footer className="bg-light">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => setShowPayModal(false)}
                disabled={paying}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={paying}>
                {paying ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-1" />
                    Recording...
                  </>
                ) : (
                  `Receive ₹${payFormData.amount_paid || '0'}`
                )}
              </Button>
            </Modal.Footer>
          </Form>
        )}
      </Modal>

      {/* View Invoice Detail Modal */}
      <Modal
        show={showViewInvoiceModal}
        onHide={() => setShowViewInvoiceModal(false)}
        centered
        size="lg"
      >
        <Modal.Header closeButton closeVariant="white" className="bg-dark text-white">
          <Modal.Title as="h5" className="text-white fw-bold">
            <i className="ti ti-file-invoice me-2"></i>
            Fee Invoice - {viewInvoiceData?.invoice_no}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="p-4" id="printableInvoiceDetail">
          {loadingInvoiceDetail ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" />
              <p className="mt-2 text-muted mb-0">Loading invoice details...</p>
            </div>
          ) : !viewInvoiceData ? (
            <div className="text-center py-4 text-danger">Failed to load invoice details.</div>
          ) : (
            <div>
              <div className="d-flex justify-content-between align-items-start border-bottom pb-3 mb-3">
                <div>
                  <h4 className="fw-bold text-primary mb-1">GROWVIDYA ACADEMY</h4>
                  <p className="text-muted small mb-0">Official Student Fee Invoice</p>
                </div>
                <div className="text-end">
                  <h5 className="fw-bold mb-1">{viewInvoiceData.invoice_no}</h5>
                  <Badge bg="light" text="dark" className="border me-1">
                    Issue: {formatDate(viewInvoiceData.issue_date)}
                  </Badge>
                  <Badge bg="" className="bg-danger-subtle text-danger border border-danger-subtle">
                    Due: {formatDate(viewInvoiceData.due_date)}
                  </Badge>
                </div>
              </div>

              <Row className="bg-light p-3 rounded mb-3 g-2 mx-0">
                <Col md={6}>
                  <p className="mb-1 text-muted small">Billed To:</p>
                  <h6 className="fw-bold mb-0">
                    {viewInvoiceData.first_name} {viewInvoiceData.last_name || ''}
                  </h6>
                  <small className="text-muted">
                    Adm No: {viewInvoiceData.admission_number || '-'} | Roll: {viewInvoiceData.roll_number || '-'}
                  </small>
                </Col>
                <Col md={6} className="text-md-end">
                  <p className="mb-1 text-muted small">Class &amp; Section:</p>
                  <h6 className="fw-bold mb-0">
                    {viewInvoiceData.class_name}{' '}
                    {viewInvoiceData.section_name && `(${viewInvoiceData.section_name})`}
                  </h6>
                  <small className="text-muted">
                    Academic Year: {viewInvoiceData.academic_year || '-'}
                  </small>
                </Col>
              </Row>

              <div className="border rounded overflow-hidden mb-3">
                <Table bordered size="sm" responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>#</th>
                      <th>Fee Component / Item</th>
                      <th className="text-end" style={{ width: '150px' }}>
                        Amount (₹)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {(viewInvoiceData.items || []).map((item, idx) => (
                      <tr key={`item-${item.id || idx}`}>
                        <td>{idx + 1}</td>
                        <td className="fw-medium">{item.component_name}</td>
                        <td className="text-end fw-semibold">
                          ₹{Number(item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="table-light">
                    <tr>
                      <td colSpan={2} className="text-end fw-bold">
                        Total Amount:
                      </td>
                      <td className="text-end fw-bold fs-6">
                        ₹
                        {Number(viewInvoiceData.total_amount || 0).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                    <tr>
                      <td colSpan={2} className="text-end fw-bold text-success">
                        Paid Amount:
                      </td>
                      <td className="text-end fw-bold text-success">
                        ₹
                        {Number(viewInvoiceData.paid_amount || 0).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                    <tr className="table-danger">
                      <td colSpan={2} className="text-end fw-bold text-danger">
                        Balance Due:
                      </td>
                      <td className="text-end fw-bold text-danger fs-6">
                        ₹
                        {Number(viewInvoiceData.due_amount || 0).toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                    </tr>
                  </tfoot>
                </Table>
              </div>
            </div>
          )}
        </Modal.Body>

        <Modal.Footer className="bg-light">
          <Button type="button" variant="outline-secondary" onClick={() => window.print()}>
            <i className="ti ti-printer me-1"></i> Print Invoice
          </Button>
          <Button type="button" variant="outline-secondary" onClick={() => setShowViewInvoiceModal(false)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Official Fee Receipt Modal */}
      <Modal show={showReceiptModal} onHide={() => setShowReceiptModal(false)} centered>
        <Modal.Header closeButton closeVariant="white" className="bg-dark text-white">
          <Modal.Title as="h5" className="text-white fw-bold">
            <i className="ti ti-receipt me-2"></i>
            Fee Receipt - {receiptData?.receipt_no}
          </Modal.Title>
        </Modal.Header>

        <Modal.Body className="p-4" id="printableReceipt">
          {loadingReceipt ? (
            <div className="text-center py-4">
              <Spinner animation="border" variant="primary" />
              <p className="mt-2 text-muted mb-0">Loading receipt...</p>
            </div>
          ) : !receiptData ? (
            <div className="text-center py-4 text-danger">Failed to load receipt details.</div>
          ) : (
            <div>
              {(() => {
                const schoolName =
                  receiptData.school_name ||
                  receiptData.schoolName ||
                  user?.schoolName ||
                  user?.school_name ||
                  '';
                let branchName = receiptData.branch_name || '';
                if (schoolName && branchName) {
                  const escapedSchoolName = schoolName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                  branchName = branchName
                    .replace(new RegExp(escapedSchoolName, 'gi'), '')
                    .replace(/^[\s(\-–/]+/, '')
                    .replace(/[\s)\-–/]+$/, '')
                    .trim();
                }
                return (
                  <div className="text-center border-bottom pb-3 mb-3">
                    {schoolName && <h4 className="fw-bold text-primary mb-1">{schoolName}</h4>}
                    {branchName && <p className="fw-semibold text-dark mb-1 small">{branchName}</p>}
                    <p className="text-muted small mb-0">Official Student Fee Payment Receipt</p>
                  </div>
                );
              })()}

              <div className="d-flex justify-content-between mb-2">
                <span className="text-muted">Receipt Number:</span>
                <span className="fw-bold text-primary">{receiptData.receipt_no}</span>
              </div>
              <div className="d-flex justify-content-between mb-2">
                <span className="text-muted">Transaction ID:</span>
                <span>{receiptData.txn_no}</span>
              </div>
              <div className="d-flex justify-content-between mb-2">
                <span className="text-muted">Payment Date:</span>
                <span>{new Date(receiptData.payment_date).toLocaleDateString()}</span>
              </div>

              <div className="p-3 bg-light rounded my-3">
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Student Name:</span>
                  <span className="fw-bold text-dark">
                    {receiptData.first_name} {receiptData.last_name || ''}
                  </span>
                </div>
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Admission No:</span>
                  <span>{receiptData.admission_number || '-'}</span>
                </div>
                <div className="d-flex justify-content-between mb-1">
                  <span className="text-muted">Class &amp; Section:</span>
                  <span>
                    {receiptData.class_name} {receiptData.section_name && `(${receiptData.section_name})`}
                  </span>
                </div>
                <div className="d-flex justify-content-between">
                  <span className="text-muted">Invoice No:</span>
                  <span>{receiptData.invoice_no || '-'}</span>
                </div>
              </div>

              <div className="d-flex justify-content-between align-items-center border-top border-bottom py-2 my-2">
                <span className="fw-bold">Amount Paid ({receiptData.payment_method}):</span>
                <span className="fw-bold text-success fs-5">
                  ₹{Number(receiptData.amount_paid).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>

              {receiptData.reference_no && (
                <div className="d-flex justify-content-between text-muted small mb-1">
                  <span>Payment Reference:</span>
                  <span>{receiptData.reference_no}</span>
                </div>
              )}
              {receiptData.invoice_due !== undefined && (
                <div className="d-flex justify-content-between text-muted small">
                  <span>Remaining Balance:</span>
                  <span className="fw-bold text-danger">
                    ₹{Number(receiptData.invoice_due).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div className="mt-4 pt-3 border-top text-center text-muted small">
                <p className="mb-0">This is a system generated computer receipt.</p>
                <p className="mb-0">Thank you for your payment!</p>
              </div>
            </div>
          )}
        </Modal.Body>

        <Modal.Footer className="bg-light flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            disabled={!receiptData}
            onClick={async () => {
              try {
                await openFeeReceiptPdfInTab(
                  receiptData,
                  { schoolName: user?.schoolName || user?.school_name || '' },
                  { title: `Fee Receipt - ${receiptData?.receipt_no || ''}` }
                );
              } catch (err) {
                console.error('Failed to open receipt PDF:', err);
                toast.error('Failed to open receipt PDF.');
              }
            }}
          >
            <i className="ti ti-external-link me-1"></i> Open in New Tab
          </Button>
          <Button
            type="button"
            variant="outline-secondary"
            disabled={!receiptData}
            onClick={async () => {
              try {
                await printFeeReceiptPdf(receiptData, {
                  schoolName: user?.schoolName || user?.school_name || '',
                });
              } catch (err) {
                console.error('Failed to print receipt PDF:', err);
                toast.error('Failed to print receipt PDF.');
              }
            }}
          >
            <i className="ti ti-printer me-1"></i> Print Receipt
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!receiptData}
            onClick={async () => {
              try {
                await downloadFeeReceiptPdf(
                  receiptData,
                  { schoolName: user?.schoolName || user?.school_name || '' },
                  `Fee_Receipt_${String(receiptData?.receipt_no || 'receipt').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
                );
                toast.success('Fee receipt PDF downloaded successfully.');
              } catch (err) {
                console.error('Failed to download receipt PDF:', err);
                toast.error('Failed to download receipt PDF.');
              }
            }}
          >
            <i className="ti ti-download me-1"></i> Download PDF
          </Button>
          <Button type="button" variant="outline-secondary" onClick={() => setShowReceiptModal(false)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default FeesCollectionDashboard;
