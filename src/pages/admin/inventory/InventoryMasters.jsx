import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { confirmAction } from '../../../utils/confirmModal';
import {
  EMPTY_PAGINATION,
  PAGE_SIZE_OPTIONS,
  parsePaginatedResponse,
  unwrapListResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../utils/inventoryHelpers';
import {
  fetchInventoryCategoriesApi,
  fetchInventoryStoreTypesApi,
  fetchInventoryItemTypesApi,
  fetchInventoryStoreKeepersApi,
  fetchInventoryStoresApi,
  createInventoryStoreApi,
  updateInventoryStoreApi,
  deleteInventoryStoreApi,
  fetchInventoryItemsApi,
  deleteInventoryItemApi,
  fetchInventorySuppliersApi,
  createInventorySupplierApi,
  updateInventorySupplierApi,
  deleteInventorySupplierApi,
  fetchInventoryKitsApi,
  deleteInventoryKitApi,
} from '../../../api/adminInventory.api';
import { resolveImageUrl } from '../../../utils/url.util';
import { fetchClassesApi, fetchAcademicYearsApi } from '../../../api/adminAcademic.api';

const TAB_ROUTES = {
  items: '/admin/inventory/masters',
  stores: '/admin/inventory/stores',
  suppliers: '/admin/inventory/suppliers',
  kits: '/admin/inventory/kits',
};

const MASTER_STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const INITIAL_STORE_FORM = {
  id: null,
  store_code: '',
  store_name: '',
  store_type_id: '',
  _currentStoreTypeLabel: '',
  keeper_user_id: '',
  location_details: '',
  is_default_store: 0,
  status: 1,
};

const INITIAL_SUPPLIER_FORM = {
  id: null,
  supplier_code: '',
  company_name: '',
  contact_person: '',
  phone: '',
  email: '',
  tax_reg_no: '',
  pan_no: '',
  payment_terms_days: 30,
  bank_account_no: '',
  bank_ifsc_code: '',
  billing_address: '',
  status: 1,
};

const InventoryMasters = ({ defaultTab = 'items' }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const resolveTabFromPath = useCallback(
    (pathname) => {
      if (pathname.includes('/inventory/stores')) return 'stores';
      if (pathname.includes('/inventory/suppliers')) return 'suppliers';
      if (pathname.includes('/inventory/kits')) return 'kits';
      if (pathname.includes('/inventory/masters')) return 'items';
      return defaultTab || 'items';
    },
    [defaultTab]
  );

  const [activeTab, setActiveTab] = useState(() => resolveTabFromPath(location.pathname));
  const [branchVersion, setBranchVersion] = useState(0);

  // Reference dropdown lookup data
  const [categories, setCategories] = useState([]);
  const [storeTypes, setStoreTypes] = useState([]);
  const [itemTypes, setItemTypes] = useState([]);
  const [storeKeepers, setStoreKeepers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  // Tab 1: Catalog Items state
  const [items, setItems] = useState([]);
  const [itemsPagination, setItemsPagination] = useState(EMPTY_PAGINATION);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemPage, setItemPage] = useState(1);
  const [itemLimit, setItemLimit] = useState(10);
  const [itemSearch, setItemSearch] = useState('');
  const [debouncedItemSearch, setDebouncedItemSearch] = useState('');
  const [itemCategoryFilter, setItemCategoryFilter] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState('');
  const itemsReqSeq = useRef(0);

  // Tab 2: Campus Stores state
  const [stores, setStores] = useState([]);
  const [storesPagination, setStoresPagination] = useState(EMPTY_PAGINATION);
  const [storesLoading, setStoresLoading] = useState(false);
  const [storePage, setStorePage] = useState(1);
  const [storeLimit, setStoreLimit] = useState(10);
  const [storeSearch, setStoreSearch] = useState('');
  const [debouncedStoreSearch, setDebouncedStoreSearch] = useState('');
  const [showStoreModal, setShowStoreModal] = useState(false);
  const [storeForm, setStoreForm] = useState(INITIAL_STORE_FORM);
  const [savingStore, setSavingStore] = useState(false);
  const storesReqSeq = useRef(0);

  // Tab 3: Suppliers state
  const [suppliers, setSuppliers] = useState([]);
  const [suppliersPagination, setSuppliersPagination] = useState(EMPTY_PAGINATION);
  const [suppliersLoading, setSuppliersLoading] = useState(false);
  const [supplierPage, setSupplierPage] = useState(1);
  const [supplierLimit, setSupplierLimit] = useState(10);
  const [supplierSearch, setSupplierSearch] = useState('');
  const [debouncedSupplierSearch, setDebouncedSupplierSearch] = useState('');
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [supplierForm, setSupplierForm] = useState(INITIAL_SUPPLIER_FORM);
  const [savingSupplier, setSavingSupplier] = useState(false);
  const suppliersReqSeq = useRef(0);

  // Tab 4: Academic Kits state
  const [kits, setKits] = useState([]);
  const [kitsPagination, setKitsPagination] = useState(EMPTY_PAGINATION);
  const [kitsLoading, setKitsLoading] = useState(false);
  const [kitPage, setKitPage] = useState(1);
  const [kitLimit, setKitLimit] = useState(10);
  const [kitSearch, setKitSearch] = useState('');
  const [debouncedKitSearch, setDebouncedKitSearch] = useState('');
  const [kitClassFilter, setKitClassFilter] = useState('');
  const [kitAcademicYearFilter, setKitAcademicYearFilter] = useState('');
  const kitsReqSeq = useRef(0);

  // Memoized AppSelect options
  const categoryOptions = useMemo(
    () => categories.map((c) => ({ value: String(c.id), label: c.category_name })),
    [categories]
  );

  const itemTypeOptions = useMemo(
    () =>
      itemTypes.map((opt) => ({
        value: String(opt.id),
        label: opt.type_name,
      })),
    [itemTypes]
  );

  const storeTypeOptions = useMemo(() => {
    const base = storeTypes.map((st) => ({
      value: String(st.id),
      label: st.type_code ? `${st.type_name} (${st.type_code})` : st.type_name,
    }));
    if (
      storeForm.id &&
      storeForm.store_type_id &&
      !base.some((o) => o.value === String(storeForm.store_type_id))
    ) {
      base.push({
        value: String(storeForm.store_type_id),
        label: `${storeForm._currentStoreTypeLabel || `Store Type #${storeForm.store_type_id}`} (Inactive)`,
        isDisabled: true,
      });
    }
    return base;
  }, [storeTypes, storeForm.id, storeForm.store_type_id, storeForm._currentStoreTypeLabel]);

  const storeKeeperOptions = useMemo(
    () =>
      storeKeepers.map((k) => ({
        value: String(k.id),
        label: k.email ? `${k.name} (${k.email})` : k.name,
      })),
    [storeKeepers]
  );

  const classOptions = useMemo(
    () => classes.map((c) => ({ value: String(c.id), label: `Class ${c.class_name}` })),
    [classes]
  );

  const academicYearOptions = useMemo(
    () => academicYears.map((ay) => ({ value: String(ay.id), label: ay.academic_year })),
    [academicYears]
  );

  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname, resolveTabFromPath]);

  useEffect(() => {
    const onBranchChange = () => {
      setItemPage(1);
      setStorePage(1);
      setSupplierPage(1);
      setKitPage(1);
      setBranchVersion((prev) => prev + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // Debounce search inputs (350ms) and reset page to 1
  useEffect(() => {
    const trimmed = itemSearch.trim();
    if (trimmed === debouncedItemSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedItemSearch(trimmed);
      setItemPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [itemSearch, debouncedItemSearch]);

  useEffect(() => {
    const trimmed = storeSearch.trim();
    if (trimmed === debouncedStoreSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedStoreSearch(trimmed);
      setStorePage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [storeSearch, debouncedStoreSearch]);

  useEffect(() => {
    const trimmed = supplierSearch.trim();
    if (trimmed === debouncedSupplierSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedSupplierSearch(trimmed);
      setSupplierPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [supplierSearch, debouncedSupplierSearch]);

  useEffect(() => {
    const trimmed = kitSearch.trim();
    if (trimmed === debouncedKitSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedKitSearch(trimmed);
      setKitPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [kitSearch, debouncedKitSearch]);

  // Load reference lookups
  const loadReferenceLookups = useCallback(async () => {
    try {
      const [catRes, storeTypeRes, itemTypeRes, storeKeeperRes, clsRes, ayRes] = await Promise.all([
        fetchInventoryCategoriesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryStoreTypesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryItemTypesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryStoreKeepersApi().catch(() => ({ data: [] })),
        fetchClassesApi().catch(() => ({ data: [] })),
        fetchAcademicYearsApi().catch(() => ({ data: [] })),
      ]);

      setCategories(unwrapListResponse(catRes));
      setStoreTypes(unwrapListResponse(storeTypeRes));
      setItemTypes(unwrapListResponse(itemTypeRes));
      setStoreKeepers(unwrapListResponse(storeKeeperRes));
      setClasses(unwrapListResponse(clsRes));
      setAcademicYears(unwrapListResponse(ayRes));
    } catch {
      // Non-blocking lookups
    }
  }, []);

  useEffect(() => {
    loadReferenceLookups();
  }, [loadReferenceLookups, branchVersion]);

  // Per-tab server-paginated loaders with request-sequence guards
  const loadItems = useCallback(async () => {
    const seq = ++itemsReqSeq.current;
    try {
      setItemsLoading(true);
      const res = await fetchInventoryItemsApi({
        page: itemPage,
        limit: itemLimit,
        search: debouncedItemSearch || undefined,
        categoryId: itemCategoryFilter || undefined,
        itemTypeId: itemTypeFilter || undefined,
      });
      if (seq !== itemsReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, itemPage, itemLimit);
      setItems(parsed.items);
      setItemsPagination(parsed.pagination);
    } catch (err) {
      if (seq !== itemsReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load catalog items.'));
    } finally {
      if (seq === itemsReqSeq.current) {
        setItemsLoading(false);
      }
    }
  }, [itemPage, itemLimit, debouncedItemSearch, itemCategoryFilter, itemTypeFilter]);

  const loadStores = useCallback(async () => {
    const seq = ++storesReqSeq.current;
    try {
      setStoresLoading(true);
      const res = await fetchInventoryStoresApi({
        page: storePage,
        limit: storeLimit,
        search: debouncedStoreSearch || undefined,
      });
      if (seq !== storesReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, storePage, storeLimit);
      setStores(parsed.items);
      setStoresPagination(parsed.pagination);
    } catch (err) {
      if (seq !== storesReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load campus stores.'));
    } finally {
      if (seq === storesReqSeq.current) {
        setStoresLoading(false);
      }
    }
  }, [storePage, storeLimit, debouncedStoreSearch]);

  const loadSuppliers = useCallback(async () => {
    const seq = ++suppliersReqSeq.current;
    try {
      setSuppliersLoading(true);
      const res = await fetchInventorySuppliersApi({
        page: supplierPage,
        limit: supplierLimit,
        search: debouncedSupplierSearch || undefined,
      });
      if (seq !== suppliersReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, supplierPage, supplierLimit);
      setSuppliers(parsed.items);
      setSuppliersPagination(parsed.pagination);
    } catch (err) {
      if (seq !== suppliersReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load suppliers.'));
    } finally {
      if (seq === suppliersReqSeq.current) {
        setSuppliersLoading(false);
      }
    }
  }, [supplierPage, supplierLimit, debouncedSupplierSearch]);

  const loadKits = useCallback(async () => {
    const seq = ++kitsReqSeq.current;
    try {
      setKitsLoading(true);
      const res = await fetchInventoryKitsApi({
        page: kitPage,
        limit: kitLimit,
        search: debouncedKitSearch || undefined,
        classId: kitClassFilter || undefined,
        academicYearId: kitAcademicYearFilter || undefined,
      });
      if (seq !== kitsReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, kitPage, kitLimit);
      setKits(parsed.items);
      setKitsPagination(parsed.pagination);
    } catch (err) {
      if (seq !== kitsReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load academic kit bundles.'));
    } finally {
      if (seq === kitsReqSeq.current) {
        setKitsLoading(false);
      }
    }
  }, [kitPage, kitLimit, debouncedKitSearch, kitClassFilter, kitAcademicYearFilter]);

  useEffect(() => {
    if (activeTab === 'items') {
      loadItems();
    }
  }, [activeTab, loadItems, branchVersion]);

  useEffect(() => {
    if (activeTab === 'stores') {
      loadStores();
    }
  }, [activeTab, loadStores, branchVersion]);

  useEffect(() => {
    if (activeTab === 'suppliers') {
      loadSuppliers();
    }
  }, [activeTab, loadSuppliers, branchVersion]);

  useEffect(() => {
    if (activeTab === 'kits') {
      loadKits();
    }
  }, [activeTab, loadKits, branchVersion]);

  const handleTabSelect = (key) => {
    if (!key) return;
    setActiveTab(key);
    const targetPath = TAB_ROUTES[key];
    if (targetPath && location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const isCurrentTabLoading =
    activeTab === 'items'
      ? itemsLoading
      : activeTab === 'stores'
      ? storesLoading
      : activeTab === 'suppliers'
      ? suppliersLoading
      : kitsLoading;

  const handleRefreshActiveTab = () => {
    loadReferenceLookups();
    if (activeTab === 'items') loadItems();
    else if (activeTab === 'stores') loadStores();
    else if (activeTab === 'suppliers') loadSuppliers();
    else if (activeTab === 'kits') loadKits();
  };

  // Catalog Items delete handler
  const handleDeleteItem = async (it) => {
    const ok = await confirmAction({
      title: 'Delete Catalog Item',
      message: `Are you sure you want to delete "${it.item_name}" (${it.sku_code})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await deleteInventoryItemApi(it.id);
      toast.success('Item deleted.');
      if (items.length === 1 && itemPage > 1) {
        setItemPage((prev) => prev - 1);
      } else {
        loadItems();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete item.'));
    }
  };

  // Campus Store modal & CRUD handlers
  const openCreateStoreModal = () => {
    setStoreForm(INITIAL_STORE_FORM);
    setShowStoreModal(true);
  };

  const openEditStoreModal = (s) => {
    const typeLabel = s.store_type_code
      ? `${s.store_type_name || s.store_type_code} (${s.store_type_code})`
      : s.store_type_name || '';
    setStoreForm({
      id: s.id,
      store_code: s.store_code || '',
      store_name: s.store_name || '',
      store_type_id: s.store_type_id ? String(s.store_type_id) : '',
      _currentStoreTypeLabel: typeLabel,
      keeper_user_id: s.keeper_user_id ? String(s.keeper_user_id) : '',
      location_details: s.location_details || '',
      is_default_store: Number(s.is_default_store) === 1 ? 1 : 0,
      status: Number(s.status) === 2 ? 2 : 1,
    });
    setShowStoreModal(true);
  };

  const closeStoreModal = () => {
    if (savingStore) return;
    setShowStoreModal(false);
    setStoreForm(INITIAL_STORE_FORM);
  };

  const handleSaveStore = async (e) => {
    e.preventDefault();
    if (!storeForm.store_type_id) {
      toast.warning('Please select a Store Type.');
      return;
    }
    try {
      setSavingStore(true);
      const payload = {
        store_code: storeForm.store_code.trim(),
        store_name: storeForm.store_name.trim(),
        store_type_id: Number(storeForm.store_type_id),
        keeper_user_id: storeForm.keeper_user_id ? Number(storeForm.keeper_user_id) : null,
        location_details: storeForm.location_details.trim(),
        is_default_store: storeForm.is_default_store ? 1 : 0,
        status: Number(storeForm.status) === 2 ? 2 : 1,
      };
      if (storeForm.id) {
        await updateInventoryStoreApi(storeForm.id, payload);
        toast.success('Store updated.');
      } else {
        await createInventoryStoreApi(payload);
        toast.success('Store created.');
      }
      setShowStoreModal(false);
      setStoreForm(INITIAL_STORE_FORM);
      loadStores();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save store.'));
    } finally {
      setSavingStore(false);
    }
  };

  const handleDeleteStore = async (s) => {
    const ok = await confirmAction({
      title: 'Delete Campus Store',
      message: `Are you sure you want to delete store "${s.store_name}" (${s.store_code})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await deleteInventoryStoreApi(s.id);
      toast.success('Store deleted.');
      if (stores.length === 1 && storePage > 1) {
        setStorePage((prev) => prev - 1);
      } else {
        loadStores();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete store.'));
    }
  };

  // Supplier modal & CRUD handlers
  const openCreateSupplierModal = () => {
    setSupplierForm(INITIAL_SUPPLIER_FORM);
    setShowSupplierModal(true);
  };

  const openEditSupplierModal = (sup) => {
    setSupplierForm({
      id: sup.id,
      supplier_code: sup.supplier_code || '',
      company_name: sup.company_name || '',
      contact_person: sup.contact_person || '',
      phone: sup.phone || '',
      email: sup.email || '',
      tax_reg_no: sup.tax_reg_no || '',
      pan_no: sup.pan_no || '',
      payment_terms_days: sup.payment_terms_days ?? 30,
      bank_account_no: sup.bank_account_no || '',
      bank_ifsc_code: sup.bank_ifsc_code || '',
      billing_address: sup.billing_address || '',
      status: Number(sup.status) === 2 ? 2 : 1,
    });
    setShowSupplierModal(true);
  };

  const closeSupplierModal = () => {
    if (savingSupplier) return;
    setShowSupplierModal(false);
    setSupplierForm(INITIAL_SUPPLIER_FORM);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    try {
      setSavingSupplier(true);
      const payload = {
        supplier_code: supplierForm.supplier_code.trim(),
        company_name: supplierForm.company_name.trim(),
        contact_person: supplierForm.contact_person.trim(),
        phone: supplierForm.phone.trim(),
        email: supplierForm.email.trim(),
        tax_reg_no: supplierForm.tax_reg_no.trim().toUpperCase(),
        pan_no: supplierForm.pan_no.trim().toUpperCase(),
        payment_terms_days:
          supplierForm.payment_terms_days !== '' && supplierForm.payment_terms_days !== null
            ? Number(supplierForm.payment_terms_days)
            : 30,
        bank_account_no: supplierForm.bank_account_no.trim(),
        bank_ifsc_code: supplierForm.bank_ifsc_code.trim().toUpperCase(),
        billing_address: supplierForm.billing_address.trim(),
        status: Number(supplierForm.status) === 2 ? 2 : 1,
      };
      if (supplierForm.id) {
        await updateInventorySupplierApi(supplierForm.id, payload);
        toast.success('Supplier updated.');
      } else {
        await createInventorySupplierApi(payload);
        toast.success('Supplier created.');
      }
      setShowSupplierModal(false);
      setSupplierForm(INITIAL_SUPPLIER_FORM);
      loadSuppliers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save supplier.'));
    } finally {
      setSavingSupplier(false);
    }
  };

  const handleDeleteSupplier = async (sup) => {
    const ok = await confirmAction({
      title: 'Delete Supplier',
      message: `Are you sure you want to delete supplier "${sup.company_name}" (${sup.supplier_code})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await deleteInventorySupplierApi(sup.id);
      toast.success('Supplier removed.');
      if (suppliers.length === 1 && supplierPage > 1) {
        setSupplierPage((prev) => prev - 1);
      } else {
        loadSuppliers();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete supplier.'));
    }
  };

  // Academic Kits delete handler
  const handleDeleteKit = async (k) => {
    const ok = await confirmAction({
      title: 'Delete Academic Kit Bundle',
      message: `Are you sure you want to delete kit bundle "${k.bundle_name}" (${k.bundle_code})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await deleteInventoryKitApi(k.id);
      toast.success('Kit bundle deleted.');
      if (kits.length === 1 && kitPage > 1) {
        setKitPage((prev) => prev - 1);
      } else {
        loadKits();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete kit bundle.'));
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Catalog &amp; Stores</h3>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2}>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate('/admin/inventory/stock')}
            >
              Post Opening Stock &rarr;
            </Button>
            <Button
              variant="outline-primary"
              onClick={handleRefreshActiveTab}
              disabled={isCurrentTabLoading}
            >
              {isCurrentTabLoading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
          </Stack>
        </Col>
      </Row>

      <Tabs
        id="inventory-masters-tabs"
        activeKey={activeTab}
        onSelect={handleTabSelect}
        className="mb-3"
      >
        {/* TAB 1: CATALOG ITEMS */}
        <Tab eventKey="items" title="Catalog Items">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Catalog Items
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search SKU or name..."
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                  />
                  {itemSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setItemSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <div style={{ minWidth: '185px' }}>
                  <AppSelect
                    id="filterItemCategory"
                    options={categoryOptions}
                    value={findSelectOption(categoryOptions, itemCategoryFilter)}
                    onChange={(opt) => {
                      setItemCategoryFilter(opt ? opt.value : '');
                      setItemPage(1);
                    }}
                    placeholder="All Categories"
                    isClearable
                  />
                </div>
                <div style={{ minWidth: '165px' }}>
                  <AppSelect
                    id="filterItemType"
                    options={itemTypeOptions}
                    value={findSelectOption(itemTypeOptions, itemTypeFilter)}
                    onChange={(opt) => {
                      setItemTypeFilter(opt ? opt.value : '');
                      setItemPage(1);
                    }}
                    placeholder="All Item Types"
                    isSearchable={false}
                    isClearable
                  />
                </div>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => navigate('/admin/inventory/items/new')}
                >
                  <i className="ti ti-plus me-1"></i>
                  Add
                </Button>
              </Stack>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>SKU</th>
                    <th>Item Name</th>
                    <th>Category</th>
                    <th>Type / Tracking</th>
                    <th>Status</th>
                    <th className="text-end">Purchase / Sale (₹)</th>
                    <th className="text-end">On Hand</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {itemsLoading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading catalog items...
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4 text-muted">
                        {debouncedItemSearch || itemCategoryFilter || itemTypeFilter
                          ? 'No catalog items match your filters.'
                          : 'No catalog items found in database.'}
                      </td>
                    </tr>
                  ) : (
                    items.map((it) => {
                      const thumbUrl = it.image_path ? resolveImageUrl(it.image_path) : null;
                      return (
                      <tr key={it.id}>
                        <td className="fw-semibold text-primary">{it.sku_code}</td>
                        <td className="fw-bold text-dark">
                          <div className="d-flex align-items-center gap-2">
                            <span
                              className="d-inline-flex align-items-center justify-content-center border rounded bg-light overflow-hidden flex-shrink-0"
                              style={{ width: '36px', height: '36px' }}
                            >
                              {thumbUrl ? (
                                <img
                                  src={thumbUrl}
                                  alt={it.item_name}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              ) : (
                                <i className="ti ti-box text-muted"></i>
                              )}
                            </span>
                            <span>{it.item_name}</span>
                          </div>
                        </td>
                        <td>{it.category_name || '—'}</td>
                        <td>
                          {(it.item_type_name || it.item_type) && (
                            <Badge bg="light" text="dark" className="border me-1">
                              {it.item_type_name || it.item_type}
                            </Badge>
                          )}
                          {Number(it.is_serialized) === 1 && (
                            <Badge bg="info" text="dark" className="me-1">
                              Serialized
                            </Badge>
                          )}
                          {Number(it.is_batch_tracked) === 1 && (
                            <Badge bg="warning" text="dark">
                              Batch
                            </Badge>
                          )}
                        </td>
                        <td>
                          {Number(it.status) === 2 ? (
                            <Badge bg="danger">Inactive</Badge>
                          ) : (
                            <Badge bg="success">Active</Badge>
                          )}
                        </td>
                        <td className="text-end">
                          ₹{Number(it.standard_purchase_price || 0).toLocaleString('en-IN')} / ₹
                          {Number(it.student_selling_price || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="text-end fw-bold">
                          {Number(it.total_on_hand || 0)} {it.base_unit_symbol || ''}
                        </td>
                        <td className="text-end">
                          <Stack direction="horizontal" gap={1} className="justify-content-end">
                            <Button
                              type="button"
                              variant="outline-secondary"
                              size="sm"
                              title="Edit Item"
                              onClick={() =>
                                navigate(`/admin/inventory/items/edit/${it.id}`, {
                                  state: { item: it },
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
                              onClick={() => handleDeleteItem(it)}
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
            <TablePaginationFooter
              page={itemsPagination.page}
              limit={itemsPagination.limit}
              total={itemsPagination.total}
              totalPages={itemsPagination.totalPages}
              onPageChange={setItemPage}
              onLimitChange={(newLimit) => {
                setItemLimit(newLimit);
                setItemPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="catalog items"
              loading={itemsLoading}
            />
          </Card>
        </Tab>

        {/* TAB 2: CAMPUS STORES */}
        <Tab eventKey="stores" title="Campus Stores">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Campus Stores &amp; Warehouses
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search stores..."
                    value={storeSearch}
                    onChange={(e) => setStoreSearch(e.target.value)}
                  />
                  {storeSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setStoreSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <Button type="button" variant="primary" onClick={openCreateStoreModal}>
                  <i className="ti ti-plus me-1"></i>
                  Add
                </Button>
              </Stack>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Code</th>
                    <th>Store Name</th>
                    <th>Type</th>
                    <th>Store Keeper</th>
                    <th>Campus</th>
                    <th>Status</th>
                    <th className="text-end">Stock Valuation</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {storesLoading ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading campus stores...
                      </td>
                    </tr>
                  ) : stores.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4 text-muted">
                        {debouncedStoreSearch
                          ? 'No campus stores match your search.'
                          : 'No campus stores configured yet.'}
                      </td>
                    </tr>
                  ) : (
                    stores.map((s) => (
                      <tr key={s.id}>
                        <td className="fw-semibold text-primary">{s.store_code}</td>
                        <td className="fw-bold text-dark">
                          {s.store_name}
                          {Number(s.is_default_store) === 1 && (
                            <Badge bg="primary" className="ms-2">
                              Default
                            </Badge>
                          )}
                        </td>
                        <td>{s.store_type_name || s.store_type_code || '—'}</td>
                        <td>
                          {s.keeper_name ? (
                            <span className="text-dark">{s.keeper_name}</span>
                          ) : (
                            <span className="text-muted small">Unassigned</span>
                          )}
                        </td>
                        <td>{s.branch_name || 'Main Campus'}</td>
                        <td>
                          {Number(s.status) === 2 ? (
                            <Badge bg="danger">Inactive</Badge>
                          ) : (
                            <Badge bg="success">Active</Badge>
                          )}
                        </td>
                        <td className="text-end fw-bold text-success">
                          ₹{Number(s.total_stock_value || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="text-end">
                          <Stack direction="horizontal" gap={1} className="justify-content-end">
                            <Button
                              type="button"
                              variant="outline-secondary"
                              size="sm"
                              title="Edit Store"
                              onClick={() => openEditStoreModal(s)}
                            >
                              <i className="ti ti-edit"></i>
                            </Button>
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              title="Delete Store"
                              onClick={() => handleDeleteStore(s)}
                            >
                              <i className="ti ti-trash"></i>
                            </Button>
                          </Stack>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={storesPagination.page}
              limit={storesPagination.limit}
              total={storesPagination.total}
              totalPages={storesPagination.totalPages}
              onPageChange={setStorePage}
              onLimitChange={(newLimit) => {
                setStoreLimit(newLimit);
                setStorePage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="stores"
              loading={storesLoading}
            />
          </Card>
        </Tab>

        {/* TAB 3: SUPPLIERS */}
        <Tab eventKey="suppliers" title="Suppliers">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Registered Suppliers &amp; Quality Ratings
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search suppliers..."
                    value={supplierSearch}
                    onChange={(e) => setSupplierSearch(e.target.value)}
                  />
                  {supplierSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setSupplierSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <Button type="button" variant="primary" onClick={openCreateSupplierModal}>
                  <i className="ti ti-plus me-1"></i>
                  Add
                </Button>
              </Stack>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Code</th>
                    <th>Company</th>
                    <th>Contact</th>
                    <th>GST / PAN</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliersLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading suppliers...
                      </td>
                    </tr>
                  ) : suppliers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        {debouncedSupplierSearch
                          ? 'No suppliers match your search.'
                          : 'No suppliers registered yet.'}
                      </td>
                    </tr>
                  ) : (
                    suppliers.map((sup) => (
                      <tr key={sup.id}>
                        <td className="fw-semibold text-primary">{sup.supplier_code}</td>
                        <td className="fw-bold text-dark">{sup.company_name}</td>
                        <td className="small">
                          {sup.contact_person || '—'}
                          {sup.phone ? ` (${sup.phone})` : ''}
                        </td>
                        <td>
                          <div>{sup.tax_reg_no || '—'}</div>
                          {sup.pan_no && (
                            <small className="text-muted d-block">PAN: {sup.pan_no}</small>
                          )}
                        </td>
                        <td>
                          {Number(sup.status) === 2 ? (
                            <Badge bg="danger">Inactive</Badge>
                          ) : (
                            <Badge bg="success">Active</Badge>
                          )}
                        </td>
                        <td className="text-end">
                          <Stack direction="horizontal" gap={1} className="justify-content-end">
                            <Button
                              type="button"
                              variant="outline-secondary"
                              size="sm"
                              title="Edit Supplier"
                              onClick={() => openEditSupplierModal(sup)}
                            >
                              <i className="ti ti-edit"></i>
                            </Button>
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              title="Delete Supplier"
                              onClick={() => handleDeleteSupplier(sup)}
                            >
                              <i className="ti ti-trash"></i>
                            </Button>
                          </Stack>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={suppliersPagination.page}
              limit={suppliersPagination.limit}
              total={suppliersPagination.total}
              totalPages={suppliersPagination.totalPages}
              onPageChange={setSupplierPage}
              onLimitChange={(newLimit) => {
                setSupplierLimit(newLimit);
                setSupplierPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="suppliers"
              loading={suppliersLoading}
            />
          </Card>
        </Tab>

        {/* TAB 4: ACADEMIC KIT BUNDLES */}
        <Tab eventKey="kits" title="Academic Kits">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Configured Academic Kit Bundles
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search kit bundles..."
                    value={kitSearch}
                    onChange={(e) => setKitSearch(e.target.value)}
                  />
                  {kitSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setKitSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <div style={{ minWidth: '170px' }}>
                  <AppSelect
                    id="filterKitClass"
                    options={classOptions}
                    value={findSelectOption(classOptions, kitClassFilter)}
                    onChange={(opt) => {
                      setKitClassFilter(opt ? opt.value : '');
                      setKitPage(1);
                    }}
                    placeholder="All Classes"
                    isClearable
                  />
                </div>
                <div style={{ minWidth: '175px' }}>
                  <AppSelect
                    id="filterKitAcademicYear"
                    options={academicYearOptions}
                    value={findSelectOption(academicYearOptions, kitAcademicYearFilter)}
                    onChange={(opt) => {
                      setKitAcademicYearFilter(opt ? opt.value : '');
                      setKitPage(1);
                    }}
                    placeholder="All Sessions"
                    isClearable
                  />
                </div>
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => navigate('/admin/inventory/kits/new')}
                >
                  <i className="ti ti-plus me-1"></i>
                  Add
                </Button>
              </Stack>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Code</th>
                    <th>Bundle Name</th>
                    <th>Class / Session</th>
                    <th>Composition</th>
                    <th>Status</th>
                    <th className="text-end">Price (₹)</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {kitsLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading academic kit bundles...
                      </td>
                    </tr>
                  ) : kits.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        {debouncedKitSearch || kitClassFilter || kitAcademicYearFilter
                          ? 'No academic kit bundles match your filters.'
                          : 'No academic kit bundles configured yet.'}
                      </td>
                    </tr>
                  ) : (
                    kits.map((k) => (
                      <tr key={k.id}>
                        <td className="fw-semibold text-primary">{k.bundle_code}</td>
                        <td className="fw-bold text-dark">{k.bundle_name}</td>
                        <td>
                          {k.class_name ? `Class ${k.class_name}` : 'All Classes'}
                          {k.academic_year ? ` (${k.academic_year})` : ''}
                        </td>
                        <td className="small">
                          {(k.items || [])
                            .map((ki) => `${ki.item_name} × ${Number(ki.quantity)}`)
                            .join(', ') || '—'}
                        </td>
                        <td>
                          {Number(k.status) === 2 ? (
                            <Badge bg="danger">Inactive</Badge>
                          ) : (
                            <Badge bg="success">Active</Badge>
                          )}
                        </td>
                        <td className="text-end fw-bold">
                          ₹{Number(k.bundle_selling_price || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="text-end">
                          <Stack direction="horizontal" gap={1} className="justify-content-end">
                            <Button
                              type="button"
                              variant="outline-secondary"
                              size="sm"
                              title="Edit Kit Bundle"
                              onClick={() =>
                                navigate(`/admin/inventory/kits/edit/${k.id}`, {
                                  state: { kit: k },
                                })
                              }
                            >
                              <i className="ti ti-edit"></i>
                            </Button>
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              title="Delete Kit Bundle"
                              onClick={() => handleDeleteKit(k)}
                            >
                              <i className="ti ti-trash"></i>
                            </Button>
                          </Stack>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={kitsPagination.page}
              limit={kitsPagination.limit}
              total={kitsPagination.total}
              totalPages={kitsPagination.totalPages}
              onPageChange={setKitPage}
              onLimitChange={(newLimit) => {
                setKitLimit(newLimit);
                setKitPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="kit bundles"
              loading={kitsLoading}
            />
          </Card>
        </Tab>
      </Tabs>

      {/* CAMPUS STORE MODAL */}
      <Modal show={showStoreModal} onHide={closeStoreModal} centered>
        <Form onSubmit={handleSaveStore}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold">
              {storeForm.id ? 'Edit Campus Store' : 'Add Campus Store'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="modalStoreCode">
              <Form.Label className="fw-semibold">
                Store Code <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. MAIN_STORE"
                value={storeForm.store_code}
                onChange={(e) => setStoreForm({ ...storeForm, store_code: e.target.value })}
                disabled={savingStore}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalStoreName">
              <Form.Label className="fw-semibold">
                Store Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Central Campus Store"
                value={storeForm.store_name}
                onChange={(e) => setStoreForm({ ...storeForm, store_name: e.target.value })}
                disabled={savingStore}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalStoreType">
              <Form.Label className="fw-semibold">
                Store Type <span className="text-danger">*</span>
              </Form.Label>
              <AppSelect
                id="modalStoreType"
                options={storeTypeOptions}
                value={findSelectOption(storeTypeOptions, storeForm.store_type_id)}
                onChange={(opt) =>
                  setStoreForm({
                    ...storeForm,
                    store_type_id: opt ? opt.value : '',
                  })
                }
                placeholder="Select Store Type"
                isSearchable={storeTypeOptions.length > 6}
                isClearable={false}
                isDisabled={savingStore}
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalStoreKeeper">
              <Form.Label className="fw-semibold">Store Keeper</Form.Label>
              <AppSelect
                id="modalStoreKeeper"
                options={storeKeeperOptions}
                value={findSelectOption(storeKeeperOptions, storeForm.keeper_user_id)}
                onChange={(opt) =>
                  setStoreForm({
                    ...storeForm,
                    keeper_user_id: opt ? opt.value : '',
                  })
                }
                placeholder="Select Store Keeper (Optional)"
                isSearchable
                isClearable
                isDisabled={savingStore}
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalStoreLocation">
              <Form.Label className="fw-semibold">Location Details</Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Ground Floor, Admin Block"
                value={storeForm.location_details}
                onChange={(e) => setStoreForm({ ...storeForm, location_details: e.target.value })}
                disabled={savingStore}
              />
            </Form.Group>

            {storeForm.id && (
              <Form.Group className="mb-3" controlId="modalStoreStatus">
                <Form.Label className="fw-semibold">Status</Form.Label>
                <AppSelect
                  id="modalStoreStatus"
                  options={MASTER_STATUS_OPTIONS}
                  value={findSelectOption(MASTER_STATUS_OPTIONS, String(storeForm.status))}
                  onChange={(opt) =>
                    setStoreForm({
                      ...storeForm,
                      status: opt ? Number(opt.value) : 1,
                    })
                  }
                  isSearchable={false}
                  isClearable={false}
                  isDisabled={savingStore}
                />
              </Form.Group>
            )}

            <Form.Check
              type="checkbox"
              id="modalChkDefaultStore"
              checked={Boolean(storeForm.is_default_store)}
              onChange={(e) =>
                setStoreForm({ ...storeForm, is_default_store: e.target.checked ? 1 : 0 })
              }
              disabled={savingStore}
              label="Set as Default Campus Store"
            />
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeStoreModal}
              disabled={savingStore}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingStore}>
              {savingStore && <Spinner animation="border" size="sm" className="me-2" />}
              {storeForm.id ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* SUPPLIER MODAL */}
      <Modal show={showSupplierModal} onHide={closeSupplierModal} centered size="lg">
        <Form onSubmit={handleSaveSupplier}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold">
              {supplierForm.id ? 'Edit Supplier' : 'Add Supplier'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="modalSupplierCode">
                  <Form.Label className="fw-semibold">
                    Supplier Code <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. SUP-001"
                    value={supplierForm.supplier_code}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, supplier_code: e.target.value })
                    }
                    disabled={savingSupplier}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierCompany">
                  <Form.Label className="fw-semibold">
                    Company Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. Vidya Educational Supplies Pvt Ltd"
                    value={supplierForm.company_name}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, company_name: e.target.value })
                    }
                    disabled={savingSupplier}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierContact">
                  <Form.Label className="fw-semibold">Contact Person</Form.Label>
                  <Form.Control
                    type="text"
                    value={supplierForm.contact_person}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, contact_person: e.target.value })
                    }
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierPhone">
                  <Form.Label className="fw-semibold">Phone</Form.Label>
                  <Form.Control
                    type="text"
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierEmail">
                  <Form.Label className="fw-semibold">Email</Form.Label>
                  <Form.Control
                    type="email"
                    value={supplierForm.email}
                    onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierTaxNo">
                  <Form.Label className="fw-semibold">GST / Tax Reg No</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={50}
                    value={supplierForm.tax_reg_no}
                    onChange={(e) =>
                      setSupplierForm({
                        ...supplierForm,
                        tax_reg_no: e.target.value.toUpperCase(),
                      })
                    }
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierPanNo">
                  <Form.Label className="fw-semibold">PAN No</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={30}
                    placeholder="e.g. ABCDE1234F"
                    value={supplierForm.pan_no}
                    onChange={(e) =>
                      setSupplierForm({
                        ...supplierForm,
                        pan_no: e.target.value.toUpperCase(),
                      })
                    }
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierPaymentTerms">
                  <Form.Label className="fw-semibold">Payment Terms (Days)</Form.Label>
                  <Form.Control
                    type="number"
                    min="0"
                    step="1"
                    value={supplierForm.payment_terms_days}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, payment_terms_days: e.target.value })
                    }
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierBankAccount">
                  <Form.Label className="fw-semibold">Bank Account No</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={60}
                    placeholder="Account number"
                    value={supplierForm.bank_account_no}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, bank_account_no: e.target.value })
                    }
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalSupplierBankIfsc">
                  <Form.Label className="fw-semibold">Bank IFSC Code</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={30}
                    placeholder="e.g. SBIN0001234"
                    value={supplierForm.bank_ifsc_code}
                    onChange={(e) =>
                      setSupplierForm({
                        ...supplierForm,
                        bank_ifsc_code: e.target.value.toUpperCase(),
                      })
                    }
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
              {supplierForm.id && (
                <Col md={6}>
                  <Form.Group controlId="modalSupplierStatus">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <AppSelect
                      id="modalSupplierStatus"
                      options={MASTER_STATUS_OPTIONS}
                      value={findSelectOption(MASTER_STATUS_OPTIONS, String(supplierForm.status))}
                      onChange={(opt) =>
                        setSupplierForm({
                          ...supplierForm,
                          status: opt ? Number(opt.value) : 1,
                        })
                      }
                      isSearchable={false}
                      isClearable={false}
                      isDisabled={savingSupplier}
                    />
                  </Form.Group>
                </Col>
              )}
              <Col md={12}>
                <Form.Group controlId="modalSupplierBillingAddress">
                  <Form.Label className="fw-semibold">Billing Address</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    placeholder="Full billing address..."
                    value={supplierForm.billing_address}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, billing_address: e.target.value })
                    }
                    disabled={savingSupplier}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeSupplierModal}
              disabled={savingSupplier}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingSupplier}>
              {savingSupplier && <Spinner animation="border" size="sm" className="me-2" />}
              {supplierForm.id ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default InventoryMasters;
