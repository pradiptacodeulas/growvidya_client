import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Row,
  Spinner,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import {
  getAcademicReportOptionsApi,
  getFeeReportApi,
} from '../../../api/adminReport.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';
import { exportFeeReportToExcel } from '../../../utils/excelExport.util';

const INVOICE_STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Partial', label: 'Partial' },
  { value: 'Unpaid', label: 'Unpaid' },
  { value: 'Overdue', label: 'Overdue' },
];

const PAYMENT_STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'Success', label: 'Success' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Failed', label: 'Failed' },
  { value: 'Bounced', label: 'Bounced' },
  { value: 'Refunded', label: 'Refunded' },
];

const formatINR = (val) => {
  const num = Number(val);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const formatDate = (dateStr) => {
  if (!dateStr || String(dateStr).startsWith('0000')) return '—';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const getInvoiceStatusBadge = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'paid') return { bg: 'success-subtle', text: 'success' };
  if (s === 'partial') return { bg: 'warning-subtle', text: 'warning' };
  if (s === 'overdue') return { bg: 'danger-subtle', text: 'danger' };
  return { bg: 'secondary-subtle', text: 'secondary' };
};

const getPaymentStatusBadge = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'success') return { bg: 'success-subtle', text: 'success' };
  if (s === 'pending') return { bg: 'warning-subtle', text: 'warning' };
  return { bg: 'danger-subtle', text: 'danger' };
};

