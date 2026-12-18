import { useState, useEffect, useRef, useCallback } from 'react';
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
  Table,
} from 'react-bootstrap';
import { getPayrollReportApi } from '../../../api/adminReport.api';
import AppSelect from '../../../components/common/AppSelect';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { exportPayrollReportToExcel } from '../../../utils/excelExport.util';

const EMPLOYEE_TYPE_OPTIONS = [
  { value: '', label: 'All Categories' },
  { value: '1', label: 'Staff' },
  { value: '2', label: 'Teacher' },
  { value: '3', label: 'Driver' },
];

const PAYMENT_STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: '1', label: 'Paid' },
  { value: '2', label: 'Pending' },
  { value: '3', label: 'Failed' },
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

const getPaymentStatusBadge = (code) => {
  const num = Number(code);
  if (num === 1) return { label: 'Paid', bg: 'success-subtle', text: 'success' };
  if (num === 2) return { label: 'Pending', bg: 'warning-subtle', text: 'warning' };
  return { label: 'Failed', bg: 'danger-subtle', text: 'danger' };
};

const getEmployeeTypeBadge = (userType) => {
  const num = Number(userType);
  if (num === 2) return { bg: 'info-subtle', text: 'info' };
  if (num === 3) return { bg: 'warning-subtle', text: 'warning' };
  return { bg: 'primary-subtle', text: 'primary' };
};

