import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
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
} from 'react-bootstrap';
import AppSelect from '../../../../components/common/AppSelect';
import {
  fetchInventoryCategoriesApi,
  fetchInventoryUnitsApi,
  fetchInventoryItemTypesApi,
  fetchInventoryItemByIdApi,
  createInventoryItemApi,
  updateInventoryItemApi,
} from '../../../../api/adminInventory.api';
import { uploadFileApi } from '../../../../api/upload.api';
import adminFeesApi from '../../../../api/adminFees.api';
import { resolveImageUrl } from '../../../../utils/url.util';
import {
  unwrapListResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../../utils/inventoryHelpers';

const MASTER_STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EMPTY_FORM = {
  sku_code: '',
  item_name: '',
  category_id: '',
  _currentCategoryLabel: '',
  base_unit_id: '',
  _currentUnitLabel: '',
  item_type_id: '',
  _currentItemTypeLabel: '',
  description: '',
  image_path: '',
  standard_purchase_price: '',
  student_selling_price: '',
  tax_rate_pct: '',
  min_reorder_level: '',
  fee_component_id: '',
  is_serialized: 0,
  is_batch_tracked: 0,
  status: 1,
};

const MAX_ITEM_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

const mapItemToForm = (item) => {
  if (!item) return { ...EMPTY_FORM };
  return {
    sku_code: item.sku_code ?? '',
    item_name: item.item_name ?? '',
    category_id: item.category_id ? String(item.category_id) : '',
    _currentCategoryLabel: item.category_name || '',
    base_unit_id: item.base_unit_id ? String(item.base_unit_id) : '',
    _currentUnitLabel: item.base_unit_name
      ? `${item.base_unit_name}${item.base_unit_symbol ? ` (${item.base_unit_symbol})` : ''}`
      : item.base_unit_symbol || '',
    item_type_id: item.item_type_id ? String(item.item_type_id) : '',
    _currentItemTypeLabel: item.item_type_name
      ? `${item.item_type_name}${item.item_type_code ? ` (${item.item_type_code})` : ''}`
      : item.item_type || '',
    description: item.description ?? '',
    image_path: item.image_path ?? '',
    standard_purchase_price:
      item.standard_purchase_price !== null && item.standard_purchase_price !== undefined
        ? String(item.standard_purchase_price)
        : '',
    student_selling_price:
      item.student_selling_price !== null && item.student_selling_price !== undefined
        ? String(item.student_selling_price)
        : '',
    tax_rate_pct:
      item.tax_rate_pct !== null && item.tax_rate_pct !== undefined
        ? String(item.tax_rate_pct)
        : '',
    min_reorder_level:
      item.min_reorder_level !== null && item.min_reorder_level !== undefined
        ? String(item.min_reorder_level)
        : '',
    fee_component_id: item.fee_component_id ? String(item.fee_component_id) : '',
    is_serialized: Number(item.is_serialized) === 1 ? 1 : 0,
    is_batch_tracked: Number(item.is_batch_tracked) === 1 ? 1 : 0,
    status: Number(item.status) === 2 ? 2 : 1,
  };
};

const InventoryItemForm = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const location = useLocation();
  const navigate = useNavigate();

  const stateItem = location.state?.item || null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [loadError, setLoadError] = useState('');
  const imageInputRef = useRef(null);

  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [itemTypes, setItemTypes] = useState([]);
  const [feeComponents, setFeeComponents] = useState([]);

  const [form, setForm] = useState(() =>
    isEdit && stateItem ? mapItemToForm(stateItem) : { ...EMPTY_FORM }
  );

  useEffect(() => {
    let active = true;

    const loadFormData = async () => {
      try {
        setLoading(true);
        setLoadError('');

        const requests = [
          fetchInventoryCategoriesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryUnitsApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryItemTypesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          adminFeesApi.getAllComponents().catch(() => ({ data: [] })),
        ];

        if (isEdit) {
          requests.push(fetchInventoryItemByIdApi(id));
        }

        const [catRes, unitRes, itemTypeRes, feeRes, itemRes] = await Promise.all(requests);
        if (!active) return;

        setCategories(unwrapListResponse(catRes));
        setUnits(unwrapListResponse(unitRes));
        setItemTypes(unwrapListResponse(itemTypeRes));

        const feeCompList = Array.isArray(feeRes?.data?.components)
          ? feeRes.data.components
          : Array.isArray(feeRes?.components)
          ? feeRes.components
          : unwrapListResponse(feeRes);
        setFeeComponents(feeCompList);

        if (isEdit) {
          const fetchedItem = itemRes?.data ?? itemRes;
          if (fetchedItem && (fetchedItem.id || fetchedItem.sku_code)) {
            setForm(mapItemToForm(fetchedItem));
          } else if (!stateItem) {
            setLoadError('Catalog item not found.');
          }
        }
      } catch (err) {
        if (!active) return;
        const msg = getApiErrorMessage(err, 'Failed to load catalog item details.');
        if (isEdit && !stateItem) {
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
  }, [id, isEdit, stateItem]);

  const categoryOptions = useMemo(() => {
    const base = categories.map((c) => ({ value: String(c.id), label: c.category_name }));
    if (isEdit && form.category_id && !base.some((o) => o.value === String(form.category_id))) {
      base.push({
        value: String(form.category_id),
        label: `${form._currentCategoryLabel || `Category #${form.category_id}`} (Inactive)`,
        isDisabled: true,
      });
    }
    return base;
  }, [categories, isEdit, form.category_id, form._currentCategoryLabel]);

  const unitOptions = useMemo(() => {
    const base = units.map((u) => ({
      value: String(u.id),
      label: `${u.unit_name} (${u.unit_symbol})`,
    }));
    if (isEdit && form.base_unit_id && !base.some((o) => o.value === String(form.base_unit_id))) {
      base.push({
        value: String(form.base_unit_id),
        label: `${form._currentUnitLabel || `Unit #${form.base_unit_id}`} (Inactive)`,
        isDisabled: true,
      });
    }
    return base;
  }, [units, isEdit, form.base_unit_id, form._currentUnitLabel]);

  const feeComponentOptions = useMemo(
    () => feeComponents.map((fc) => ({ value: String(fc.id), label: fc.name })),
    [feeComponents]
  );

  const itemTypeOptions = useMemo(() => {
    const base = itemTypes.map((opt) => ({
      value: String(opt.id),
      label: opt.type_code ? `${opt.type_name} (${opt.type_code})` : opt.type_name,
    }));
    if (isEdit && form.item_type_id && !base.some((o) => o.value === String(form.item_type_id))) {
      base.push({
        value: String(form.item_type_id),
        label: `${form._currentItemTypeLabel || `Type #${form.item_type_id}`} (Inactive)`,
        isDisabled: true,
      });
    }
    return base;
  }, [itemTypes, isEdit, form.item_type_id, form._currentItemTypeLabel]);

  const resolvedItemImageUrl = useMemo(
    () => (form.image_path ? resolveImageUrl(form.image_path) : null),
    [form.image_path]
  );

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type)) {
      toast.warning('Please upload a JPG, PNG, or WEBP image.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_ITEM_IMAGE_BYTES) {
      toast.warning('Item image must be under 5 MB.');
      e.target.value = '';
      return;
    }

    try {
      setUploadingImage(true);
      const res = await uploadFileApi(file, 'inventory/items');
      const uploadedPath = res?.data?.file_path || res?.file_path || '';
      if (!uploadedPath) {
        throw new Error('Server did not return an uploaded image path.');
      }
      setForm((prev) => ({ ...prev, image_path: uploadedPath }));
      toast.success('Item image uploaded.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to upload item image.'));
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = () => {
    setForm((prev) => ({ ...prev, image_path: '' }));
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving || uploadingImage) return;

    if (!form.sku_code.trim()) {
      toast.warning('Please enter a SKU Code.');
      return;
    }
    if (!form.item_name.trim()) {
      toast.warning('Please enter an Item Name.');
      return;
    }
    if (!form.category_id) {
      toast.warning('Please select a Category.');
      return;
    }
    if (!form.base_unit_id) {
      toast.warning('Please select a Base UOM.');
      return;
    }
    if (!form.item_type_id) {
      toast.warning('Please select an Item Type.');
      return;
    }

    const payload = {
      sku_code: form.sku_code.trim(),
      item_name: form.item_name.trim(),
      category_id: Number(form.category_id),
      base_unit_id: Number(form.base_unit_id),
      item_type_id: Number(form.item_type_id),
      description: form.description.trim() || null,
      image_path: form.image_path ? form.image_path.trim() : null,
      standard_purchase_price:
        form.standard_purchase_price !== '' ? Number(form.standard_purchase_price) : 0,
      student_selling_price:
        form.student_selling_price !== '' ? Number(form.student_selling_price) : 0,
      tax_rate_pct: form.tax_rate_pct !== '' ? Number(form.tax_rate_pct) : 0,
      min_reorder_level: form.min_reorder_level !== '' ? Number(form.min_reorder_level) : 0,
      fee_component_id: form.fee_component_id ? Number(form.fee_component_id) : null,
      is_serialized: form.is_serialized ? 1 : 0,
      is_batch_tracked: form.is_batch_tracked ? 1 : 0,
      status: Number(form.status) === 2 ? 2 : 1,
    };

    try {
      setSaving(true);
      if (isEdit) {
        await updateInventoryItemApi(id, payload);
        toast.success('Catalog item updated successfully.');
      } else {
        await createInventoryItemApi(payload);
        toast.success('Catalog item created successfully.');
      }
      navigate('/admin/inventory/masters');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save catalog item.'));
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
              {isEdit ? 'Edit Catalog Item' : 'Add Catalog Item'}
            </h3>
            {isEdit && (
              <Badge bg="info" text="dark">
                Editing
              </Badge>
            )}
          </Stack>
          <p className="text-muted small mb-0">
            {isEdit
              ? 'Update SKU details, pricing, tax rate, and stock tracking configuration'
              : 'Register a new inventory SKU with category, UOM, pricing, and tracking rules'}
          </p>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => navigate('/admin/inventory/masters')}
          >
            &larr; Back to Catalog Items
          </Button>
        </Col>
      </Row>

      {loadError ? (
        <Alert variant="danger" className="d-flex justify-content-between align-items-center">
          <span>{loadError}</span>
          <Button
            type="button"
            variant="outline-danger"
            onClick={() => navigate('/admin/inventory/masters')}
          >
            Back to Catalog
          </Button>
        </Alert>
      ) : loading ? (
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading catalog item form...</div>
          </Card.Body>
        </Card>
      ) : (
        <Card className="shadow-sm">
          <Form onSubmit={handleSubmit}>
            <Card.Body>
              {/* Section 1: Basic Details */}
              <div className="mb-4">
                <h5 className="fw-bold border-bottom pb-2 mb-3">
                  Basic Details
                </h5>
                <Row className="g-3">
                  <Col md={4}>
                    <Form.Group controlId="itemSkuCode">
                      <Form.Label className="fw-semibold">
                        SKU Code <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        placeholder="e.g. UNI-SHIRT-M"
                        value={form.sku_code}
                        onChange={(e) => setForm({ ...form, sku_code: e.target.value })}
                        required
                      />
                    </Form.Group>
                  </Col>
                  <Col md={isEdit ? 5 : 8}>
                    <Form.Group controlId="itemName">
                      <Form.Label className="fw-semibold">
                        Item Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        placeholder="Enter full item name"
                        value={form.item_name}
                        onChange={(e) => setForm({ ...form, item_name: e.target.value })}
                        required
                      />
                    </Form.Group>
                  </Col>
                  {isEdit && (
                    <Col md={3}>
                      <Form.Group controlId="itemStatus">
                        <Form.Label className="fw-semibold">Status</Form.Label>
                        <AppSelect
                          id="itemStatus"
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
                    <Form.Group controlId="itemCategory">
                      <Form.Label className="fw-semibold">
                        Category <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="itemCategory"
                        options={categoryOptions}
                        value={findSelectOption(categoryOptions, form.category_id)}
                        onChange={(opt) => {
                          const nextCatId = opt ? opt.value : '';
                          const matchedCat = categories.find(
                            (c) => String(c.id) === String(nextCatId)
                          );
                          setForm((prev) => ({
                            ...prev,
                            category_id: nextCatId,
                            item_type_id:
                              !prev.item_type_id && matchedCat?.default_item_type_id
                                ? String(matchedCat.default_item_type_id)
                                : prev.item_type_id,
                          }));
                        }}
                        placeholder="Select Category"
                      />
                    </Form.Group>
                  </Col>
                  <Col md={4}>
                    <Form.Group controlId="itemBaseUnit">
                      <Form.Label className="fw-semibold">
                        Base UOM <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="itemBaseUnit"
                        options={unitOptions}
                        value={findSelectOption(unitOptions, form.base_unit_id)}
                        onChange={(opt) =>
                          setForm({ ...form, base_unit_id: opt ? opt.value : '' })
                        }
                        placeholder="Select UOM"
                      />
                    </Form.Group>
                  </Col>
                  <Col md={4}>
                    <Form.Group controlId="itemType">
                      <Form.Label className="fw-semibold">
                        Item Type <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="itemType"
                        options={itemTypeOptions}
                        value={findSelectOption(itemTypeOptions, form.item_type_id)}
                        onChange={(opt) =>
                          setForm({ ...form, item_type_id: opt ? opt.value : '' })
                        }
                        placeholder="Select Item Type"
                        isClearable={false}
                      />
                      {itemTypeOptions.length === 0 && (
                        <Form.Text className="text-muted">
                          No item types found.{' '}
                          <Link to="/admin/inventory/item-types">Add Item Types</Link> first.
                        </Form.Text>
                      )}
                    </Form.Group>
                  </Col>

                  <Col md={8}>
                    <Form.Group controlId="itemDescription">
                      <Form.Label className="fw-semibold">Description</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={3}
                        placeholder="Optional item specifications, size chart notes, or publisher details"
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="itemImageUpload">
                      <Form.Label className="fw-semibold">Item Image (Optional)</Form.Label>
                      <div className="d-flex align-items-center gap-3 p-2 border rounded bg-light">
                        <div
                          className="d-flex align-items-center justify-content-center border rounded bg-white overflow-hidden flex-shrink-0"
                          style={{ width: '76px', height: '76px' }}
                        >
                          {uploadingImage ? (
                            <Spinner animation="border" size="sm" variant="primary" />
                          ) : resolvedItemImageUrl ? (
                            <img
                              src={resolvedItemImageUrl}
                              alt={form.item_name || 'Item preview'}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            <span className="text-muted small text-center px-1">No Image</span>
                          )}
                        </div>
                        <div className="flex-grow-1 min-w-0">
                          <input
                            ref={imageInputRef}
                            id="itemImageUpload"
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            className="d-none"
                            onChange={handleImageFileChange}
                            disabled={uploadingImage || saving}
                          />
                          <Stack direction="horizontal" gap={2} className="flex-wrap mb-1">
                            <Button
                              type="button"
                              variant="outline-primary"
                              onClick={() => imageInputRef.current?.click()}
                              disabled={uploadingImage || saving}
                            >
                              {uploadingImage
                                ? 'Uploading...'
                                : resolvedItemImageUrl
                                ? 'Change Image'
                                : 'Upload Image'}
                            </Button>
                            {resolvedItemImageUrl && (
                              <Button
                                type="button"
                                variant="outline-danger"
                                onClick={handleRemoveImage}
                                disabled={uploadingImage || saving}
                              >
                                Remove
                              </Button>
                            )}
                          </Stack>
                          <div className="text-muted small">JPG, PNG, WEBP up to 5 MB</div>
                        </div>
                      </div>
                    </Form.Group>
                  </Col>
                </Row>
              </div>

              {/* Section 2: Tracking & Pricing */}
              <div>
                <h5 className="fw-bold border-bottom pb-2 mb-3">
                  Tracking &amp; Pricing
                </h5>
                <Row className="g-3">
                  <Col md={3}>
                    <Form.Group controlId="itemPurchasePrice">
                      <Form.Label className="fw-semibold">
                        Standard Purchase Price (₹)
                      </Form.Label>
                      <Form.Control
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={form.standard_purchase_price}
                        onChange={(e) =>
                          setForm({ ...form, standard_purchase_price: e.target.value })
                        }
                      />
                    </Form.Group>
                  </Col>
                  <Col md={3}>
                    <Form.Group controlId="itemSellingPrice">
                      <Form.Label className="fw-semibold">
                        Student Selling Price (₹)
                      </Form.Label>
                      <Form.Control
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={form.student_selling_price}
                        onChange={(e) =>
                          setForm({ ...form, student_selling_price: e.target.value })
                        }
                      />
                    </Form.Group>
                  </Col>
                  <Col md={3}>
                    <Form.Group controlId="itemTaxRate">
                      <Form.Label className="fw-semibold">Tax Rate (%)</Form.Label>
                      <Form.Control
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        placeholder="0"
                        value={form.tax_rate_pct}
                        onChange={(e) => setForm({ ...form, tax_rate_pct: e.target.value })}
                      />
                    </Form.Group>
                  </Col>
                  <Col md={3}>
                    <Form.Group controlId="itemReorderLevel">
                      <Form.Label className="fw-semibold">Min Reorder Level</Form.Label>
                      <Form.Control
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0"
                        value={form.min_reorder_level}
                        onChange={(e) =>
                          setForm({ ...form, min_reorder_level: e.target.value })
                        }
                      />
                    </Form.Group>
                  </Col>

                  <Col md={6}>
                    <Form.Group controlId="itemFeeComponent">
                      <Form.Label className="fw-semibold">
                        Linked Fee Component (Optional)
                      </Form.Label>
                      <AppSelect
                        id="itemFeeComponent"
                        options={feeComponentOptions}
                        value={findSelectOption(feeComponentOptions, form.fee_component_id)}
                        onChange={(opt) =>
                          setForm({ ...form, fee_component_id: opt ? opt.value : '' })
                        }
                        placeholder="None"
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={6} className="d-flex align-items-end">
                    <Row className="g-3 w-100 pb-1">
                      <Col sm={6}>
                        <Form.Check
                          type="switch"
                          id="chkSerialized"
                          checked={Boolean(form.is_serialized)}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              is_serialized: e.target.checked ? 1 : 0,
                              is_batch_tracked: e.target.checked ? 0 : form.is_batch_tracked,
                            })
                          }
                          label="Serialized Fixed Asset"
                        />
                        <Form.Text className="text-muted d-block">
                          Track each unit by unique asset tag / serial no.
                        </Form.Text>
                      </Col>
                      <Col sm={6}>
                        <Form.Check
                          type="switch"
                          id="chkBatch"
                          checked={Boolean(form.is_batch_tracked)}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              is_batch_tracked: e.target.checked ? 1 : 0,
                              is_serialized: e.target.checked ? 0 : form.is_serialized,
                            })
                          }
                          label="Batch / Expiry Tracked"
                        />
                        <Form.Text className="text-muted d-block">
                          Track stock by batch lot &amp; expiry date (FEFO).
                        </Form.Text>
                      </Col>
                    </Row>
                  </Col>
                </Row>
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => navigate('/admin/inventory/masters')}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving || uploadingImage}>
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

export default InventoryItemForm;
