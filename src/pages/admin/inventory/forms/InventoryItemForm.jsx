import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../../utils/toast';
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
  fetchInventoryStoresApi,
  fetchInventoryItemByIdApi,
  createInventoryItemApi,
  updateInventoryItemApi,
} from '../../../../api/adminInventory.api';
import { uploadFileApi } from '../../../../api/upload.api';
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
  min_reorder_level: '',
  store_id: '',
  quantity: '',
  warranty_expiry_date: '',
  manufactured_date: '',
  expiry_date: '',
  is_serialized: 1,
  is_batch_tracked: 0,
  status: 1,
};

const normalizeDateInput = (val) => {
  if (!val) return '';
  const str = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
};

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
    min_reorder_level:
      item.min_reorder_level !== null && item.min_reorder_level !== undefined
        ? String(item.min_reorder_level)
        : '',
    store_id: '',
    quantity: '',
    warranty_expiry_date: normalizeDateInput(item.warranty_expiry_date),
    manufactured_date: '',
    expiry_date: '',
    is_batch_tracked: Number(item.is_batch_tracked) === 1 ? 1 : 0,
    is_serialized: Number(item.is_batch_tracked) === 1 ? 0 : 1,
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
  const [stores, setStores] = useState([]);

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
          fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        ];

        if (isEdit) {
          requests.push(fetchInventoryItemByIdApi(id));
        }

        const [catRes, unitRes, itemTypeRes, storeRes, itemRes] = await Promise.all(requests);
        if (!active) return;

        setCategories(unwrapListResponse(catRes));
        setUnits(unwrapListResponse(unitRes));
        setItemTypes(unwrapListResponse(itemTypeRes));
        setStores(unwrapListResponse(storeRes));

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

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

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

    const isBatchTracked = Boolean(form.is_batch_tracked);
    const isSerialized = !isBatchTracked;
    const hasStore = Boolean(form.store_id);
    const hasQty = String(form.quantity ?? '').trim() !== '';
    const parsedQty = hasQty ? Number(form.quantity) : NaN;

    if (!isEdit) {
      if (!hasStore) {
        toast.warning('Please select a Target Store.');
        return;
      }
      if (!hasQty || !Number.isFinite(parsedQty) || parsedQty < 1) {
        toast.warning('Please enter a valid Quantity (minimum 1).');
        return;
      }
      if (isSerialized && !Number.isInteger(parsedQty)) {
        toast.warning('Quantity must be a whole number for Serialized Fixed Assets.');
        return;
      }
    } else if (hasStore !== hasQty) {
      toast.warning('Please provide both Target Store and Quantity to add stock, or leave both empty.');
      return;
    } else if (hasStore && hasQty) {
      if (!Number.isFinite(parsedQty) || parsedQty < 1) {
        toast.warning('Please enter a valid Quantity (minimum 1).');
        return;
      }
      if (isSerialized && !Number.isInteger(parsedQty)) {
        toast.warning('Quantity must be a whole number for Serialized Fixed Assets.');
        return;
      }
    }

    if (
      isBatchTracked &&
      form.manufactured_date &&
      form.expiry_date &&
      form.expiry_date < form.manufactured_date
    ) {
      toast.warning('Expiry Date cannot be earlier than Manufactured Date.');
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
      min_reorder_level: form.min_reorder_level !== '' ? Number(form.min_reorder_level) : 0,
      warranty_expiry_date: form.warranty_expiry_date || null,
      is_serialized: isSerialized ? 1 : 0,
      is_batch_tracked: isBatchTracked ? 1 : 0,
      status: Number(form.status) === 2 ? 2 : 1,
      ...(hasStore && hasQty
        ? {
            store_id: Number(form.store_id),
            quantity: parsedQty,
          }
        : {}),
      ...(isBatchTracked
        ? {
            manufactured_date: form.manufactured_date || null,
            expiry_date: form.expiry_date || null,
          }
        : {}),
    };

    try {
      setSaving(true);
      if (isEdit) {
        const res = await updateInventoryItemApi(id, payload);
        const batchNo = res?.data?.batch_no;
        toast.success(
          batchNo
            ? `Catalog item updated. Auto-generated Batch: ${batchNo}`
            : 'Catalog item updated successfully.'
        );
      } else {
        const res = await createInventoryItemApi(payload);
        const batchNo = res?.data?.batch_no;
        toast.success(
          batchNo
            ? `Catalog item created with Batch No: ${batchNo}`
            : 'Catalog item created successfully.'
        );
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
          <Stack direction="horizontal" gap={2} className="align-items-center">
            <h3 className="mb-0 fw-bold">
              {isEdit ? 'Edit Catalog Item' : 'Add Catalog Item'}
            </h3>
            {isEdit && (
              <Badge bg="info" text="dark">
                Editing
              </Badge>
            )}
          </Stack>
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
                          <div className="text-muted small">JPG, PNG, WEBP</div>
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
                  <Col md={4}>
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
                  <Col md={4}>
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
                  <Col md={4}>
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

                  <Col md={4}>
                    <Form.Group controlId="itemTargetStore">
                      <Form.Label className="fw-semibold">
                        Target Store {!isEdit && <span className="text-danger">*</span>}
                      </Form.Label>
                      <AppSelect
                        id="itemTargetStore"
                        options={storeOptions}
                        value={findSelectOption(storeOptions, form.store_id)}
                        onChange={(opt) =>
                          setForm({ ...form, store_id: opt ? opt.value : '' })
                        }
                        placeholder={isEdit ? 'Optional — Add Stock to Store' : 'Select Target Store'}
                        isClearable={isEdit}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="itemQuantity">
                      <Form.Label className="fw-semibold">
                        Quantity {!isEdit && <span className="text-danger">*</span>}
                      </Form.Label>
                      <Form.Control
                        type="number"
                        min="1"
                        step={form.is_batch_tracked ? 'any' : '1'}
                        placeholder={isEdit ? 'Optional — Qty to add' : 'Enter quantity'}
                        value={form.quantity}
                        onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                        required={!isEdit}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="itemWarrantyExpiry">
                      <Form.Label className="fw-semibold">Warranty Expiry Date</Form.Label>
                      <Form.Control
                        type="date"
                        value={form.warranty_expiry_date}
                        onChange={(e) =>
                          setForm({ ...form, warranty_expiry_date: e.target.value })
                        }
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12}>
                    <Row className="g-3 w-100 pb-1">
                      <Col sm={6}>
                        <Form.Check
                          type="switch"
                          id="chkSerialized"
                          checked={Boolean(form.is_serialized)}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setForm({
                              ...form,
                              is_serialized: checked ? 1 : 0,
                              is_batch_tracked: checked ? 0 : 1,
                              ...(checked
                                ? { manufactured_date: '', expiry_date: '' }
                                : {}),
                            });
                          }}
                          label="Serialized Fixed Asset (Default)"
                        />
                        <Form.Text className="text-muted d-block">
                          Track each unit by unique asset tag / serial no. Selected automatically unless Batch / Expiry Tracked is enabled.
                        </Form.Text>
                      </Col>
                      <Col sm={6}>
                        <Form.Check
                          type="switch"
                          id="chkBatch"
                          checked={Boolean(form.is_batch_tracked)}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setForm({
                              ...form,
                              is_batch_tracked: checked ? 1 : 0,
                              is_serialized: checked ? 0 : 1,
                              ...(!checked
                                ? { manufactured_date: '', expiry_date: '' }
                                : {}),
                            });
                          }}
                          label="Batch / Expiry Tracked"
                        />
                        <Form.Text className="text-muted d-block">
                          Track stock by batch lot &amp; expiry date (FEFO). A unique Batch Number is automatically generated on save.
                        </Form.Text>
                      </Col>
                    </Row>
                  </Col>

                  {Boolean(form.is_batch_tracked) && (
                    <>
                      <Col md={4}>
                        <Form.Group controlId="itemManufacturedDate">
                          <Form.Label className="fw-semibold">Manufactured Date</Form.Label>
                          <Form.Control
                            type="date"
                            value={form.manufactured_date}
                            onChange={(e) =>
                              setForm({ ...form, manufactured_date: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col md={4}>
                        <Form.Group controlId="itemExpiryDate">
                          <Form.Label className="fw-semibold">Expiry Date</Form.Label>
                          <Form.Control
                            type="date"
                            min={form.manufactured_date || undefined}
                            value={form.expiry_date}
                            onChange={(e) =>
                              setForm({ ...form, expiry_date: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col md={4} className="d-flex align-items-end">
                        <div className="w-100 p-2 px-3 rounded border bg-light text-muted small">
                          <i className="ti ti-barcode me-1 text-primary"></i>
                          A unique <strong>Batch Number</strong> will be automatically generated and saved.
                        </div>
                      </Col>
                    </>
                  )}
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
