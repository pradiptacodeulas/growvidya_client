import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchBeneficiaryByIdApi,
  createBeneficiaryApi,
  updateBeneficiaryApi,
  fetchEmployeesByTypeApi,
} from '../../../api/adminPayroll.api';
import { decodeParam } from '../../../utils/idHelper';

const EditBeneficiary = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [formData, setFormData] = useState({
    user_type: '1',
    employee_id: '',
    basic_salary: '',
    bank_name: '',
    account_name: '',
    account_no: '',
    ifsc_code: '',
    branch_name: '',
  });

  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Load employee list when user_type changes
  const loadEmployees = useCallback(async (type) => {
    try {
      setEmployeesLoading(true);
      const res = await fetchEmployeesByTypeApi(type);
      if (res?.data?.employees) {
        setEmployees(res.data.employees);
      } else if (res?.employees) {
        setEmployees(res.employees);
      } else {
        setEmployees([]);
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
      setEmployees([]);
    } finally {
      setEmployeesLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        if (isEdit) {
          const res = await fetchBeneficiaryByIdApi(id);
          const b = res?.data?.beneficiary || res?.beneficiary;
          if (b) {
            const uType = String(b.user_type || '1');
            setFormData({
              user_type: uType,
              employee_id: String(b.employee_id || ''),
              basic_salary: b.amount ? Number(b.amount).toFixed(2) : '',
              bank_name: b.bank_name || '',
              account_name: b.account_holder_name || b.name || '',
              account_no: b.account_number || '',
              ifsc_code: b.ifsc_code || '',
              branch_name: b.branch_name || '',
            });
            await loadEmployees(uType);
          } else {
            toast.error('Beneficiary record not found.');
            navigate('/admin/payroll/beneficiaries');
          }
        } else {
          await loadEmployees('1');
        }
      } catch (err) {
        console.error('Error initializing form:', err);
        toast.error('Failed to load beneficiary data.');
      } finally {
        setLoading(false);
      }
    };

    init();
  }, [id, isEdit, navigate, loadEmployees]);

  const handleUserTypeChange = (e) => {
    const val = e.target.value;
    setFormData((prev) => ({
      ...prev,
      user_type: val,
      employee_id: '',
      basic_salary: '',
      bank_name: '',
      account_name: '',
      account_no: '',
      ifsc_code: '',
      branch_name: '',
    }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.user_type;
      delete next.employee_id;
      delete next.basic_salary;
      delete next.bank_name;
      delete next.account_name;
      delete next.account_no;
      delete next.ifsc_code;
      delete next.branch_name;
      return next;
    });
    if (val) {
      loadEmployees(val);
    } else {
      setEmployees([]);
    }
  };

  const handleSelectEmployee = (empId) => {
    const selectedEmp = employees.find((emp) => String(emp.id) === String(empId));

    if (selectedEmp) {
      setFormData((prev) => ({
        ...prev,
        employee_id: String(empId),
        basic_salary: selectedEmp.basic_salary ? Number(selectedEmp.basic_salary).toFixed(2) : (prev.basic_salary || ''),
        bank_name: selectedEmp.bank_name || prev.bank_name || '',
        account_name: selectedEmp.account_name || selectedEmp.name || prev.account_name || '',
        account_no: selectedEmp.account_no || prev.account_no || '',
        ifsc_code: selectedEmp.ifsc_code || prev.ifsc_code || '',
        branch_name: selectedEmp.branch_name || prev.branch_name || '',
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        employee_id: '',
        basic_salary: '',
      }));
    }

    setErrors((prev) => {
      const next = { ...prev };
      delete next.employee_id;
      if (selectedEmp?.basic_salary) delete next.basic_salary;
      if (selectedEmp?.bank_name) delete next.bank_name;
      if (selectedEmp?.account_name || selectedEmp?.name) delete next.account_name;
      if (selectedEmp?.account_no) delete next.account_no;
      if (selectedEmp?.ifsc_code) delete next.ifsc_code;
      if (selectedEmp?.branch_name) delete next.branch_name;
      return next;
    });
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
      })),
    [employees]
  );

  const selectedEmployeeOption = useMemo(
    () => employeeOptions.find((opt) => opt.value === String(formData.employee_id)) || null,
    [employeeOptions, formData.employee_id]
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const validate = () => {
    const newErrors = {};

    if (!formData.user_type || !String(formData.user_type).trim()) {
      newErrors.user_type = 'Please select User Type.';
    }

    if (!formData.employee_id || !String(formData.employee_id).trim()) {
      newErrors.employee_id = 'Please select an Employee.';
    }

    const salary = String(formData.basic_salary ?? '').trim();
    if (!salary) {
      newErrors.basic_salary = 'Amount is required.';
    } else if (isNaN(salary) || Number(salary) <= 0) {
      newErrors.basic_salary = 'Please enter a valid amount greater than 0.';
    }

    if (!String(formData.bank_name ?? '').trim()) {
      newErrors.bank_name = 'Bank Name is required.';
    }

    if (!String(formData.account_name ?? '').trim()) {
      newErrors.account_name = 'Account Name is required.';
    }

    if (!String(formData.account_no ?? '').trim()) {
      newErrors.account_no = 'Account No is required.';
    }

    if (!String(formData.ifsc_code ?? '').trim()) {
      newErrors.ifsc_code = 'IFSC Code is required.';
    }

    if (!String(formData.branch_name ?? '').trim()) {
      newErrors.branch_name = 'Branch Name is required.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validate()) {
      toast.error('Please fill in all required fields correctly.');
      return;
    }

    const payload = {
      user_type: String(formData.user_type).trim(),
      employee_id: String(formData.employee_id).trim(),
      basic_salary: String(formData.basic_salary).trim(),
      bank_name: String(formData.bank_name).trim(),
      account_name: String(formData.account_name).trim(),
      account_no: String(formData.account_no).trim(),
      ifsc_code: String(formData.ifsc_code).trim(),
      branch_name: String(formData.branch_name).trim(),
    };

    try {
      setSubmitting(true);
      if (isEdit) {
        await updateBeneficiaryApi(id, payload);
        toast.success('Beneficiary updated successfully.');
      } else {
        await createBeneficiaryApi(payload);
        toast.success('Beneficiary added successfully.');
      }
      navigate('/admin/payroll/beneficiaries');
    } catch (err) {
      console.error('Error saving beneficiary:', err);
      toast.error(err?.response?.data?.message || 'Failed to save beneficiary.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Beneficiary Settings</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/payroll/beneficiaries' }}>
              Beneficiary Settings
            </Breadcrumb.Item>
            <Breadcrumb.Item active>
              {isEdit ? 'Edit Beneficiary' : 'Add Beneficiary'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>
      {/* /Page Header */}

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span className="text-muted">Loading beneficiary information...</span>
          </Card.Body>
        </Card>
      ) : (
        <Form noValidate onSubmit={handleSubmit}>
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Beneficiary
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={4}>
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
                      isInvalid={Boolean(errors.user_type)}
                      className={errors.user_type ? 'is-invalid' : ''}
                      placeholder="Select"
                      isSearchable={false}
                      isClearable
                    />
                    {errors.user_type && (
                      <Form.Control.Feedback type="invalid" className="d-block">
                        {errors.user_type}
                      </Form.Control.Feedback>
                    )}
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="employee_id_select">
                    <Form.Label className="fw-semibold">
                      Name <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="employee_id_select"
                      options={employeeOptions}
                      value={selectedEmployeeOption}
                      isLoading={employeesLoading}
                      isDisabled={!formData.user_type}
                      isInvalid={Boolean(errors.employee_id)}
                      isClearable
                      placeholder={formData.user_type ? 'Select employee...' : 'Select Type first'}
                      noOptionsMessage="No matching employees found"
                      onChange={(opt) => handleSelectEmployee(opt ? opt.value : '')}
                    />
                    <input type="hidden" name="employee_id" value={formData.employee_id} />
                    {errors.employee_id && (
                      <Form.Control.Feedback type="invalid" className="d-block">
                        {errors.employee_id}
                      </Form.Control.Feedback>
                    )}
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="basic_salary">
                    <Form.Label className="fw-semibold">
                      Amount <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="Amount"
                      name="basic_salary"
                      value={formData.basic_salary}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={handleChange}
                      isInvalid={Boolean(errors.basic_salary)}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.basic_salary}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>
              </Row>

              <hr className="my-4" />
              <h5 className="fw-bold mb-3">Bank Details</h5>

              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="bank_name">
                    <Form.Label className="fw-semibold">
                      Bank Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Bank Name"
                      name="bank_name"
                      value={formData.bank_name}
                      onChange={handleChange}
                      isInvalid={Boolean(errors.bank_name)}
                    />
                    <Form.Control.Feedback type="invalid">{errors.bank_name}</Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="account_name">
                    <Form.Label className="fw-semibold">
                      Account Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Account Name"
                      name="account_name"
                      value={formData.account_name}
                      onChange={handleChange}
                      isInvalid={Boolean(errors.account_name)}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.account_name}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="account_no">
                    <Form.Label className="fw-semibold">
                      Account No <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Account No"
                      name="account_no"
                      value={formData.account_no}
                      onChange={handleChange}
                      isInvalid={Boolean(errors.account_no)}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.account_no}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="ifsc_code">
                    <Form.Label className="fw-semibold">
                      IFSC Code <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="IFSC Code"
                      name="ifsc_code"
                      value={formData.ifsc_code}
                      onChange={handleChange}
                      isInvalid={Boolean(errors.ifsc_code)}
                    />
                    <Form.Control.Feedback type="invalid">{errors.ifsc_code}</Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="branch_name">
                    <Form.Label className="fw-semibold">
                      Branch Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Branch Name"
                      name="branch_name"
                      value={formData.branch_name}
                      onChange={handleChange}
                      isInvalid={Boolean(errors.branch_name)}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.branch_name}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => navigate('/admin/payroll/beneficiaries')}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting && <Spinner animation="border" size="sm" className="me-2" />}
                {submitting ? 'Submitting...' : 'Submit'}
              </Button>
            </Card.Footer>
          </Card>
        </Form>
      )}
    </div>
  );
};

export default EditBeneficiary;
