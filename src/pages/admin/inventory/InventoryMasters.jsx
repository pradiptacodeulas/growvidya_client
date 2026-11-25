import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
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

  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname]);

  const loadAllMasters = useCallback(async () => {
    try {
      setLoading(true);
      const [catRes, unitRes, storeRes, itemRes, supRes, kitRes, setRes, clsRes, ayRes, feeRes, optRes] =
        await Promise.all([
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
      setAcademicYears(Array.isArray(ayRes?.data) ? ayRes.data : Array.isArray(ayRes) ? ayRes : []);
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
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="page-title mb-1 fw-bold">Inventory Masters, Kits &amp; Suppliers</h3>
          <p className="text-muted small mb-0">
            Manage catalog SKUs, campus stores, categories, UOMs, suppliers, academic kit bundles &amp; rules
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <ul className="nav nav-tabs nav-tabs-solid mb-4">
        {[
          { key: 'items', label: `Catalog Items (${items.length})`, icon: 'ti ti-box' },
          { key: 'stores', label: `Campus Stores (${stores.length})`, icon: 'ti ti-building-warehouse' },
          { key: 'categories', label: `Categories (${categories.length})`, icon: 'ti ti-category' },
          { key: 'units', label: `Units / UOM (${units.length})`, icon: 'ti ti-ruler-2' },
          { key: 'suppliers', label: `Suppliers (${suppliers.length})`, icon: 'ti ti-truck' },
          { key: 'kits', label: `Academic Kits (${kits.length})`, icon: 'ti ti-package' },
          { key: 'settings', label: 'Tenant Rules & Prefixes', icon: 'ti ti-settings' },
        ].map((t) => (
          <li className="nav-item" key={t.key}>
            <button
              type="button"
              className={`nav-link ${activeTab === t.key ? 'active' : ''}`}
              onClick={() => setActiveTab(t.key)}
            >
              <i className={`${t.icon} me-1`}></i>
              {t.label}
            </button>
          </li>
        ))}
      </ul>

      {/* TAB 1: CATALOG ITEMS */}
      {activeTab === 'items' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">
                  {itemForm.id ? 'Edit Catalog Item' : 'Add Catalog Item'}
                </h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleSaveItem}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">SKU Code *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={itemForm.sku_code}
                      onChange={(e) => setItemForm({ ...itemForm, sku_code: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Item Name *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={itemForm.item_name}
                      onChange={(e) => setItemForm({ ...itemForm, item_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Category *</label>
                      <select
                        className="form-select form-select-sm"
                        value={itemForm.category_id}
                        onChange={(e) => setItemForm({ ...itemForm, category_id: e.target.value })}
                        required
                      >
                        <option value="">Select Category</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.category_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Base UOM *</label>
                      <select
                        className="form-select form-select-sm"
                        value={itemForm.base_unit_id}
                        onChange={(e) => setItemForm({ ...itemForm, base_unit_id: e.target.value })}
                        required
                      >
                        <option value="">Select UOM</option>
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.unit_name} ({u.unit_symbol})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Item Type</label>
                    <select
                      className="form-select form-select-sm"
                      value={itemForm.item_type}
                      onChange={(e) => setItemForm({ ...itemForm, item_type: e.target.value })}
                    >
                      {(dbOptions.itemTypes || []).map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Purchase Cost (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={itemForm.standard_purchase_price}
                        onChange={(e) =>
                          setItemForm({ ...itemForm, standard_purchase_price: e.target.value })
                        }
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Selling Price (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={itemForm.student_selling_price}
                        onChange={(e) =>
                          setItemForm({ ...itemForm, student_selling_price: e.target.value })
                        }
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Reorder Level</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={itemForm.min_reorder_level}
                        onChange={(e) =>
                          setItemForm({ ...itemForm, min_reorder_level: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Linked Fee Heading (Optional)</label>
                    <select
                      className="form-select form-select-sm"
                      value={itemForm.fee_component_id || ''}
                      onChange={(e) => setItemForm({ ...itemForm, fee_component_id: e.target.value })}
                    >
                      <option value="">None</option>
                      {feeComponents.map((fc) => (
                        <option key={fc.id} value={fc.id}>
                          {fc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="d-flex gap-3 mb-3 pt-1">
                    <div className="form-check">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        id="chkSerialized"
                        checked={Boolean(itemForm.is_serialized)}
                        onChange={(e) =>
                          setItemForm({
                            ...itemForm,
                            is_serialized: e.target.checked ? 1 : 0,
                            is_batch_tracked: e.target.checked ? 0 : itemForm.is_batch_tracked,
                          })
                        }
                      />
                      <label className="form-check-label small" htmlFor="chkSerialized">
                        Serialized Asset Tags
                      </label>
                    </div>
                    <div className="form-check">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        id="chkBatch"
                        checked={Boolean(itemForm.is_batch_tracked)}
                        onChange={(e) =>
                          setItemForm({
                            ...itemForm,
                            is_batch_tracked: e.target.checked ? 1 : 0,
                            is_serialized: e.target.checked ? 0 : itemForm.is_serialized,
                          })
                        }
                      />
                      <label className="form-check-label small" htmlFor="chkBatch">
                        Batch / Expiry (FEFO)
                      </label>
                    </div>
                  </div>
                  <div className="d-flex gap-2">
                    <button type="submit" className="btn btn-primary btn-sm flex-fill">
                      {itemForm.id ? 'Update Item' : 'Create Item'}
                    </button>
                    {itemForm.id && (
                      <button
                        type="button"
                        className="btn btn-light btn-sm"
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
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white d-flex justify-content-between align-items-center">
                <h5 className="card-title mb-0 fw-bold">Catalog Items</h5>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => navigate('/admin/inventory/stock')}
                >
                  Post Opening Stock &rarr;
                </button>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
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
                          <td colSpan="7" className="text-center py-4 text-muted">
                            {loading ? 'Loading items...' : 'No catalog items found in database.'}
                          </td>
                        </tr>
                      ) : (
                        items.map((it) => (
                          <tr key={it.id}>
                            <td className="fw-semibold text-primary">{it.sku_code}</td>
                            <td className="fw-bold text-dark">{it.item_name}</td>
                            <td>{it.category_name}</td>
                            <td>
                              <span className="badge bg-light text-dark border me-1">
                                {it.item_type}
                              </span>
                              {Number(it.is_serialized) === 1 && (
                                <span className="badge bg-info-transparent text-info">Serialized</span>
                              )}
                              {Number(it.is_batch_tracked) === 1 && (
                                <span className="badge bg-warning-transparent text-warning">Batch</span>
                              )}
                            </td>
                            <td className="text-end">
                              ₹{Number(it.standard_purchase_price || 0).toLocaleString('en-IN')} / ₹
                              {Number(it.student_selling_price || 0).toLocaleString('en-IN')}
                            </td>
                            <td className="text-end fw-bold">
                              {Number(it.total_on_hand || 0)} {it.base_unit_symbol}
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-light me-1"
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
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={async () => {
                                  try {
                                    await deleteInventoryItemApi(it.id);
                                    toast.success('Item deleted.');
                                    loadAllMasters();
                                  } catch (err) {
                                    toast.error(err?.response?.data?.message || 'Delete failed.');
                                  }
                                }}
                              >
                                <i className="ti ti-trash"></i>
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CAMPUS STORES */}
      {activeTab === 'stores' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">
                  {storeForm.id ? 'Edit Campus Store' : 'Add Campus Store'}
                </h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleSaveStore}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Store Code *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={storeForm.store_code}
                      onChange={(e) => setStoreForm({ ...storeForm, store_code: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Store Name *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={storeForm.store_name}
                      onChange={(e) => setStoreForm({ ...storeForm, store_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Store Type</label>
                    <select
                      className="form-select form-select-sm"
                      value={storeForm.store_type}
                      onChange={(e) => setStoreForm({ ...storeForm, store_type: e.target.value })}
                    >
                      {(dbOptions.storeTypes || []).map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Location Details</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={storeForm.location_details}
                      onChange={(e) =>
                        setStoreForm({ ...storeForm, location_details: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-check mb-3">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      id="chkDefaultStore"
                      checked={Boolean(storeForm.is_default_store)}
                      onChange={(e) =>
                        setStoreForm({ ...storeForm, is_default_store: e.target.checked ? 1 : 0 })
                      }
                    />
                    <label className="form-check-label small" htmlFor="chkDefaultStore">
                      Set as Default Campus Store
                    </label>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    {storeForm.id ? 'Update Store' : 'Create Store'}
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Campus Stores &amp; Warehouses</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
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
                      {stores.map((s) => (
                        <tr key={s.id}>
                          <td className="fw-semibold">{s.store_code}</td>
                          <td className="fw-bold text-dark">
                            {s.store_name}
                            {Number(s.is_default_store) === 1 && (
                              <span className="badge bg-primary-transparent text-primary ms-2">
                                Default
                              </span>
                            )}
                          </td>
                          <td>{s.store_type}</td>
                          <td>{s.branch_name || 'Main Campus'}</td>
                          <td className="text-end fw-bold text-success">
                            ₹{Number(s.total_stock_value || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="text-end">
                            <button
                              type="button"
                              className="btn btn-sm btn-light me-1"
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
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={async () => {
                                try {
                                  await deleteInventoryStoreApi(s.id);
                                  toast.success('Store deleted.');
                                  loadAllMasters();
                                } catch (err) {
                                  toast.error(err?.response?.data?.message || 'Delete failed.');
                                }
                              }}
                            >
                              <i className="ti ti-trash"></i>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORIES */}
      {activeTab === 'categories' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">
                  {catForm.id ? 'Edit Category' : 'Add Category'}
                </h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleSaveCategory}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Category Code *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={catForm.category_code}
                      onChange={(e) => setCatForm({ ...catForm, category_code: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Category Name *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={catForm.category_name}
                      onChange={(e) => setCatForm({ ...catForm, category_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Default Item Classification</label>
                    <select
                      className="form-select form-select-sm"
                      value={catForm.default_item_type}
                      onChange={(e) => setCatForm({ ...catForm, default_item_type: e.target.value })}
                    >
                      {(dbOptions.categoryItemTypes || []).map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    {catForm.id ? 'Update Category' : 'Create Category'}
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Item Categories</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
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
                    {categories.map((c) => (
                      <tr key={c.id}>
                        <td className="fw-semibold">{c.category_code}</td>
                        <td className="fw-bold">{c.category_name}</td>
                        <td>{c.default_item_type}</td>
                        <td className="text-center">{c.item_count || 0}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-light me-1"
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
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={async () => {
                              try {
                                await deleteInventoryCategoryApi(c.id);
                                toast.success('Category deleted.');
                                loadAllMasters();
                              } catch (err) {
                                toast.error(err?.response?.data?.message || 'Delete failed.');
                              }
                            }}
                          >
                            <i className="ti ti-trash"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: UNITS OF MEASURE */}
      {activeTab === 'units' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">
                  {unitForm.id ? 'Edit UOM' : 'Add UOM'}
                </h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleSaveUnit}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Unit Name *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={unitForm.unit_name}
                      onChange={(e) => setUnitForm({ ...unitForm, unit_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Unit Symbol *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={unitForm.unit_symbol}
                      onChange={(e) => setUnitForm({ ...unitForm, unit_symbol: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-check mb-3">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      id="chkDecimal"
                      checked={Boolean(unitForm.allow_decimal)}
                      onChange={(e) =>
                        setUnitForm({ ...unitForm, allow_decimal: e.target.checked ? 1 : 0 })
                      }
                    />
                    <label className="form-check-label small" htmlFor="chkDecimal">
                      Allow Fractional / Decimal Quantities
                    </label>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    {unitForm.id ? 'Update Unit' : 'Create Unit'}
                  </button>
                </form>
              </div>
            </div>
          </div>
          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Units of Measure (UOM)</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th>Symbol</th>
                      <th>Unit Name</th>
                      <th>Decimal Allowed</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {units.map((u) => (
                      <tr key={u.id}>
                        <td className="fw-bold text-primary">{u.unit_symbol}</td>
                        <td>{u.unit_name}</td>
                        <td>{Number(u.allow_decimal) === 1 ? 'Yes' : 'Whole Numbers'}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            className="btn btn-sm btn-light me-1"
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
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={async () => {
                              try {
                                await deleteInventoryUnitApi(u.id);
                                toast.success('Unit deleted.');
                                loadAllMasters();
                              } catch (err) {
                                toast.error(err?.response?.data?.message || 'Delete failed.');
                              }
                            }}
                          >
                            <i className="ti ti-trash"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SUPPLIERS */}
      {activeTab === 'suppliers' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">
                  {supplierForm.id ? 'Edit Supplier' : 'Add Supplier'}
                </h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleSaveSupplier}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Supplier Code *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={supplierForm.supplier_code}
                      onChange={(e) =>
                        setSupplierForm({ ...supplierForm, supplier_code: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Company Name *</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={supplierForm.company_name}
                      onChange={(e) =>
                        setSupplierForm({ ...supplierForm, company_name: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Contact Person</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={supplierForm.contact_person}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, contact_person: e.target.value })
                        }
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Phone</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={supplierForm.phone}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, phone: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Email</label>
                      <input
                        type="email"
                        className="form-control form-control-sm"
                        value={supplierForm.email}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, email: e.target.value })
                        }
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">GST / Tax Reg No</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={supplierForm.tax_reg_no}
                        onChange={(e) =>
                          setSupplierForm({ ...supplierForm, tax_reg_no: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100 mt-2">
                    {supplierForm.id ? 'Update Supplier' : 'Register Supplier'}
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Registered Suppliers &amp; Quality Ratings</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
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
                        <td colSpan="6" className="text-center py-4 text-muted">
                          No suppliers registered yet.
                        </td>
                      </tr>
                    ) : (
                      suppliers.map((sup) => (
                        <tr key={sup.id}>
                          <td className="fw-semibold">{sup.supplier_code}</td>
                          <td className="fw-bold text-dark">{sup.company_name}</td>
                          <td className="small">
                            {sup.contact_person || '-'}
                            {sup.phone ? ` (${sup.phone})` : ''}
                          </td>
                          <td>{sup.tax_reg_no || '-'}</td>
                          <td className="text-center">
                            <span className="badge bg-success-transparent text-success">
                              ★ {Number(sup.rating || 5).toFixed(1)}
                            </span>
                          </td>
                          <td className="text-end">
                            <button
                              type="button"
                              className="btn btn-sm btn-light me-1"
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
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={async () => {
                                try {
                                  await deleteInventorySupplierApi(sup.id);
                                  toast.success('Supplier removed.');
                                  loadAllMasters();
                                } catch (err) {
                                  toast.error(err?.response?.data?.message || 'Delete failed.');
                                }
                              }}
                            >
                              <i className="ti ti-trash"></i>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: ACADEMIC KIT BUNDLES */}
      {activeTab === 'kits' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">
                  {kitForm.id ? 'Edit Academic Kit Bundle' : 'Create Academic Kit Bundle'}
                </h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleSaveKit}>
                  <div className="row g-2 mb-2">
                    <div className="col-5">
                      <label className="form-label small fw-semibold">Bundle Code *</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={kitForm.bundle_code}
                        onChange={(e) => setKitForm({ ...kitForm, bundle_code: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-7">
                      <label className="form-label small fw-semibold">Bundle Name *</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={kitForm.bundle_name}
                        onChange={(e) => setKitForm({ ...kitForm, bundle_name: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Class</label>
                      <select
                        className="form-select form-select-sm"
                        value={kitForm.class_id}
                        onChange={(e) => setKitForm({ ...kitForm, class_id: e.target.value })}
                      >
                        <option value="">All Classes</option>
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            Class {c.class_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Academic Year</label>
                      <select
                        className="form-select form-select-sm"
                        value={kitForm.academic_year_id}
                        onChange={(e) =>
                          setKitForm({ ...kitForm, academic_year_id: e.target.value })
                        }
                      >
                        <option value="">All Sessions</option>
                        {academicYears.map((ay) => (
                          <option key={ay.id} value={ay.id}>
                            {ay.academic_year}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Selling Price (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={kitForm.bundle_selling_price}
                        onChange={(e) =>
                          setKitForm({ ...kitForm, bundle_selling_price: e.target.value })
                        }
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Fee Heading</label>
                      <select
                        className="form-select form-select-sm"
                        value={kitForm.fee_component_id}
                        onChange={(e) =>
                          setKitForm({ ...kitForm, fee_component_id: e.target.value })
                        }
                      >
                        <option value="">Default Heading</option>
                        {feeComponents.map((fc) => (
                          <option key={fc.id} value={fc.id}>
                            {fc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="border-top pt-2 mb-2">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="small fw-bold">Bundle Items Composition</span>
                      <button
                        type="button"
                        className="btn btn-xs btn-outline-primary"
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
                      </button>
                    </div>
                    {kitForm.items.map((row, idx) => (
                      <div className="row g-1 mb-1 align-items-center" key={idx}>
                        <div className="col-7">
                          <select
                            className="form-select form-select-sm"
                            value={row.item_id}
                            onChange={(e) => {
                              const next = [...kitForm.items];
                              next[idx].item_id = e.target.value;
                              setKitForm({ ...kitForm, items: next });
                            }}
                            required
                          >
                            <option value="">Select Item</option>
                            {items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.item_name} ({it.sku_code})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-3">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            className="form-control form-control-sm"
                            placeholder="Qty"
                            value={row.quantity}
                            onChange={(e) => {
                              const next = [...kitForm.items];
                              next[idx].quantity = e.target.value;
                              setKitForm({ ...kitForm, items: next });
                            }}
                          />
                        </div>
                        <div className="col-2 text-end">
                          {kitForm.items.length > 1 && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() =>
                                setKitForm({
                                  ...kitForm,
                                  items: kitForm.items.filter((_, i) => i !== idx),
                                })
                              }
                            >
                              &times;
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button type="submit" className="btn btn-primary btn-sm w-100 mt-2">
                    {kitForm.id ? 'Update Kit Bundle' : 'Save Kit Bundle'}
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Configured Academic Kit Bundles</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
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
                        <td colSpan="6" className="text-center py-4 text-muted">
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
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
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
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: TENANT SETTINGS */}
      {activeTab === 'settings' && settings && (
        <div className="card border-0 shadow-sm" style={{ maxWidth: '720px' }}>
          <div className="card-header bg-white">
            <h5 className="card-title mb-0 fw-bold">Tenant Inventory &amp; Asset Governance Settings</h5>
          </div>
          <div className="card-body">
            <form onSubmit={handleSaveSettings}>
              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">Stock Valuation Method</label>
                  <select
                    className="form-select form-select-sm"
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
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label small fw-semibold">PO Auto-Approve Limit (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="form-control form-control-sm"
                    value={settings.po_auto_approve_limit ?? 0}
                    onChange={(e) =>
                      setSettings({ ...settings, po_auto_approve_limit: e.target.value })
                    }
                  />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-semibold">PO Prefix</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={settings.po_prefix || 'PO'}
                    onChange={(e) => setSettings({ ...settings, po_prefix: e.target.value })}
                  />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-semibold">GRN Prefix</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={settings.grn_prefix || 'GRN'}
                    onChange={(e) => setSettings({ ...settings, grn_prefix: e.target.value })}
                  />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-semibold">Issue Prefix</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={settings.issue_prefix || 'ISS'}
                    onChange={(e) => setSettings({ ...settings, issue_prefix: e.target.value })}
                  />
                </div>
                <div className="col-md-3">
                  <label className="form-label small fw-semibold">Transfer Prefix</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={settings.transfer_prefix || 'TRF'}
                    onChange={(e) =>
                      setSettings({ ...settings, transfer_prefix: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="form-check mb-2">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id="chkAutoInv"
                  checked={Number(settings.auto_create_student_invoice) === 1}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      auto_create_student_invoice: e.target.checked ? 1 : 0,
                    })
                  }
                />
                <label className="form-check-label small" htmlFor="chkAutoInv">
                  Automatically generate a 1:1 Fee Invoice when issuing chargeable kits/items to students
                </label>
              </div>

              <div className="form-check mb-3">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id="chkBlockTc"
                  checked={Number(settings.block_tc_on_unreturned_asset) === 1}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      block_tc_on_unreturned_asset: e.target.checked ? 1 : 0,
                    })
                  }
                />
                <label className="form-check-label small" htmlFor="chkBlockTc">
                  Block Student Transfer Certificate (TC) generation if unreturned assets or unpaid kit invoices exist
                </label>
              </div>

              <button type="submit" className="btn btn-primary btn-sm">
                Save Inventory Governance Rules
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryMasters;
