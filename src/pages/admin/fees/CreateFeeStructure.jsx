import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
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
  Stack,
  Table,
} from 'react-bootstrap';
import { confirmAction } from '../../../utils/confirmModal';
import { usePermission } from '../../../hooks/usePermission';
import adminFeesApi from '../../../api/adminFees.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import { fetchRoutesApi } from '../../../api/adminTransport.api';
import { fetchHostelsApi } from '../../../api/adminHostel.api';
import { fetchBranchesApi } from '../../../api/branch.api';
import AppSelect from '../../../components/common/AppSelect';

const MONTHS_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, i) => i + 1);
const DAY_OPTIONS = DAYS_OF_MONTH.map((d) => ({ value: d, label: String(d) }));
const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];
const FREQUENCY_OPTIONS = [
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Bi-Annually', label: 'Bi-Annually' },
  { value: 'Annually', label: 'Annually' },
  { value: 'One-Time', label: 'One-Time' },
];
const PARTIAL_PAYMENT_OPTIONS = [
  { value: 1, label: 'Yes (Partial Allowed)' },
  { value: 0, label: 'No (Full Payment Only)' },
];
const AUTO_ALLOCATE_OPTIONS = [
  { value: '1', label: 'Yes (Auto Assign to Students)' },
  { value: '0', label: 'No (Manual Assignment)' },
];

