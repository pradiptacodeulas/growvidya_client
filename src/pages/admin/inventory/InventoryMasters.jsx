import { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchInventoryCategoriesApi,
  createInventoryCategoryApi,
  updateInventoryCategoryApi,
  deleteInventoryCategoryApi,
  fetchInventoryUnitsApi,
  createInventoryUnitApi,
  updateInventoryUnitApi,
  deleteInventoryUnitApi,
  fetchInventoryStoresApi,
  createInventoryStoreApi,
  updateInventoryStoreApi,
  deleteInventoryStoreApi,
  fetchInventoryItemsApi,
  createInventoryItemApi,
  updateInventoryItemApi,
  deleteInventoryItemApi,
  fetchInventorySuppliersApi,
  createInventorySupplierApi,
  updateInventorySupplierApi,
  deleteInventorySupplierApi,
  fetchInventoryKitsApi,
  createInventoryKitApi,
  updateInventoryKitApi,
  deleteInventoryKitApi,
  fetchInventorySettingsApi,
  updateInventorySettingsApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';
import { fetchClassesApi, fetchAcademicYearsApi } from '../../../api/adminAcademic.api';
import adminFeesApi from '../../../api/adminFees.api';

const findOption = (options, value) =>
  value !== '' && value !== null && value !== undefined
    ? options.find((opt) => String(opt.value) === String(value)) || null
    : null;

const InventoryMasters = ({ defaultTab = 'items' }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const resolveTabFromPath = (pathname) => {
    if (pathname.includes('/suppliers')) return 'suppliers';
    if (pathname.includes('/kits')) return 'kits';
    if (pathname.includes('/settings')) return 'settings';
    return defaultTab || 'items';
  };

  const [activeTab, setActiveTab] = useState(() => resolveTabFromPath(location.pathname));
  const [loading, setLoading] = useState(false);

  // Dynamic DB State (Zero fallback/dummy data)
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [kits, setKits] = useState([]);
  const [settings, setSettings] = useState(null);
  const [classes, setClasses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [feeComponents, setFeeComponents] = useState([]);
  const [dbOptions, setDbOptions] = useState({
    itemTypes: [],
    categoryItemTypes: [],
    storeTypes: [],
    valuationMethods: [],
  });

  // Forms State
  const [itemForm, setItemForm] = useState({
    id: null,
    sku_code: '',
    item_name: '',
    category_id: '',
    base_unit_id: '',
    item_type: 'CONSUMABLE',
    is_serialized: 0,
    is_batch_tracked: 0,
    standard_purchase_price: '',
    student_selling_price: '',
    tax_rate_pct: '',
    fee_component_id: '',
    min_reorder_level: '',
  });

  const [storeForm, setStoreForm] = useState({
    id: null,
    store_code: '',
    store_name: '',
    store_type: 'CENTRAL_WAREHOUSE',
    location_details: '',
    is_default_store: 0,
  });

  const [catForm, setCatForm] = useState({
    id: null,
    category_code: '',
    category_name: '',
    default_item_type: 'CONSUMABLE',
    description: '',
  });

  const [unitForm, setUnitForm] = useState({
    id: null,
    unit_name: '',
    unit_symbol: '',
    allow_decimal: 0,
  });

  const [supplierForm, setSupplierForm] = useState({
    id: null,
    supplier_code: '',
    company_name: '',
    contact_person: '',
    phone: '',
    email: '',
    tax_reg_no: '',
    payment_terms_days: 30,
    billing_address: '',
  });

  const [kitForm, setKitForm] = useState({
    id: null,
    bundle_code: '',
    bundle_name: '',
    class_id: '',
    academic_year_id: '',
    applicable_gender: 'ALL',
    bundle_selling_price: '',
    fee_component_id: '',
    items: [{ item_id: '', quantity: 1, unit_price_allocated: 0 }],
  });

  // Memoized AppSelect Options
  const categoryOptions = useMemo(
    () => categories.map((c) => ({ value: String(c.id), label: c.category_name })),
    [categories]
  );

  const unitOptions = useMemo(
    () => units.map((u) => ({ value: String(u.id), label: `${u.unit_name} (${u.unit_symbol})` })),
    [units]
  );

  const feeComponentOptions = useMemo(
    () => feeComponents.map((fc) => ({ value: String(fc.id), label: fc.name })),
    [feeComponents]
  );

  const classOptions = useMemo(
    () => classes.map((c) => ({ value: String(c.id), label: `Class ${c.class_name}` })),
    [classes]
  );

  const academicYearOptions = useMemo(
    () => academicYears.map((ay) => ({ value: String(ay.id), label: ay.academic_year })),
    [academicYears]
  );

  const itemOptions = useMemo(
    () => items.map((it) => ({ value: String(it.id), label: `${it.item_name} (${it.sku_code})` })),
    [items]
  );

  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname]);

  const loadAllMasters = useCallback(async () => {
    try {
      setLoading(true);
      const [
        catRes,
        unitRes,
        storeRes,
        itemRes,
        supRes,
        kitRes,
        setRes,
        clsRes,
        ayRes,
        feeRes,
        optRes,
      ] = await Promise.all([
        fetchInventoryCategoriesApi().catch(() => ({ data: [] })),
        fetchInventoryUnitsApi().catch(() => ({ data: [] })),
        fetchInventoryStoresApi().catch(() => ({ data: [] })),
        fetchInventoryItemsApi().catch(() => ({ data: [] })),
        fetchInventorySuppliersApi().catch(() => ({ data: [] })),
        fetchInventoryKitsApi().catch(() => ({ data: [] })),
        fetchInventorySettingsApi().catch(() => ({ data: null })),
        fetchClassesApi().catch(() => ({ data: [] })),
        fetchAcademicYearsApi().catch(() => ({ data: [] })),
        adminFeesApi.getAllComponents().catch(() => ({ data: [] })),
        fetchInventoryOptionsApi().catch(() => ({ data: null })),
      ]);

      if (optRes?.data) {
        setDbOptions(optRes.data);
      }

      setCategories(Array.isArray(catRes?.data) ? catRes.data : []);
      setUnits(Array.isArray(unitRes?.data) ? unitRes.data : []);
      setStores(Array.isArray(storeRes?.data) ? storeRes.data : []);
      setItems(Array.isArray(itemRes?.data) ? itemRes.data : []);
      setSuppliers(Array.isArray(supRes?.data) ? supRes.data : []);
      setKits(Array.isArray(kitRes?.data) ? kitRes.data : []);
      if (setRes?.data) setSettings(setRes.data);
      setClasses(Array.isArray(clsRes?.data) ? clsRes.data : Array.isArray(clsRes) ? clsRes : []);
      setAcademicYears(
        Array.isArray(ayRes?.data) ? ayRes.data : Array.isArray(ayRes) ? ayRes : []
      );
      const feeCompList = Array.isArray(feeRes?.data?.components)
        ? feeRes.data.components
        : Array.isArray(feeRes?.components)
        ? feeRes.components
        : Array.isArray(feeRes?.data)
        ? feeRes.data
        : [];
      setFeeComponents(feeCompList);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load inventory master records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllMasters();
    const onBranchChange = () => loadAllMasters();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadAllMasters]);

  // Handlers
  const handleSaveItem = async (e) => {
    e.preventDefault();
    try {
      if (itemForm.id) {
        await updateInventoryItemApi(itemForm.id, itemForm);
        toast.success('Catalog item updated.');
      } else {
        await createInventoryItemApi(itemForm);
        toast.success('Catalog item created.');
      }
      setItemForm({
        id: null,
        sku_code: '',
        item_name: '',
        category_id: '',
        base_unit_id: '',
        item_type: 'CONSUMABLE',
        is_serialized: 0,
        is_batch_tracked: 0,
        standard_purchase_price: '',
        student_selling_price: '',
        tax_rate_pct: '',
        fee_component_id: '',
        min_reorder_level: '',
      });
      loadAllMasters();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save item.');
    }
  };

  const handleSaveStore = async (e) => {
    e.preventDefault();
    try {
      if (storeForm.id) {
        await updateInventoryStoreApi(storeForm.id, storeForm);
        toast.success('Store updated.');
      } else {
        await createInventoryStoreApi(storeForm);
        toast.success('Store created.');
      }
      setStoreForm({
        id: null,
        store_code: '',
        store_name: '',
        store_type: 'CENTRAL_WAREHOUSE',
        location_details: '',
        is_default_store: 0,
      });
      loadAllMasters();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save store.');
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    try {
      if (catForm.id) {
        await updateInventoryCategoryApi(catForm.id, catForm);
        toast.success('Category updated.');
      } else {
        await createInventoryCategoryApi(catForm);
        toast.success('Category created.');
      }
      setCatForm({
        id: null,
        category_code: '',
        category_name: '',
        default_item_type: 'CONSUMABLE',
        description: '',
      });
      loadAllMasters();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save category.');
    }
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    try {
      if (unitForm.id) {
        await updateInventoryUnitApi(unitForm.id, unitForm);
        toast.success('UOM updated.');
      } else {
        await createInventoryUnitApi(unitForm);
        toast.success('UOM created.');
      }
      setUnitForm({ id: null, unit_name: '', unit_symbol: '', allow_decimal: 0 });
      loadAllMasters();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save UOM.');
    }
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    try {
      if (supplierForm.id) {
        await updateInventorySupplierApi(supplierForm.id, supplierForm);
        toast.success('Supplier updated.');
      } else {
        await createInventorySupplierApi(supplierForm);
        toast.success('Supplier created.');
      }
      setSupplierForm({
        id: null,
        supplier_code: '',
        company_name: '',
        contact_person: '',
        phone: '',
        email: '',
        tax_reg_no: '',
        payment_terms_days: 30,
        billing_address: '',
      });
      loadAllMasters();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save supplier.');
    }
  };

  const handleSaveKit = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = kitForm.items.filter((i) => Number(i.item_id) > 0);
      if (cleanItems.length === 0) {
        toast.warning('Please add at least one item to the Academic Kit Bundle.');
        return;
      }
      if (kitForm.id) {
        await updateInventoryKitApi(kitForm.id, { ...kitForm, items: cleanItems });
        toast.success('Academic Kit Bundle updated.');
      } else {
        await createInventoryKitApi({ ...kitForm, items: cleanItems });
        toast.success('Academic Kit Bundle created.');
      }
      setKitForm({
        id: null,
        bundle_code: '',
        bundle_name: '',
        class_id: '',
        academic_year_id: '',
        applicable_gender: 'ALL',
        bundle_selling_price: '',
        fee_component_id: '',
        items: [{ item_id: '', quantity: 1, unit_price_allocated: 0 }],
      });
      loadAllMasters();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save Academic Kit Bundle.');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await updateInventorySettingsApi(settings);
      if (res?.data) setSettings(res.data);
      toast.success('Inventory tenant settings saved.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update settings.');
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Inventory Masters, Kits &amp; Suppliers</h3>
          <p className="text-muted small mb-0">
            Manage catalog SKUs, campus stores, categories, UOMs, suppliers, academic kit bundles
            &amp; rules
          </p>
        </Col>
        <Col xs="auto">
          <Button variant="outline-primary" size="sm" onClick={loadAllMasters} disabled={loading}>
            {loading ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      {/* Navigation Tabs */}
      <Tabs
        id="inventory-masters-tabs"
        activeKey={activeTab}
        onSelect={(key) => key && setActiveTab(key)}
        className="mb-3"
      >
        {/* TAB 1: CATALOG ITEMS */}
        <Tab
          eventKey="items"
          title={
            <>
              <i className="ti ti-box me-1"></i>
              Catalog Items ({items.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    {itemForm.id ? 'Edit Catalog Item' : 'Add Catalog Item'}
                  </Card.Title>
                  {itemForm.id && (
                    <Badge bg="info" text="dark">
                      Editing
                    </Badge>
                  )}
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleSaveItem}>
                    <Form.Group className="mb-2" controlId="itemSkuCode">
                      <Form.Label className="small fw-semibold">
                        SKU Code <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={itemForm.sku_code}
                        onChange={(e) => setItemForm({ ...itemForm, sku_code: e.target.value })}
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="itemName">
                      <Form.Label className="small fw-semibold">
                        Item Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={itemForm.item_name}
                        onChange={(e) => setItemForm({ ...itemForm, item_name: e.target.value })}
                        required
                      />
                    </Form.Group>

                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="itemCategory">
                          <Form.Label className="small fw-semibold">
                            Category <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="itemCategory"
                            size="sm"
                            options={categoryOptions}
                            value={findOption(categoryOptions, itemForm.category_id)}
                            onChange={(opt) =>
                              setItemForm({ ...itemForm, category_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Category"
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="itemBaseUnit">
                          <Form.Label className="small fw-semibold">
                            Base UOM <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="itemBaseUnit"
                            size="sm"
                            options={unitOptions}
                            value={findOption(unitOptions, itemForm.base_unit_id)}
                            onChange={(opt) =>
                              setItemForm({ ...itemForm, base_unit_id: opt ? opt.value : '' })
                            }
                            placeholder="Select UOM"
                            required
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Form.Group className="mb-2" controlId="itemType">
                      <Form.Label className="small fw-semibold">Item Type</Form.Label>
                      <Form.Select
                        size="sm"
                        value={itemForm.item_type}
                        onChange={(e) => setItemForm({ ...itemForm, item_type: e.target.value })}
                      >
                        {(dbOptions.itemTypes || []).map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </Form.Select>
                    </Form.Group>

                    <Row className="g-2 mb-2">
                      <Col xs={4}>
                        <Form.Group controlId="itemPurchasePrice">
                          <Form.Label className="small fw-semibold">Purchase Cost (₹)</Form.Label>
                          <Form.Control
                            type="number"
                            size="sm"
                            step="0.01"
                            value={itemForm.standard_purchase_price}
                            onChange={(e) =>
                              setItemForm({ ...itemForm, standard_purchase_price: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={4}>
                        <Form.Group controlId="itemSellingPrice">
                          <Form.Label className="small fw-semibold">Selling Price (₹)</Form.Label>
                          <Form.Control
                            type="number"
                            size="sm"
                            step="0.01"
                            value={itemForm.student_selling_price}
                            onChange={(e) =>
                              setItemForm({ ...itemForm, student_selling_price: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={4}>
                        <Form.Group controlId="itemReorderLevel">
                          <Form.Label className="small fw-semibold">Reorder Level</Form.Label>
                          <Form.Control
                            type="number"
                            size="sm"
                            step="0.01"
                            value={itemForm.min_reorder_level}
                            onChange={(e) =>
                              setItemForm({ ...itemForm, min_reorder_level: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Form.Group className="mb-2" controlId="itemFeeComponent">
                      <Form.Label className="small fw-semibold">
                        Linked Fee Heading (Optional)
                      </Form.Label>
                      <AppSelect
                        id="itemFeeComponent"
                        size="sm"
                        options={feeComponentOptions}
                        value={findOption(feeComponentOptions, itemForm.fee_component_id)}
                        onChange={(opt) =>
                          setItemForm({ ...itemForm, fee_component_id: opt ? opt.value : '' })
                        }
                        placeholder="None"
                        isClearable
                      />
                    </Form.Group>

                    <Stack direction="horizontal" gap={3} className="mb-3 pt-1 flex-wrap">
                      <Form.Check
                        type="checkbox"
                        id="chkSerialized"
                        checked={Boolean(itemForm.is_serialized)}
                        onChange={(e) =>
                          setItemForm({
                            ...itemForm,
                            is_serialized: e.target.checked ? 1 : 0,
                            is_batch_tracked: e.target.checked ? 0 : itemForm.is_batch_tracked,
                          })
                        }
                        label={<span className="small">Serialized Asset Tags</span>}
                      />
                      <Form.Check
                        type="checkbox"
                        id="chkBatch"
                        checked={Boolean(itemForm.is_batch_tracked)}
                        onChange={(e) =>
                          setItemForm({
                            ...itemForm,
                            is_batch_tracked: e.target.checked ? 1 : 0,
                            is_serialized: e.target.checked ? 0 : itemForm.is_serialized,
                          })
                        }
                        label={<span className="small">Batch / Expiry (FEFO)</span>}
                      />
                    </Stack>

                    <Stack direction="horizontal" gap={2}>
                      <Button type="submit" variant="primary" size="sm" className="flex-fill">
                        {itemForm.id ? 'Update Item' : 'Create Item'}
                      </Button>
                      {itemForm.id && (
                        <Button
                          type="button"
                          variant="outline-secondary"
                          size="sm"
                          onClick={() =>
                            setItemForm({
                              id: null,
                              sku_code: '',
                              item_name: '',
                              category_id: '',
                              base_unit_id: '',
                              item_type: 'CONSUMABLE',
                              is_serialized: 0,
                              is_batch_tracked: 0,
                              standard_purchase_price: '',
                              student_selling_price: '',
                              tax_rate_pct: '',
                              fee_component_id: '',
                              min_reorder_level: '',
                            })
                          }
                        >
                          Cancel
                        </Button>
                      )}
                    </Stack>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Catalog Items
                  </Card.Title>
                  <Button
                    type="button"
                    variant="outline-primary"
                    size="sm"
                    onClick={() => navigate('/admin/inventory/stock')}
                  >
                    Post Opening Stock &rarr;
                  </Button>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>SKU</th>
                        <th>Item Name</th>
                        <th>Category</th>
                        <th>Type / Tracking</th>
                        <th className="text-end">Purchase / Sale (₹)</th>
                        <th className="text-end">On Hand</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-4 text-muted">
                            {loading ? (
                              <>
                                <Spinner animation="border" size="sm" className="me-2" />
                                Loading items...
                              </>
                            ) : (
                              'No catalog items found in database.'
                            )}
                          </td>
                        </tr>
                      ) : (
                        items.map((it) => {
                          const isEditingRow = Number(itemForm.id) === Number(it.id);
                          return (
                            <tr key={it.id} className={isEditingRow ? 'table-primary' : ''}>
                              <td className="fw-semibold text-primary">{it.sku_code}</td>
                              <td className="fw-bold text-dark">{it.item_name}</td>
                              <td>{it.category_name}</td>
                              <td>
                                <Badge bg="light" text="dark" className="border me-1">
                                  {it.item_type}
                                </Badge>
                                {Number(it.is_serialized) === 1 && (
                                  <Badge bg="info" text="dark">
                                    Serialized
                                  </Badge>
                                )}
                                {Number(it.is_batch_tracked) === 1 && (
                                  <Badge bg="warning" text="dark">
                                    Batch
                                  </Badge>
                                )}
                              </td>
                              <td className="text-end">
                                ₹{Number(it.standard_purchase_price || 0).toLocaleString('en-IN')} /
                                ₹{Number(it.student_selling_price || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="text-end fw-bold">
                                {Number(it.total_on_hand || 0)} {it.base_unit_symbol}
                              </td>
                              <td className="text-end">
                                <Stack
                                  direction="horizontal"
                                  gap={1}
                                  className="justify-content-end"
                                >
                                  <Button
                                    type="button"
                                    variant={isEditingRow ? 'primary' : 'outline-secondary'}
                                    size="sm"
                                    title="Edit Item"
                                    onClick={() =>
                                      setItemForm({
                                        id: it.id,
                                        sku_code: it.sku_code,
                                        item_name: it.item_name,
                                        category_id: it.category_id,
                                        base_unit_id: it.base_unit_id,
                                        item_type: it.item_type,
                                        is_serialized: it.is_serialized,
                                        is_batch_tracked: it.is_batch_tracked,
                                        standard_purchase_price: it.standard_purchase_price,
                                        student_selling_price: it.student_selling_price,
                                        tax_rate_pct: it.tax_rate_pct,
                                        fee_component_id: it.fee_component_id || '',
                                        min_reorder_level: it.min_reorder_level,
                                      })
                                    }
                                  >
                                    <i className="ti ti-edit"></i>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    title="Delete Item"
                                    onClick={async () => {
                                      try {
                                        await deleteInventoryItemApi(it.id);
                                        toast.success('Item deleted.');
                                        loadAllMasters();
                                      } catch (err) {
                                        toast.error(
                                          err?.response?.data?.message || 'Delete failed.'
                                        );
                                      }
                                    }}
                                  >
                                    <i className="ti ti-trash"></i>
                                  </Button>
                                </Stack>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 2: CAMPUS STORES */}
        <Tab
          eventKey="stores"
          title={
            <>
              <i className="ti ti-building-warehouse me-1"></i>
              Campus Stores ({stores.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    {storeForm.id ? 'Edit Campus Store' : 'Add Campus Store'}
                  </Card.Title>
                  {storeForm.id && (
                    <Badge bg="info" text="dark">
                      Editing
                    </Badge>
                  )}
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleSaveStore}>
                    <Form.Group className="mb-2" controlId="storeCode">
                      <Form.Label className="small fw-semibold">
                        Store Code <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={storeForm.store_code}
                        onChange={(e) => setStoreForm({ ...storeForm, store_code: e.target.value })}
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="storeName">
                      <Form.Label className="small fw-semibold">
                        Store Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={storeForm.store_name}
                        onChange={(e) => setStoreForm({ ...storeForm, store_name: e.target.value })}
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="storeType">
                      <Form.Label className="small fw-semibold">Store Type</Form.Label>
                      <Form.Select
                        size="sm"
                        value={storeForm.store_type}
                        onChange={(e) => setStoreForm({ ...storeForm, store_type: e.target.value })}
                      >
                        {(dbOptions.storeTypes || []).map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </Form.Select>
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="storeLocation">
                      <Form.Label className="small fw-semibold">Location Details</Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={storeForm.location_details}
                        onChange={(e) =>
                          setStoreForm({ ...storeForm, location_details: e.target.value })
                        }
                      />
                    </Form.Group>

                    <Form.Check
                      type="checkbox"
                      id="chkDefaultStore"
                      className="mb-3"
                      checked={Boolean(storeForm.is_default_store)}
                      onChange={(e) =>
                        setStoreForm({ ...storeForm, is_default_store: e.target.checked ? 1 : 0 })
                      }
                      label={<span className="small">Set as Default Campus Store</span>}
                    />

                    <Stack direction="horizontal" gap={2}>
                      <Button type="submit" variant="primary" size="sm" className="flex-fill">
                        {storeForm.id ? 'Update Store' : 'Create Store'}
                      </Button>
                      {storeForm.id && (
                        <Button
                          type="button"
                          variant="outline-secondary"
                          size="sm"
                          onClick={() =>
                            setStoreForm({
                              id: null,
                              store_code: '',
                              store_name: '',
                              store_type: 'CENTRAL_WAREHOUSE',
                              location_details: '',
                              is_default_store: 0,
                            })
                          }
                        >
                          Cancel
                        </Button>
                      )}
                    </Stack>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Campus Stores &amp; Warehouses
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Code</th>
                        <th>Store Name</th>
                        <th>Type</th>
                        <th>Campus</th>
                        <th className="text-end">Stock Valuation</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stores.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-4 text-muted">
                            No campus stores configured yet.
                          </td>
                        </tr>
                      ) : (
                        stores.map((s) => {
                          const isEditingRow = Number(storeForm.id) === Number(s.id);
                          return (
                            <tr key={s.id} className={isEditingRow ? 'table-primary' : ''}>
                              <td className="fw-semibold">{s.store_code}</td>
                              <td className="fw-bold text-dark">
                                {s.store_name}
                                {Number(s.is_default_store) === 1 && (
                                  <Badge bg="primary" className="ms-2">
                                    Default
                                  </Badge>
                                )}
                              </td>
                              <td>{s.store_type}</td>
                              <td>{s.branch_name || 'Main Campus'}</td>
                              <td className="text-end fw-bold text-success">
                                ₹{Number(s.total_stock_value || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="text-end">
                                <Stack
                                  direction="horizontal"
                                  gap={1}
                                  className="justify-content-end"
                                >
                                  <Button
                                    type="button"
                                    variant={isEditingRow ? 'primary' : 'outline-secondary'}
                                    size="sm"
                                    title="Edit Store"
                                    onClick={() =>
                                      setStoreForm({
                                        id: s.id,
                                        store_code: s.store_code,
                                        store_name: s.store_name,
                                        store_type: s.store_type,
                                        location_details: s.location_details || '',
                                        is_default_store: s.is_default_store,
                                      })
                                    }
                                  >
                                    <i className="ti ti-edit"></i>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    title="Delete Store"
                                    onClick={async () => {
                                      try {
                                        await deleteInventoryStoreApi(s.id);
                                        toast.success('Store deleted.');
                                        loadAllMasters();
                                      } catch (err) {
                                        toast.error(
                                          err?.response?.data?.message || 'Delete failed.'
                                        );
                                      }
                                    }}
                                  >
                                    <i className="ti ti-trash"></i>
                                  </Button>
                                </Stack>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 3: CATEGORIES */}
        <Tab
          eventKey="categories"
          title={
            <>
              <i className="ti ti-category me-1"></i>
              Categories ({categories.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    {catForm.id ? 'Edit Category' : 'Add Category'}
                  </Card.Title>
                  {catForm.id && (
                    <Badge bg="info" text="dark">
                      Editing
                    </Badge>
                  )}
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleSaveCategory}>
                    <Form.Group className="mb-2" controlId="catCode">
                      <Form.Label className="small fw-semibold">
                        Category Code <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={catForm.category_code}
                        onChange={(e) => setCatForm({ ...catForm, category_code: e.target.value })}
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="catName">
                      <Form.Label className="small fw-semibold">
                        Category Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={catForm.category_name}
                        onChange={(e) => setCatForm({ ...catForm, category_name: e.target.value })}
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-3" controlId="catDefaultType">
                      <Form.Label className="small fw-semibold">
                        Default Item Classification
                      </Form.Label>
                      <Form.Select
                        size="sm"
                        value={catForm.default_item_type}
                        onChange={(e) =>
                          setCatForm({ ...catForm, default_item_type: e.target.value })
                        }
                      >
                        {(dbOptions.categoryItemTypes || []).map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </Form.Select>
                    </Form.Group>

                    <Stack direction="horizontal" gap={2}>
                      <Button type="submit" variant="primary" size="sm" className="flex-fill">
                        {catForm.id ? 'Update Category' : 'Create Category'}
                      </Button>
                      {catForm.id && (
                        <Button
                          type="button"
                          variant="outline-secondary"
                          size="sm"
                          onClick={() =>
                            setCatForm({
                              id: null,
                              category_code: '',
                              category_name: '',
                              default_item_type: 'CONSUMABLE',
                              description: '',
                            })
                          }
                        >
                          Cancel
                        </Button>
                      )}
                    </Stack>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Item Categories
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Code</th>
                        <th>Category Name</th>
                        <th>Default Type</th>
                        <th className="text-center">Items</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-4 text-muted">
                            No categories configured yet.
                          </td>
                        </tr>
                      ) : (
                        categories.map((c) => {
                          const isEditingRow = Number(catForm.id) === Number(c.id);
                          return (
                            <tr key={c.id} className={isEditingRow ? 'table-primary' : ''}>
                              <td className="fw-semibold">{c.category_code}</td>
                              <td className="fw-bold">{c.category_name}</td>
                              <td>{c.default_item_type}</td>
                              <td className="text-center">{c.item_count || 0}</td>
                              <td className="text-end">
                                <Stack
                                  direction="horizontal"
                                  gap={1}
                                  className="justify-content-end"
                                >
                                  <Button
                                    type="button"
                                    variant={isEditingRow ? 'primary' : 'outline-secondary'}
                                    size="sm"
                                    title="Edit Category"
                                    onClick={() =>
                                      setCatForm({
                                        id: c.id,
                                        category_code: c.category_code,
                                        category_name: c.category_name,
                                        default_item_type: c.default_item_type,
                                        description: c.description || '',
                                      })
                                    }
                                  >
                                    <i className="ti ti-edit"></i>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    title="Delete Category"
                                    onClick={async () => {
                                      try {
                                        await deleteInventoryCategoryApi(c.id);
                                        toast.success('Category deleted.');
                                        loadAllMasters();
                                      } catch (err) {
                                        toast.error(
                                          err?.response?.data?.message || 'Delete failed.'
                                        );
                                      }
                                    }}
                                  >
                                    <i className="ti ti-trash"></i>
                                  </Button>
                                </Stack>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 4: UNITS OF MEASURE */}
        <Tab
          eventKey="units"
          title={
            <>
              <i className="ti ti-ruler-2 me-1"></i>
              Units / UOM ({units.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    {unitForm.id ? 'Edit UOM' : 'Add UOM'}
                  </Card.Title>
                  {unitForm.id && (
                    <Badge bg="info" text="dark">
                      Editing
                    </Badge>
                  )}
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleSaveUnit}>
                    <Form.Group className="mb-2" controlId="unitName">
                      <Form.Label className="small fw-semibold">
                        Unit Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={unitForm.unit_name}
                        onChange={(e) => setUnitForm({ ...unitForm, unit_name: e.target.value })}
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="unitSymbol">
                      <Form.Label className="small fw-semibold">
                        Unit Symbol <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={unitForm.unit_symbol}
                        onChange={(e) => setUnitForm({ ...unitForm, unit_symbol: e.target.value })}
                        required
                      />
                    </Form.Group>

                    <Form.Check
                      type="checkbox"
                      id="chkDecimal"
                      className="mb-3"
                      checked={Boolean(unitForm.allow_decimal)}
                      onChange={(e) =>
                        setUnitForm({ ...unitForm, allow_decimal: e.target.checked ? 1 : 0 })
                      }
                      label={<span className="small">Allow Fractional / Decimal Quantities</span>}
                    />

                    <Stack direction="horizontal" gap={2}>
                      <Button type="submit" variant="primary" size="sm" className="flex-fill">
                        {unitForm.id ? 'Update Unit' : 'Create Unit'}
                      </Button>
                      {unitForm.id && (
                        <Button
                          type="button"
                          variant="outline-secondary"
                          size="sm"
                          onClick={() =>
                            setUnitForm({ id: null, unit_name: '', unit_symbol: '', allow_decimal: 0 })
                          }
                        >
                          Cancel
                        </Button>
                      )}
                    </Stack>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Units of Measure (UOM)
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Symbol</th>
                        <th>Unit Name</th>
                        <th>Decimal Allowed</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {units.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="text-center py-4 text-muted">
                            No units of measure configured yet.
                          </td>
                        </tr>
                      ) : (
                        units.map((u) => {
                          const isEditingRow = Number(unitForm.id) === Number(u.id);
                          return (
                            <tr key={u.id} className={isEditingRow ? 'table-primary' : ''}>
                              <td className="fw-bold text-primary">{u.unit_symbol}</td>
                              <td>{u.unit_name}</td>
                              <td>{Number(u.allow_decimal) === 1 ? 'Yes' : 'Whole Numbers'}</td>
                              <td className="text-end">
                                <Stack
                                  direction="horizontal"
                                  gap={1}
                                  className="justify-content-end"
                                >
                                  <Button
                                    type="button"
                                    variant={isEditingRow ? 'primary' : 'outline-secondary'}
                                    size="sm"
                                    title="Edit Unit"
                                    onClick={() =>
                                      setUnitForm({
                                        id: u.id,
                                        unit_name: u.unit_name,
                                        unit_symbol: u.unit_symbol,
                                        allow_decimal: u.allow_decimal,
                                      })
                                    }
                                  >
                                    <i className="ti ti-edit"></i>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    title="Delete Unit"
                                    onClick={async () => {
                                      try {
                                        await deleteInventoryUnitApi(u.id);
                                        toast.success('Unit deleted.');
                                        loadAllMasters();
                                      } catch (err) {
                                        toast.error(
                                          err?.response?.data?.message || 'Delete failed.'
                                        );
                                      }
                                    }}
                                  >
                                    <i className="ti ti-trash"></i>
                                  </Button>
                                </Stack>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 5: SUPPLIERS */}
        <Tab
          eventKey="suppliers"
          title={
            <>
              <i className="ti ti-truck me-1"></i>
              Suppliers ({suppliers.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    {supplierForm.id ? 'Edit Supplier' : 'Add Supplier'}
                  </Card.Title>
                  {supplierForm.id && (
                    <Badge bg="info" text="dark">
                      Editing
                    </Badge>
                  )}
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleSaveSupplier}>
                    <Form.Group className="mb-2" controlId="supplierCode">
                      <Form.Label className="small fw-semibold">
                        Supplier Code <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={supplierForm.supplier_code}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, supplier_code: e.target.value })
                        }
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="supplierCompany">
                      <Form.Label className="small fw-semibold">
                        Company Name <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={supplierForm.company_name}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, company_name: e.target.value })
                        }
                        required
                      />
                    </Form.Group>

                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="supplierContact">
                          <Form.Label className="small fw-semibold">Contact Person</Form.Label>
                          <Form.Control
                            type="text"
                            size="sm"
                            value={supplierForm.contact_person}
                            onChange={(e) =>
                              setSupplierForm({ ...supplierForm, contact_person: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="supplierPhone">
                          <Form.Label className="small fw-semibold">Phone</Form.Label>
                          <Form.Control
                            type="text"
                            size="sm"
                            value={supplierForm.phone}
                            onChange={(e) =>
                              setSupplierForm({ ...supplierForm, phone: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Row className="g-2 mb-3">
                      <Col xs={6}>
                        <Form.Group controlId="supplierEmail">
                          <Form.Label className="small fw-semibold">Email</Form.Label>
                          <Form.Control
                            type="email"
                            size="sm"
                            value={supplierForm.email}
                            onChange={(e) =>
                              setSupplierForm({ ...supplierForm, email: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="supplierTaxNo">
                          <Form.Label className="small fw-semibold">GST / Tax Reg No</Form.Label>
                          <Form.Control
                            type="text"
                            size="sm"
                            value={supplierForm.tax_reg_no}
                            onChange={(e) =>
                              setSupplierForm({ ...supplierForm, tax_reg_no: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Stack direction="horizontal" gap={2}>
                      <Button type="submit" variant="primary" size="sm" className="flex-fill">
                        {supplierForm.id ? 'Update Supplier' : 'Register Supplier'}
                      </Button>
                      {supplierForm.id && (
                        <Button
                          type="button"
                          variant="outline-secondary"
                          size="sm"
                          onClick={() =>
                            setSupplierForm({
                              id: null,
                              supplier_code: '',
                              company_name: '',
                              contact_person: '',
                              phone: '',
                              email: '',
                              tax_reg_no: '',
                              payment_terms_days: 30,
                              billing_address: '',
                            })
                          }
                        >
                          Cancel
                        </Button>
                      )}
                    </Stack>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Registered Suppliers &amp; Quality Ratings
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Code</th>
                        <th>Company</th>
                        <th>Contact</th>
                        <th>GST / Tax No</th>
                        <th className="text-center">GRN Rating</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {suppliers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-4 text-muted">
                            No suppliers registered yet.
                          </td>
                        </tr>
                      ) : (
                        suppliers.map((sup) => {
                          const isEditingRow = Number(supplierForm.id) === Number(sup.id);
                          return (
                            <tr key={sup.id} className={isEditingRow ? 'table-primary' : ''}>
                              <td className="fw-semibold">{sup.supplier_code}</td>
                              <td className="fw-bold text-dark">{sup.company_name}</td>
                              <td className="small">
                                {sup.contact_person || '-'}
                                {sup.phone ? ` (${sup.phone})` : ''}
                              </td>
                              <td>{sup.tax_reg_no || '-'}</td>
                              <td className="text-center">
                                <Badge bg="success">★ {Number(sup.rating || 5).toFixed(1)}</Badge>
                              </td>
                              <td className="text-end">
                                <Stack
                                  direction="horizontal"
                                  gap={1}
                                  className="justify-content-end"
                                >
                                  <Button
                                    type="button"
                                    variant={isEditingRow ? 'primary' : 'outline-secondary'}
                                    size="sm"
                                    title="Edit Supplier"
                                    onClick={() =>
                                      setSupplierForm({
                                        id: sup.id,
                                        supplier_code: sup.supplier_code,
                                        company_name: sup.company_name,
                                        contact_person: sup.contact_person || '',
                                        phone: sup.phone || '',
                                        email: sup.email || '',
                                        tax_reg_no: sup.tax_reg_no || '',
                                        payment_terms_days: sup.payment_terms_days || 30,
                                        billing_address: sup.billing_address || '',
                                      })
                                    }
                                  >
                                    <i className="ti ti-edit"></i>
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    title="Delete Supplier"
                                    onClick={async () => {
                                      try {
                                        await deleteInventorySupplierApi(sup.id);
                                        toast.success('Supplier removed.');
                                        loadAllMasters();
                                      } catch (err) {
                                        toast.error(
                                          err?.response?.data?.message || 'Delete failed.'
                                        );
                                      }
                                    }}
                                  >
                                    <i className="ti ti-trash"></i>
                                  </Button>
                                </Stack>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 6: ACADEMIC KIT BUNDLES */}
        <Tab
          eventKey="kits"
          title={
            <>
              <i className="ti ti-package me-1"></i>
              Academic Kits ({kits.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={5}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    {kitForm.id ? 'Edit Academic Kit Bundle' : 'Create Academic Kit Bundle'}
                  </Card.Title>
                  {kitForm.id && (
                    <Badge bg="info" text="dark">
                      Editing
                    </Badge>
                  )}
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleSaveKit}>
                    <Row className="g-2 mb-2">
                      <Col xs={5}>
                        <Form.Group controlId="kitBundleCode">
                          <Form.Label className="small fw-semibold">
                            Bundle Code <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            size="sm"
                            value={kitForm.bundle_code}
                            onChange={(e) =>
                              setKitForm({ ...kitForm, bundle_code: e.target.value })
                            }
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={7}>
                        <Form.Group controlId="kitBundleName">
                          <Form.Label className="small fw-semibold">
                            Bundle Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            size="sm"
                            value={kitForm.bundle_name}
                            onChange={(e) =>
                              setKitForm({ ...kitForm, bundle_name: e.target.value })
                            }
                            required
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="kitClass">
                          <Form.Label className="small fw-semibold">Class</Form.Label>
                          <AppSelect
                            id="kitClass"
                            size="sm"
                            options={classOptions}
                            value={findOption(classOptions, kitForm.class_id)}
                            onChange={(opt) =>
                              setKitForm({ ...kitForm, class_id: opt ? opt.value : '' })
                            }
                            placeholder="All Classes"
                            isClearable
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="kitAcademicYear">
                          <Form.Label className="small fw-semibold">Academic Year</Form.Label>
                          <AppSelect
                            id="kitAcademicYear"
                            size="sm"
                            options={academicYearOptions}
                            value={findOption(academicYearOptions, kitForm.academic_year_id)}
                            onChange={(opt) =>
                              setKitForm({ ...kitForm, academic_year_id: opt ? opt.value : '' })
                            }
                            placeholder="All Sessions"
                            isClearable
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Row className="g-2 mb-3">
                      <Col xs={6}>
                        <Form.Group controlId="kitSellingPrice">
                          <Form.Label className="small fw-semibold">Selling Price (₹)</Form.Label>
                          <Form.Control
                            type="number"
                            size="sm"
                            step="0.01"
                            value={kitForm.bundle_selling_price}
                            onChange={(e) =>
                              setKitForm({ ...kitForm, bundle_selling_price: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="kitFeeHeading">
                          <Form.Label className="small fw-semibold">Fee Heading</Form.Label>
                          <AppSelect
                            id="kitFeeHeading"
                            size="sm"
                            options={feeComponentOptions}
                            value={findOption(feeComponentOptions, kitForm.fee_component_id)}
                            onChange={(opt) =>
                              setKitForm({ ...kitForm, fee_component_id: opt ? opt.value : '' })
                            }
                            placeholder="Default Heading"
                            isClearable
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <div className="border-top pt-2 mb-2">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-bold">Bundle Items Composition</span>
                        <Button
                          type="button"
                          variant="outline-primary"
                          size="sm"
                          onClick={() =>
                            setKitForm({
                              ...kitForm,
                              items: [
                                ...kitForm.items,
                                { item_id: '', quantity: 1, unit_price_allocated: 0 },
                              ],
                            })
                          }
                        >
                          + Add Line
                        </Button>
                      </div>
                      {kitForm.items.map((row, idx) => (
                        <Row className="g-1 mb-2 align-items-center" key={idx}>
                          <Col xs={7}>
                            <AppSelect
                              size="sm"
                              options={itemOptions}
                              value={findOption(itemOptions, row.item_id)}
                              onChange={(opt) => {
                                const next = [...kitForm.items];
                                next[idx] = { ...next[idx], item_id: opt ? opt.value : '' };
                                setKitForm({ ...kitForm, items: next });
                              }}
                              placeholder="Select Item"
                              required
                            />
                          </Col>
                          <Col xs={3}>
                            <Form.Control
                              type="number"
                              size="sm"
                              min="1"
                              step="1"
                              placeholder="Qty"
                              value={row.quantity}
                              onChange={(e) => {
                                const next = [...kitForm.items];
                                next[idx] = { ...next[idx], quantity: e.target.value };
                                setKitForm({ ...kitForm, items: next });
                              }}
                            />
                          </Col>
                          <Col xs={2} className="text-end">
                            {kitForm.items.length > 1 && (
                              <Button
                                type="button"
                                variant="outline-danger"
                                size="sm"
                                title="Remove Line"
                                onClick={() =>
                                  setKitForm({
                                    ...kitForm,
                                    items: kitForm.items.filter((_, i) => i !== idx),
                                  })
                                }
                              >
                                &times;
                              </Button>
                            )}
                          </Col>
                        </Row>
                      ))}
                    </div>

                    <Stack direction="horizontal" gap={2} className="mt-2">
                      <Button type="submit" variant="primary" size="sm" className="flex-fill">
                        {kitForm.id ? 'Update Kit Bundle' : 'Save Kit Bundle'}
                      </Button>
                      {kitForm.id && (
                        <Button
                          type="button"
                          variant="outline-secondary"
                          size="sm"
                          onClick={() =>
                            setKitForm({
                              id: null,
                              bundle_code: '',
                              bundle_name: '',
                              class_id: '',
                              academic_year_id: '',
                              applicable_gender: 'ALL',
                              bundle_selling_price: '',
                              fee_component_id: '',
                              items: [{ item_id: '', quantity: 1, unit_price_allocated: 0 }],
                            })
                          }
                        >
                          Cancel
                        </Button>
                      )}
                    </Stack>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={7}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Configured Academic Kit Bundles
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Code</th>
                        <th>Bundle Name</th>
                        <th>Class / Session</th>
                        <th>Composition</th>
                        <th className="text-end">Price (₹)</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {kits.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-4 text-muted">
                            No academic kit bundles configured yet.
                          </td>
                        </tr>
                      ) : (
                        kits.map((k) => (
                          <tr key={k.id}>
                            <td className="fw-semibold">{k.bundle_code}</td>
                            <td className="fw-bold text-dark">{k.bundle_name}</td>
                            <td>
                              {k.class_name ? `Class ${k.class_name}` : 'All Classes'}
                              {k.academic_year ? ` (${k.academic_year})` : ''}
                            </td>
                            <td className="small">
                              {(k.items || [])
                                .map((ki) => `${ki.item_name} × ${Number(ki.quantity)}`)
                                .join(', ') || '-'}
                            </td>
                            <td className="text-end fw-bold">
                              ₹{Number(k.bundle_selling_price || 0).toLocaleString('en-IN')}
                            </td>
                            <td className="text-end">
                              <Button
                                type="button"
                                variant="outline-danger"
                                size="sm"
                                title="Delete Kit Bundle"
                                onClick={async () => {
                                  try {
                                    await deleteInventoryKitApi(k.id);
                                    toast.success('Kit bundle deleted.');
                                    loadAllMasters();
                                  } catch (err) {
                                    toast.error(err?.response?.data?.message || 'Delete failed.');
                                  }
                                }}
                              >
                                <i className="ti ti-trash"></i>
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 7: TENANT SETTINGS */}
        <Tab
          eventKey="settings"
          title={
            <>
              <i className="ti ti-settings me-1"></i>
              Tenant Rules &amp; Prefixes
            </>
          }
        >
          {settings ? (
            <Card className="shadow-sm" style={{ maxWidth: '720px' }}>
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Tenant Inventory &amp; Asset Governance Settings
                </Card.Title>
              </Card.Header>
              <Card.Body>
                <Form onSubmit={handleSaveSettings}>
                  <Row className="g-3 mb-3">
                    <Col md={6}>
                      <Form.Group controlId="settingsValuationMethod">
                        <Form.Label className="small fw-semibold">
                          Stock Valuation Method
                        </Form.Label>
                        <Form.Select
                          size="sm"
                          value={settings.valuation_method || 'WEIGHTED_AVG'}
                          onChange={(e) =>
                            setSettings({ ...settings, valuation_method: e.target.value })
                          }
                        >
                          {(dbOptions.valuationMethods || []).map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </Form.Select>
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="settingsPoAutoApprove">
                        <Form.Label className="small fw-semibold">
                          PO Auto-Approve Limit (₹)
                        </Form.Label>
                        <Form.Control
                          type="number"
                          size="sm"
                          step="0.01"
                          value={settings.po_auto_approve_limit ?? 0}
                          onChange={(e) =>
                            setSettings({ ...settings, po_auto_approve_limit: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                    <Col md={3}>
                      <Form.Group controlId="settingsPoPrefix">
                        <Form.Label className="small fw-semibold">PO Prefix</Form.Label>
                        <Form.Control
                          type="text"
                          size="sm"
                          value={settings.po_prefix || 'PO'}
                          onChange={(e) => setSettings({ ...settings, po_prefix: e.target.value })}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={3}>
                      <Form.Group controlId="settingsGrnPrefix">
                        <Form.Label className="small fw-semibold">GRN Prefix</Form.Label>
                        <Form.Control
                          type="text"
                          size="sm"
                          value={settings.grn_prefix || 'GRN'}
                          onChange={(e) => setSettings({ ...settings, grn_prefix: e.target.value })}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={3}>
                      <Form.Group controlId="settingsIssuePrefix">
                        <Form.Label className="small fw-semibold">Issue Prefix</Form.Label>
                        <Form.Control
                          type="text"
                          size="sm"
                          value={settings.issue_prefix || 'ISS'}
                          onChange={(e) =>
                            setSettings({ ...settings, issue_prefix: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                    <Col md={3}>
                      <Form.Group controlId="settingsTransferPrefix">
                        <Form.Label className="small fw-semibold">Transfer Prefix</Form.Label>
                        <Form.Control
                          type="text"
                          size="sm"
                          value={settings.transfer_prefix || 'TRF'}
                          onChange={(e) =>
                            setSettings({ ...settings, transfer_prefix: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  <Form.Check
                    type="checkbox"
                    id="chkAutoInv"
                    className="mb-2"
                    checked={Number(settings.auto_create_student_invoice) === 1}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        auto_create_student_invoice: e.target.checked ? 1 : 0,
                      })
                    }
                    label={
                      <span className="small">
                        Automatically generate a 1:1 Fee Invoice when issuing chargeable kits/items
                        to students
                      </span>
                    }
                  />

                  <Form.Check
                    type="checkbox"
                    id="chkBlockTc"
                    className="mb-3"
                    checked={Number(settings.block_tc_on_unreturned_asset) === 1}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        block_tc_on_unreturned_asset: e.target.checked ? 1 : 0,
                      })
                    }
                    label={
                      <span className="small">
                        Block Student Transfer Certificate (TC) generation if unreturned assets or
                        unpaid kit invoices exist
                      </span>
                    }
                  />

                  <Button type="submit" variant="primary" size="sm">
                    Save Inventory Governance Rules
                  </Button>
                </Form>
              </Card.Body>
            </Card>
          ) : (
            <Card className="shadow-sm" style={{ maxWidth: '720px' }}>
              <Card.Body className="text-center py-4 text-muted">
                {loading ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Loading inventory governance settings...
                  </>
                ) : (
                  'Inventory governance settings are unavailable.'
                )}
              </Card.Body>
            </Card>
          )}
        </Tab>
      </Tabs>
    </div>
  );
};

export default InventoryMasters;