const FeeReport = () => {
  const { user } = useSelector((state) => state.auth || {});

  const [activeView, setActiveView] = useState('invoices');
  const [options, setOptions] = useState({
    academicYears: [],
    classes: [],
    sections: [],
  });
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [defaultAcademicYear, setDefaultAcademicYear] = useState('');
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsReady, setOptionsReady] = useState(false);
  const [branchVersion, setBranchVersion] = useState(0);

  const [filters, setFilters] = useState({
    academicYear: '',
    classId: '',
    sectionId: '',
    status: '',
    paymentMethod: '',
    fromDate: '',
    toDate: '',
  });

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({
    totalInvoiced: 0,
    totalCollected: 0,
    totalDue: 0,
    collectionRatePct: 0,
    invoiceCount: 0,
    paidCount: 0,
    unpaidCount: 0,
    overdueCount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const optionsReqIdRef = useRef(0);
  const reportReqIdRef = useRef(0);

  const resolveBranchContext = useCallback(() => {
    const activeBranchId =
      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
    const resolvedSchoolId = user?.schoolId || user?.school_id || null;
    const resolvedBranchId =
      activeBranchId && activeBranchId !== 'all'
        ? Number(activeBranchId)
        : user?.branchId || user?.branch_id || null;
    return { resolvedSchoolId, resolvedBranchId };
  }, [user?.schoolId, user?.school_id, user?.branchId, user?.branch_id]);

  const fetchOptions = useCallback(async () => {
    const reqId = ++optionsReqIdRef.current;
    try {
      setOptionsLoading(true);
      setOptionsReady(false);
      const { resolvedSchoolId, resolvedBranchId } = resolveBranchContext();
      const res = await getAcademicReportOptionsApi({
        ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
        ...(resolvedSchoolId ? { school_id: Number(resolvedSchoolId) } : {}),
      });
      if (reqId !== optionsReqIdRef.current) return;

      if (res?.data) {
        const years = (res.data.academicYears || []).filter((y) => {
          if (resolvedSchoolId && y.school_id != null && Number(y.school_id) !== Number(resolvedSchoolId)) {
            return false;
          }
          if (resolvedBranchId && y.branch_id != null && Number(y.branch_id) !== Number(resolvedBranchId)) {
            return false;
          }
          return true;
        });

        setOptions({
          academicYears: years,
          classes: res.data.classes || [],
          sections: res.data.sections || [],
        });

        const currentYear = years.find(
          (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
        );
        const initialYear = currentYear
          ? String(currentYear.id)
          : years.length > 0
          ? String(years[0].id)
          : '';

        setDefaultAcademicYear(initialYear);
        setFilters({
          academicYear: initialYear,
          classId: '',
          sectionId: '',
          status: '',
          paymentMethod: '',
          fromDate: '',
          toDate: '',
        });
        setSearchTerm('');
        setDebouncedSearch('');
        setCurrentPage(1);
        setBranchVersion((v) => v + 1);
        setOptionsReady(true);
      }
    } catch (err) {
      if (reqId !== optionsReqIdRef.current) return;
      console.error('Error loading fee report options:', err);
      toast.error('Failed to load filter options.');
    } finally {
      if (reqId === optionsReqIdRef.current) {
        setOptionsLoading(false);
      }
    }
  }, [resolveBranchContext]);

  useEffect(() => {
    fetchOptions();
    const handleBranchChange = () => fetchOptions();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [fetchOptions]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (!optionsReady) return;
    const reqId = ++reportReqIdRef.current;

    const loadReport = async () => {
      try {
        setLoading(true);
        const { resolvedBranchId } = resolveBranchContext();
        const res = await getFeeReportApi({
          view: activeView,
          ...(filters.academicYear ? { academicYearId: filters.academicYear } : {}),
          ...(filters.classId ? { classId: filters.classId } : {}),
          ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
          ...(filters.status ? { status: filters.status } : {}),
          ...(filters.paymentMethod ? { paymentMethod: filters.paymentMethod } : {}),
          ...(filters.fromDate ? { fromDate: filters.fromDate } : {}),
          ...(filters.toDate ? { toDate: filters.toDate } : {}),
          ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          page: currentPage,
          limit: pageSize,
        });

        if (reqId !== reportReqIdRef.current) return;

        if (res?.data) {
          setRecords(res.data.records || []);
          if (res.data.summary) setSummary(res.data.summary);
          if (Array.isArray(res.data.paymentMethods)) {
            setPaymentMethods(res.data.paymentMethods);
          }
          setTotalRecords(res.data.pagination?.total || 0);
          setTotalPages(res.data.pagination?.totalPages || 1);
        }
      } catch (err) {
        if (reqId !== reportReqIdRef.current) return;
        console.error('Error fetching fee report:', err);
        toast.error('Failed to load fee report.');
      } finally {
        if (reqId === reportReqIdRef.current) {
          setLoading(false);
        }
      }
    };

    loadReport();
  }, [
    optionsReady,
    branchVersion,
    activeView,
    filters.academicYear,
    filters.classId,
    filters.sectionId,
    filters.status,
    filters.paymentMethod,
    filters.fromDate,
    filters.toDate,
    debouncedSearch,
    currentPage,
    pageSize,
    resolveBranchContext,
  ]);

  const availableSections = useMemo(() => {
    if (!filters.classId) return [];
    return options.sections.filter((s) => String(s.class_id) === String(filters.classId));
  }, [options.sections, filters.classId]);

  const academicYearOptions = useMemo(
    () => options.academicYears.map((y) => ({ value: String(y.id), label: y.label })),
    [options.academicYears]
  );
  const classOptions = useMemo(
    () => options.classes.map((c) => ({ value: String(c.id), label: c.class_name })),
    [options.classes]
  );
  const sectionOptions = useMemo(
    () => availableSections.map((s) => ({ value: String(s.id), label: s.section_name })),
    [availableSections]
  );
  const paymentMethodOptions = useMemo(
    () => [
      { value: '', label: 'All Methods' },
      ...paymentMethods.map((m) => ({ value: m, label: m })),
    ],
    [paymentMethods]
  );

  const handleViewChange = (nextView) => {
    if (!nextView || nextView === activeView) return;
    setActiveView(nextView);
    setCurrentPage(1);
    setFilters((prev) => ({ ...prev, status: '', paymentMethod: '' }));
  };

  const handleResetFilters = () => {
    setCurrentPage(1);
    setSearchTerm('');
    setDebouncedSearch('');
    setFilters({
      academicYear: defaultAcademicYear,
      classId: '',
      sectionId: '',
      status: '',
      paymentMethod: '',
      fromDate: '',
      toDate: '',
    });
  };

  const handleExportExcel = async () => {
    if (!optionsReady || exporting) return;
    try {
      setExporting(true);
      const { resolvedBranchId } = resolveBranchContext();
      const res = await getFeeReportApi({
        view: activeView,
        ...(filters.academicYear ? { academicYearId: filters.academicYear } : {}),
        ...(filters.classId ? { classId: filters.classId } : {}),
        ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.paymentMethod ? { paymentMethod: filters.paymentMethod } : {}),
        ...(filters.fromDate ? { fromDate: filters.fromDate } : {}),
        ...(filters.toDate ? { toDate: filters.toDate } : {}),
        ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
        ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        page: 1,
        limit: Math.max(totalRecords || 0, 1000),
      });

      const exportRows = res?.data?.records || [];
      if (exportRows.length === 0) {
        toast.info('No fee records to export.');
        return;
      }

      exportFeeReportToExcel({
        view: activeView,
        summary: res?.data?.summary || summary,
        records: exportRows,
        filters,
      });
      toast.success(`Exported ${exportRows.length} record(s) to Excel.`);
    } catch (err) {
      console.error('Error exporting fee report:', err);
      toast.error('Failed to export fee report to Excel.');
    } finally {
      setExporting(false);
    }
  };

  const statusDropdownOptions =
    activeView === 'payments' ? PAYMENT_STATUS_OPTIONS : INVOICE_STATUS_OPTIONS;

  const hasCustomFilters = Boolean(
    filters.classId ||
      filters.sectionId ||
      filters.status ||
      filters.paymentMethod ||
      filters.fromDate ||
      filters.toDate ||
      searchTerm.trim() ||
      filters.academicYear !== defaultAcademicYear
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Fee Collection &amp; Dues Report</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                Fee Report
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Button
            variant="success"
            size="sm"
            onClick={handleExportExcel}
            disabled={exporting || loading || optionsLoading || !optionsReady || totalRecords === 0}
          >
            {exporting ? (
              <>
                <Spinner animation="border" size="sm" className="me-1" /> Exporting...
              </>
            ) : (
              <>
                <i className="ti ti-file-type-xls me-1"></i> Export to Excel
              </>
            )}
          </Button>
        </Col>
      </Row>

      {/* Report View Tabs */}
      <Tabs
        id="fee-report-tabs"
        activeKey={activeView}
        onSelect={handleViewChange}
        className="mb-3"
      >
        <Tab eventKey="invoices" title="Invoices & Dues" />
        <Tab eventKey="payments" title="Payment Collections" />
        <Tab eventKey="defaulters" title="Fee Defaulters" />
      </Tabs>

      {/* Dynamic Auto-Fetching Filters */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="fee_report_year">
                <Form.Label className="fw-semibold mb-1">Academic Year</Form.Label>
                <AppSelect
                  inputId="fee_report_year"
                  options={academicYearOptions}
                  value={
                    academicYearOptions.find((o) => o.value === String(filters.academicYear)) ||
                    null
                  }
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, academicYear: opt ? opt.value : '' }));
                  }}
                  placeholder="All Years"
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="fee_report_class">
                <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                <AppSelect
                  inputId="fee_report_class"
                  options={classOptions}
                  value={classOptions.find((o) => o.value === String(filters.classId)) || null}
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({
                      ...prev,
                      classId: opt ? opt.value : '',
                      sectionId: '',
                    }));
                  }}
                  placeholder="All Classes"
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading || classOptions.length === 0}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="fee_report_section">
                <Form.Label className="fw-semibold mb-1">Section</Form.Label>
                <AppSelect
                  inputId="fee_report_section"
                  options={sectionOptions}
                  value={
                    sectionOptions.find((o) => o.value === String(filters.sectionId)) || null
                  }
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, sectionId: opt ? opt.value : '' }));
                  }}
                  placeholder={filters.classId ? 'All Sections' : 'Select Class'}
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading || !filters.classId || sectionOptions.length === 0}
                  isClearable
                />
              </Form.Group>
            </Col>

            {activeView === 'payments' ? (
              <Col xs={12} sm={6} md={4} lg={2}>
                <Form.Group controlId="fee_report_method">
                  <Form.Label className="fw-semibold mb-1">Method</Form.Label>
                  <AppSelect
                    inputId="fee_report_method"
                    options={paymentMethodOptions}
                    value={
                      paymentMethodOptions.find((o) => o.value === filters.paymentMethod) ||
                      paymentMethodOptions[0]
                    }
                    onChange={(opt) => {
                      setCurrentPage(1);
                      setFilters((prev) => ({ ...prev, paymentMethod: opt ? opt.value : '' }));
                    }}
                    placeholder="All Methods"
                  />
                </Form.Group>
              </Col>
            ) : activeView === 'invoices' ? (
              <Col xs={12} sm={6} md={4} lg={2}>
                <Form.Group controlId="fee_report_status">
                  <Form.Label className="fw-semibold mb-1">Status</Form.Label>
                  <AppSelect
                    inputId="fee_report_status"
                    options={statusDropdownOptions}
                    value={
                      statusDropdownOptions.find((o) => o.value === filters.status) ||
                      statusDropdownOptions[0]
                    }
                    onChange={(opt) => {
                      setCurrentPage(1);
                      setFilters((prev) => ({ ...prev, status: opt ? opt.value : '' }));
                    }}
                    placeholder="All Statuses"
                  />
                </Form.Group>
              </Col>
            ) : null}

            <Col xs={12} sm={6} md={4} lg={activeView === 'defaulters' ? 2 : 1}>
              <Form.Group controlId="fee_report_from_date">
                <Form.Label className="fw-semibold mb-1">From</Form.Label>
                <Form.Control
                  type="date"
                  value={filters.fromDate}
                  onChange={(e) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, fromDate: e.target.value }));
                  }}
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="fee_report_to_date">
                <Form.Label className="fw-semibold mb-1">To</Form.Label>
                <Form.Control
                  type="date"
                  value={filters.toDate}
                  onChange={(e) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, toDate: e.target.value }));
                  }}
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={1}>
              <Button
                variant="outline-secondary"
                type="button"
                className="w-100"
                title="Reset Filters"
                aria-label="Reset Filters"
                onClick={handleResetFilters}
                disabled={optionsLoading || !hasCustomFilters}
              >
                <i className="ti ti-refresh"></i>
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Report Table */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto" className="d-flex align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                {activeView === 'payments'
                  ? 'Payment Receipts'
                  : activeView === 'defaulters'
                  ? 'Fee Defaulters & Pending Dues'
                  : 'Fee Invoices'}
              </Card.Title>
            </Col>
            <Col xs={12} sm={6} md={4} lg={3}>
              <InputGroup size="sm">
                <InputGroup.Text className="bg-white">
                  <i className="ti ti-search text-muted"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder={
                    activeView === 'payments'
                      ? 'Search receipt, invoice or student...'
                      : 'Search invoice or student...'
                  }
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          {activeView === 'payments' ? (
            <Table striped bordered hover responsive className="align-middle text-nowrap mb-0">
              <thead className="table-light">
                <tr>
                  <th className="text-center" style={{ width: '70px' }}>Sl No.</th>
                  <th>Receipt / Txn No.</th>
                  <th>Invoice No.</th>
                  <th style={{ minWidth: '210px' }}>Student</th>
                  <th className="text-center">Class / Section</th>
                  <th className="text-center">Payment Date</th>
                  <th className="text-center">Method</th>
                  <th className="text-end">Amount Paid</th>
                  <th className="text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="text-center py-5 text-muted">
                      <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                      Loading fee payment records...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4">
                      <NoData
                        title="No Payment Records Found"
                        message="No fee payments match the selected filters."
                        imageHeight={100}
                        py={2}
                      />
                    </td>
                  </tr>
                ) : (
                  records.map((rec, idx) => {
                    const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                    const badgeMeta = getPaymentStatusBadge(rec.status);
                    return (
                      <tr key={`fee-payment-${rec.id}`}>
                        <td className="text-center">{globalIdx}</td>
                        <td>
                          <div className="fw-semibold text-dark">{rec.receipt_no || rec.txn_no || '—'}</div>
                          {rec.reference_no && (
                            <small className="text-muted">Ref: {rec.reference_no}</small>
                          )}
                        </td>
                        <td className="text-dark">{rec.invoice_no || '—'}</td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <Avatar src={rec.student_picture} name={rec.student_name} size={32} rounded />
                            <div>
                              <Link
                                to={`/admin/students/${encodeParam(rec.student_id)}`}
                                className="fw-semibold text-dark text-decoration-none d-block"
                              >
                                {rec.student_name}
                              </Link>
                              {rec.admission_number && (
                                <small className="text-muted">{rec.admission_number}</small>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="text-center">
                          {rec.class_name
                            ? `${rec.class_name}${rec.section_name ? ` - ${rec.section_name}` : ''}`
                            : '—'}
                        </td>
                        <td className="text-center">{formatDate(rec.payment_date)}</td>
                        <td className="text-center">
                          <Badge bg="light" text="dark" className="border">
                            {rec.payment_method}
                          </Badge>
                        </td>
                        <td className="text-end fw-bold text-success">{formatINR(rec.amount_paid)}</td>
                        <td className="text-center">
                          <Badge bg={badgeMeta.bg} text={badgeMeta.text}>
                            {rec.status}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </Table>
          ) : (
            <Table striped bordered hover responsive className="align-middle text-nowrap mb-0">
              <thead className="table-light">
                <tr>
                  <th className="text-center" style={{ width: '70px' }}>Sl No.</th>
                  <th>Invoice</th>
                  <th style={{ minWidth: '210px' }}>Student</th>
                  <th className="text-center">Class / Section</th>
                  {activeView === 'defaulters' && <th style={{ minWidth: '170px' }}>Parent Contact</th>}
                  <th className="text-center">Due Date</th>
                  <th className="text-end">Total</th>
                  <th className="text-end">Paid</th>
                  <th className="text-end">Due</th>
                  <th className="text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={activeView === 'defaulters' ? 10 : 9} className="text-center py-5 text-muted">
                      <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                      Loading fee invoice records...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan={activeView === 'defaulters' ? 10 : 9} className="text-center py-4">
                      <NoData
                        title={
                          activeView === 'defaulters'
                            ? 'No Fee Defaulters Found'
                            : 'No Invoices Found'
                        }
                        message="No fee records match the selected filters."
                        imageHeight={100}
                        py={2}
                      />
                    </td>
                  </tr>
                ) : (
                  records.map((rec, idx) => {
                    const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                    const badgeMeta = getInvoiceStatusBadge(rec.status);
                    return (
                      <tr key={`fee-inv-${rec.id}`}>
                        <td className="text-center">{globalIdx}</td>
                        <td>
                          <div className="fw-semibold text-dark">{rec.invoice_no}</div>
                          {rec.title && <small className="text-muted">{rec.title}</small>}
                        </td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <Avatar src={rec.student_picture} name={rec.student_name} size={32} rounded />
                            <div>
                              <Link
                                to={`/admin/students/${encodeParam(rec.student_id)}`}
                                className="fw-semibold text-dark text-decoration-none d-block"
                              >
                                {rec.student_name}
                              </Link>
                              {rec.admission_number && (
                                <small className="text-muted">{rec.admission_number}</small>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="text-center">
                          {rec.class_name
                            ? `${rec.class_name}${rec.section_name ? ` - ${rec.section_name}` : ''}`
                            : '—'}
                        </td>
                        {activeView === 'defaulters' && (
                          <td>
                            <div className="text-dark fw-medium">{rec.parent_name || '—'}</div>
                            {(rec.parent_phone || rec.student_phone) && (
                              <small className="text-muted">
                                {rec.parent_phone || rec.student_phone}
                              </small>
                            )}
                          </td>
                        )}
                        <td className="text-center">
                          <span className={rec.is_overdue ? 'text-danger fw-semibold' : 'text-dark'}>
                            {formatDate(rec.due_date)}
                          </span>
                        </td>
                        <td className="text-end fw-semibold text-dark">{formatINR(rec.total_amount)}</td>
                        <td className="text-end fw-semibold text-success">{formatINR(rec.paid_amount)}</td>
                        <td className="text-end fw-bold text-danger">{formatINR(rec.due_amount)}</td>
                        <td className="text-center">
                          <Badge bg={badgeMeta.bg} text={badgeMeta.text}>
                            {rec.status}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </Table>
          )}
        </Card.Body>

        <TablePaginationFooter
          page={currentPage}
          limit={pageSize}
          total={totalRecords}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onLimitChange={(sz) => {
            setPageSize(Number(sz));
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 25, 50, 100]}
          itemLabel={activeView === 'payments' ? 'payments' : 'invoices'}
          loading={loading}
        />
      </Card>
    </div>
  );
};

export default FeeReport;