const CreateFeeStructure = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEditMode = Boolean(id);

  const { user } = useSelector((state) => state.auth || {});
  const { isSuperAdmin } = usePermission();

  const userBranchId =
    user?.branch_id ||
    user?.branchId ||
    (localStorage.getItem('active_branch_id') !== 'all'
      ? localStorage.getItem('active_branch_id')
      : null);
  const userBranchName =
    user?.branchName || user?.branch_name || localStorage.getItem('active_branch_name') || '';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [classes, setClasses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [feeComponents, setFeeComponents] = useState([]);
  const [branches, setBranches] = useState([]);
  const [, setTransportRoutes] = useState([]);
  const [, setHostels] = useState([]);
  const [isOriginallyPublished, setIsOriginallyPublished] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    branch_id: !isSuperAdmin && userBranchId ? String(userBranchId) : '',
    class_id: [],
    academic_year_id: '',
    frequency: '',
    start_month: 1,
    generate_on_day: 1,
    due_day: 10,
    grace_period_days: 5,
    late_fee_type: '0',
    late_fee_amount: 50,
    allow_partial_payment: 1,
    is_published: 0,
    description: '',
    status: 1,
    auto_allocate: true,
    components: [],
  });

  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      setLoading(true);
      try {
        const [classRes, yearRes, compRes, routesRes, hostelsRes, branchRes] = await Promise.all([
          adminAcademicApi.getAllClasses({ status: 1 }).catch(() => ({ data: [] })),
          adminAcademicApi.getAllAcademicYears({ status: 1 }).catch(() => ({ data: [] })),
          adminFeesApi.getAllComponents({ status: 1 }).catch(() => ({ data: { components: [] } })),
          fetchRoutesApi().catch(() => ({ data: [] })),
          fetchHostelsApi().catch(() => ({ data: [] })),
          fetchBranchesApi().catch(() => ({ data: [] })),
        ]);

        const classesList = Array.isArray(classRes?.data)
          ? classRes.data
          : Array.isArray(classRes?.data?.classes)
          ? classRes.data.classes
          : Array.isArray(classRes)
          ? classRes
          : [];
        const yearsList = Array.isArray(yearRes?.data?.academicYears)
          ? yearRes.data.academicYears
          : Array.isArray(yearRes?.data)
          ? yearRes.data
          : [];
        const compsList =
          compRes?.data?.components || (Array.isArray(compRes?.data) ? compRes.data : []);
        const routesList = Array.isArray(routesRes?.data)
          ? routesRes.data
          : Array.isArray(routesRes?.routes)
          ? routesRes.routes
          : [];
        const hostelsList = Array.isArray(hostelsRes?.data) ? hostelsRes.data : [];
        const branchesList = Array.isArray(branchRes?.data)
          ? branchRes.data
          : Array.isArray(branchRes)
          ? branchRes
          : [];

        if (!isMounted) return;

        setClasses(classesList);
        setAcademicYears(yearsList);
        setFeeComponents(compsList);
        setBranches(branchesList);
        if (routesList.length > 0) setTransportRoutes(routesList);
        if (hostelsList.length > 0) setHostels(hostelsList);

        if (isEditMode) {
          const structRes = await adminFeesApi.getStructureById(id);
          const detail = structRes?.data;
          if (!detail) {
            toast.error('Fee structure not found.');
            navigate('/admin/fees/structures');
            return;
          }

          if (Number(detail.is_published) === 1) {
            toast.error('A published fee structure cannot be edited.');
            navigate('/admin/fees/structures');
            return;
          }

          if (!isSuperAdmin) {
            if (!detail.branch_id) {
              toast.error('Only Super Admins can edit school-wide fee structures.');
              navigate('/admin/fees/structures');
              return;
            }
            if (userBranchId && String(detail.branch_id) !== String(userBranchId)) {
              toast.error('You do not have permission to edit fee structures of another campus.');
              navigate('/admin/fees/structures');
              return;
            }
          }

          setIsOriginallyPublished(false);

          const selectedClassIds = detail.class_id
            ? String(detail.class_id)
                .split(',')
                .map((cid) => cid.trim())
                .filter(Boolean)
            : [];

          const detailComps = detail.components || [];
          let mappedComps = [];
          if (detailComps.length > 0) {
            mappedComps = detailComps.map((dc) => ({
              fee_component_id: String(dc.fee_component_id),
              amount: parseFloat(dc.amount) || '0.00',
              isLocked: false,
              component_name: dc.component_name || dc.name,
            }));
          } else {
            mappedComps = [
              {
                fee_component_id: compsList.length > 0 ? String(compsList[0].id) : '',
                amount: '0.00',
                isLocked: false,
              },
            ];
          }

          setFormData({
            name: detail.name || '',
            branch_id: detail.branch_id ? String(detail.branch_id) : '',
            class_id: selectedClassIds,
            academic_year_id: detail.academic_year_id || '',
            frequency: detail.frequency || '',
            start_month: detail.start_month !== undefined ? Number(detail.start_month) : 1,
            generate_on_day: detail.generate_on_day ? Number(detail.generate_on_day) : 1,
            due_day: detail.due_day !== undefined ? Number(detail.due_day) : 10,
            grace_period_days: detail.grace_period_days !== undefined ? detail.grace_period_days : 5,
            late_fee_type: String(detail.late_fee_type || '0'),
            late_fee_amount: parseFloat(detail.late_fee_amount) || 50,
            allow_partial_payment:
              detail.allow_partial_payment !== undefined ? detail.allow_partial_payment : 1,
            is_published: 0,
            description: detail.description || '',
            status: detail.status !== undefined ? detail.status : 1,
            auto_allocate: true,
            components: mappedComps,
          });
        } else {
          // Create Mode: set defaults
          const defaultYear =
            yearsList.find(
              (a) => Number(a.is_current) === 1 || String(a.is_current) === '1' || a.isCurrent
            )?.id || (yearsList.length > 0 ? yearsList[0].id : '');

          let defaultBranchId = '';
          if (isSuperAdmin) {
            const activeBranch = localStorage.getItem('active_branch_id');
            defaultBranchId =
              activeBranch && activeBranch !== '0' && activeBranch !== 'all' ? activeBranch : '';
          } else {
            defaultBranchId = userBranchId ? String(userBranchId) : '';
          }

          setFormData({
            name: '',
            branch_id: defaultBranchId,
            class_id: classesList.map((c) => String(c.id)),
            academic_year_id: defaultYear,
            frequency: '',
            start_month: 1,
            generate_on_day: 1,
            due_day: 10,
            grace_period_days: 5,
            late_fee_type: '0',
            late_fee_amount: 50,
            allow_partial_payment: 1,
            is_published: 0,
            description: '',
            status: 1,
            auto_allocate: true,
            components: [
              {
                fee_component_id: compsList.length > 0 ? String(compsList[0].id) : '',
                amount: '0.00',
                isLocked: false,
              },
            ],
          });
        }
      } catch (err) {
        console.error('Failed to load data for fee structure form:', err);
        toast.error('Failed to load form data.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [id, isEditMode, navigate]);

  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: String(b.id),
        label: `${b.branch_name}${b.branch_code ? ` (${b.branch_code})` : ''}`,
      })),
    [branches]
  );

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.academic_year,
      })),
    [academicYears]
  );

  const feeComponentOptions = useMemo(
    () =>
      feeComponents.map((fc) => ({
        value: String(fc.id),
        label: `${fc.name}${fc.code ? ` (${fc.code})` : ''}`,
      })),
    [feeComponents]
  );

  // Target Classes Handlers
  const handleClassCheckboxToggle = (classId) => {
    const cidStr = String(classId);
    setFormData((prev) => {
      const exists = prev.class_id.includes(cidStr);
      const newClasses = exists
        ? prev.class_id.filter((cid) => cid !== cidStr)
        : [...prev.class_id, cidStr];
      return { ...prev, class_id: newClasses };
    });
  };

  const handleSelectAllClasses = (e) => {
    if (e.target.checked) {
      setFormData((prev) => ({
        ...prev,
        class_id: classes.map((c) => String(c.id)),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        class_id: [],
      }));
    }
  };

  // Line Item Handlers
  const handleAddRow = () => {
    setFormData((prev) => ({
      ...prev,
      components: [
        ...prev.components,
        {
          fee_component_id: feeComponents.length > 0 ? String(feeComponents[0].id) : '',
          amount: '0.00',
          isLocked: false,
        },
      ],
    }));
  };

  const handleRemoveRow = (index) => {
    if (formData.components.length <= 1) return;
    setFormData((prev) => ({
      ...prev,
      components: prev.components.filter((_, i) => i !== index),
    }));
  };

  const handleRowComponentChange = (index, value) => {
    setFormData((prev) => {
      const updated = [...prev.components];
      const selectedFc = feeComponents.find((fc) => String(fc.id) === String(value));
      const isDynamic =
        selectedFc &&
        (selectedFc.name?.toLowerCase().includes('hostel') ||
          selectedFc.name?.toLowerCase().includes('transport') ||
          selectedFc.code?.toLowerCase() === 'hostel' ||
          selectedFc.code?.toLowerCase() === 'trans');

      updated[index] = {
        ...updated[index],
        fee_component_id: value,
        amount: isDynamic ? '0.00' : updated[index].amount,
        component_name: selectedFc?.name || '',
      };
      return { ...prev, components: updated };
    });
  };

  const handleRowAmountChange = (index, value) => {
    setFormData((prev) => {
      const updated = [...prev.components];
      updated[index] = {
        ...updated[index],
        amount: value,
      };
      return { ...prev, components: updated };
    });
  };

  // Dynamic Total Fee Calculation
  const totalCalculatedFee = useMemo(() => {
    return formData.components.reduce((sum, c) => sum + (parseFloat(c.amount) || 0), 0);
  }, [formData.components]);

  // Form Submit Handler
  const handleSubmit = async (e, publishOverride = null) => {
    if (e && e.preventDefault) e.preventDefault();

    if (isOriginallyPublished) {
      toast.error('A published fee structure cannot be edited.');
      return;
    }

    if (!formData.name.trim()) {
      toast.warning('Please enter Structure Name.');
      return;
    }
    if (!formData.frequency || !formData.frequency.trim()) {
      toast.warning('Please select Billing Frequency.');
      return;
    }
    if (formData.class_id.length === 0) {
      toast.warning('Please select at least one Target Class.');
      return;
    }

    const resolvedComponents = [];
    for (const c of formData.components) {
      if (!c.fee_component_id) continue;
      const compId = parseInt(c.fee_component_id, 10);
      const selectedFc = feeComponents.find(
        (fc) => fc.id === compId || String(fc.id) === String(c.fee_component_id)
      );
      const isDynamic =
        selectedFc &&
        (selectedFc.name?.toLowerCase().includes('hostel') ||
          selectedFc.name?.toLowerCase().includes('transport') ||
          selectedFc.code?.toLowerCase() === 'hostel' ||
          selectedFc.code?.toLowerCase() === 'trans');

      resolvedComponents.push({
        fee_component_id: compId,
        amount: isDynamic ? 0 : parseFloat(c.amount) || 0,
      });
    }

    if (resolvedComponents.length === 0) {
      toast.warning('Please select at least one Fee Component.');
      return;
    }

    const isPublishedVal =
      publishOverride !== null && publishOverride !== undefined
        ? publishOverride
          ? 1
          : 0
        : Number(formData.is_published) === 1
        ? 1
        : 0;

    if (isPublishedVal === 1) {
      const confirmPublish = await confirmAction({
        title: 'Publish Fee Structure',
        message:
          'Are you sure you want to publish this fee structure? Once published, it cannot be edited or deleted.',
        confirmText: 'Yes, Publish',
        variant: 'primary',
      });
      if (!confirmPublish) return;
    }

    const targetBranchId = !isSuperAdmin
      ? userBranchId
        ? Number(userBranchId)
        : null
      : formData.branch_id
      ? Number(formData.branch_id)
      : null;

    const payload = {
      ...formData,
      status: parseInt(formData.status, 10) || 1,
      id: isEditMode ? id : undefined,
      start_month: parseInt(formData.start_month, 10) || 1,
      generate_on_day: parseInt(formData.generate_on_day, 10) || 1,
      due_day: parseInt(formData.due_day, 10) || 10,
      is_published: isPublishedVal,
      branch_id: targetBranchId,
      class_id: formData.class_id.join(','),
      components: resolvedComponents,
      auto_allocate: formData.auto_allocate !== false,
    };

    try {
      setSaving(true);
      const res = await adminFeesApi.saveStructure(payload);
      toast.success(
        res?.message ||
          (isPublishedVal === 1
            ? 'Fee structure published successfully.'
            : isEditMode
            ? 'Fee structure updated successfully.'
            : 'Fee structure created as Draft successfully.')
      );
      navigate('/admin/fees/structures');
    } catch (err) {
      console.error('Failed to save fee structure:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save fee structure.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="content">
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" className="me-2" />
          <span className="text-muted">Loading fee structure details...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            <i className="ti ti-layers-subtract me-2 text-primary"></i>
            {isEditMode ? 'Edit Fee Structure' : 'Create Master Fee Structure'}
          </h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/structures' }}>
              Fee Structures
            </Breadcrumb.Item>
            <Breadcrumb.Item active>
              {isEditMode ? 'Edit Structure' : 'Create Structure'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Button as={Link} to="/admin/fees/structures" variant="outline-secondary">
            <i className="ti ti-arrow-left me-1"></i>Back to Fee Structures
          </Button>
        </Col>
      </Row>

      <Form onSubmit={(e) => handleSubmit(e)}>
        {/* Card 1: Basic Information & Target Classes */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <Card.Title as="h5" className="mb-0 text-dark fw-bold">
              <i className="ti ti-info-circle me-2 text-primary"></i>1. Basic &amp; Academic Scope
            </Card.Title>
            <Badge bg="warning" text="dark" className="py-2 px-3">
              <i className="ti ti-clock me-1"></i>Draft by Default
            </Badge>
          </Card.Header>
          <Card.Body className="p-4">
            <Row className="g-3 mb-4">
              <Col md={4}>
                <Form.Group controlId="structureName">
                  <Form.Label className="fw-semibold">
                    Structure Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    name="name"
                    placeholder="e.g. Grade 10 - Annual Fee Structure"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                  <Form.Text className="text-muted">
                    Descriptive name for this fee package
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureBranch">
                  <Form.Label className="fw-semibold">Campus / Branch</Form.Label>
                  {isSuperAdmin ? (
                    <>
                      <AppSelect
                        inputId="structureBranch"
                        options={branchOptions}
                        value={
                          branchOptions.find(
                            (o) => String(o.value) === String(formData.branch_id)
                          ) || null
                        }
                        onChange={(opt) =>
                          setFormData({ ...formData, branch_id: opt ? opt.value : '' })
                        }
                        placeholder="All Campuses (School-wide)"
                        isClearable
                      />
                      <Form.Text className="text-muted">
                        Select specific campus or apply school-wide
                      </Form.Text>
                    </>
                  ) : (
                    <>
                      <InputGroup>
                        <InputGroup.Text className="bg-light border-end-0">
                          <i className="ti ti-building-community text-primary"></i>
                        </InputGroup.Text>
                        <Form.Control
                          type="text"
                          className="bg-light text-dark fw-medium border-start-0"
                          value={
                            userBranchName ||
                            branches.find((b) => String(b.id) === String(userBranchId))
                              ?.branch_name ||
                            'Assigned Campus'
                          }
                          disabled
                          readOnly
                        />
                        <InputGroup.Text className="bg-light border-start-0 text-muted small">
                          <i className="ti ti-lock me-1"></i>Locked
                        </InputGroup.Text>
                      </InputGroup>
                      <Form.Text className="text-muted">
                        Restricted to your assigned campus
                      </Form.Text>
                    </>
                  )}
                </Form.Group>
              </Col>

              <Col md={2}>
                <Form.Group controlId="structureAcademicYear">
                  <Form.Label className="fw-semibold">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureAcademicYear"
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find(
                        (o) => String(o.value) === String(formData.academic_year_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, academic_year_id: opt ? opt.value : '' })
                    }
                    placeholder="-- Year --"
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Academic session</Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureStatus">
                  <Form.Label className="fw-semibold">
                    Operational Status <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureStatus"
                    name="status"
                    options={STATUS_OPTIONS}
                    value={
                      STATUS_OPTIONS.find((o) => Number(o.value) === Number(formData.status)) ||
                      null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, status: opt ? Number(opt.value) : 1 })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">
                    Inactive structures are excluded from invoice generation
                  </Form.Text>
                </Form.Group>
              </Col>
            </Row>

            {/* Target Classes */}
            <div className="mb-2">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <Form.Label className="fw-semibold mb-0">
                  Target Classes <span className="text-danger">*</span>
                </Form.Label>
                <Form.Check
                  type="checkbox"
                  inline
                  id="selectAllClassesCheck"
                  className="mb-0"
                  checked={formData.class_id.length === classes.length && classes.length > 0}
                  onChange={handleSelectAllClasses}
                  label={<span className="small fw-semibold text-primary">Select All Classes</span>}
                />
              </div>

              <div className="border rounded p-3 bg-light" style={{ minHeight: '80px' }}>
                <div className="d-flex flex-wrap gap-2">
                  {classes.map((cls) => {
                    const isChecked = formData.class_id.includes(String(cls.id));
                    return (
                      <Badge
                        key={`opt-cls-${cls.id}`}
                        bg={isChecked ? 'primary' : 'white'}
                        text={isChecked ? undefined : 'dark'}
                        onClick={() => handleClassCheckboxToggle(cls.id)}
                        className={`px-3 py-2 fw-medium ${isChecked ? 'shadow-sm' : 'border'}`}
                        style={{
                          cursor: 'pointer',
                          userSelect: 'none',
                          transition: 'all 0.15s ease-in-out',
                        }}
                      >
                        {cls.class_name} {isChecked ? '✓' : '+'}
                      </Badge>
                    );
                  })}
                </div>
              </div>
              <Form.Text className="text-muted d-block mt-1">
                Click class pills above to select or unselect target classes
              </Form.Text>
            </div>
          </Card.Body>
        </Card>

        {/* Card 2: Fee Schedule & Rules */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 text-dark fw-bold">
              <i className="ti ti-calendar-time me-2 text-primary"></i>2. Billing Schedule &amp;
              Payment Rules
            </Card.Title>
          </Card.Header>
          <Card.Body className="p-4">
            <Row className="g-3 mb-4">
              <Col md={3}>
                <Form.Group controlId="structureFrequency">
                  <Form.Label className="fw-semibold">
                    Billing Frequency <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureFrequency"
                    name="frequency"
                    options={FREQUENCY_OPTIONS}
                    value={FREQUENCY_OPTIONS.find((o) => o.value === formData.frequency) || null}
                    onChange={(opt) =>
                      setFormData({ ...formData, frequency: opt ? opt.value : '' })
                    }
                    placeholder="-- Select Frequency --"
                    isSearchable={false}
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Recurring billing cadence</Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureStartMonth">
                  <Form.Label className="fw-semibold">
                    Fee Starting Month <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureStartMonth"
                    name="start_month"
                    options={MONTHS_OPTIONS}
                    value={
                      MONTHS_OPTIONS.find(
                        (o) => Number(o.value) === Number(formData.start_month)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, start_month: opt ? Number(opt.value) : 1 })
                    }
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Month fee cycle commences</Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureGenerateDay">
                  <Form.Label className="fw-semibold">
                    Fee Starting Date <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureGenerateDay"
                    name="generate_on_day"
                    options={DAY_OPTIONS}
                    value={
                      DAY_OPTIONS.find(
                        (o) => Number(o.value) === Number(formData.generate_on_day)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, generate_on_day: opt ? Number(opt.value) : 1 })
                    }
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">
                    Day of month (1-31) fees are generated
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureDueDay">
                  <Form.Label className="fw-semibold">Due Day (Day of Month)</Form.Label>
                  <AppSelect
                    inputId="structureDueDay"
                    name="due_day"
                    options={DAY_OPTIONS}
                    value={
                      DAY_OPTIONS.find((o) => Number(o.value) === Number(formData.due_day)) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, due_day: opt ? Number(opt.value) : 10 })
                    }
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Day of month payment is due</Form.Text>
                </Form.Group>
              </Col>
            </Row>

            <Row className="g-3">
              <Col md={3}>
                <Form.Group controlId="structureGraceDays">
                  <Form.Label className="fw-semibold">Grace Days</Form.Label>
                  <Form.Control
                    type="number"
                    name="grace_period_days"
                    value={formData.grace_period_days}
                    min={0}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) =>
                      setFormData({ ...formData, grace_period_days: e.target.value })
                    }
                  />
                  <Form.Text className="text-muted">
                    Days after due date before late fees
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureLateFee">
                  <Form.Label className="fw-semibold">Late Fee (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    name="late_fee_amount"
                    value={formData.late_fee_amount}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setFormData({ ...formData, late_fee_amount: e.target.value })}
                  />
                  <Form.Text className="text-muted">Penalty applied after grace days</Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structurePartialPay">
                  <Form.Label className="fw-semibold">Allow Partial Payment?</Form.Label>
                  <AppSelect
                    inputId="structurePartialPay"
                    name="allow_partial_payment"
                    options={PARTIAL_PAYMENT_OPTIONS}
                    value={
                      PARTIAL_PAYMENT_OPTIONS.find(
                        (o) => Number(o.value) === Number(formData.allow_partial_payment)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({
                        ...formData,
                        allow_partial_payment: opt ? Number(opt.value) : 1,
                      })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">
                    Whether parents can pay in installments
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureAutoAllocate">
                  <Form.Label className="fw-semibold">Auto-Assign on Publish?</Form.Label>
                  <AppSelect
                    inputId="structureAutoAllocate"
                    name="auto_allocate"
                    options={AUTO_ALLOCATE_OPTIONS}
                    value={
                      AUTO_ALLOCATE_OPTIONS.find(
                        (o) => o.value === (formData.auto_allocate ? '1' : '0')
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, auto_allocate: opt ? opt.value === '1' : true })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Applies when published</Form.Text>
                </Form.Group>
              </Col>
            </Row>
          </Card.Body>
        </Card>

        {/* Card 3: Fee Components & Total Calculation */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <Card.Title as="h5" className="mb-0 text-dark fw-bold">
                <i className="ti ti-list me-2 text-primary"></i>3. Fee Line Items / Components
                Breakdown
              </Card.Title>
              <div className="text-muted small mt-1">
                Configure components that make up this fee structure
              </div>
            </div>
            <Badge
              bg="primary-subtle"
              text="primary"
              className="fs-6 py-2 px-3 border border-primary-subtle fw-bold"
            >
              Total Fee: ₹
              {totalCalculatedFee.toLocaleString('en-IN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </Badge>
          </Card.Header>
          <Card.Body className="p-4">
            <div className="mb-3">
              <Table
                striped
                bordered
                hover
                responsive
                className="align-middle mb-0"
                id="structure_items_table"
              >
                <thead className="table-light">
                  <tr>
                    <th>Select Fee Component</th>
                    <th style={{ width: '240px' }}>Amount (₹)</th>
                    <th style={{ width: '70px' }} className="text-center">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {formData.components.map((comp, idx) => {
                    const selectedFc = feeComponents.find(
                      (fc) => String(fc.id) === String(comp.fee_component_id)
                    );
                    const isSpecial =
                      selectedFc &&
                      (selectedFc.name?.toLowerCase().includes('hostel') ||
                        selectedFc.name?.toLowerCase().includes('transport') ||
                        selectedFc.code?.toLowerCase() === 'hostel' ||
                        selectedFc.code?.toLowerCase() === 'trans');

                    return (
                      <tr key={`form-row-${idx}`}>
                        <td>
                          <AppSelect
                            inputId={`fee-component-select-${idx}`}
                            options={feeComponentOptions}
                            value={
                              feeComponentOptions.find(
                                (o) => String(o.value) === String(comp.fee_component_id)
                              ) || null
                            }
                            onChange={(opt) => handleRowComponentChange(idx, opt ? opt.value : '')}
                            placeholder="-- Select Component --"
                          />
                          {isSpecial && (
                            <div className="text-primary small mt-1">
                              <i className="ti ti-info-circle me-1"></i>
                              {selectedFc.name.toLowerCase().includes('hostel')
                                ? 'Dynamic Hostel Fee: resolved per student room allocation'
                                : 'Dynamic Transport Fee: resolved per student route assignment'}
                            </div>
                          )}
                        </td>
                        <td>
                          {isSpecial ? (
                            <InputGroup>
                              <InputGroup.Text className="bg-light text-muted">₹</InputGroup.Text>
                              <Form.Control
                                type="text"
                                className="bg-light text-muted"
                                value="Dynamic per Student"
                                disabled
                                title="Hostel/Transport rates are dynamic based on assigned room/route"
                              />
                            </InputGroup>
                          ) : (
                            <InputGroup>
                              <InputGroup.Text>₹</InputGroup.Text>
                              <Form.Control
                                type="number"
                                step="0.01"
                                min={0}
                                placeholder="0.00"
                                value={comp.amount}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => handleRowAmountChange(idx, e.target.value)}
                              />
                            </InputGroup>
                          )}
                        </td>
                        <td className="text-center">
                          <Button
                            type="button"
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleRemoveRow(idx)}
                            disabled={formData.components.length <= 1}
                            title="Remove row"
                          >
                            <i className="ti ti-trash"></i>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="table-light border-top">
                  <tr>
                    <th className="text-end fw-bold">Total Fee:</th>
                    <th className="fw-bold text-primary fs-6">
                      ₹
                      {totalCalculatedFee.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </th>
                    <th></th>
                  </tr>
                </tfoot>
              </Table>
            </div>

            <Button type="button" variant="outline-primary" size="sm" onClick={handleAddRow}>
              <i className="ti ti-plus me-1"></i>Add Fee Component
            </Button>
          </Card.Body>
        </Card>

        {/* Card 4: Description / Remarks */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 text-dark fw-bold">
              <i className="ti ti-notes me-2 text-primary"></i>4. Description &amp; Notes
            </Card.Title>
          </Card.Header>
          <Card.Body className="p-4">
            <Form.Control
              as="textarea"
              name="description"
              rows={3}
              placeholder="Add optional notes, instructions or breakdown remarks for this fee structure..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </Card.Body>
        </Card>

        {/* Action Buttons */}
        <Card className="shadow-sm mb-5">
          <Card.Body className="d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
            <Button as={Link} to="/admin/fees/structures" variant="outline-secondary" className="px-4">
              Cancel
            </Button>
            <Stack direction="horizontal" gap={2} className="flex-wrap">
              <Button
                type="button"
                variant="outline-primary"
                className="px-4"
                disabled={saving}
                onClick={(e) => handleSubmit(e, false)}
              >
                {saving ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-1" />
                    Saving...
                  </>
                ) : (
                  <>
                    <i className="ti ti-device-floppy me-1"></i>Save as Draft
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="success"
                className="px-4"
                disabled={saving}
                onClick={(e) => handleSubmit(e, true)}
              >
                {saving ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-1" />
                    Publishing...
                  </>
                ) : (
                  <>
                    <i className="ti ti-check me-1"></i>Publish Fee Structure
                  </>
                )}
              </Button>
            </Stack>
          </Card.Body>
        </Card>
      </Form>
    </div>
  );
};

export default CreateFeeStructure;
