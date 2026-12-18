import { useState, useEffect, useCallback, useMemo } from 'react';
import { confirmAction } from '../../../utils/confirmModal';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Alert,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import {
  fetchSalariesApi,
  fetchBulkSalaryCandidatesApi,
  processBulkSalaryApi,
  retryFailedSalariesApi,
} from '../../../api/adminPayroll.api';
import { fetchTeacherSalariesApi } from '../../../api/teacherPayroll.api';
import { encodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';

const BULK_USER_TYPE_OPTIONS = [
  { value: '', label: 'All Registered Types' },
  { value: '1', label: '1 - Staff (user_master)' },
  { value: '2', label: '2 - Teacher (teacher_master)' },
  { value: '3', label: '3 - Driver (operator_master)' },
];

const BULK_PAYMENT_STATUS_OPTIONS = [
  { value: 1, label: 'Paid (Successful)' },
  { value: 2, label: 'Pending' },
];

const SALARY_PAYMENT_STEPS = [
  { key: 'select', title: 'Select & Calculate' },
  { key: 'review', title: 'Review & Confirm' },
  { key: 'result', title: 'Payment Status' },
];

const SalaryManagement = () => {
  const authUser = useSelector((state) => state.auth?.user);
  const teacherUser = useSelector((state) => state.teacherAuth?.teacher || state.teacherAuth?.user);
  const isTeacher =
    window.location.pathname.startsWith('/teacher') ||
    (Boolean(teacherUser) && !window.location.pathname.startsWith('/admin'));
  const basePath = isTeacher ? '/teacher' : '/admin';
  const currentUser = isTeacher ? teacherUser : authUser;

  // Salary KPI & retry state
  const [salaries, setSalaries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);

  // Admin-configured salary payment date state (from settings_salary_date table)
  const [salaryDateSetting, setSalaryDateSetting] = useState(null);

  // Bulk Salary Payment Workspace state (Bulk-only mode: always active for Admin)
  const [bulkStep, setBulkStep] = useState('select'); // 'select' | 'review' | 'result'
  const [bulkMonth, setBulkMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [bulkPaymentDate, setBulkPaymentDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [bulkUserType, setBulkUserType] = useState('');
  const [bulkEligibilityFilter, setBulkEligibilityFilter] = useState('all'); // 'all' | 'eligible' | 'ineligible' | 'paid'
  const [bulkSearch, setBulkSearch] = useState('');
  const [bulkPaymentStatus, setBulkPaymentStatus] = useState(1);
  const [bulkTxPrefix, setBulkTxPrefix] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [selectedCandidateKeys, setSelectedCandidateKeys] = useState([]); // Array of `${user_type}_${id}`
  const [customAdjustments, setCustomAdjustments] = useState({}); // { [key]: { basic_salary, additional_deductions, transaction_id, payment_status } }
  const [processingBulk, setProcessingBulk] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);

  // Helper to get normalized unique key for candidate
  const getCandidateKey = useCallback((c) => `${String(c.user_type)}_${String(c.id)}`, []);

  const resolveActiveBranchFilter = useCallback(() => {
    const isSuper =
      Boolean(currentUser?.isSuperAdmin) ||
      Number(currentUser?.admin_type ?? currentUser?.adminType) === 1;
    const userAssignedBranch = currentUser?.branch_id || currentUser?.branchId || null;
    if (!isSuper && userAssignedBranch) {
      return Number(userAssignedBranch);
    }
    const storedBranch =
      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
    if (storedBranch && storedBranch !== 'all') {
      return Number(storedBranch) || null;
    }
    return null;
  }, [currentUser]);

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

  const loadBulkCandidates = useCallback(
    async (monthOverride, typeOverride) => {
      if (isTeacher) return;
      const targetMonth = monthOverride !== undefined ? monthOverride : bulkMonth;
      const targetType = typeOverride !== undefined ? typeOverride : bulkUserType;
      const activeBranch = resolveActiveBranchFilter();
      try {
        setLoadingCandidates(true);
        const res = await fetchBulkSalaryCandidatesApi({
          salary_month: targetMonth,
          user_type: targetType || undefined,
          ...(activeBranch ? { branch_id: activeBranch } : {}),
        });
        const rawList = res?.data?.candidates || res?.candidates || [];
        const list = (Array.isArray(rawList) ? rawList : []).filter(isEmployeeActive);
        const setting = res?.data?.salary_date_setting || res?.salary_date_setting || null;
        const confDate = res?.data?.configured_salary_date || setting?.configured_salary_date || null;
        if (setting) {
          setSalaryDateSetting(setting);
        }
        if (confDate) {
          setBulkPaymentDate(confDate);
        }
        setCandidates(list);
        // Keep only selected keys that are still eligible & not already paid
        setSelectedCandidateKeys((prev) =>
          prev.filter((k) => {
            const found = list.find((c) => `${String(c.user_type)}_${String(c.id)}` === k);
            return found && found.is_beneficiary_verified && !found.is_already_paid;
          })
        );
      } catch (err) {
        console.error('Error loading bulk salary candidates:', err);
        toast.error(err?.response?.data?.message || 'Failed to load registered beneficiaries for salary payment.');
        setCandidates([]);
      } finally {
        setLoadingCandidates(false);
      }
    },
    [isTeacher, bulkMonth, bulkUserType, resolveActiveBranchFilter, isEmployeeActive]
  );

  useEffect(() => {
    loadData();
    const handleRefresh = () => {
      loadData();
      if (!isTeacher) {
        loadBulkCandidates();
      }
    };
    window.addEventListener('branch_changed', handleRefresh);
    window.addEventListener('salary_date_updated', handleRefresh);
    return () => {
      window.removeEventListener('branch_changed', handleRefresh);
      window.removeEventListener('salary_date_updated', handleRefresh);
    };
  }, [loadData, isTeacher, loadBulkCandidates]);

  useEffect(() => {
    if (!isTeacher) {
      loadBulkCandidates(bulkMonth, bulkUserType);
    }
  }, [bulkMonth, bulkUserType, isTeacher, loadBulkCandidates]);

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
    if (!(await confirmAction({ title: 'Retry Salary Payouts', message: `Are you sure you want to retry salary disbursement for ${validIds.length} selected record(s)?`, confirmText: 'Yes, Retry Payout', variant: 'warning' }))) return;

    try {
      setRetrying(true);
      const res = await retryFailedSalariesApi({
        salary_ids: validIds,
        payment_date:
          salaryDateSetting?.configured_salary_date ||
          bulkPaymentDate ||
          new Date().toISOString().split('T')[0],
      });
      const summary = res?.data?.summary || res?.summary || {};
      const results = res?.data?.results || res?.results || [];

      if (summary.successful > 0) {
        toast.success(res?.message || `${summary.successful} payment(s) retried successfully.`);
      } else {
        const firstFail = results.find((r) => r.outcome === 'failed');
        toast.warning(firstFail?.message || res?.message || 'Retry could not complete.');
      }

      await loadData();
      await loadBulkCandidates();
    } catch (err) {
      console.error('Error retrying failed salaries:', err);
      toast.error(err?.response?.data?.message || 'Failed to retry salary payments.');
    } finally {
      setRetrying(false);
    }
  };

  // Filtered candidates in Bulk Salary step 1
  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (!isEmployeeActive(c)) {
        return false;
      }
      if (bulkEligibilityFilter === 'eligible' && (!c.is_beneficiary_verified || c.is_already_paid)) {
        return false;
      }
      if (bulkEligibilityFilter === 'ineligible' && c.is_beneficiary_verified) {
        return false;
      }
      if (bulkEligibilityFilter === 'paid' && !c.is_already_paid) {
        return false;
      }
      if (bulkSearch.trim()) {
        const q = bulkSearch.trim().toLowerCase();
        const matchName = (c.name || '').toLowerCase().includes(q);
        const matchCode = (c.employee_code || '').toLowerCase().includes(q);
        const matchType = (c.type_name || '').toLowerCase().includes(q);
        const matchBank = (c.bank_name || '').toLowerCase().includes(q);
        const matchCampus = (c.campus_name || '').toLowerCase().includes(q);
        const matchBranchId = String(c.branch_id || '').toLowerCase().includes(q);
        return matchName || matchCode || matchType || matchBank || matchCampus || matchBranchId;
      }
      return true;
    });
  }, [candidates, bulkEligibilityFilter, bulkSearch, isEmployeeActive]);

  // Eligible selectable candidates in current filtered view
  const selectableFilteredCandidates = useMemo(
    () => filteredCandidates.filter((c) => Boolean(c.is_beneficiary_verified) && !c.is_already_paid),
    [filteredCandidates]
  );

  const isAllEligibleSelected =
    selectableFilteredCandidates.length > 0 &&
    selectableFilteredCandidates.every((c) => selectedCandidateKeys.includes(getCandidateKey(c)));

  const handleToggleSelectAllCandidates = () => {
    if (selectableFilteredCandidates.length === 0) {
      toast.info('No eligible unpaid employees available to select in the current filter.');
      return;
    }
    const filteredKeys = selectableFilteredCandidates.map((c) => getCandidateKey(c));
    if (isAllEligibleSelected) {
      const removeSet = new Set(filteredKeys);
      setSelectedCandidateKeys((prev) => prev.filter((k) => !removeSet.has(k)));
    } else {
      setSelectedCandidateKeys((prev) => Array.from(new Set([...prev, ...filteredKeys])));
    }
  };

  const handleToggleCandidate = (candidate) => {
    if (!candidate.is_beneficiary_verified || candidate.is_already_paid) return;
    const key = getCandidateKey(candidate);
    setSelectedCandidateKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAdjustmentChange = (key, field, value) => {
    setCustomAdjustments((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        [field]: value,
      },
    }));
  };

  // Compute live salary values for a candidate using fixed 30-day month basis:
  // Per-Day Salary = Monthly Salary / 30
  // Salary Deduction = Per-Day Salary * Unpaid Leave Days
  // Final Payable Salary = Monthly Salary - Salary Deduction (- Additional Deductions)
  const computeCandidateNumbers = useCallback(
    (c) => {
      const FIXED_SALARY_DAYS = 30;
      const key = getCandidateKey(c);
      const adj = customAdjustments[key] || {};
      const hasCustomBase = adj.basic_salary !== undefined && adj.basic_salary !== '';
      const baseSalary = hasCustomBase
        ? Math.max(0, Number(adj.basic_salary) || 0)
        : Number(c.basic_salary || 0);
      const unpaidLeaveDays = Math.max(0, Math.min(FIXED_SALARY_DAYS, Number(c.unpaid_leave_days || 0)));
      const rawPerDaySalary = baseSalary > 0 ? baseSalary / FIXED_SALARY_DAYS : 0;
      const perDaySalary = Number(rawPerDaySalary.toFixed(2));
      const leaveDeduction =
        baseSalary > 0 && unpaidLeaveDays > 0
          ? Number(Math.min(baseSalary, rawPerDaySalary * unpaidLeaveDays).toFixed(2))
          : 0;
      const additionalDeduction = Math.max(0, Number(adj.additional_deductions || 0));
      const totalDeductions = Number(Math.min(baseSalary, leaveDeduction + additionalDeduction).toFixed(2));
      const finalPayable = Number(Math.max(0, baseSalary - totalDeductions).toFixed(2));
      return {
        baseSalary,
        perDaySalary,
        leaveDeduction,
        additionalDeduction,
        totalDeductions,
        finalPayable,
        rawBaseInput: adj.basic_salary !== undefined ? adj.basic_salary : String(Number(c.basic_salary || 0)),
        rawAdditionalInput: adj.additional_deductions !== undefined ? adj.additional_deductions : '',
        customTxId: adj.transaction_id || '',
        rowStatus: adj.payment_status !== undefined ? Number(adj.payment_status) : bulkPaymentStatus,
      };
    },
    [customAdjustments, bulkPaymentStatus, getCandidateKey]
  );

  const selectedCandidatesList = useMemo(
    () =>
      candidates.filter(
        (c) =>
          selectedCandidateKeys.includes(getCandidateKey(c)) &&
          c.is_beneficiary_verified &&
          !c.is_already_paid
      ),
    [candidates, selectedCandidateKeys, getCandidateKey]
  );

  const bulkTotals = useMemo(() => {
    let totalBase = 0;
    let totalLeaveDed = 0;
    let totalAddDed = 0;
    let totalDed = 0;
    let totalNet = 0;

    selectedCandidatesList.forEach((c) => {
      const nums = computeCandidateNumbers(c);
      totalBase += nums.baseSalary;
      totalLeaveDed += nums.leaveDeduction;
      totalAddDed += nums.additionalDeduction;
      totalDed += nums.totalDeductions;
      totalNet += nums.finalPayable;
    });

    return {
      count: selectedCandidatesList.length,
      totalBase: Number(totalBase.toFixed(2)),
      totalLeaveDed: Number(totalLeaveDed.toFixed(2)),
      totalAddDed: Number(totalAddDed.toFixed(2)),
      totalDed: Number(totalDed.toFixed(2)),
      totalNet: Number(totalNet.toFixed(2)),
    };
  }, [selectedCandidatesList, computeCandidateNumbers]);

  const handleProceedToReview = () => {
    if (selectedCandidatesList.length === 0) {
      toast.warning('Please select at least one eligible employee with verified beneficiary/bank details.');
      return;
    }
    const zeroBaseEmp = selectedCandidatesList.find((c) => computeCandidateNumbers(c).baseSalary <= 0);
    if (zeroBaseEmp) {
      toast.warning(`Please enter a valid Base Salary (> 0) for ${zeroBaseEmp.name}.`);
      return;
    }
    if (!bulkPaymentDate) {
      toast.warning('Please select a Payment Date.');
      return;
    }
    setBulkStep('review');
  };

  const handleConfirmBulkPayment = async () => {
    if (selectedCandidatesList.length === 0) return;
    try {
      setProcessingBulk(true);
      const payloadEmployees = selectedCandidatesList.map((c) => {
        const nums = computeCandidateNumbers(c);
        return {
          school_id: c.school_id || currentUser?.schoolId || currentUser?.school_id,
          branch_id: c.branch_id || currentUser?.branchId || currentUser?.branch_id || undefined,
          user_type: c.user_type,
          employee_id: c.id,
          name: c.name,
          basic_salary: nums.baseSalary,
          additional_deductions: nums.additionalDeduction,
          total_deductions: nums.totalDeductions,
          transaction_id: nums.customTxId || undefined,
          payment_status: nums.rowStatus,
        };
      });

      const res = await processBulkSalaryApi({
        salary_month: bulkMonth,
        payment_date: bulkPaymentDate,
        payment_status: bulkPaymentStatus,
        transaction_prefix: bulkTxPrefix,
        employees: payloadEmployees,
      });

      const resultData = res?.data || res;
      setBulkResult(resultData);
      setBulkStep('result');
      toast.success(res?.message || 'Salary payment processed.');
      await loadData();
      await loadBulkCandidates(bulkMonth, bulkUserType);
    } catch (err) {
      console.error('Error processing bulk salary:', err);
      toast.error(err?.response?.data?.message || 'Failed to process salary payment.');
    } finally {
      setProcessingBulk(false);
    }
  };

  const handleExportExcel = () => {
    if (!filteredCandidates.length) {
      toast.info('No data to export.');
      return;
    }
    const headers = [
      'Sl No.',
      'Employee Code',
      'Name',
      'Type',
      'Branch Name',
      'Bank Name',
      'Account No',
      'Base Salary',
      'Unpaid Leave Days',
      'Leave Deduction',
      'Additional Deductions',
      'Total Deductions',
      'Final Payable',
      'Month Status',
    ];
    const rows = filteredCandidates.map((c, idx) => {
      const nums = computeCandidateNumbers(c);
      const monthStatus = c.is_already_paid
        ? 'Paid'
        : c.existing_payment_status === 3
        ? 'Failed'
        : c.existing_payment_status === 2
        ? 'Pending'
        : c.is_beneficiary_verified
        ? 'Ready'
        : 'Missing Bank';
      return [
        idx + 1,
        `"${String(c.employee_code || c.id || '').replace(/"/g, '""')}"`,
        `"${(c.name || '').replace(/"/g, '""')}"`,
        c.type_name || '',
        `"${(c.campus_name || '').replace(/"/g, '""')}"`,
        `"${(c.bank_name || '').replace(/"/g, '""')}"`,
        `"${(c.account_no || '').replace(/"/g, '""')}"`,
        nums.baseSalary.toFixed(2),
        Number(c.unpaid_leave_days || 0),
        nums.leaveDeduction.toFixed(2),
        nums.additionalDeduction.toFixed(2),
        nums.totalDeductions.toFixed(2),
        nums.finalPayable.toFixed(2),
        monthStatus,
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Salary_Payment_${bulkMonth || new Date().toISOString().slice(0, 7)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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

  const handleStepNavigate = (targetKey) => {
    if (processingBulk || targetKey === bulkStep) return;
    if (targetKey === 'select') {
      if (bulkStep === 'result') {
        setSelectedCandidateKeys([]);
        setBulkResult(null);
      }
      setBulkStep('select');
      return;
    }
    if (targetKey === 'review' && bulkStep === 'select') {
      handleProceedToReview();
      return;
    }
    if (targetKey === 'result' && bulkResult) {
      setBulkStep('result');
    }
  };

  const activeStepIndex = SALARY_PAYMENT_STEPS.findIndex((s) => s.key === bulkStep);

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isTeacher ? 'My Salary' : 'Salary Payment'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            {!isTeacher && <Breadcrumb.Item linkAs="span">Payroll</Breadcrumb.Item>}
            <Breadcrumb.Item active>
              {isTeacher ? 'My Salary' : 'Salary Payment'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            onClick={() => {
              loadData();
              if (!isTeacher) loadBulkCandidates();
            }}
            disabled={loading || loadingCandidates}
            title="Refresh"
          >
            {loading || loadingCandidates ? (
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
                    Total: ₹{salaryStats.paidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                    Total: ₹{salaryStats.pendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                    Total: ₹{salaryStats.failedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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

      {/* ===================================================================== */}
      {/* SALARY PAYMENT STEPPER NAVIGATION (Top-level, outside main form card) */}
      {/* ===================================================================== */}
      {!isTeacher && (
        <nav aria-label="Salary payment steps" className="mb-3 py-2 overflow-x-auto">
          <div
            className="d-flex align-items-start mx-auto"
            style={{ maxWidth: '720px', minWidth: '460px' }}
          >
            {SALARY_PAYMENT_STEPS.map((step, index) => {
              const isLast = index === SALARY_PAYMENT_STEPS.length - 1;
              const isCompleted =
                index < activeStepIndex || (bulkStep === 'result' && index === activeStepIndex);
              const isInProgress = !isCompleted && index === activeStepIndex;

              const canNavigate =
                !processingBulk &&
                step.key !== bulkStep &&
                (step.key === 'select' ||
                  (step.key === 'review' && bulkStep === 'select') ||
                  (step.key === 'result' && Boolean(bulkResult)));

              return (
                <div
                  key={step.key}
                  className="position-relative d-flex flex-column align-items-center text-center"
                  style={{ flex: '1 1 0' }}
                >
                  {/* Connecting line to next step circle */}
                  {!isLast && (
                    <div
                      className="position-absolute rounded-pill overflow-hidden d-flex"
                      style={{
                        top: '14px',
                        left: 'calc(50% + 22px)',
                        right: 'calc(-50% + 22px)',
                        height: '2px',
                        backgroundColor: '#9ec5fe',
                        zIndex: 0,
                      }}
                      aria-hidden="true"
                    >
                      {isCompleted ? (
                        <div className="w-100 h-100" style={{ backgroundColor: '#0f8b6d' }} />
                      ) : isInProgress ? (
                        <div
                          className="h-100"
                          style={{ width: '50%', backgroundColor: '#0d5bd9' }}
                        />
                      ) : null}
                    </div>
                  )}

                  {/* Circle indicator */}
                  <button
                    type="button"
                    onClick={() => canNavigate && handleStepNavigate(step.key)}
                    disabled={!canNavigate}
                    aria-current={isInProgress ? 'step' : undefined}
                    aria-label={step.title}
                    className="position-relative p-0 border-0 bg-transparent d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{
                      width: '30px',
                      height: '30px',
                      zIndex: 1,
                      cursor: canNavigate ? 'pointer' : 'default',
                    }}
                  >
                    {isCompleted ? (
                      <span
                        className="rounded-circle d-inline-flex align-items-center justify-content-center text-white"
                        style={{
                          width: '28px',
                          height: '28px',
                          backgroundColor: '#0f8b6d',
                          fontSize: '0.875rem',
                        }}
                      >
                        <i className="ti ti-check fw-bold"></i>
                      </span>
                    ) : isInProgress ? (
                      <span
                        className="rounded-circle d-inline-flex align-items-center justify-content-center bg-white"
                        style={{
                          width: '28px',
                          height: '28px',
                          border: '2px solid #0d5bd9',
                        }}
                      >
                        <span
                          className="rounded-circle d-inline-block"
                          style={{
                            width: '16px',
                            height: '16px',
                            backgroundColor: '#0d5bd9',
                          }}
                        />
                      </span>
                    ) : (
                      <span
                        className="rounded-circle d-inline-block"
                        style={{
                          width: '28px',
                          height: '28px',
                          backgroundColor: '#9ec5fe',
                        }}
                      />
                    )}
                  </button>

                  {/* Centered step title */}
                  <div
                    className="mt-2 fw-semibold text-center px-2"
                    onClick={() => canNavigate && handleStepNavigate(step.key)}
                    style={{
                      fontSize: '0.875rem',
                      lineHeight: 1.3,
                      color: isCompleted || isInProgress ? '#0f172a' : '#64748b',
                      cursor: canNavigate ? 'pointer' : 'default',
                    }}
                  >
                    {step.title}
                  </div>
                </div>
              );
            })}
          </div>
        </nav>
      )}

      {/* ===================================================================== */}
      {/* SALARY PAYMENT WORKSPACE (Admin Only - Always Visible)                */}
      {/* ===================================================================== */}
      {!isTeacher && (
        <Card className="mb-0 shadow-sm">
          <Card.Body>
            {/* STEP 1: SELECT EMPLOYEES & CALCULATE LEAVE DEDUCTIONS */}
            {bulkStep === 'select' && (
              <>
                <div className="bg-light p-3 rounded-2 border mb-3">
                  <Row className="g-3 align-items-end">
                  <Col md={2}>
                    <Form.Label className="fw-semibold small mb-1">Salary Month</Form.Label>
                    <Form.Control
                      type="month"
                      value={bulkMonth}
                      onChange={(e) => {
                        const m = e.target.value;
                        setBulkMonth(m);
                        if (m && !bulkPaymentDate.startsWith(m)) {
                          const dayNum = salaryDateSetting?.salary_day || 1;
                          const [yr, mo] = m.split('-').map(Number);
                          const maxD = new Date(yr, mo, 0).getDate();
                          const clamped = String(Math.min(dayNum, maxD)).padStart(2, '0');
                          setBulkPaymentDate(`${m}-${clamped}`);
                        }
                      }}
                    />
                  </Col>
                  <Col md={2}>
                    <Form.Label className="fw-semibold small mb-1 d-flex align-items-center justify-content-between">
                      <span>Payment Date</span>
                      {salaryDateSetting?.salary_day && (
                        <Badge bg="info-subtle" text="info" className="border border-info-subtle">
                          Day {salaryDateSetting.salary_day}
                        </Badge>
                      )}
                    </Form.Label>
                    <Form.Control
                      type="date"
                      value={bulkPaymentDate}
                      onChange={(e) => {
                        const dt = e.target.value;
                        setBulkPaymentDate(dt);
                        if (dt && dt.slice(0, 7) !== bulkMonth) {
                          setBulkMonth(dt.slice(0, 7));
                        }
                      }}
                    />
                  </Col>
                  <Col md={2}>
                    <Form.Label className="fw-semibold small mb-1">Beneficiary Type</Form.Label>
                    <AppSelect
                      id="bulk-user-type-filter"
                      options={BULK_USER_TYPE_OPTIONS}
                      value={
                        BULK_USER_TYPE_OPTIONS.find(
                          (opt) => String(opt.value) === String(bulkUserType)
                        ) || BULK_USER_TYPE_OPTIONS[0]
                      }
                      onChange={(opt) => setBulkUserType(opt ? opt.value : '')}
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Col>
                  <Col md={2}>
                    <Form.Label className="fw-semibold small mb-1">Eligibility Filter</Form.Label>
                    {(() => {
                      const eligibilityOptions = [
                        { value: 'all', label: `All Beneficiaries (${candidates.length})` },
                        {
                          value: 'eligible',
                          label: `Eligible & Unpaid (${candidates.filter((c) => c.is_beneficiary_verified && !c.is_already_paid).length})`,
                        },
                        {
                          value: 'ineligible',
                          label: `Missing Bank (${candidates.filter((c) => !c.is_beneficiary_verified).length})`,
                        },
                        {
                          value: 'paid',
                          label: `Already Paid (${candidates.filter((c) => c.is_already_paid).length})`,
                        },
                      ];
                      return (
                        <AppSelect
                          id="bulk-eligibility-filter"
                          options={eligibilityOptions}
                          value={
                            eligibilityOptions.find((opt) => opt.value === bulkEligibilityFilter) ||
                            eligibilityOptions[0]
                          }
                          onChange={(opt) => setBulkEligibilityFilter(opt ? opt.value : 'all')}
                          isSearchable={false}
                          isClearable={false}
                        />
                      );
                    })()}
                  </Col>
                  <Col md={2}>
                    <Form.Label className="fw-semibold small mb-1">Payment Status</Form.Label>
                    <AppSelect
                      id="bulk-payment-status"
                      options={BULK_PAYMENT_STATUS_OPTIONS}
                      value={
                        BULK_PAYMENT_STATUS_OPTIONS.find(
                          (opt) => opt.value === Number(bulkPaymentStatus)
                        ) || BULK_PAYMENT_STATUS_OPTIONS[0]
                      }
                      onChange={(opt) => opt && setBulkPaymentStatus(Number(opt.value))}
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Col>
                  <Col md={2}>
                    <Form.Label className="fw-semibold small mb-1">Search Beneficiary</Form.Label>
                    <Form.Control
                      type="search"
                      placeholder="Name, ID, Bank..."
                      value={bulkSearch}
                      onChange={(e) => setBulkSearch(e.target.value)}
                    />
                  </Col>
                </Row>
                </div>

                {/* Quick Selection Toolbar */}
                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      variant={isAllEligibleSelected ? 'outline-secondary' : 'outline-primary'}
                      className="d-inline-flex align-items-center"
                      disabled={selectableFilteredCandidates.length === 0}
                      onClick={handleToggleSelectAllCandidates}
                    >
                      <i
                        className={`ti ${
                          isAllEligibleSelected ? 'ti-square-x' : 'ti-checkbox'
                        } me-1`}
                      ></i>
                      {isAllEligibleSelected
                        ? `Deselect All Eligible (${selectableFilteredCandidates.length})`
                        : `Select All Eligible (${selectableFilteredCandidates.length})`}
                    </Button>
                    {selectedCandidateKeys.length > 0 && (
                      <Badge
                        bg="primary-subtle"
                        text="primary"
                        className="border border-primary-subtle px-2 py-1"
                      >
                        {selectedCandidateKeys.length} employee(s) selected
                      </Badge>
                    )}
                  </div>
                  <div className="small text-muted">
                    Showing <strong>{filteredCandidates.length}</strong> employee(s) •{' '}
                    <span className="text-success fw-medium">
                      {selectableFilteredCandidates.length} eligible for salary payment
                    </span>
                  </div>
                </div>

                <div className="border rounded-2">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: '48px' }} className="text-center">
                          <Form.Check
                            type="checkbox"
                            className="mb-0 d-inline-block"
                            style={{
                              cursor:
                                selectableFilteredCandidates.length > 0 ? 'pointer' : 'not-allowed',
                            }}
                            checked={isAllEligibleSelected}
                            disabled={selectableFilteredCandidates.length === 0}
                            onClick={(e) => e.stopPropagation()}
                            onChange={handleToggleSelectAllCandidates}
                            title="Select all eligible employees with bank/beneficiary details"
                            aria-label="Select all eligible employees"
                          />
                        </th>
                        <th>Employee</th>
                        <th>Beneficiary / Bank Details</th>
                        <th>Leave Records ({bulkMonth})</th>
                        <th style={{ width: '145px' }} className="text-end">
                          Base Salary (₹)
                        </th>
                        <th className="text-end">Leave Deduction</th>
                        <th style={{ width: '130px' }} className="text-end">
                          Other Deduction
                        </th>
                        <th className="text-end">Final Payable</th>
                        <th className="text-center">Month Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loadingCandidates ? (
                        <tr>
                          <td colSpan={9} className="text-center py-4">
                            <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                            <span className="text-muted">
                              Checking employee beneficiary/bank records and leave deductions...
                            </span>
                          </td>
                        </tr>
                      ) : filteredCandidates.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="text-center py-4 text-muted">
                            No employees found matching the selected criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredCandidates.map((c) => {
                          const key = getCandidateKey(c);
                          const isSelected = selectedCandidateKeys.includes(key);
                          const isSelectable = Boolean(c.is_beneficiary_verified) && !c.is_already_paid;
                          const nums = computeCandidateNumbers(c);

                          return (
                            <tr
                              key={key}
                              onClick={() => {
                                if (isSelectable) handleToggleCandidate(c);
                              }}
                              style={{ cursor: isSelectable ? 'pointer' : 'default' }}
                              className={
                                isSelected
                                  ? 'table-primary'
                                  : !c.is_beneficiary_verified
                                  ? 'opacity-75'
                                  : ''
                              }
                            >
                              <td className="text-center" onClick={(e) => e.stopPropagation()}>
                                <Form.Check
                                  type="checkbox"
                                  className="mb-0 d-inline-block"
                                  style={{ cursor: isSelectable ? 'pointer' : 'not-allowed' }}
                                  checked={isSelected}
                                  disabled={!isSelectable}
                                  onChange={() => handleToggleCandidate(c)}
                                  title={
                                    c.is_already_paid
                                      ? 'Already paid for this month'
                                      : !c.is_beneficiary_verified
                                      ? `Ineligible: ${(c.beneficiary_issues || []).join(', ')}`
                                      : 'Select employee for salary payment'
                                  }
                                  aria-label={`Select ${c.name || 'employee'}`}
                                />
                              </td>
                              <td>
                                <div className="fw-semibold text-dark">{c.name || '—'}</div>
                                <div className="d-flex align-items-center gap-1 mt-1">
                                  <Badge
                                    bg={
                                      c.type_name === 'Teacher'
                                        ? 'info-subtle'
                                        : c.type_name === 'Driver'
                                        ? 'warning-subtle'
                                        : 'primary-subtle'
                                    }
                                    text={
                                      c.type_name === 'Teacher'
                                        ? 'info'
                                        : c.type_name === 'Driver'
                                        ? 'warning'
                                        : 'primary'
                                    }
                                    className="fw-medium"
                                  >
                                    {c.type_name}
                                  </Badge>
                                </div>
                              </td>
                              <td onClick={(e) => e.stopPropagation()}>
                                {c.is_beneficiary_verified ? (
                                  <div>
                                    <Badge
                                      bg="success-subtle"
                                      text="success"
                                      className="border border-success-subtle mb-1"
                                    >
                                      <i className="ti ti-shield-check me-1"></i>
                                      {c.beneficiary_id ? 'Verified Beneficiary' : 'Bank Account Added'}
                                    </Badge>
                                    <div className="small text-muted">
                                      <strong>{c.bank_name}</strong> • A/C: <code>{c.account_no}</code>
                                      {c.ifsc_code ? (
                                        <>
                                          {' '}
                                          • IFSC: <code>{c.ifsc_code}</code>
                                        </>
                                      ) : null}
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <Badge
                                      bg="danger-subtle"
                                      text="danger"
                                      className="border border-danger-subtle mb-1"
                                    >
                                      <i className="ti ti-alert-circle me-1"></i>Not Eligible
                                    </Badge>
                                    <div className="small text-danger">
                                      {(c.beneficiary_issues || []).join(' • ')}
                                    </div>
                                    <Link
                                      to={
                                        c.beneficiary_id
                                          ? `/admin/payroll/beneficiaries/edit/${encodeParam(c.beneficiary_id)}`
                                          : '/admin/payroll/beneficiaries/add'
                                      }
                                      className="small text-primary text-decoration-none d-inline-flex align-items-center mt-1"
                                    >
                                      <i className="ti ti-external-link me-1"></i>
                                      {c.beneficiary_id ? 'Update Beneficiary' : 'Add Beneficiary'}
                                    </Link>
                                  </div>
                                )}
                              </td>
                              <td>
                                <div className="small">
                                  <span className="me-2">
                                    Paid: <strong>{Number(c.paid_leave_days || 0)}d</strong>
                                  </span>
                                  <span
                                    className={
                                      Number(c.unpaid_leave_days || 0) > 0
                                        ? 'text-danger fw-bold'
                                        : 'text-muted'
                                    }
                                  >
                                    Unpaid: <strong>{Number(c.unpaid_leave_days || 0)}d</strong>
                                  </span>
                                </div>
                                {Array.isArray(c.leave_breakdown) && c.leave_breakdown.length > 0 ? (
                                  <div className="mt-1">
                                    {c.leave_breakdown.map((lb, lIdx) => {
                                      const lbDeduction =
                                        nums.baseSalary > 0 && Number(lb.unpaid_days || 0) > 0
                                          ? (nums.baseSalary / 30) * Number(lb.unpaid_days)
                                          : Number(lb.deduction_amount || 0);
                                      return (
                                        <div key={lIdx} className="small text-muted">
                                          • {lb.leave_name}: {lb.total_days}d{' '}
                                          {lb.unpaid_days > 0 ? (
                                            <span className="text-danger">
                                              ({lb.unpaid_days}d unpaid = -₹{Number(lbDeduction).toFixed(2)})
                                            </span>
                                          ) : (
                                            <span className="text-success">(Paid)</span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <small className="text-muted">No approved leaves in {bulkMonth}</small>
                                )}
                              </td>
                              <td className="text-end" onClick={(e) => e.stopPropagation()}>
                                <Form.Control
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  disabled={!isSelectable}
                                  className="text-end fw-semibold"
                                  placeholder="0.00"
                                  value={nums.rawBaseInput}
                                  onWheel={(e) => e.currentTarget.blur()}
                                  onChange={(e) =>
                                    handleAdjustmentChange(key, 'basic_salary', e.target.value)
                                  }
                                />
                              </td>
                              <td className="text-end text-danger fw-medium">
                                {nums.leaveDeduction > 0 ? `-₹${nums.leaveDeduction.toFixed(2)}` : '₹0.00'}
                              </td>
                              <td className="text-end" onClick={(e) => e.stopPropagation()}>
                                <Form.Control
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  disabled={!isSelectable}
                                  className="text-end"
                                  placeholder="0.00"
                                  value={nums.rawAdditionalInput}
                                  onWheel={(e) => e.currentTarget.blur()}
                                  onChange={(e) =>
                                    handleAdjustmentChange(key, 'additional_deductions', e.target.value)
                                  }
                                />
                              </td>
                              <td className="text-end fw-bold text-success">
                                ₹{nums.finalPayable.toFixed(2)}
                              </td>
                              <td className="text-center">
                                {c.is_already_paid ? (
                                  <Badge
                                    bg="success-subtle"
                                    text="success"
                                    className="border border-success-subtle px-2 py-1"
                                  >
                                    <i className="ti ti-check me-1"></i>Paid
                                  </Badge>
                                ) : c.existing_payment_status === 3 ? (
                                  <Badge
                                    bg="danger-subtle"
                                    text="danger"
                                    className="border border-danger-subtle px-2 py-1"
                                  >
                                    <i className="ti ti-alert-triangle me-1"></i>Failed (Retryable)
                                  </Badge>
                                ) : c.existing_payment_status === 2 ? (
                                  <Badge
                                    bg="warning-subtle"
                                    text="warning"
                                    className="border border-warning-subtle px-2 py-1"
                                  >
                                    Pending
                                  </Badge>
                                ) : c.is_beneficiary_verified ? (
                                  <Badge
                                    bg="info-subtle"
                                    text="info"
                                    className="border border-info-subtle px-2 py-1"
                                  >
                                    Eligible
                                  </Badge>
                                ) : (
                                  <Badge
                                    bg="secondary-subtle"
                                    text="secondary"
                                    className="px-2 py-1"
                                  >
                                    Ineligible
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </div>

                {/* Step 1 Footer Bar */}
                <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mt-3 pt-3 border-top">
                  <div className="d-flex flex-wrap align-items-center gap-4">
                    <div>
                      <span className="text-muted small">Selected Employees:</span>{' '}
                      <strong className="text-dark fs-6">{bulkTotals.count}</strong>
                    </div>
                    <div>
                      <span className="text-muted small">Total Base Salary:</span>{' '}
                      <strong className="text-dark">₹{bulkTotals.totalBase.toFixed(2)}</strong>
                    </div>
                    <div>
                      <span className="text-muted small">Leave Deductions:</span>{' '}
                      <strong className="text-danger">-₹{bulkTotals.totalLeaveDed.toFixed(2)}</strong>
                    </div>
                    {bulkTotals.totalAddDed > 0 && (
                      <div>
                        <span className="text-muted small">Other Deductions:</span>{' '}
                        <strong className="text-danger">-₹{bulkTotals.totalAddDed.toFixed(2)}</strong>
                      </div>
                    )}
                    <div>
                      <span className="text-muted small">Total Final Payable:</span>{' '}
                      <strong className="text-success fs-6">₹{bulkTotals.totalNet.toFixed(2)}</strong>
                    </div>
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    {selectedCandidateKeys.length > 0 && (
                      <Button
                        type="button"
                        variant="outline-secondary"
                        onClick={() => setSelectedCandidateKeys([])}
                      >
                        Clear Selection
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="primary"
                      className="d-inline-flex align-items-center"
                      disabled={bulkTotals.count === 0}
                      onClick={handleProceedToReview}
                    >
                      Review &amp; Process Salary ({bulkTotals.count})
                      <i className="ti ti-arrow-right ms-2"></i>
                    </Button>
                  </div>
                </div>
              </>
            )}

            {/* STEP 2: PRE-PAYMENT SALARY CALCULATION & REVIEW */}
            {bulkStep === 'review' && (
              <>
                <Alert
                  variant="info"
                  className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3"
                >
                  <div>
                    <i className="ti ti-info-circle me-2 fs-5"></i>
                    <strong>Salary Calculation &amp; Review:</strong> Please review each selected
                    employee&apos;s base salary, unpaid leave deductions, bank/beneficiary account,
                    and final payable amount before confirming the salary payment.
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <Form.Label className="small fw-semibold mb-0">
                      Batch Ref Prefix (Optional):
                    </Form.Label>
                    <Form.Control
                      type="text"
                      style={{ width: '170px' }}
                      placeholder={`SAL-${bulkPaymentDate.replace(/-/g, '')}`}
                      value={bulkTxPrefix}
                      onChange={(e) => setBulkTxPrefix(e.target.value)}
                    />
                  </div>
                </Alert>

                <div className="border rounded-2 mb-3">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>#</th>
                        <th>Employee</th>
                        <th>Verified Bank Account</th>
                        <th className="text-center">Unpaid Leave</th>
                        <th className="text-end">Base Salary</th>
                        <th className="text-end">Leave Deduction</th>
                        <th className="text-end">Other Deduction</th>
                        <th className="text-end">Total Deductions</th>
                        <th className="text-end">Final Payable</th>
                        <th style={{ width: '175px' }}>Transaction Ref</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedCandidatesList.map((c, idx) => {
                        const key = getCandidateKey(c);
                        const nums = computeCandidateNumbers(c);
                        return (
                          <tr key={key}>
                            <td>{idx + 1}</td>
                            <td>
                              <div className="fw-semibold text-dark">{c.name}</div>
                              <small className="text-muted">{c.type_name}</small>
                            </td>
                            <td>
                              <div className="small">
                                <strong>{c.bank_name}</strong> ({c.branch_name || 'Main'})
                              </div>
                              <div className="small text-muted">
                                A/C: <code>{c.account_no}</code>
                                {c.ifsc_code ? (
                                  <>
                                    {' '}
                                    • IFSC: <code>{c.ifsc_code}</code>
                                  </>
                                ) : null}
                              </div>
                            </td>
                            <td className="text-center">
                              {Number(c.unpaid_leave_days || 0) > 0 ? (
                                <Badge bg="danger-subtle" text="danger">
                                  {c.unpaid_leave_days} day(s)
                                </Badge>
                              ) : (
                                <span className="text-muted">0 days</span>
                              )}
                            </td>
                            <td className="text-end">₹{nums.baseSalary.toFixed(2)}</td>
                            <td className="text-end text-danger">-₹{nums.leaveDeduction.toFixed(2)}</td>
                            <td className="text-end text-danger">-₹{nums.additionalDeduction.toFixed(2)}</td>
                            <td className="text-end text-danger fw-semibold">
                              -₹{nums.totalDeductions.toFixed(2)}
                            </td>
                            <td className="text-end fw-bold text-success fs-6">
                              ₹{nums.finalPayable.toFixed(2)}
                            </td>
                            <td>
                              <Form.Control
                                type="text"
                                placeholder="Auto-generated"
                                value={nums.customTxId}
                                onChange={(e) =>
                                  handleAdjustmentChange(key, 'transaction_id', e.target.value)
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="table-light fw-bold">
                      <tr>
                        <td colSpan={4} className="text-end">
                          Total ({bulkTotals.count} Employees):
                        </td>
                        <td className="text-end">₹{bulkTotals.totalBase.toFixed(2)}</td>
                        <td className="text-end text-danger">-₹{bulkTotals.totalLeaveDed.toFixed(2)}</td>
                        <td className="text-end text-danger">-₹{bulkTotals.totalAddDed.toFixed(2)}</td>
                        <td className="text-end text-danger">-₹{bulkTotals.totalDed.toFixed(2)}</td>
                        <td className="text-end text-success fs-6">₹{bulkTotals.totalNet.toFixed(2)}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </Table>
                </div>

                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline-secondary"
                    className="d-inline-flex align-items-center"
                    disabled={processingBulk}
                    onClick={() => setBulkStep('select')}
                  >
                    <i className="ti ti-arrow-left me-2"></i>Back to Selection
                  </Button>
                  <Button
                    type="button"
                    variant="success"
                    className="d-inline-flex align-items-center px-4"
                    disabled={processingBulk}
                    onClick={handleConfirmBulkPayment}
                  >
                    {processingBulk ? (
                      <Spinner animation="border" size="sm" className="me-2" />
                    ) : (
                      <i className="ti ti-cash me-2"></i>
                    )}
                    {processingBulk
                      ? 'Processing Salary Payment...'
                      : `Confirm & Pay ₹${bulkTotals.totalNet.toFixed(2)} (${bulkTotals.count} Employees)`}
                  </Button>
                </div>
              </>
            )}

            {/* STEP 3: INDIVIDUAL PAYMENT STATUS TRACKING & RETRY RESULTS */}
            {bulkStep === 'result' && bulkResult && (
              <>
                <Row className="g-3 mb-3">
                  <Col sm={3}>
                    <div className="p-3 rounded-2 border bg-success-subtle border-success-subtle text-center">
                      <div className="text-muted small">Successful (Paid)</div>
                      <h4 className="mb-0 fw-bold text-success">{bulkResult.summary?.successful || 0}</h4>
                    </div>
                  </Col>
                  <Col sm={3}>
                    <div className="p-3 rounded-2 border bg-warning-subtle border-warning-subtle text-center">
                      <div className="text-muted small">Pending</div>
                      <h4 className="mb-0 fw-bold text-warning">{bulkResult.summary?.pending || 0}</h4>
                    </div>
                  </Col>
                  <Col sm={3}>
                    <div className="p-3 rounded-2 border bg-danger-subtle border-danger-subtle text-center">
                      <div className="text-muted small">Failed</div>
                      <h4 className="mb-0 fw-bold text-danger">{bulkResult.summary?.failed || 0}</h4>
                    </div>
                  </Col>
                  <Col sm={3}>
                    <div className="p-3 rounded-2 border bg-light text-center">
                      <div className="text-muted small">Skipped (Already Paid)</div>
                      <h4 className="mb-0 fw-bold text-secondary">
                        {bulkResult.summary?.skipped_already_paid || 0}
                      </h4>
                    </div>
                  </Col>
                </Row>

                <div className="border rounded-2 mb-3">
                  <Table size="sm" striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Employee</th>
                        <th className="text-end">Base Salary</th>
                        <th className="text-end">Total Deductions</th>
                        <th className="text-end">Net Salary</th>
                        <th>Transaction Ref</th>
                        <th className="text-center">Status</th>
                        <th>Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(bulkResult.results || []).map((r, idx) => (
                        <tr key={idx}>
                          <td className="fw-semibold">{r.name || '—'}</td>
                          <td className="text-end">
                            {r.basic_salary !== undefined ? `₹${Number(r.basic_salary).toFixed(2)}` : '—'}
                          </td>
                          <td className="text-end text-danger">
                            {r.total_deductions !== undefined
                              ? `-₹${Number(r.total_deductions).toFixed(2)}`
                              : '—'}
                          </td>
                          <td className="text-end fw-bold text-success">
                            {r.net_salary !== undefined ? `₹${Number(r.net_salary).toFixed(2)}` : '—'}
                          </td>
                          <td>
                            <code>{r.transaction_id || '—'}</code>
                          </td>
                          <td className="text-center">
                            {Number(r.payment_status) === 1 ? (
                              <Badge bg="success-subtle" text="success">
                                Paid
                              </Badge>
                            ) : Number(r.payment_status) === 3 ? (
                              <Badge bg="danger-subtle" text="danger">
                                Failed
                              </Badge>
                            ) : (
                              <Badge bg="warning-subtle" text="warning">
                                Pending
                              </Badge>
                            )}
                          </td>
                          <td className="small text-muted">{r.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>

                <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setSelectedCandidateKeys([]);
                      setBulkResult(null);
                      setBulkStep('select');
                    }}
                  >
                    Back to Salary Payment
                  </Button>
                  <div className="d-flex align-items-center gap-2">
                    {(bulkResult.results || []).some((r) => Number(r.payment_status) === 3 && r.salary_id) && (
                      <Button
                        type="button"
                        variant="danger"
                        disabled={retrying}
                        onClick={() => {
                          const failedBatchIds = (bulkResult.results || [])
                            .filter((r) => Number(r.payment_status) === 3 && r.salary_id)
                            .map((r) => r.salary_id);
                          handleRetrySalaries(failedBatchIds);
                        }}
                      >
                        <i className="ti ti-reload me-1"></i>
                        {retrying ? 'Retrying...' : 'Retry Failed Payments in Batch'}
                      </Button>
                    )}
                  </div>
                </div>
              </>
            )}
          </Card.Body>
        </Card>
      )}
    </div>
  );
};

export default SalaryManagement;
