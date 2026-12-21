import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import { confirmAction } from '../../../utils/confirmModal';
import { openSalarySlipPdfInTab } from '../../../pdf/libraryAndPayrollPdf';
import {
  fetchSalariesApi,
  updateSalaryStatusApi,
  retryFailedSalariesApi,
} from '../../../api/adminPayroll.api';
import { fetchTeacherSalariesApi } from '../../../api/teacherPayroll.api';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';

const HISTORY_ROLE_FILTER_OPTIONS = [
  { value: '', label: 'All Roles' },
  { value: '2', label: 'Teacher' },
  { value: '1', label: 'Staff' },
  { value: '3', label: 'Driver' },
];

const HISTORY_STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: '1', label: 'Paid (Successful)' },
  { value: '2', label: 'Pending' },
  { value: '3', label: 'Failed' },
];

const formatMonthYear = (dateStr) => {
  if (!dateStr) return '';
  try {
    const match = String(dateStr).trim().match(/^(\d{4})-(\d{2})/);
    if (match) {
      const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
      return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    }
    const d = new Date(dateStr);
    return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  } catch {
    return dateStr;
  }
};

const getRecordSalaryMonth = (record) => {
  const raw = String(record?.salary_month || record?.payment_date || '').trim();
  if (!raw) return '';
  const isoMatch = raw.match(/^(\d{4})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}`;
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return '';
};

const getStatusLabel = (statusVal) => {
  const s = Number(statusVal);
  if (s === 1) return 'Paid';
  if (s === 3) return 'Failed';
  return 'Pending';
};

const SalaryPaymentHistory = () => {
  const authUser = useSelector((state) => state.auth?.user);
  const teacherUser = useSelector((state) => state.teacherAuth?.teacher || state.teacherAuth?.user);
  const isTeacher =
    window.location.pathname.startsWith('/teacher') ||
    (Boolean(teacherUser) && !window.location.pathname.startsWith('/admin'));
  const basePath = isTeacher ? '/teacher' : '/admin';
  const currentUser = isTeacher ? teacherUser : authUser;

  // Salary Payment History state
  const [salaries, setSalaries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [tableSearch, setTableSearch] = useState('');
  const [salaryMonthFilter, setSalaryMonthFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [downloadingId, setDownloadingId] = useState(null);

  // Selection & Retry state
  const [selectedHistoryIds, setSelectedHistoryIds] = useState([]);
  const [retrying, setRetrying] = useState(false);

  // Active salary payment date setting (used as default date on retry)
  const [salaryDateSetting, setSalaryDateSetting] = useState(null);

  const resolveActiveBranchFilter = useCallback(() => {
    if (isTeacher) {
      const teacherBranch = teacherUser?.branch_id || teacherUser?.branchId || null;
      return parsePositiveBranchId(teacherBranch);
    }
    const isSuper =
      Boolean(currentUser?.isSuperAdmin) ||
      Number(currentUser?.admin_type ?? currentUser?.adminType) === 1;
    const userAssignedBranch = currentUser?.branch_id || currentUser?.branchId || null;
    if (!isSuper && userAssignedBranch) {
      return parsePositiveBranchId(userAssignedBranch);
    }
    const storedBranch =
      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
    return parsePositiveBranchId(storedBranch);
  }, [isTeacher, teacherUser, currentUser]);

  const isEmployeeActive = useCallback((record) => {
    if (!record) return false;
    const empStatus =
      record.employee_status !== undefined && record.employee_status !== null
        ? record.employee_status
        : record.status;
    if (empStatus === undefined || empStatus === null) return true;
    const statusNum = Number(empStatus);
    return statusNum === 1 && statusNum !== 4 && statusNum !== 2 && statusNum !== 0;
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const activeBranch = resolveActiveBranchFilter();
      const params = activeBranch ? { branch_id: activeBranch } : {};
      const fetchFn = isTeacher ? fetchTeacherSalariesApi : fetchSalariesApi;
      const res = await fetchFn(params).catch(() => null);
      if (res?.data?.salary_date_setting) {
        setSalaryDateSetting(res.data.salary_date_setting);
      }
      let rawSalaries = [];
      if (Array.isArray(res?.data?.salaries)) {
        rawSalaries = res.data.salaries;
      } else if (Array.isArray(res?.salaries)) {
        rawSalaries = res.salaries;
      } else if (Array.isArray(res?.data)) {
        rawSalaries = res.data;
      }
      setSalaries(rawSalaries.filter(isEmployeeActive));
    } catch (err) {
      console.error('Error loading salaries:', err);
    } finally {
      setLoading(false);
    }
  }, [isTeacher, resolveActiveBranchFilter, isEmployeeActive]);

  useEffect(() => {
    loadData();
    const handleRefresh = () => {
      loadData();
    };
    if (!isTeacher) {
      window.addEventListener('branch_changed', handleRefresh);
    }
    window.addEventListener('salary_date_updated', handleRefresh);
    return () => {
      if (!isTeacher) {
        window.removeEventListener('branch_changed', handleRefresh);
      }
      window.removeEventListener('salary_date_updated', handleRefresh);
    };
  }, [loadData, isTeacher]);

  const handleStatusChange = async (id, newStatus) => {
    if (isTeacher) return;
    const statusLabel =
      Number(newStatus) === 1 ? 'Paid' : Number(newStatus) === 3 ? 'Failed' : 'Pending';
    if (
      !(await confirmAction({
        title: 'Update Salary Payment Status',
        message: `Are you sure you want to mark this salary payment as ${statusLabel}?`,
        confirmText: 'Yes, Update',
        variant: 'primary',
      }))
    ) {
      return;
    }
    try {
      await updateSalaryStatusApi(id, newStatus);
      toast.success('Payment status updated successfully.');
      setSalaries((prev) =>
        prev.map((s) => (s.id === id ? { ...s, payment_status: Number(newStatus) } : s))
      );
    } catch (err) {
      console.error('Error updating status:', err);
      toast.error('Failed to update status.');
    }
  };

  // Retry failed or pending salary payments without re-paying already paid employees
  const handleRetrySalaries = async (idsToRetry) => {
    if (isTeacher) return;
    const validIds = (Array.isArray(idsToRetry) ? idsToRetry : [idsToRetry])
      .map(Number)
      .filter((id) => !isNaN(id) && id > 0);
    if (validIds.length === 0) {
      toast.info('Please select at least one failed or pending payment to retry.');
      return;
    }
    if (
      !(await confirmAction({
        title: 'Retry Salary Payouts',
        message: `Are you sure you want to retry salary disbursement for ${validIds.length} selected record(s)?`,
        confirmText: 'Yes, Retry Payout',
        variant: 'warning',
      }))
    ) {
      return;
    }

    try {
      setRetrying(true);
      const res = await retryFailedSalariesApi({
        salary_ids: validIds,
        payment_date:
          salaryDateSetting?.configured_salary_date || new Date().toISOString().split('T')[0],
      });
      const summary = res?.data?.summary || res?.summary || {};
      const results = res?.data?.results || res?.results || [];

      if (summary.successful > 0) {
        toast.success(res?.message || `${summary.successful} payment(s) retried successfully.`);
      } else {
        const firstFail = results.find((r) => r.outcome === 'failed');
        toast.warning(firstFail?.message || res?.message || 'Retry could not complete.');
      }

      setSelectedHistoryIds([]);
      await loadData();
    } catch (err) {
      console.error('Error retrying failed salaries:', err);
      toast.error(err?.response?.data?.message || 'Failed to retry salary payments.');
    } finally {
      setRetrying(false);
    }
  };

  // Generate and open Salary Slip PDF directly in a new browser tab
  const handleDirectDownloadPDF = async (salary) => {
    try {
      setDownloadingId(salary.id);
      await openSalarySlipPdfInTab(salary, {
        schoolName:
          currentUser?.schoolName ||
          currentUser?.school_name ||
          authUser?.schoolName ||
          authUser?.school_name ||
          '',
        branchName: salary.campus_name || '',
      });
    } catch (err) {
      console.error('Error opening salary slip PDF:', err);
      toast.error('Failed to generate salary slip PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  // KPI metrics from real salary records
  const salaryStats = useMemo(() => {
    let paidCount = 0;
    let paidAmount = 0;
    let pendingCount = 0;
    let pendingAmount = 0;
    let failedCount = 0;
    let failedAmount = 0;
    const failedIds = [];

    salaries.forEach((s) => {
      const st = Number(s.payment_status || 1);
      const net = Number(s.net_salary || 0);
      if (st === 1) {
        paidCount++;
        paidAmount += net;
      } else if (st === 3) {
        failedCount++;
        failedAmount += net;
        failedIds.push(s.id);
      } else {
        pendingCount++;
        pendingAmount += net;
      }
    });

    return {
      totalCount: salaries.length,
      paidCount,
      paidAmount,
      pendingCount,
      pendingAmount,
      failedCount,
      failedAmount,
      failedIds,
    };
  }, [salaries]);

  const filteredData = useMemo(() => {
    return salaries.filter((s) => {
      if (!isEmployeeActive(s)) {
        return false;
      }
      if (salaryMonthFilter && getRecordSalaryMonth(s) !== salaryMonthFilter) {
        return false;
      }
      if (statusFilter && String(s.payment_status || 1) !== String(statusFilter)) {
        return false;
      }
      if (typeFilter && String(s.user_type) !== String(typeFilter)) {
        return false;
      }
      if (tableSearch.trim()) {
        const q = tableSearch.toLowerCase();
        const name = (s.employee_name || '').toLowerCase();
        const tx = (s.transaction_id || '').toLowerCase();
        const date = (s.payment_date || '').toLowerCase();
        const bank = (s.bank_name || '').toLowerCase();
        const campus = (s.campus_name || '').toLowerCase();
        const bId = String(s.branch_id || '').toLowerCase();
        const sId = String(s.school_id || '').toLowerCase();
        return (
          name.includes(q) ||
          tx.includes(q) ||
          date.includes(q) ||
          bank.includes(q) ||
          campus.includes(q) ||
          bId.includes(q) ||
          sId.includes(q)
        );
      }
      return true;
    });
  }, [salaries, salaryMonthFilter, statusFilter, typeFilter, tableSearch, isEmployeeActive]);

  const handleExportExcel = () => {
    if (!filteredData.length) {
      toast.info('No data to export.');
      return;
    }
    const headers = [
      'Sl No.',
      'School ID',
      'Branch ID',
      'Branch Name',
      'Name',
      'Type',
      'Bank Name',
      'Account No',
      'Amount',
      'Total Deductions',
      'Net Salary',
      'Payment Date',
      'Transaction',
      'Status',
    ];
    const rows = filteredData.map((s, idx) => [
      idx + 1,
      s.school_id ?? (currentUser?.schoolId || currentUser?.school_id || ''),
      s.branch_id ?? (currentUser?.branchId || currentUser?.branch_id || ''),
      `"${(s.campus_name || '').replace(/"/g, '""')}"`,
      `"${(s.employee_name || '').replace(/"/g, '""')}"`,
      s.type_name ||
        (Number(s.user_type) === 2 ? 'Teacher' : Number(s.user_type) === 3 ? 'Driver' : 'Staff'),
      `"${(s.bank_name || '').replace(/"/g, '""')}"`,
      `"${(s.account_no || '').replace(/"/g, '""')}"`,
      Number(s.basic_salary || 0).toFixed(2),
      Number(s.total_deductions || 0).toFixed(2),
      Number(s.net_salary || 0).toFixed(2),
      s.payment_date || '',
      `"${(s.transaction_id || '').replace(/"/g, '""')}"`,
      getStatusLabel(s.payment_status),
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Salary_Payment_History_${salaryMonthFilter ? `${salaryMonthFilter}_` : ''}${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalPages = Math.ceil(filteredData.length / pageSize) || 1;
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredData.slice(start, start + pageSize);
  }, [filteredData, currentPage, pageSize]);

  // All rows on current history page can be selected via Select All
  const isAllHistoryOnPageSelected =
    paginatedData.length > 0 && paginatedData.every((s) => selectedHistoryIds.includes(s.id));

  // Retryable subset of selected history rows (Failed=3 or Pending=2)
  const selectedRetryableIds = useMemo(
    () =>
      salaries
        .filter((s) => selectedHistoryIds.includes(s.id) && Number(s.payment_status) !== 1)
        .map((s) => s.id),
    [salaries, selectedHistoryIds]
  );

  const handleToggleHistoryRow = (id) => {
    setSelectedHistoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllHistoryOnPage = () => {
    if (paginatedData.length === 0) return;
    const pageIds = paginatedData.map((s) => s.id);
    if (isAllHistoryOnPageSelected) {
      const pageSet = new Set(pageIds);
      setSelectedHistoryIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedHistoryIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isTeacher ? 'My Salary' : 'Salary Payment History'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            {!isTeacher && <Breadcrumb.Item linkAs="span">Payroll</Breadcrumb.Item>}
            <Breadcrumb.Item active>
              {isTeacher ? 'My Salary' : 'Salary Payment History'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            onClick={loadData}
            disabled={loading}
            title="Refresh"
          >
            {loading ? (
              <Spinner animation="border" size="sm" />
            ) : (
              <i className="ti ti-refresh"></i>
            )}
          </Button>
          <TableActionMenu
            trigger={
              <Button
                type="button"
                variant="outline-secondary"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-file-export me-2"></i>Export
              </Button>
            }
            items={[
              {
                label: 'Export as Excel',
                icon: 'ti ti-file-type-xls text-success',
                onClick: handleExportExcel,
              },
            ]}
          />
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Payment Status Summary Cards (Admin Only) */}
      {!isTeacher && (
        <Row className="g-3 mb-3">
          <Col xl={3} sm={6}>
            <Card className="mb-0 shadow-sm h-100">
              <Card.Body className="d-flex align-items-center justify-content-between py-3">
                <div>
                  <p className="text-muted mb-1 small fw-medium">Successful Payments (Paid)</p>
                  <h4 className="mb-0 fw-bold text-success">{salaryStats.paidCount}</h4>
                  <small className="text-muted">
                    Total: ₹
                    {salaryStats.paidAmount.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </small>
                </div>
                <span
                  className="bg-success-subtle text-success rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-circle-check fs-4"></i>
                </span>
              </Card.Body>
            </Card>
          </Col>
          <Col xl={3} sm={6}>
            <Card className="mb-0 shadow-sm h-100">
              <Card.Body className="d-flex align-items-center justify-content-between py-3">
                <div>
                  <p className="text-muted mb-1 small fw-medium">Pending Payments</p>
                  <h4 className="mb-0 fw-bold text-warning">{salaryStats.pendingCount}</h4>
                  <small className="text-muted">
                    Total: ₹
                    {salaryStats.pendingAmount.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </small>
                </div>
                <span
                  className="bg-warning-subtle text-warning rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-clock-hour-4 fs-4"></i>
                </span>
              </Card.Body>
            </Card>
          </Col>
          <Col xl={3} sm={6}>
            <Card className="mb-0 shadow-sm h-100">
              <Card.Body className="d-flex align-items-center justify-content-between py-3">
                <div>
                  <p className="text-muted mb-1 small fw-medium">Failed Payments</p>
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h4 className="mb-0 fw-bold text-danger">{salaryStats.failedCount}</h4>
                    {salaryStats.failedCount > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={retrying}
                        onClick={() => handleRetrySalaries(salaryStats.failedIds)}
                        title="Retry all failed payments without paying already-paid employees"
                      >
                        <i className="ti ti-reload me-1"></i>
                        {retrying ? 'Retrying...' : 'Retry Failed'}
                      </Button>
                    )}
                  </div>
                  <small className="text-muted">
                    Total: ₹
                    {salaryStats.failedAmount.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </small>
                </div>
                <span
                  className="bg-danger-subtle text-danger rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-alert-octagon fs-4"></i>
                </span>
              </Card.Body>
            </Card>
          </Col>
          <Col xl={3} sm={6}>
            <Card className="mb-0 shadow-sm h-100">
              <Card.Body className="d-flex align-items-center justify-content-between py-3">
                <div>
                  <p className="text-muted mb-1 small fw-medium">Total Salary Records</p>
                  <h4 className="mb-0 fw-bold text-primary">{salaryStats.totalCount}</h4>
                  <small className="text-muted">All tracked history</small>
                </div>
                <span
                  className="bg-primary-subtle text-primary rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-receipt-rupee fs-4"></i>
                </span>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* Salary Payment History Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                {isTeacher ? 'My Salary Statement' : 'Salary Payment History'}
              </Card.Title>
            </Col>
            <Col xs={12} md="auto" className="d-flex align-items-center flex-wrap gap-2 ms-md-auto">
              {!isTeacher && selectedRetryableIds.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="warning"
                  disabled={retrying}
                  onClick={() => handleRetrySalaries(selectedRetryableIds)}
                  className="fw-semibold d-inline-flex align-items-center"
                >
                  <i className="ti ti-reload me-1"></i>
                  {retrying
                    ? 'Retrying...'
                    : `Retry Selected Failed/Pending (${selectedRetryableIds.length})`}
                </Button>
              )}
              <div className="d-flex align-items-center gap-2">
                <Form.Label
                  htmlFor="salary-history-month-filter"
                  className="small fw-semibold text-muted mb-0 text-nowrap"
                >
                  Salary Month
                </Form.Label>
                <InputGroup style={{ width: salaryMonthFilter ? '200px' : '165px' }}>
                  <Form.Control
                    id="salary-history-month-filter"
                    type="month"
                    aria-label="Filter by salary month"
                    title="Filter by Salary Month"
                    value={salaryMonthFilter}
                    onChange={(e) => {
                      setSalaryMonthFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                  />
                  {salaryMonthFilter && (
                    <Button
                      type="button"
                      variant="outline-secondary"
                      onClick={() => {
                        setSalaryMonthFilter('');
                        setCurrentPage(1);
                      }}
                      title="Clear Salary Month filter"
                      aria-label="Clear Salary Month filter"
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
              </div>
              {!isTeacher && (
                <>
                  <div style={{ width: '140px' }}>
                    <AppSelect
                      id="salary-history-role-filter"
                      options={HISTORY_ROLE_FILTER_OPTIONS}
                      value={
                        HISTORY_ROLE_FILTER_OPTIONS.find(
                          (opt) => String(opt.value) === String(typeFilter)
                        ) || HISTORY_ROLE_FILTER_OPTIONS[0]
                      }
                      aria-label="Filter by role"
                      onChange={(opt) => {
                        setTypeFilter(opt ? opt.value : '');
                        setCurrentPage(1);
                      }}
                      isSearchable={false}
                      isClearable={false}
                    />
                  </div>
                  <div style={{ width: '160px' }}>
                    <AppSelect
                      id="salary-history-status-filter"
                      options={HISTORY_STATUS_FILTER_OPTIONS}
                      value={
                        HISTORY_STATUS_FILTER_OPTIONS.find(
                          (opt) => String(opt.value) === String(statusFilter)
                        ) || HISTORY_STATUS_FILTER_OPTIONS[0]
                      }
                      aria-label="Filter by status"
                      onChange={(opt) => {
                        setStatusFilter(opt ? opt.value : '');
                        setCurrentPage(1);
                      }}
                      isSearchable={false}
                      isClearable={false}
                    />
                  </div>
                </>
              )}
              <InputGroup className="datatable-search-input">
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search..."
                  value={tableSearch}
                  onChange={(e) => {
                    setTableSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                {!isTeacher && (
                  <th className="text-center" style={{ width: '48px' }}>
                    <Form.Check
                      type="checkbox"
                      className="mb-0 d-inline-block"
                      style={{ cursor: paginatedData.length > 0 ? 'pointer' : 'not-allowed' }}
                      checked={isAllHistoryOnPageSelected}
                      disabled={paginatedData.length === 0}
                      onClick={(e) => e.stopPropagation()}
                      onChange={handleToggleSelectAllHistoryOnPage}
                      title="Select all records on this page"
                      aria-label="Select all records on this page"
                    />
                  </th>
                )}
                <th className="text-center">Sl No.</th>
                <th className="text-center">Name</th>
                <th className="text-center">Amount</th>
                <th className="text-center">Total Deductions</th>
                <th className="text-center">Net Salary</th>
                <th className="text-center">Payment Date</th>
                <th className="text-center">Transaction</th>
                <th className="text-center">Status</th>
                <th className="text-center">Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isTeacher ? 9 : 10} className="text-center py-4">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    <span className="text-muted">Loading salary records...</span>
                  </td>
                </tr>
              ) : paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={isTeacher ? 9 : 10} className="text-center py-4">
                    <NoData
                      title="No Salary Records Found"
                      message={
                        salaryMonthFilter
                          ? `No salary payment records found for ${formatMonthYear(salaryMonthFilter)}.`
                          : 'No salary records found.'
                      }
                    />
                  </td>
                </tr>
              ) : (
                paginatedData.map((s, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx;
                  const isDownloadingThis = downloadingId === s.id;
                  const statusNum = Number(s.payment_status || 1);
                  const isPaid = statusNum === 1;
                  const isFailed = statusNum === 3;

                  const actionItems = [
                    {
                      label: isDownloadingThis ? 'Downloading...' : 'Download PDF',
                      icon: 'ti ti-download text-primary',
                      onClick: () => handleDirectDownloadPDF(s),
                    },
                  ];

                  if (!isTeacher && !isPaid) {
                    actionItems.push({
                      label: retrying ? 'Retrying...' : 'Retry Payment',
                      icon: 'ti ti-reload text-success',
                      onClick: () => handleRetrySalaries([s.id]),
                    });
                  }

                  return (
                    <tr key={s.id || idx}>
                      {!isTeacher && (
                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                          <Form.Check
                            type="checkbox"
                            className="mb-0 d-inline-block"
                            style={{ cursor: 'pointer' }}
                            checked={selectedHistoryIds.includes(s.id)}
                            onChange={() => handleToggleHistoryRow(s.id)}
                            title="Select salary record"
                            aria-label={`Select salary record ${globalIdx + 1}`}
                          />
                        </td>
                      )}
                      <td className="text-center">{globalIdx + 1}</td>
                      <td className="text-center">
                        <div className="fw-semibold text-dark">{s.employee_name || '—'}</div>
                        {s.type_name && (
                          <Badge
                            bg={
                              s.type_name === 'Teacher'
                                ? 'info-subtle'
                                : s.type_name === 'Driver'
                                ? 'warning-subtle'
                                : 'primary-subtle'
                            }
                            text={
                              s.type_name === 'Teacher'
                                ? 'info'
                                : s.type_name === 'Driver'
                                ? 'warning'
                                : 'primary'
                            }
                            className={`border ${
                              s.type_name === 'Teacher'
                                ? 'border-info-subtle'
                                : s.type_name === 'Driver'
                                ? 'border-warning-subtle'
                                : 'border-primary-subtle'
                            } mt-1`}
                          >
                            {s.type_name}
                          </Badge>
                        )}
                      </td>
                      <td className="text-center">{Number(s.basic_salary || 0).toFixed(2)}</td>
                      <td className="text-center text-danger">
                        {Number(s.total_deductions || 0).toFixed(2)}
                      </td>
                      <td className="text-center fw-bold text-success">
                        {Number(s.net_salary || 0).toFixed(2)}
                      </td>
                      <td className="text-center">{s.payment_date || '—'}</td>
                      <td className="text-center">
                        <div>{s.transaction_id || '—'}</div>
                        {s.bank_name && (
                          <small className="text-muted">
                            {s.bank_name} {s.account_no ? `(${s.account_no})` : ''}
                          </small>
                        )}
                      </td>
                      <td className="text-center">
                        {isTeacher ? (
                          <Badge
                            bg={
                              isPaid
                                ? 'success-subtle'
                                : isFailed
                                ? 'danger-subtle'
                                : 'warning-subtle'
                            }
                            text={isPaid ? 'success' : isFailed ? 'danger' : 'warning'}
                            className={`border ${
                              isPaid
                                ? 'border-success-subtle'
                                : isFailed
                                ? 'border-danger-subtle'
                                : 'border-warning-subtle'
                            } px-2 py-1`}
                          >
                            {getStatusLabel(statusNum)}
                          </Badge>
                        ) : (
                          <Form.Select
                            size="sm"
                            name="payment_status"
                            value={statusNum}
                            aria-label="Payment status"
                            onChange={(e) => handleStatusChange(s.id, e.target.value)}
                            style={{
                              width: '108px',
                              display: 'inline-block',
                              color: isPaid ? '#0d6832' : isFailed ? '#b91c1c' : '#b45309',
                              backgroundColor: isPaid
                                ? '#e8f7ee'
                                : isFailed
                                ? '#fee2e2'
                                : '#fef3c7',
                              borderColor: isPaid
                                ? '#bbf7d0'
                                : isFailed
                                ? '#fecaca'
                                : '#fde68a',
                              fontWeight: '500',
                            }}
                          >
                            <option value="1">Paid</option>
                            <option value="2">Pending</option>
                            <option value="3">Failed</option>
                          </Form.Select>
                        )}
                      </td>
                      <td className="text-center">
                        <TableActionMenu items={actionItems} />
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
          total={filteredData.length}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onLimitChange={(newLimit) => {
            setPageSize(newLimit);
            setCurrentPage(1);
          }}
          itemLabel="entries"
          loading={loading}
        />
      </Card>
      {/* /Salary Payment History Card */}
    </div>
  );
};

export default SalaryPaymentHistory;