const PayrollReport = () => {
  const { user } = useSelector((state) => state.auth || {});

  const [branchVersion, setBranchVersion] = useState(0);
  const [filters, setFilters] = useState({
    salaryMonth: '',
    userType: '',
    paymentStatus: '',
    fromDate: '',
    toDate: '',
  });

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({
    totalRecords: 0,
    totalBasicSalary: 0,
    totalDeductions: 0,
    totalNetSalary: 0,
    paidCount: 0,
    pendingCount: 0,
    failedCount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const reportReqIdRef = useRef(0);

  const resolveBranchContext = useCallback(() => {
    const activeBranchId =
      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
    const resolvedBranchId =
      activeBranchId && activeBranchId !== 'all'
        ? Number(activeBranchId)
        : user?.branchId || user?.branch_id || null;
    return { resolvedBranchId };
  }, [user?.branchId, user?.branch_id]);

  // React to branch switching
  useEffect(() => {
    const handleBranchChange = () => {
      setCurrentPage(1);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const reqId = ++reportReqIdRef.current;

    const loadReport = async () => {
      try {
        setLoading(true);
        const { resolvedBranchId } = resolveBranchContext();
        const res = await getPayrollReportApi({
          ...(filters.salaryMonth ? { salaryMonth: filters.salaryMonth } : {}),
          ...(filters.userType ? { userType: filters.userType } : {}),
          ...(filters.paymentStatus ? { paymentStatus: filters.paymentStatus } : {}),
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
          setTotalRecords(res.data.pagination?.total || 0);
          setTotalPages(res.data.pagination?.totalPages || 1);
        }
      } catch (err) {
        if (reqId !== reportReqIdRef.current) return;
        console.error('Error fetching payroll report:', err);
        toast.error('Failed to load payroll report.');
      } finally {
        if (reqId === reportReqIdRef.current) {
          setLoading(false);
        }
      }
    };

    loadReport();
  }, [
    branchVersion,
    filters.salaryMonth,
    filters.userType,
    filters.paymentStatus,
    filters.fromDate,
    filters.toDate,
    debouncedSearch,
    currentPage,
    pageSize,
    resolveBranchContext,
  ]);

  const handleResetFilters = () => {
    setCurrentPage(1);
    setSearchTerm('');
    setDebouncedSearch('');
    setFilters({
      salaryMonth: '',
      userType: '',
      paymentStatus: '',
      fromDate: '',
      toDate: '',
    });
  };

  const handleExportExcel = async () => {
    if (exporting) return;
    try {
      setExporting(true);
      const { resolvedBranchId } = resolveBranchContext();
      const res = await getPayrollReportApi({
        ...(filters.salaryMonth ? { salaryMonth: filters.salaryMonth } : {}),
        ...(filters.userType ? { userType: filters.userType } : {}),
        ...(filters.paymentStatus ? { paymentStatus: filters.paymentStatus } : {}),
        ...(filters.fromDate ? { fromDate: filters.fromDate } : {}),
        ...(filters.toDate ? { toDate: filters.toDate } : {}),
        ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
        ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        page: 1,
        limit: Math.max(totalRecords || 0, 1000),
      });

      const exportRows = res?.data?.records || [];
      if (exportRows.length === 0) {
        toast.info('No payroll records to export.');
        return;
      }

      exportPayrollReportToExcel({
        summary: res?.data?.summary || summary,
        records: exportRows,
        filters,
      });
      toast.success(`Exported ${exportRows.length} payroll record(s) to Excel.`);
    } catch (err) {
      console.error('Error exporting payroll report:', err);
      toast.error('Failed to export payroll report.');
    } finally {
      setExporting(false);
    }
  };

  const hasCustomFilters = Boolean(
    filters.salaryMonth ||
      filters.userType ||
      filters.paymentStatus ||
      filters.fromDate ||
      filters.toDate ||
      searchTerm.trim()
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Payroll &amp; Salary Report</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                Payroll Report
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Button
            variant="success"
            size="sm"
            onClick={handleExportExcel}
            disabled={exporting || loading || totalRecords === 0}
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

      {/* Dynamic Auto-Fetching Filters */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="payroll_report_month">
                <Form.Label className="fw-semibold mb-1">Salary Month</Form.Label>
                <Form.Control
                  type="month"
                  value={filters.salaryMonth}
                  onChange={(e) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, salaryMonth: e.target.value }));
                  }}
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="payroll_report_category">
                <Form.Label className="fw-semibold mb-1">Employee Category</Form.Label>
                <AppSelect
                  inputId="payroll_report_category"
                  options={EMPLOYEE_TYPE_OPTIONS}
                  value={
                    EMPLOYEE_TYPE_OPTIONS.find((o) => o.value === String(filters.userType)) ||
                    EMPLOYEE_TYPE_OPTIONS[0]
                  }
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, userType: opt ? opt.value : '' }));
                  }}
                  placeholder="All Categories"
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="payroll_report_status">
                <Form.Label className="fw-semibold mb-1">Payment Status</Form.Label>
                <AppSelect
                  inputId="payroll_report_status"
                  options={PAYMENT_STATUS_OPTIONS}
                  value={
                    PAYMENT_STATUS_OPTIONS.find((o) => o.value === String(filters.paymentStatus)) ||
                    PAYMENT_STATUS_OPTIONS[0]
                  }
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, paymentStatus: opt ? opt.value : '' }));
                  }}
                  placeholder="All Statuses"
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="payroll_report_from_date">
                <Form.Label className="fw-semibold mb-1">From Date</Form.Label>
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

            <Col xs={12} sm={6} md={4} lg={3}>
              <Form.Group controlId="payroll_report_to_date">
                <Form.Label className="fw-semibold mb-1">To Date</Form.Label>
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
                disabled={!hasCustomFilters}
              >
                <i className="ti ti-refresh"></i>
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Payroll Table */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto" className="d-flex align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Salary Disbursements
              </Card.Title>
            </Col>
            <Col xs={12} sm={6} md={4} lg={3}>
              <InputGroup size="sm">
                <InputGroup.Text className="bg-white">
                  <i className="ti ti-search text-muted"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search employee or transaction..."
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
          <Table striped bordered hover responsive className="align-middle text-nowrap mb-0">
            <thead className="table-light">
              <tr>
                <th className="text-center" style={{ width: '70px' }}>Sl No.</th>
                <th style={{ minWidth: '200px' }}>Employee</th>
                <th className="text-center">Category / Role</th>
                <th>Transaction ID</th>
                <th className="text-center">Payment Date</th>
                <th className="text-end">Basic Salary</th>
                <th className="text-end">Deductions</th>
                <th className="text-end">Net Salary</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading payroll records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-4">
                    <NoData
                      title="No Payroll Records Found"
                      message="No salary disbursements match the selected filters."
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                records.map((rec, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                  const statusMeta = getPaymentStatusBadge(rec.payment_status);
                  const typeMeta = getEmployeeTypeBadge(rec.user_type);
                  return (
                    <tr key={`payroll-rep-${rec.id}`}>
                      <td className="text-center">{globalIdx}</td>
                      <td>
                        <div className="fw-semibold text-dark">{rec.employee_name}</div>
                        <small className="text-muted">
                          ID: {rec.employee_code}
                          {rec.phone ? ` • ${rec.phone}` : ''}
                        </small>
                      </td>
                      <td className="text-center">
                        <Badge bg={typeMeta.bg} text={typeMeta.text} className="d-inline-block mb-1">
                          {rec.employee_type}
                        </Badge>
                        {rec.role_name && rec.role_name !== rec.employee_type && (
                          <div className="small text-muted">{rec.role_name}</div>
                        )}
                      </td>
                      <td className="font-monospace small text-dark">
                        {rec.transaction_id || '—'}
                      </td>
                      <td className="text-center text-dark">{formatDate(rec.payment_date)}</td>
                      <td className="text-end fw-semibold text-dark">
                        {formatINR(rec.basic_salary)}
                      </td>
                      <td className="text-end text-danger">{formatINR(rec.total_deductions)}</td>
                      <td className="text-end fw-bold text-success">{formatINR(rec.net_salary)}</td>
                      <td className="text-center">
                        <Badge
                          bg={statusMeta.bg}
                          text={statusMeta.text}
                          className="d-inline-flex align-items-center gap-1"
                        >
                          <i
                            className="ti ti-circle-filled"
                            style={{ fontSize: '0.45rem' }}
                          ></i>
                          {statusMeta.label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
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
          itemLabel="payroll records"
          loading={loading}
        />
      </Card>
    </div>
  );
};

export default PayrollReport;
