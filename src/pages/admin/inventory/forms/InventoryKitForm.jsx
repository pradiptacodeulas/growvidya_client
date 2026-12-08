import { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import AppSelect from '../../../../components/common/AppSelect';
import {
  fetchInventoryItemsApi,
  fetchInventoryOptionsApi,
  fetchInventoryKitByIdApi,
  createInventoryKitApi,
  updateInventoryKitApi,
} from '../../../../api/adminInventory.api';
import { fetchClassesApi, fetchAcademicYearsApi } from '../../../../api/adminAcademic.api';
import adminFeesApi from '../../../../api/adminFees.api';
import {
  unwrapListResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../../utils/inventoryHelpers';

const MASTER_STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const resolveItemUnitPrice = (item) => {
  if (!item) return '0';
  const selling = Number(item.student_selling_price || 0);
  if (Number.isFinite(selling) && selling > 0) return String(selling);
  const purchase = Number(item.standard_purchase_price || 0);
  if (Number.isFinite(purchase) && purchase > 0) return String(purchase);
  return '0';
};

const createEmptyKitRow = () => ({
  item_id: '',
  _currentItemLabel: '',
  quantity: '1',
  unit_price_allocated: '0',
});

const EMPTY_FORM = {
  bundle_code: '',
  bundle_name: '',
  class_id: '',
  academic_year_id: '',
  applicable_gender_id: '',
  bundle_selling_price: '',
  fee_component_id: '',
  description: '',
  status: 1,
  items: [createEmptyKitRow()],
};

const mapKitToForm = (kit) => {
  if (!kit) return { ...EMPTY_FORM, items: [createEmptyKitRow()] };
  const mappedItems =
    Array.isArray(kit.items) && kit.items.length > 0
      ? kit.items.map((ki) => ({
          item_id: ki.item_id ? String(ki.item_id) : '',
          _currentItemLabel: ki.item_name
            ? `${ki.item_name}${ki.sku_code ? ` (${ki.sku_code})` : ''}`
            : '',
          quantity: ki.quantity !== null && ki.quantity !== undefined ? String(ki.quantity) : '1',
          unit_price_allocated:
            ki.unit_price_allocated !== null && ki.unit_price_allocated !== undefined
              ? String(ki.unit_price_allocated)
              : '0',
        }))
      : [createEmptyKitRow()];

  return {
    bundle_code: kit.bundle_code ?? '',
    bundle_name: kit.bundle_name ?? '',
    class_id: kit.class_id ? String(kit.class_id) : '',
    academic_year_id: kit.academic_year_id ? String(kit.academic_year_id) : '',
    applicable_gender_id: kit.applicable_gender_id ? String(kit.applicable_gender_id) : '',
    bundle_selling_price:
      kit.bundle_selling_price !== null && kit.bundle_selling_price !== undefined
        ? String(kit.bundle_selling_price)
        : '',
    fee_component_id: kit.fee_component_id ? String(kit.fee_component_id) : '',
    description: kit.description ?? '',
    status: Number(kit.status) === 2 ? 2 : 1,
    items: mappedItems,
  };
};

const InventoryKitForm = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const location = useLocation();
  const navigate = useNavigate();

  const stateKit = location.state?.kit || null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [items, setItems] = useState([]);
  const [classes, setClasses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [feeComponents, setFeeComponents] = useState([]);
  const [dbOptions, setDbOptions] = useState({ applicableGenders: [] });

  const [form, setForm] = useState(() =>
    isEdit && stateKit ? mapKitToForm(stateKit) : { ...EMPTY_FORM, items: [createEmptyKitRow()] }
  );

  useEffect(() => {
    let active = true;

    const loadFormData = async () => {
      try {
        setLoading(true);
        setLoadError('');

        const requests = [
          fetchInventoryItemsApi({ status: 1 }).catch(() => ({ data: [] })),
          fetchClassesApi().catch(() => ({ data: [] })),
          fetchAcademicYearsApi().catch(() => ({ data: [] })),
          adminFeesApi.getAllComponents().catch(() => ({ data: [] })),
          fetchInventoryOptionsApi().catch(() => ({ data: null })),
        ];

        if (isEdit) {
          requests.push(fetchInventoryKitByIdApi(id));
        }

        const [itemRes, clsRes, ayRes, feeRes, optRes, kitRes] = await Promise.all(requests);
        if (!active) return;

        setItems(unwrapListResponse(itemRes));

        const classList = Array.isArray(clsRes?.data)
          ? clsRes.data
          : Array.isArray(clsRes?.data?.classes)
          ? clsRes.data.classes
          : Array.isArray(clsRes)
          ? clsRes
          : [];
        setClasses(classList);

        const ayList = Array.isArray(ayRes?.data)
          ? ayRes.data
          : Array.isArray(ayRes?.data?.academicYears)
          ? ayRes.data.academicYears
          : Array.isArray(ayRes)
          ? ayRes
          : [];
        setAcademicYears(ayList);

        const feeCompList = Array.isArray(feeRes?.data?.components)
          ? feeRes.data.components
          : Array.isArray(feeRes?.components)
          ? feeRes.components
          : unwrapListResponse(feeRes);
        setFeeComponents(feeCompList);

        if (optRes?.data) {
          setDbOptions(optRes.data);
        }

        if (isEdit) {
          const fetchedKit = kitRes?.data ?? kitRes;
          if (fetchedKit && (fetchedKit.id || fetchedKit.bundle_code)) {
            setForm(mapKitToForm(fetchedKit));
          } else if (!stateKit) {
            setLoadError('Academic kit bundle not found.');
          }
        }
      } catch (err) {
        if (!active) return;
        const msg = getApiErrorMessage(err, 'Failed to load academic kit bundle.');
        if (isEdit && !stateKit) {
          setLoadError(msg);
        } else {
          toast.error(msg);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadFormData();
    return () => {
      active = false;
    };
  }, [id, isEdit, stateKit]);

  const itemOptions = useMemo(() => {
    const base = items.map((it) => ({
      value: String(it.id),
      label: `${it.item_name} (${it.sku_code})`,
    }));
    if (isEdit) {
      for (const row of form.items) {
        if (row.item_id && !base.some((o) => o.value === String(row.item_id))) {
          base.push({
            value: String(row.item_id),
            label: `${row._currentItemLabel || `Item #${row.item_id}`} (Inactive)`,
            isDisabled: true,
          });
        }
      }
    }
    return base;
  }, [items, isEdit, form.items]);

  const classOptions = useMemo(
    () => classes.map((c) => ({ value: String(c.id), label: `Class ${c.class_name}` })),
    [classes]
  );

  const academicYearOptions = useMemo(
    () => academicYears.map((ay) => ({ value: String(ay.id), label: ay.academic_year })),
    [academicYears]
  );

  const feeComponentOptions = useMemo(
    () => feeComponents.map((fc) => ({ value: String(fc.id), label: fc.name })),
    [feeComponents]
  );

  const genderOptions = useMemo(
    () =>
      (dbOptions.applicableGenders || []).map((opt) => ({
        value: String(opt.id ?? opt.value ?? opt.code),
        label: opt.label ?? opt.gender ?? '',
      })),
    [dbOptions.applicableGenders]
  );

  const allocatedTotal = useMemo(
    () =>
      form.items.reduce((sum, row) => {
        const qty = Math.max(0, Number(row.quantity) || 0);
        const unitPrice = Math.max(0, Number(row.unit_price_allocated) || 0);
        return sum + qty * unitPrice;
      }, 0),
    [form.items]
  );

  const handleRowChange = (idx, patch) => {
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, items: next };
    });
  };

  const handleItemSelect = (idx, opt) => {
    const val = opt ? String(opt.value) : '';
    const selectedItem = val ? items.find((it) => String(it.id) === val) : null;
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = {
        ...next[idx],
        item_id: val,
        unit_price_allocated: selectedItem ? resolveItemUnitPrice(selectedItem) : '0',
      };
      return { ...prev, items: next };
    });
  };

  const handleAddRow = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyKitRow()],
    }));
  };

  const handleRemoveRow = (idx) => {
    setForm((prev) => {
      if (prev.items.length <= 1) return prev;
      return {
        ...prev,
        items: prev.items.filter((_, i) => i !== idx),
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    if (!form.bundle_code.trim()) {
      toast.warning('Please enter a Bundle Code.');
      return;
    }
    if (!form.bundle_name.trim()) {
      toast.warning('Please enter a Bundle Name.');
      return;
    }
    if (form.bundle_selling_price === '' || Number(form.bundle_selling_price) < 0) {
      toast.warning('Please enter a valid Bundle Selling Price.');
      return;
    }

    const cleanItems = form.items
      .filter((i) => Number(i.item_id) > 0 && Number(i.quantity) > 0)
      .map((i) => ({
        item_id: Number(i.item_id),
        quantity: Number(i.quantity),
        unit_price_allocated: Number(i.unit_price_allocated || 0),
      }));

    if (cleanItems.length === 0) {
      toast.warning('Please add at least one valid item to the Academic Kit Bundle.');
      return;
    }

    const payload = {
      bundle_code: form.bundle_code.trim(),
      bundle_name: form.bundle_name.trim(),
      class_id: form.class_id ? Number(form.class_id) : null,
      academic_year_id: form.academic_year_id ? Number(form.academic_year_id) : null,
      applicable_gender_id: form.applicable_gender_id ? Number(form.applicable_gender_id) : null,
      bundle_selling_price: Number(form.bundle_selling_price),
      fee_component_id: form.fee_component_id ? Number(form.fee_component_id) : null,
      description: form.description.trim() || null,
      status: Number(form.status) === 2 ? 2 : 1,
      items: cleanItems,
    };

    try {
      setSaving(true);
      if (isEdit) {
        await updateInventoryKitApi(id, payload);
        toast.success('Academic Kit Bundle updated successfully.');
      } else {
        await createInventoryKitApi(payload);
        toast.success('Academic Kit Bundle created successfully.');
      }
      navigate('/admin/inventory/kits');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save Academic Kit Bundle.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <Stack direction="horizontal" gap={2} className="align-items-center mb-1">
            <h3 className="mb-0 fw-bold">
              {isEdit ? 'Edit Academic Kit Bundle' : 'Create Academic Kit Bundle'}
            </h3>
            {isEdit && (
              <Badge bg="info" text="dark">
                Editing
              </Badge>
            )}
          </Stack>
          <p className="text-muted small mb-0">
            Configure bundled textbooks, notebooks, and uniform sets mapped to classes and fee
            headings
          </p>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => navigate('/admin/inventory/kits')}
          >
            &larr; Back to Academic Kits
          </Button>
        </Col>
      </Row>

      {loadError ? (
        <Alert variant="danger" className="d-flex justify-content-between align-items-center">
          <span>{loadError}</span>
          <Button
            type="button"
            variant="outline-danger"
            onClick={() => navigate('/admin/inventory/kits')}
          >
            Back to Academic Kits
          </Button>
        </Alert>
      ) : loading ? (
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading academic kit form...</div>
          </Card.Body>
        </Card>
      ) : (
        <Card className="shadow-sm">
          <Form onSubmit={handleSubmit}>
            <Card.Body>
              {/* Section 1: Kit Header */}
              <div className="mb-4">
                <h5 className="fw-bold border-bottom pb-2 mb-3">
                  Kit Header
                </h5>
                <Row className="g-3">
                  <Col md={4}>
                    <Form.Group controlId="kitBundleCode">
                      <Form.Label className="fw-semibold">
                        Bundle Code <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        placeholder="e.g. KIT-CLS5-2026"
                        value={form.bundle_code}
                        onChange={(e) => setForm({ ...form, bundle_code: e.target.value })}
                        required
                      />
                    </Form.Group>
                  </Col>
                  <Col md={isEdit ? 5 : 8}>
                    <Form.Group controlId="kitBundleName">
                      <Form.Label className="fw-semibold">
                        Bundle Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        placeholder="e.g. Class 5 Complete Books & Uniform Kit"
                        value={form.bundle_name}
                        onChange={(e) => setForm({ ...form, bundle_name: e.target.value })}
                        required
                      />
                    </Form.Group>
                  </Col>
                  {isEdit && (
                    <Col md={3}>
                      <Form.Group controlId="kitStatus">
                        <Form.Label className="fw-semibold">Status</Form.Label>
                        <AppSelect
                          id="kitStatus"
                          options={MASTER_STATUS_OPTIONS}
                          value={findSelectOption(MASTER_STATUS_OPTIONS, String(form.status))}
                          onChange={(opt) =>
                            setForm({ ...form, status: opt ? Number(opt.value) : 1 })
                          }
                          isSearchable={false}
                          isClearable={false}
                        />
                      </Form.Group>
                    </Col>
                  )}

                  <Col md={4}>
                    <Form.Group controlId="kitClass">
                      <Form.Label className="fw-semibold">Class</Form.Label>
                      <AppSelect
                        id="kitClass"
                        options={classOptions}
                        value={findSelectOption(classOptions, form.class_id)}
                        onChange={(opt) => setForm({ ...form, class_id: opt ? opt.value : '' })}
                        placeholder="All Classes"
                        isClearable
                      />
                    </Form.Group>
                  </Col>
                  <Col md={4}>
                    <Form.Group controlId="kitAcademicYear">
                      <Form.Label className="fw-semibold">Academic Year</Form.Label>
                      <AppSelect
                        id="kitAcademicYear"
                        options={academicYearOptions}
                        value={findSelectOption(academicYearOptions, form.academic_year_id)}
                        onChange={(opt) =>
                          setForm({ ...form, academic_year_id: opt ? opt.value : '' })
                        }
                        placeholder="All Sessions"
                        isClearable
                      />
                    </Form.Group>
                  </Col>
                  <Col md={4}>
                    <Form.Group controlId="kitApplicableGender">
                      <Form.Label className="fw-semibold">Applicable Gender</Form.Label>
                      <AppSelect
                        id="kitApplicableGender"
                        options={genderOptions}
                        value={findSelectOption(genderOptions, form.applicable_gender_id)}
                        onChange={(opt) =>
                          setForm({ ...form, applicable_gender_id: opt ? opt.value : '' })
                        }
                        placeholder="All Genders"
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="kitSellingPrice">
                      <Form.Label className="fw-semibold">
                        Bundle Selling Price (₹) <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={form.bundle_selling_price}
                        onChange={(e) =>
                          setForm({ ...form, bundle_selling_price: e.target.value })
                        }
                        required
                      />
                    </Form.Group>
                  </Col>
                  <Col md={8}>
                    <Form.Group controlId="kitFeeComponent">
                      <Form.Label className="fw-semibold">
                        Linked Fee Component (Optional)
                      </Form.Label>
                      <AppSelect
                        id="kitFeeComponent"
                        options={feeComponentOptions}
                        value={findSelectOption(feeComponentOptions, form.fee_component_id)}
                        onChange={(opt) =>
                          setForm({ ...form, fee_component_id: opt ? opt.value : '' })
                        }
                        placeholder="Default Fee Heading"
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12}>
                    <Form.Group controlId="kitDescription">
                      <Form.Label className="fw-semibold">Description</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={2}
                        placeholder="Optional notes about bundle applicability or inclusions"
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </div>

              {/* Section 2: Kit Composition Table */}
              <div>
                <div className="d-flex flex-wrap justify-content-between align-items-center border-bottom pb-2 mb-3 gap-2">
                  <h5 className="fw-bold mb-0">
                    Kit Composition
                  </h5>
                  <Button
                    type="button"
                    variant="outline-primary"
                    onClick={handleAddRow}
                  >
                    + Add Item
                  </Button>
                </div>

                <Table bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th style={{ width: '48px' }} className="text-center">
                        #
                      </th>
                      <th style={{ minWidth: '280px' }}>
                        Catalog Item <span className="text-danger">*</span>
                      </th>
                      <th style={{ width: '130px' }}>
                        Quantity <span className="text-danger">*</span>
                      </th>
                      <th style={{ width: '190px' }}>Allocated Unit Price (₹)</th>
                      <th style={{ width: '150px' }} className="text-end">
                        Line Total (₹)
                      </th>
                      <th style={{ width: '70px' }} className="text-center">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.items.map((row, idx) => {
                      const lineTotal =
                        Math.max(0, Number(row.quantity) || 0) *
                        Math.max(0, Number(row.unit_price_allocated) || 0);
                      return (
                        <tr key={idx}>
                          <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                          <td>
                            <AppSelect
                              options={itemOptions}
                              value={findSelectOption(itemOptions, row.item_id)}
                              onChange={(opt) => handleItemSelect(idx, opt)}
                              placeholder="Select Catalog Item"
                            />
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="1"
                              step="1"
                              value={row.quantity}
                              onChange={(e) =>
                                handleRowChange(idx, { quantity: e.target.value })
                              }
                              required
                            />
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.unit_price_allocated}
                              onChange={(e) =>
                                handleRowChange(idx, { unit_price_allocated: e.target.value })
                              }
                            />
                          </td>
                          <td className="text-end fw-semibold">
                            ₹
                            {lineTotal.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          </td>
                          <td className="text-center">
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              title="Remove Item"
                              disabled={form.items.length <= 1}
                              onClick={() => handleRemoveRow(idx)}
                            >
                              Remove
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="table-light">
                    <tr>
                      <td colSpan={4} className="text-end fw-bold">
                        Allocated Items Sum
                      </td>
                      <td className="text-end fw-bold text-primary">
                        ₹
                        {allocatedTotal.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </Table>
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => navigate('/admin/inventory/kits')}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving && <Spinner animation="border" size="sm" className="me-2" />}
                {isEdit ? 'Update' : 'Create'}
              </Button>
            </Card.Footer>
          </Form>
        </Card>
      )}
    </div>
  );
};

export default InventoryKitForm;
