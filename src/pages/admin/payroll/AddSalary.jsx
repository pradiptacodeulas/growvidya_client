import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import { fetchEmployeesByTypeApi, createSalaryApi } from '../../../api/adminPayroll.api';
import { getSalaryDatesApi } from '../../../api/adminMiscSetting.api';

const AddSalary = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    user_type: '',
    employee_id: '',
    branch_id: '',
    leave_id: '',
    basic_salary: '',
    total_deductions: '0.00',
    net_salary: '',
    transaction_id: '',
    payment_date: new Date().toISOString().split('T')[0],
    slip: null,
    payment_status: 1,
  });

  const [configuredSalaryDate, setConfiguredSalaryDate] = useState(null);
  const [slipPreview, setSlipPreview] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadConfiguredSalaryDate = useCallback(async () => {
    try {
      const res = await getSalaryDatesApi({ limit: 5 }).catch(() => null);
      const activeSetting = res?.data?.activeSalaryDate || null;
      const confDate = res?.data?.configured_salary_date || activeSetting?.configured_salary_date || null;
      if (confDate) {
        setConfiguredSalaryDate(confDate);
        setFormData((prev) => ({
          ...prev,
          payment_date: confDate,
        }));
      }
    } catch (err) {
      console.error('Error loading configured salary date:', err);
    }
  }, []);

  const loadEmployees = useCallback(async (type, paymentDate) => {
    try {
      setLoading(true);
      const res = await fetchEmployeesByTypeApi(type, {
        payment_date: paymentDate,
        only_beneficiaries: 1,
      });
      if (res?.data?.configured_salary_date) {
        setConfiguredSalaryDate(res.data.configured_salary_date);
      }
      if (res?.data?.employees) {
        setEmployees(res.data.employees);
      } else if (res?.employees) {
        setEmployees(res.employees);
      } else {
        setEmployees([]);
      }
    } catch (err) {
      console.error('Error fetching registered beneficiaries:', err);
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfiguredSalaryDate();
    const handleBranchOrSalaryDateChange = () => {
      loadConfiguredSalaryDate();
      if (formData.user_type) {
        loadEmployees(formData.user_type, formData.payment_date);
      }
    };
    window.addEventListener('branch_changed', handleBranchOrSalaryDateChange);
    window.addEventListener('salary_date_updated', handleBranchOrSalaryDateChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchOrSalaryDateChange);
      window.removeEventListener('salary_date_updated', handleBranchOrSalaryDateChange);
    };
  }, [loadConfiguredSalaryDate, loadEmployees, formData.user_type, formData.payment_date]);

  const handleUserTypeChange = (e) => {
    const val = e.target.value;
    setFormData((prev) => ({
      ...prev,
      user_type: val,
      employee_id: '',
      branch_id: '',
      leave_id: '',
      basic_salary: '',
      total_deductions: '0.00',
      net_salary: '',
    }));
    if (val) {
      loadEmployees(val, formData.payment_date);
    } else {
      setEmployees([]);
    }
  };

  const FIXED_SALARY_DAYS = 30;

  const calculateSalaryFrom30DayBasis = (monthlySalaryVal, unpaidDaysVal) => {
    const monthlySalary = Math.max(0, Number(monthlySalaryVal) || 0);
    const unpaidLeaveDays = Math.max(0, Number(unpaidDaysVal) || 0);
    const perDaySalary = monthlySalary > 0 ? monthlySalary / FIXED_SALARY_DAYS : 0;
    const salaryDeduction = Number(Math.min(monthlySalary, perDaySalary * unpaidLeaveDays).toFixed(2));
    const finalPayableSalary = Number(Math.max(0, monthlySalary - salaryDeduction).toFixed(2));
    return {
      monthlySalary,
      perDaySalary: Number(perDaySalary.toFixed(2)),
      unpaidLeaveDays,
      salaryDeduction,
      finalPayableSalary,
    };
  };

  const handleSelectEmployee = (empId) => {
    const selectedEmp = employees.find((emp) => String(emp.id) === String(empId));

    if (selectedEmp) {
      if (selectedEmp.is_beneficiary_verified === false) {
        toast.warning(
          `${selectedEmp.name} is ineligible: ${(selectedEmp.beneficiary_issues || []).join(', ')}.`
        );
      }
      const basicNum = Number(selectedEmp.basic_salary || 0);
      const calc = calculateSalaryFrom30DayBasis(basicNum, selectedEmp.unpaid_leave_days);

      setFormData((prev) => ({
        ...prev,
        employee_id: String(empId),
        branch_id: selectedEmp.branch_id ? String(selectedEmp.branch_id) : '',
        leave_id: selectedEmp.primary_leave_id || '',
        basic_salary: basicNum.toFixed(2),
        total_deductions: calc.salaryDeduction.toFixed(2),
        net_salary: calc.finalPayableSalary.toFixed(2),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        employee_id: '',
        branch_id: '',
        leave_id: '',
        basic_salary: '',
        total_deductions: '0.00',
        net_salary: '',
      }));
    }
  };

  const handleAmountChange = (e) => {
    const val = e.target.value;
    const basic = Number(val) || 0;
    const selectedEmp = employees.find((emp) => String(emp.id) === String(formData.employee_id));
    const unpaidDays = Number(selectedEmp?.unpaid_leave_days || 0);
    const calc = calculateSalaryFrom30DayBasis(basic, unpaidDays);

    setFormData((prev) => ({
      ...prev,
      basic_salary: val,
      total_deductions: calc.salaryDeduction.toFixed(2),
      net_salary: calc.finalPayableSalary.toFixed(2),
    }));
  };

  const handleDeductionsChange = (e) => {
    const val = e.target.value;
    const basic = Number(formData.basic_salary) || 0;
    const deductions = Number(val) || 0;
    const net = Math.max(0, basic - deductions).toFixed(2);

    setFormData((prev) => ({
      ...prev,
      total_deductions: val,
      net_salary: net,
    }));
  };

  const handleChange = async (e) => {
    const { name, value } = e.target;
    const prevMonth = (formData.payment_date || '').slice(0, 7);
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (name === 'payment_date' && formData.user_type && value.slice(0, 7) !== prevMonth) {
      try {
        setLoading(true);
        const res = await fetchEmployeesByTypeApi(formData.user_type, {
          payment_date: value,
          only_beneficiaries: 1,
        });
        const list = res?.data?.employees || res?.employees || [];
        setEmployees(list);
        if (formData.employee_id) {
          const updatedEmp = list.find((emp) => String(emp.id) === String(formData.employee_id));
          if (updatedEmp) {
            const basic = Number(formData.basic_salary || updatedEmp.basic_salary || 0);
            const calc = calculateSalaryFrom30DayBasis(basic, updatedEmp.unpaid_leave_days);
            setFormData((prev) => ({
              ...prev,
              leave_id: updatedEmp.primary_leave_id || '',
              total_deductions: calc.salaryDeduction.toFixed(2),
              net_salary: calc.finalPayableSalary.toFixed(2),
            }));
          }
        }
      } catch (err) {
        console.error('Error refreshing leave deductions for month:', err);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      toast.error('File size must not exceed 4MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setSlipPreview(reader.result);
      setFormData((prev) => ({ ...prev, slip: reader.result }));
    };
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setSlipPreview(null);
    setFormData((prev) => ({ ...prev, slip: null }));
  };

  const userTypeOptions = useMemo(
    () => [
      { value: '1', label: 'Staff' },
      { value: '2', label: 'Teacher' },
      { value: '3', label: 'Driver' },
    ],
    []
  );

  const employeeOptions = useMemo(
    () =>
      employees.map((emp) => ({
        value: String(emp.id),
        label: emp.name || `ID #${emp.id}`,
        emp,
      })),
    [employees]
  );

  const selectedEmployeeOption = useMemo(
    () => employeeOptions.find((opt) => opt.value === String(formData.employee_id)) || null,
    [employeeOptions, formData.employee_id]
  );

  const selectedEmployeeObj = useMemo(() => {
    return employees.find((e) => String(e.id) === String(formData.employee_id)) || null;
  }, [employees, formData.employee_id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.user_type) {
      toast.error('Please select User Type.');
      return;
    }
    if (!formData.employee_id) {
      toast.error('Please select Employee Name.');
      return;
    }
    if (selectedEmployeeObj && selectedEmployeeObj.is_beneficiary_verified === false) {
      toast.error(
        `Cannot process salary: ${(selectedEmployeeObj.beneficiary_issues || []).join(', ')}. Please verify beneficiary & bank details first.`
      );
      return;
    }
    if (!formData.basic_salary || isNaN(formData.basic_salary) || Number(formData.basic_salary) <= 0) {
      toast.error('Please enter a valid Amount.');
      return;
    }
    if (!formData.transaction_id) {
      toast.error('Please enter Transaction No.');
      return;
    }
    if (!formData.payment_date) {
      toast.error('Please select Payment Date.');
      return;
    }

    try {
      setSubmitting(true);
      await createSalaryApi(formData);
      toast.success('Salary record created successfully.');
      navigate('/admin/payroll/salary');
    } catch (err) {
      console.error('Error creating salary record:', err);
      toast.error(err?.response?.data?.message || 'Failed to create salary record.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Add Salary</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/payroll/salary' }}>
              Salary
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Add Salary</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>
      {/* /Page Header */}

      <Form onSubmit={handleSubmit}>
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Salary
            </Card.Title>
          </Card.Header>
          <Card.Body>
            {/* Slip Upload Row */}
            <div className="d-flex align-items-center flex-wrap gap-3 mb-4">
              <div
                style={{
                  width: '200px',
                  height: '200px',
                  borderWidth: '2px',
                  borderStyle: 'dashed',
                  borderColor: '#dee2e6',
                  borderRadius: '8px',
                  overflow: 'hidden',
                }}
                className="d-flex align-items-center justify-content-center flex-shrink-0 text-dark bg-light"
              >
                {slipPreview ? (
                  <img
                    src={slipPreview}
                    alt="Slip Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <div className="text-center p-3">
                    <i className="ti ti-photo-plus fs-1 text-muted mb-2 d-block"></i>
                    <span className="text-muted small">No Slip Uploaded</span>
                  </div>
                )}
              </div>
              <div>
                <Stack direction="horizontal" gap={2} className="mb-2 flex-wrap">
                  <Form.Label
                    className="btn btn-primary mb-0 d-inline-flex align-items-center"
                    style={{ cursor: 'pointer' }}
                  >
                    <i className="ti ti-upload me-2"></i>Upload
                    <input
                      type="file"
                      name="slip"
                      className="d-none"
                      onChange={handleImageChange}
                      accept="image/jpeg,image/png,image/jpg,application/pdf"
                    />
                  </Form.Label>
                  <Button type="button" variant="outline-secondary" onClick={removeImage}>
                    Remove
                  </Button>
                </Stack>
                <p className="small text-muted mb-0">
                  Upload image size 4MB, Format JPG, PNG, JPEG
                </p>
              </div>
            </div>

            <Row className="g-3">
              {/* Type */}
              <Col md={3}>
                <Form.Group controlId="user_type">
                  <Form.Label className="fw-semibold">
                    Type <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="user_type"
                    name="user_type"
                    options={userTypeOptions}
                    value={
                      userTypeOptions.find(
                        (opt) => String(opt.value) === String(formData.user_type)
                      ) || null
                    }
                    onChange={(opt) =>
                      handleUserTypeChange({
                        target: { name: 'user_type', value: opt ? opt.value : '' },
                      })
                    }
                    placeholder="Select"
                    isSearchable={false}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Name (AppSelect) */}
              <Col md={3}>
                <Form.Group controlId="employee_id_select">
                  <Form.Label className="fw-semibold">
                    Name <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="employee_id_select"
                    options={employeeOptions}
                    value={selectedEmployeeOption}
                    isLoading={loading}
                    isDisabled={!formData.user_type}
                    isClearable
                    placeholder={formData.user_type ? 'Select employee...' : 'Select Type first'}
                    noOptionsMessage="No matching employees found"
                    onChange={(opt) => handleSelectEmployee(opt ? opt.value : '')}
                    formatOptionLabel={(option, { context }) => (
                      <div className="d-flex align-items-center justify-content-between gap-2 w-100">
                        <span className="text-truncate">{option.label}</span>
                        {context === 'menu' &&
                          (option.emp?.is_beneficiary_verified ? (
                            <Badge bg="success-subtle" text="success" className="fw-medium">
                              Verified
                            </Badge>
                          ) : (
                            <Badge bg="danger-subtle" text="danger" className="fw-medium">
                              Ineligible
                            </Badge>
                          ))}
                      </div>
                    )}
                  />
                  <input type="hidden" name="employee_id" value={formData.employee_id} />
                  <input type="hidden" name="leave_id" value={formData.leave_id} />
                </Form.Group>
              </Col>

              {/* Amount */}
              <Col md={3}>
                <Form.Group controlId="basic_salary">
                  <Form.Label className="fw-semibold">
                    Amount <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Amount"
                    name="basic_salary"
                    value={formData.basic_salary}
                    onChange={handleAmountChange}
                    required
                  />
                </Form.Group>
              </Col>

              {/* Total Deductions */}
              <Col md={3}>
                <Form.Group controlId="total_deductions">
                  <Form.Label className="fw-semibold">
                    Total Deductions <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Total Deductions"
                    name="total_deductions"
                    value={formData.total_deductions}
                    onChange={handleDeductionsChange}
                    required
                  />
                </Form.Group>
              </Col>

              {/* Net Salary */}
              <Col md={3}>
                <Form.Group controlId="net_salary">
                  <Form.Label className="fw-semibold">
                    Net Salary <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Net Salary"
                    name="net_salary"
                    value={formData.net_salary}
                    onChange={handleChange}
                    required
                  />
                </Form.Group>
              </Col>

              {/* Transaction No */}
              <Col md={3}>
                <Form.Group controlId="transaction_id">
                  <Form.Label className="fw-semibold">
                    Transaction No <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="Transaction No"
                    name="transaction_id"
                    value={formData.transaction_id}
                    onChange={handleChange}
                    required
                  />
                </Form.Group>
              </Col>

              {/* Payment Date */}
              <Col md={3}>
                <Form.Group controlId="payment_date">
                  <Form.Label className="fw-semibold d-flex align-items-center justify-content-between">
                    <span>
                      Payment Date <span className="text-danger">*</span>
                    </span>
                    {configuredSalaryDate && (
                      <Badge bg="info-subtle" text="info" className="fw-medium">
                        Admin Set: {configuredSalaryDate}
                      </Badge>
                    )}
                  </Form.Label>
                  <Form.Control
                    type="date"
                    name="payment_date"
                    value={formData.payment_date}
                    onChange={handleChange}
                    required
                  />
                  <Form.Text className="text-muted d-block mt-1">
                    Uses configured date from{' '}
                    <Link
                      to="/admin/settings/salary-date"
                      className="text-primary text-decoration-none"
                    >
                      Salary Date Settings
                    </Link>
                  </Form.Text>
                </Form.Group>
              </Col>
            </Row>

            {selectedEmployeeObj && (
              <Row className="mt-3">
                <Col xs={12}>
                  <div
                    className={`p-3 rounded-2 border ${
                      selectedEmployeeObj.is_beneficiary_verified
                        ? 'bg-light border-success-subtle'
                        : 'bg-danger-subtle border-danger'
                    }`}
                  >
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                      <div>
                        <span className="fw-bold text-dark me-2">{selectedEmployeeObj.name}</span>
                        {selectedEmployeeObj.is_beneficiary_verified ? (
                          <Badge bg="success">
                            <i className="ti ti-circle-check me-1"></i>Beneficiary Verified (
                            {selectedEmployeeObj.bank_name} • A/C: {selectedEmployeeObj.account_no}{' '}
                            • IFSC: {selectedEmployeeObj.ifsc_code})
                          </Badge>
                        ) : (
                          <Badge bg="danger">
                            <i className="ti ti-alert-triangle me-1"></i>
                            Ineligible: {(selectedEmployeeObj.beneficiary_issues || []).join(', ')}
                          </Badge>
                        )}
                      </div>
                      {!selectedEmployeeObj.is_beneficiary_verified && (
                        <Button
                          as={Link}
                          to="/admin/payroll/beneficiaries/add"
                          size="sm"
                          variant="outline-danger"
                        >
                          Add / Verify Beneficiary
                        </Button>
                      )}
                    </div>
                    {(() => {
                      const liveCalc = calculateSalaryFrom30DayBasis(
                        formData.basic_salary || selectedEmployeeObj.basic_salary,
                        selectedEmployeeObj.unpaid_leave_days
                      );
                      return (
                        <div className="d-flex flex-wrap gap-4 mt-2 pt-2 border-top small text-muted">
                          <div>
                            <strong>Salary Period:</strong> {selectedEmployeeObj.salary_month} (30
                            days basis)
                          </div>
                          <div>
                            <strong>Per-Day Salary:</strong>{' '}
                            <span className="text-dark fw-semibold">
                              ₹{liveCalc.perDaySalary.toFixed(2)}/day
                            </span>
                          </div>
                          <div>
                            <strong>Paid Leave:</strong>{' '}
                            {Number(selectedEmployeeObj.paid_leave_days || 0)} day(s)
                          </div>
                          <div>
                            <strong>Unpaid Leave:</strong>{' '}
                            <span
                              className={
                                liveCalc.unpaidLeaveDays > 0 ? 'text-danger fw-bold' : 'text-dark'
                              }
                            >
                              {liveCalc.unpaidLeaveDays} day(s)
                            </span>
                          </div>
                          <div>
                            <strong>Leave Deduction:</strong>{' '}
                            <span className="text-danger fw-bold">
                              ₹{liveCalc.salaryDeduction.toFixed(2)}
                            </span>
                          </div>
                          <div>
                            <strong>Final Payable Salary:</strong>{' '}
                            <span className="text-success fw-bold">
                              ₹{Number(formData.net_salary || liveCalc.finalPayableSalary).toFixed(2)}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </Col>
              </Row>
            )}
          </Card.Body>

          <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate('/admin/payroll/salary')}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={
                submitting ||
                (selectedEmployeeObj && !selectedEmployeeObj.is_beneficiary_verified)
              }
            >
              {submitting && <Spinner animation="border" size="sm" className="me-2" />}
              {submitting ? 'Submitting...' : 'Submit'}
            </Button>
          </Card.Footer>
        </Card>
      </Form>
    </div>
  );
};

export default AddSalary;
