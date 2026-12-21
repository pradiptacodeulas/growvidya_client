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
  fetchInventoryStoreTypesApi,
  createInventoryStoreTypeApi,
  updateInventoryStoreTypeApi,
  deleteInventoryStoreTypeApi,
  fetchInventoryStoreKeepersApi,
  fetchInventoryStoresApi,
  createInventoryStoreApi,
  updateInventoryStoreApi,
  deleteInventoryStoreApi,
  fetchInventoryItemTypesApi,
  createInventoryItemTypeApi,
  updateInventoryItemTypeApi,
  deleteInventoryItemTypeApi,
  fetchInventoryCategoriesApi,
  createInventoryCategoryApi,
  updateInventoryCategoryApi,
  deleteInventoryCategoryApi,
  fetchInventoryUnitsApi,
  createInventoryUnitApi,
  updateInventoryUnitApi,
  deleteInventoryUnitApi,
  fetchInventorySettingsApi,
  updateInventorySettingsApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';

const TAB_ROUTES = {
  store_types: '/admin/inventory/store-types',
  stores: '/admin/inventory/stores',
  item_types: '/admin/inventory/item-types',
  categories: '/admin/inventory/categories',
  units: '/admin/inventory/units',
  settings: '/admin/inventory/settings',
};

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

const INITIAL_STORE_TYPE_FORM = {
  id: null,
  type_code: '',
  type_name: '',
  description: '',
  status: 1,
};

const INITIAL_ITEM_TYPE_FORM = {
  id: null,
  type_code: '',
  type_name: '',
  is_returnable_default: 0,
  description: '',
  status: 1,
};

const MASTER_STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const INITIAL_CATEGORY_FORM = {
  id: null,
  category_code: '',
  category_name: '',
  default_item_type_id: '',
  _currentDefaultItemTypeLabel: '',
  description: '',
  status: 1,
};

const INITIAL_UNIT_FORM = {
  id: null,
  unit_name: '',
  unit_symbol: '',
  allow_decimal: 0,
  status: 1,
};

const InventorySetupAndRules = ({ defaultTab = 'store_types' }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const resolveTabFromPath = useCallback(
    (pathname) => {
      if (pathname.includes('/inventory/stores')) return 'stores';
      if (pathname.includes('/inventory/item-types')) return 'item_types';
      if (pathname.includes('/inventory/categories')) return 'categories';
      if (pathname.includes('/inventory/units')) return 'units';
      if (pathname.includes('/inventory/settings')) return 'settings';
      if (pathname.includes('/inventory/store-types')) return 'store_types';
      return defaultTab || 'store_types';
    },
    [defaultTab]
  );

  const [activeTab, setActiveTab] = useState(() => resolveTabFromPath(location.pathname));
  const [branchVersion, setBranchVersion] = useState(0);

  // Shared schema options
  const [dbOptions, setDbOptions] = useState({
    valuationMethods: [],
  });
  const [activeStoreTypesLookup, setActiveStoreTypesLookup] = useState([]);
  const [activeItemTypesLookup, setActiveItemTypesLookup] = useState([]);
  const [storeKeepers, setStoreKeepers] = useState([]);

  // Tab 1: Store Types state
  const [storeTypes, setStoreTypes] = useState([]);
  const [storeTypesPagination, setStoreTypesPagination] = useState(EMPTY_PAGINATION);
  const [storeTypesLoading, setStoreTypesLoading] = useState(false);
  const [storeTypePage, setStoreTypePage] = useState(1);
  const [storeTypeLimit, setStoreTypeLimit] = useState(10);
  const [storeTypeSearch, setStoreTypeSearch] = useState('');
  const [debouncedStoreTypeSearch, setDebouncedStoreTypeSearch] = useState('');
  const [showStoreTypeModal, setShowStoreTypeModal] = useState(false);
  const [storeTypeForm, setStoreTypeForm] = useState(INITIAL_STORE_TYPE_FORM);
  const [savingStoreType, setSavingStoreType] = useState(false);
  const storeTypeReqSeq = useRef(0);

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

  // Tab 1b: Item Types state
  const [itemTypes, setItemTypes] = useState([]);
  const [itemTypesPagination, setItemTypesPagination] = useState(EMPTY_PAGINATION);
  const [itemTypesLoading, setItemTypesLoading] = useState(false);
  const [itemTypePage, setItemTypePage] = useState(1);
  const [itemTypeLimit, setItemTypeLimit] = useState(10);
  const [itemTypeSearch, setItemTypeSearch] = useState('');
  const [debouncedItemTypeSearch, setDebouncedItemTypeSearch] = useState('');
  const [showItemTypeModal, setShowItemTypeModal] = useState(false);
  const [itemTypeForm, setItemTypeForm] = useState(INITIAL_ITEM_TYPE_FORM);
  const [savingItemType, setSavingItemType] = useState(false);
  const itemTypeReqSeq = useRef(0);

  // Tab 2: Categories state
  const [categories, setCategories] = useState([]);
  const [categoriesPagination, setCategoriesPagination] = useState(EMPTY_PAGINATION);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoryPage, setCategoryPage] = useState(1);
  const [categoryLimit, setCategoryLimit] = useState(10);
  const [categorySearch, setCategorySearch] = useState('');
  const [debouncedCategorySearch, setDebouncedCategorySearch] = useState('');
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [catForm, setCatForm] = useState(INITIAL_CATEGORY_FORM);
  const [savingCategory, setSavingCategory] = useState(false);
  const categoryReqSeq = useRef(0);

  // Tab 3: Units state
  const [units, setUnits] = useState([]);
  const [unitsPagination, setUnitsPagination] = useState(EMPTY_PAGINATION);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(1);
  const [unitLimit, setUnitLimit] = useState(10);
  const [unitSearch, setUnitSearch] = useState('');
  const [debouncedUnitSearch, setDebouncedUnitSearch] = useState('');
  const [showUnitModal, setShowUnitModal] = useState(false);
  const [unitForm, setUnitForm] = useState(INITIAL_UNIT_FORM);
  const [savingUnit, setSavingUnit] = useState(false);
  const unitReqSeq = useRef(0);

  // Tab 4: Branch Inventory Settings state
  const [settings, setSettings] = useState(null);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const settingsReqSeq = useRef(0);

  const storeTypeOptions = useMemo(() => {
    const base = (activeStoreTypesLookup || []).map((st) => ({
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
  }, [activeStoreTypesLookup, storeForm.id, storeForm.store_type_id, storeForm._currentStoreTypeLabel]);

  const storeKeeperOptions = useMemo(
    () =>
      (storeKeepers || []).map((k) => ({
        value: String(k.id),
        label: k.email ? `${k.name} (${k.email})` : k.name,
      })),
    [storeKeepers]
  );

  const categoryItemTypeOptions = useMemo(() => {
    const base = (activeItemTypesLookup || []).map((opt) => ({
      value: String(opt.id),
      label: opt.type_name,
    }));
    if (
      catForm.id &&
      catForm.default_item_type_id &&
      !base.some((o) => o.value === String(catForm.default_item_type_id))
    ) {
      base.push({
        value: String(catForm.default_item_type_id),
        label: `${catForm._currentDefaultItemTypeLabel || `Type #${catForm.default_item_type_id}`} (Inactive)`,
        isDisabled: true,
      });
    }
    return base;
  }, [activeItemTypesLookup, catForm.id, catForm.default_item_type_id, catForm._currentDefaultItemTypeLabel]);

  const valuationMethodOptions = useMemo(
    () =>
      (dbOptions.valuationMethods || []).map((opt) => ({
        value: opt.code,
        label: opt.label,
      })),
    [dbOptions.valuationMethods]
  );

  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname, resolveTabFromPath]);

  useEffect(() => {
    const onBranchChange = () => {
      setStoreTypePage(1);
      setStorePage(1);
      setItemTypePage(1);
      setCategoryPage(1);
      setUnitPage(1);
      setBranchVersion((prev) => prev + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // Debounce search inputs (350ms) and reset page to 1
  useEffect(() => {
    const trimmed = storeTypeSearch.trim();
    if (trimmed === debouncedStoreTypeSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedStoreTypeSearch(trimmed);
      setStoreTypePage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [storeTypeSearch, debouncedStoreTypeSearch]);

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
    const trimmed = itemTypeSearch.trim();
    if (trimmed === debouncedItemTypeSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedItemTypeSearch(trimmed);
      setItemTypePage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [itemTypeSearch, debouncedItemTypeSearch]);

  useEffect(() => {
    const trimmed = categorySearch.trim();
    if (trimmed === debouncedCategorySearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedCategorySearch(trimmed);
      setCategoryPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [categorySearch, debouncedCategorySearch]);

  useEffect(() => {
    const trimmed = unitSearch.trim();
    if (trimmed === debouncedUnitSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedUnitSearch(trimmed);
      setUnitPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [unitSearch, debouncedUnitSearch]);

  // Load schema options & active lookups
  const loadDbOptions = useCallback(async () => {
    try {
      const [optRes, storeTypesRes, itemTypesRes, storeKeepersRes] = await Promise.all([
        fetchInventoryOptionsApi().catch(() => ({ data: null })),
        fetchInventoryStoreTypesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryItemTypesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryStoreKeepersApi().catch(() => ({ data: [] })),
      ]);
      if (optRes?.data) {
        setDbOptions(optRes.data);
      }
      setActiveStoreTypesLookup(unwrapListResponse(storeTypesRes));
      setActiveItemTypesLookup(unwrapListResponse(itemTypesRes));
      setStoreKeepers(unwrapListResponse(storeKeepersRes));
    } catch {
      // Non-blocking lookup
    }
  }, []);

  useEffect(() => {
    loadDbOptions();
  }, [loadDbOptions, branchVersion]);

  // Tab loaders with request-sequence guards
  const loadStoreTypes = useCallback(async () => {
    const seq = ++storeTypeReqSeq.current;
    try {
      setStoreTypesLoading(true);
      const res = await fetchInventoryStoreTypesApi({
        page: storeTypePage,
        limit: storeTypeLimit,
        search: debouncedStoreTypeSearch || undefined,
      });
      if (seq !== storeTypeReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, storeTypePage, storeTypeLimit);
      setStoreTypes(parsed.items);
      setStoreTypesPagination(parsed.pagination);
    } catch (err) {
      if (seq !== storeTypeReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load store types.'));
    } finally {
      if (seq === storeTypeReqSeq.current) {
        setStoreTypesLoading(false);
      }
    }
  }, [storeTypePage, storeTypeLimit, debouncedStoreTypeSearch]);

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

  const loadItemTypes = useCallback(async () => {
    const seq = ++itemTypeReqSeq.current;
    try {
      setItemTypesLoading(true);
      const res = await fetchInventoryItemTypesApi({
        page: itemTypePage,
        limit: itemTypeLimit,
        search: debouncedItemTypeSearch || undefined,
      });
      if (seq !== itemTypeReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, itemTypePage, itemTypeLimit);
      setItemTypes(parsed.items);
      setItemTypesPagination(parsed.pagination);
    } catch (err) {
      if (seq !== itemTypeReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load item types.'));
    } finally {
      if (seq === itemTypeReqSeq.current) {
        setItemTypesLoading(false);
      }
    }
  }, [itemTypePage, itemTypeLimit, debouncedItemTypeSearch]);

  const loadCategories = useCallback(async () => {
    const seq = ++categoryReqSeq.current;
    try {
      setCategoriesLoading(true);
      const res = await fetchInventoryCategoriesApi({
        page: categoryPage,
        limit: categoryLimit,
        search: debouncedCategorySearch || undefined,
      });
      if (seq !== categoryReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, categoryPage, categoryLimit);
      setCategories(parsed.items);
      setCategoriesPagination(parsed.pagination);
    } catch (err) {
      if (seq !== categoryReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load categories.'));
    } finally {
      if (seq === categoryReqSeq.current) {
        setCategoriesLoading(false);
      }
    }
  }, [categoryPage, categoryLimit, debouncedCategorySearch]);

  const loadUnits = useCallback(async () => {
    const seq = ++unitReqSeq.current;
    try {
      setUnitsLoading(true);
      const res = await fetchInventoryUnitsApi({
        page: unitPage,
        limit: unitLimit,
        search: debouncedUnitSearch || undefined,
      });
      if (seq !== unitReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, unitPage, unitLimit);
      setUnits(parsed.items);
      setUnitsPagination(parsed.pagination);
    } catch (err) {
      if (seq !== unitReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load units of measure.'));
    } finally {
      if (seq === unitReqSeq.current) {
        setUnitsLoading(false);
      }
    }
  }, [unitPage, unitLimit, debouncedUnitSearch]);

  const loadSettings = useCallback(async () => {
    const seq = ++settingsReqSeq.current;
    try {
      setSettingsLoading(true);
      const res = await fetchInventorySettingsApi();
      if (seq !== settingsReqSeq.current) return;
      if (res?.data) {
        setSettings(res.data);
        setSettingsMessage('');
      } else {
        setSettings(null);
        setSettingsMessage(
          res?.message ||
            'Please select a campus branch to view or edit branch inventory governance settings.'
        );
      }
    } catch (err) {
      if (seq !== settingsReqSeq.current) return;
      setSettings(null);
      setSettingsMessage('');
      toast.error(getApiErrorMessage(err, 'Failed to load branch inventory governance settings.'));
    } finally {
      if (seq === settingsReqSeq.current) {
        setSettingsLoading(false);
      }
    }
  }, []);

  // Fetch active tab data
  useEffect(() => {
    if (activeTab === 'store_types') {
      loadStoreTypes();
    }
  }, [activeTab, loadStoreTypes, branchVersion]);

  useEffect(() => {
    if (activeTab === 'stores') {
      loadStores();
    }
  }, [activeTab, loadStores, branchVersion]);

  useEffect(() => {
    if (activeTab === 'item_types') {
      loadItemTypes();
    }
  }, [activeTab, loadItemTypes, branchVersion]);

  useEffect(() => {
    if (activeTab === 'categories') {
      loadCategories();
    }
  }, [activeTab, loadCategories, branchVersion]);

  useEffect(() => {
    if (activeTab === 'units') {
      loadUnits();
    }
  }, [activeTab, loadUnits, branchVersion]);

  useEffect(() => {
    if (activeTab === 'settings') {
      loadSettings();
    }
  }, [activeTab, loadSettings, branchVersion]);

  const handleTabSelect = (key) => {
    if (!key) return;
    setActiveTab(key);
    const targetPath = TAB_ROUTES[key];
    if (targetPath && location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const isCurrentTabLoading =
    activeTab === 'store_types'
      ? storeTypesLoading
      : activeTab === 'stores'
      ? storesLoading
      : activeTab === 'item_types'
      ? itemTypesLoading
      : activeTab === 'categories'
      ? categoriesLoading
      : activeTab === 'units'
      ? unitsLoading
      : settingsLoading;

  const handleRefreshActiveTab = () => {
    loadDbOptions();
    if (activeTab === 'store_types') loadStoreTypes();
    else if (activeTab === 'stores') loadStores();
    else if (activeTab === 'item_types') loadItemTypes();
    else if (activeTab === 'categories') loadCategories();
    else if (activeTab === 'units') loadUnits();
    else if (activeTab === 'settings') loadSettings();
  };

  // Store Type Modal handlers
  const openCreateStoreTypeModal = () => {
    setStoreTypeForm(INITIAL_STORE_TYPE_FORM);
    setShowStoreTypeModal(true);
  };

  const openEditStoreTypeModal = (st) => {
    setStoreTypeForm({
      id: st.id,
      type_code: st.type_code || '',
      type_name: st.type_name || '',
      description: st.description || '',
      status: Number(st.status) === 2 ? 2 : 1,
    });
    setShowStoreTypeModal(true);
  };

  const closeStoreTypeModal = () => {
    if (savingStoreType) return;
    setShowStoreTypeModal(false);
    setStoreTypeForm(INITIAL_STORE_TYPE_FORM);
  };

  const handleSaveStoreType = async (e) => {
    e.preventDefault();
    try {
      setSavingStoreType(true);
      const payload = {
        type_code: storeTypeForm.type_code.trim(),
        type_name: storeTypeForm.type_name.trim(),
        description: storeTypeForm.description.trim(),
        status: Number(storeTypeForm.status) === 2 ? 2 : 1,
      };
      if (storeTypeForm.id) {
        await updateInventoryStoreTypeApi(storeTypeForm.id, payload);
        toast.success('Store type updated.');
      } else {
        await createInventoryStoreTypeApi(payload);
        toast.success('Store type created.');
      }
      setShowStoreTypeModal(false);
      setStoreTypeForm(INITIAL_STORE_TYPE_FORM);
      loadStoreTypes();
      loadDbOptions();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save store type.'));
    } finally {
      setSavingStoreType(false);
    }
  };

  const handleDeleteStoreType = async (st) => {
    const ok = await confirmAction({
      title: 'Delete Store Type',
      message: `Are you sure you want to delete store type "${st.type_name}" (${st.type_code})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await deleteInventoryStoreTypeApi(st.id);
      toast.success('Store type deleted.');
      if (storeTypes.length === 1 && storeTypePage > 1) {
        setStoreTypePage((prev) => prev - 1);
      } else {
        loadStoreTypes();
      }
      loadDbOptions();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete store type.'));
    }
  };

  // Campus Store Modal & CRUD handlers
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

  // Item Type Modal handlers
  const openCreateItemTypeModal = () => {
    setItemTypeForm(INITIAL_ITEM_TYPE_FORM);
    setShowItemTypeModal(true);
  };

  const openEditItemTypeModal = (it) => {
    setItemTypeForm({
      id: it.id,
      type_code: it.type_code || '',
      type_name: it.type_name || '',
      is_returnable_default: Number(it.is_returnable_default) === 1 ? 1 : 0,
      description: it.description || '',
      status: Number(it.status) === 2 ? 2 : 1,
    });
    setShowItemTypeModal(true);
  };

  const closeItemTypeModal = () => {
    if (savingItemType) return;
    setShowItemTypeModal(false);
    setItemTypeForm(INITIAL_ITEM_TYPE_FORM);
  };

  const handleSaveItemType = async (e) => {
    e.preventDefault();
    try {
      setSavingItemType(true);
      const payload = {
        type_code: itemTypeForm.type_code.trim(),
        type_name: itemTypeForm.type_name.trim(),
        is_returnable_default: itemTypeForm.is_returnable_default ? 1 : 0,
        description: itemTypeForm.description.trim(),
        status: Number(itemTypeForm.status) === 2 ? 2 : 1,
      };
      if (itemTypeForm.id) {
        await updateInventoryItemTypeApi(itemTypeForm.id, payload);
        toast.success('Item type updated.');
      } else {
        await createInventoryItemTypeApi(payload);
        toast.success('Item type created.');
      }
      setShowItemTypeModal(false);
      setItemTypeForm(INITIAL_ITEM_TYPE_FORM);
      loadItemTypes();
      loadDbOptions();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save item type.'));
    } finally {
      setSavingItemType(false);
    }
  };

  const handleDeleteItemType = async (it) => {
    const ok = await confirmAction({
      title: 'Delete Item Type',
      message: `Are you sure you want to delete item type "${it.type_name}" (${it.type_code})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await deleteInventoryItemTypeApi(it.id);
      toast.success('Item type deleted.');
      if (itemTypes.length === 1 && itemTypePage > 1) {
        setItemTypePage((prev) => prev - 1);
      } else {
        loadItemTypes();
      }
      loadDbOptions();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete item type.'));
    }
  };

  // Category Modal handlers
  const openCreateCategoryModal = () => {
    setCatForm(INITIAL_CATEGORY_FORM);
    setShowCategoryModal(true);
  };

  const openEditCategoryModal = (c) => {
    setCatForm({
      id: c.id,
      category_code: c.category_code || '',
      category_name: c.category_name || '',
      default_item_type_id: c.default_item_type_id ? String(c.default_item_type_id) : '',
      _currentDefaultItemTypeLabel: c.default_item_type_name || c.default_item_type || '',
      description: c.description || '',
      status: Number(c.status) === 2 ? 2 : 1,
    });
    setShowCategoryModal(true);
  };

  const closeCategoryModal = () => {
    if (savingCategory) return;
    setShowCategoryModal(false);
    setCatForm(INITIAL_CATEGORY_FORM);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    try {
      setSavingCategory(true);
      const payload = {
        category_code: catForm.category_code.trim(),
        category_name: catForm.category_name.trim(),
        default_item_type_id: catForm.default_item_type_id
          ? Number(catForm.default_item_type_id)
          : null,
        description: catForm.description.trim(),
        status: Number(catForm.status) === 2 ? 2 : 1,
      };
      if (catForm.id) {
        await updateInventoryCategoryApi(catForm.id, payload);
        toast.success('Category updated.');
      } else {
        await createInventoryCategoryApi(payload);
        toast.success('Category created.');
      }
      setShowCategoryModal(false);
      setCatForm(INITIAL_CATEGORY_FORM);
      loadCategories();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save category.'));
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (c) => {
    const ok = await confirmAction({
      title: 'Delete Category',
      message: `Are you sure you want to delete category "${c.category_name}" (${c.category_code})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await deleteInventoryCategoryApi(c.id);
      toast.success('Category deleted.');
      if (categories.length === 1 && categoryPage > 1) {
        setCategoryPage((prev) => prev - 1);
      } else {
        loadCategories();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete category.'));
    }
  };

  // Unit Modal handlers
  const openCreateUnitModal = () => {
    setUnitForm(INITIAL_UNIT_FORM);
    setShowUnitModal(true);
  };

  const openEditUnitModal = (u) => {
    setUnitForm({
      id: u.id,
      unit_name: u.unit_name || '',
      unit_symbol: u.unit_symbol || '',
      allow_decimal: Number(u.allow_decimal) === 1 ? 1 : 0,
      status: Number(u.status) === 2 ? 2 : 1,
    });
    setShowUnitModal(true);
  };

  const closeUnitModal = () => {
    if (savingUnit) return;
    setShowUnitModal(false);
    setUnitForm(INITIAL_UNIT_FORM);
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    try {
      setSavingUnit(true);
      const payload = {
        unit_name: unitForm.unit_name.trim(),
        unit_symbol: unitForm.unit_symbol.trim(),
        allow_decimal: unitForm.allow_decimal ? 1 : 0,
        status: Number(unitForm.status) === 2 ? 2 : 1,
      };
      if (unitForm.id) {
        await updateInventoryUnitApi(unitForm.id, payload);
        toast.success('UOM updated.');
      } else {
        await createInventoryUnitApi(payload);
        toast.success('UOM created.');
      }
      setShowUnitModal(false);
      setUnitForm(INITIAL_UNIT_FORM);
      loadUnits();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save unit of measure.'));
    } finally {
      setSavingUnit(false);
    }
  };

  const handleDeleteUnit = async (u) => {
    const ok = await confirmAction({
      title: 'Delete Unit of Measure',
      message: `Are you sure you want to delete unit "${u.unit_name}" (${u.unit_symbol})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await deleteInventoryUnitApi(u.id);
      toast.success('Unit deleted.');
      if (units.length === 1 && unitPage > 1) {
        setUnitPage((prev) => prev - 1);
      } else {
        loadUnits();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete unit.'));
    }
  };

  // Settings submit handler
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      const res = await updateInventorySettingsApi(settings);
      if (res?.data) setSettings(res.data);
      toast.success('Branch inventory settings saved.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update branch inventory settings.'));
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Inventory Setup</h3>
        </Col>
        <Col xs="auto">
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
        </Col>
      </Row>

      <Tabs
        id="inventory-setup-tabs"
        activeKey={activeTab}
        onSelect={handleTabSelect}
        className="mb-3"
      >
        {/* TAB 1: STORE TYPES */}
        <Tab eventKey="store_types" title="Store Types">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Campus Store Types
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search store types..."
                    value={storeTypeSearch}
                    onChange={(e) => setStoreTypeSearch(e.target.value)}
                  />
                  {storeTypeSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setStoreTypeSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <Button variant="primary" onClick={openCreateStoreTypeModal}>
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
                    <th>Type Name</th>
                    <th>Status</th>
                    <th>Description</th>
                    <th className="text-center">Stores</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {storeTypesLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading store types...
                      </td>
                    </tr>
                  ) : storeTypes.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        {debouncedStoreTypeSearch
                          ? 'No store types match your search.'
                          : 'No store types configured yet.'}
                      </td>
                    </tr>
                  ) : (
                    storeTypes.map((st) => (
                      <tr key={st.id}>
                        <td className="fw-semibold text-primary">{st.type_code}</td>
                        <td className="fw-bold text-dark">{st.type_name}</td>
                        <td>
                          {Number(st.status) === 2 ? (
                            <Badge bg="danger">Inactive</Badge>
                          ) : (
                            <Badge bg="success">Active</Badge>
                          )}
                        </td>
                        <td className="text-muted small">{st.description || '—'}</td>
                        <td className="text-center">
                          <Badge bg="light" text="dark" className="border">
                            {st.store_count || 0}
                          </Badge>
                        </td>
                        <td className="text-end">
                          <Stack direction="horizontal" gap={1} className="justify-content-end">
                            <Button
                              type="button"
                              variant="outline-secondary"
                              size="sm"
                              title="Edit Store Type"
                              onClick={() => openEditStoreTypeModal(st)}
                            >
                              <i className="ti ti-edit"></i>
                            </Button>
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              title="Delete Store Type"
                              onClick={() => handleDeleteStoreType(st)}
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
              page={storeTypesPagination.page}
              limit={storeTypesPagination.limit}
              total={storeTypesPagination.total}
              totalPages={storeTypesPagination.totalPages}
              onPageChange={setStoreTypePage}
              onLimitChange={(newLimit) => {
                setStoreTypeLimit(newLimit);
                setStoreTypePage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="store types"
              loading={storeTypesLoading}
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

        {/* TAB 2: ITEM TYPES */}
        <Tab eventKey="item_types" title="Item Types">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Inventory Item Types
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search item types..."
                    value={itemTypeSearch}
                    onChange={(e) => setItemTypeSearch(e.target.value)}
                  />
                  {itemTypeSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setItemTypeSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <Button variant="primary" onClick={openCreateItemTypeModal}>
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
                    <th>Type Name</th>
                    <th>Returnable Default</th>
                    <th>Status</th>
                    <th>Description</th>
                    <th className="text-center">Items</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {itemTypesLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading item types...
                      </td>
                    </tr>
                  ) : itemTypes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        {debouncedItemTypeSearch
                          ? 'No item types match your search.'
                          : 'No item types configured yet. Click "Add" to add types such as Consumable, Returnable, Salable, Non-Consumable, Fixed Asset, or Repairable.'}
                      </td>
                    </tr>
                  ) : (
                    itemTypes.map((it) => (
                      <tr key={it.id}>
                        <td className="fw-semibold text-primary">{it.type_code}</td>
                        <td className="fw-bold text-dark">{it.type_name}</td>
                        <td>
                          {Number(it.is_returnable_default) === 1 ? (
                            <Badge bg="info" text="dark">
                              Returnable
                            </Badge>
                          ) : (
                            <Badge bg="light" text="dark" className="border">
                              Standard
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
                        <td className="text-muted small">{it.description || '—'}</td>
                        <td className="text-center">
                          <Badge bg="light" text="dark" className="border">
                            {it.item_count || 0}
                          </Badge>
                        </td>
                        <td className="text-end">
                          <Stack direction="horizontal" gap={1} className="justify-content-end">
                            <Button
                              type="button"
                              variant="outline-secondary"
                              size="sm"
                              title="Edit Item Type"
                              onClick={() => openEditItemTypeModal(it)}
                            >
                              <i className="ti ti-edit"></i>
                            </Button>
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              title="Delete Item Type"
                              onClick={() => handleDeleteItemType(it)}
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
              page={itemTypesPagination.page}
              limit={itemTypesPagination.limit}
              total={itemTypesPagination.total}
              totalPages={itemTypesPagination.totalPages}
              onPageChange={setItemTypePage}
              onLimitChange={(newLimit) => {
                setItemTypeLimit(newLimit);
                setItemTypePage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="item types"
              loading={itemTypesLoading}
            />
          </Card>
        </Tab>

        {/* TAB 3: CATEGORIES */}
        <Tab eventKey="categories" title="Categories">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Item Categories
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search categories..."
                    value={categorySearch}
                    onChange={(e) => setCategorySearch(e.target.value)}
                  />
                  {categorySearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setCategorySearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <Button variant="primary" onClick={openCreateCategoryModal}>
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
                    <th>Category Name</th>
                    <th>Default Type</th>
                    <th>Status</th>
                    <th>Description</th>
                    <th className="text-center">Items</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {categoriesLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading categories...
                      </td>
                    </tr>
                  ) : categories.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        {debouncedCategorySearch
                          ? 'No categories match your search.'
                          : 'No categories configured yet.'}
                      </td>
                    </tr>
                  ) : (
                    categories.map((c) => (
                      <tr key={c.id}>
                        <td className="fw-semibold text-primary">{c.category_code}</td>
                        <td className="fw-bold text-dark">{c.category_name}</td>
                        <td>
                          {c.default_item_type_name || c.default_item_type ? (
                            <Badge bg="light" text="dark" className="border">
                              {c.default_item_type_name || c.default_item_type}
                            </Badge>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td>
                          {Number(c.status) === 2 ? (
                            <Badge bg="danger">Inactive</Badge>
                          ) : (
                            <Badge bg="success">Active</Badge>
                          )}
                        </td>
                        <td className="text-muted small">{c.description || '—'}</td>
                        <td className="text-center">
                          <Badge bg="light" text="dark" className="border">
                            {c.item_count || 0}
                          </Badge>
                        </td>
                        <td className="text-end">
                          <Stack direction="horizontal" gap={1} className="justify-content-end">
                            <Button
                              type="button"
                              variant="outline-secondary"
                              size="sm"
                              title="Edit Category"
                              onClick={() => openEditCategoryModal(c)}
                            >
                              <i className="ti ti-edit"></i>
                            </Button>
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              title="Delete Category"
                              onClick={() => handleDeleteCategory(c)}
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
              page={categoriesPagination.page}
              limit={categoriesPagination.limit}
              total={categoriesPagination.total}
              totalPages={categoriesPagination.totalPages}
              onPageChange={setCategoryPage}
              onLimitChange={(newLimit) => {
                setCategoryLimit(newLimit);
                setCategoryPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="categories"
              loading={categoriesLoading}
            />
          </Card>
        </Tab>

        {/* TAB 3: UNITS OF MEASURE */}
        <Tab eventKey="units" title="Units / UOM">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Units of Measure (UOM)
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search units..."
                    value={unitSearch}
                    onChange={(e) => setUnitSearch(e.target.value)}
                  />
                  {unitSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setUnitSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <Button variant="primary" onClick={openCreateUnitModal}>
                  <i className="ti ti-plus me-1"></i>
                  Add
                </Button>
              </Stack>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Symbol</th>
                    <th>Unit Name</th>
                    <th>Decimal Allowed</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {unitsLoading ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading units of measure...
                      </td>
                    </tr>
                  ) : units.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-muted">
                        {debouncedUnitSearch
                          ? 'No units match your search.'
                          : 'No units of measure configured yet.'}
                      </td>
                    </tr>
                  ) : (
                    units.map((u) => (
                      <tr key={u.id}>
                        <td className="fw-bold text-primary">{u.unit_symbol}</td>
                        <td className="fw-semibold text-dark">{u.unit_name}</td>
                        <td>
                          {Number(u.allow_decimal) === 1 ? (
                            <Badge bg="info" text="dark">
                              Yes (Decimals)
                            </Badge>
                          ) : (
                            <Badge bg="light" text="dark" className="border">
                              Whole Numbers
                            </Badge>
                          )}
                        </td>
                        <td>
                          {Number(u.status) === 2 ? (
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
                              title="Edit Unit"
                              onClick={() => openEditUnitModal(u)}
                            >
                              <i className="ti ti-edit"></i>
                            </Button>
                            <Button
                              type="button"
                              variant="outline-danger"
                              size="sm"
                              title="Delete Unit"
                              onClick={() => handleDeleteUnit(u)}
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
              page={unitsPagination.page}
              limit={unitsPagination.limit}
              total={unitsPagination.total}
              totalPages={unitsPagination.totalPages}
              onPageChange={setUnitPage}
              onLimitChange={(newLimit) => {
                setUnitLimit(newLimit);
                setUnitPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="units"
              loading={unitsLoading}
            />
          </Card>
        </Tab>

        {/* TAB 4: BRANCH INVENTORY RULES & PREFIXES */}
        <Tab eventKey="settings" title="Branch Rules & Prefixes">
          {settings ? (
            <Card className="shadow-sm">
              <Card.Header className="bg-white py-3">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Branch Inventory &amp; Asset Governance Settings
                </Card.Title>
              </Card.Header>
              <Card.Body>
                <Form onSubmit={handleSaveSettings}>
                  <h6 className="fw-bold text-muted mb-3">Valuation &amp; Approval Rules</h6>
                  <Row className="g-3 mb-4">
                    <Col md={6}>
                      <Form.Group controlId="settingsValuationMethod">
                        <Form.Label>Stock Valuation Method</Form.Label>
                        <AppSelect
                          id="settingsValuationMethod"
                          options={valuationMethodOptions}
                          value={findSelectOption(
                            valuationMethodOptions,
                            settings.valuation_method || 'WEIGHTED_AVG'
                          )}
                          onChange={(opt) =>
                            setSettings({
                              ...settings,
                              valuation_method: opt ? opt.value : 'WEIGHTED_AVG',
                            })
                          }
                          isSearchable={false}
                          isClearable={false}
                          isDisabled={savingSettings}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="settingsPoAutoApprove">
                        <Form.Label>PO Auto-Approve Limit (₹)</Form.Label>
                        <Form.Control
                          type="number"
                          step="0.01"
                          min={0}
                          value={settings.po_auto_approve_limit ?? 0}
                          disabled={savingSettings}
                          onChange={(e) =>
                            setSettings({ ...settings, po_auto_approve_limit: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  <h6 className="fw-bold text-muted mb-3">Voucher &amp; Transaction Prefixes</h6>
                  <Row className="g-3 mb-4">
                    <Col sm={6} lg={3}>
                      <Form.Group controlId="settingsPoPrefix">
                        <Form.Label>PO Prefix</Form.Label>
                        <Form.Control
                          type="text"
                          value={settings.po_prefix || 'PO'}
                          disabled={savingSettings}
                          onChange={(e) => setSettings({ ...settings, po_prefix: e.target.value })}
                        />
                      </Form.Group>
                    </Col>
                    <Col sm={6} lg={3}>
                      <Form.Group controlId="settingsGrnPrefix">
                        <Form.Label>GRN Prefix</Form.Label>
                        <Form.Control
                          type="text"
                          value={settings.grn_prefix || 'GRN'}
                          disabled={savingSettings}
                          onChange={(e) => setSettings({ ...settings, grn_prefix: e.target.value })}
                        />
                      </Form.Group>
                    </Col>
                    <Col sm={6} lg={3}>
                      <Form.Group controlId="settingsIssuePrefix">
                        <Form.Label>Issue Prefix</Form.Label>
                        <Form.Control
                          type="text"
                          value={settings.issue_prefix || 'ISS'}
                          disabled={savingSettings}
                          onChange={(e) =>
                            setSettings({ ...settings, issue_prefix: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                    <Col sm={6} lg={3}>
                      <Form.Group controlId="settingsTransferPrefix">
                        <Form.Label>Transfer Prefix</Form.Label>
                        <Form.Control
                          type="text"
                          value={settings.transfer_prefix || 'TRF'}
                          disabled={savingSettings}
                          onChange={(e) =>
                            setSettings({ ...settings, transfer_prefix: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  <h6 className="fw-bold text-muted mb-3">Billing &amp; Clearance Rules</h6>
                  <Row className="g-3 mb-4">
                    <Col md={6}>
                      <Form.Check
                        type="switch"
                        id="chkAutoInv"
                        checked={Number(settings.auto_create_student_invoice) === 1}
                        disabled={savingSettings}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            auto_create_student_invoice: e.target.checked ? 1 : 0,
                          })
                        }
                        label="Automatically generate a 1:1 Fee Invoice when issuing chargeable kits/items to students"
                      />
                    </Col>
                    <Col md={6}>
                      <Form.Check
                        type="switch"
                        id="chkBlockTc"
                        checked={Number(settings.block_tc_on_unreturned_asset) === 1}
                        disabled={savingSettings}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            block_tc_on_unreturned_asset: e.target.checked ? 1 : 0,
                          })
                        }
                        label="Block Student Transfer Certificate (TC) generation if unreturned assets or unpaid kit invoices exist"
                      />
                    </Col>
                  </Row>

                  <div className="d-flex justify-content-end">
                    <Button type="submit" variant="primary" disabled={savingSettings}>
                      {savingSettings && <Spinner animation="border" size="sm" className="me-2" />}
                      Save Branch Inventory Rules
                    </Button>
                  </div>
                </Form>
              </Card.Body>
            </Card>
          ) : (
            <Card className="shadow-sm">
              <Card.Body className="text-center py-4 text-muted">
                {settingsLoading ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Loading branch inventory governance settings...
                  </>
                ) : (
                  settingsMessage || 'Inventory governance settings are unavailable.'
                )}
              </Card.Body>
            </Card>
          )}
        </Tab>
      </Tabs>

      {/* STORE TYPE MODAL */}
      <Modal show={showStoreTypeModal} onHide={closeStoreTypeModal} centered>
        <Form onSubmit={handleSaveStoreType}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold">
              {storeTypeForm.id ? 'Edit Store Type' : 'Add Store Type'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="modalStoreTypeCode">
              <Form.Label className="fw-semibold">
                Type Code <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. SPORTS_ROOM"
                value={storeTypeForm.type_code}
                onChange={(e) =>
                  setStoreTypeForm({ ...storeTypeForm, type_code: e.target.value })
                }
                disabled={savingStoreType}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalStoreTypeName">
              <Form.Label className="fw-semibold">
                Type Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Sports Equipment Room"
                value={storeTypeForm.type_name}
                onChange={(e) =>
                  setStoreTypeForm({ ...storeTypeForm, type_name: e.target.value })
                }
                disabled={savingStoreType}
                required
              />
            </Form.Group>

            <Form.Group className={storeTypeForm.id ? 'mb-3' : undefined} controlId="modalStoreTypeDescription">
              <Form.Label className="fw-semibold">Description</Form.Label>
              <Form.Control
                as="textarea"
                rows={2}
                placeholder="Optional description..."
                value={storeTypeForm.description}
                onChange={(e) =>
                  setStoreTypeForm({ ...storeTypeForm, description: e.target.value })
                }
                disabled={savingStoreType}
              />
            </Form.Group>

            {storeTypeForm.id && (
              <Form.Group controlId="modalStoreTypeStatus">
                <Form.Label className="fw-semibold">Status</Form.Label>
                <AppSelect
                  id="modalStoreTypeStatus"
                  options={MASTER_STATUS_OPTIONS}
                  value={findSelectOption(MASTER_STATUS_OPTIONS, String(storeTypeForm.status))}
                  onChange={(opt) =>
                    setStoreTypeForm({
                      ...storeTypeForm,
                      status: opt ? Number(opt.value) : 1,
                    })
                  }
                  isSearchable={false}
                  isClearable={false}
                  isDisabled={savingStoreType}
                />
              </Form.Group>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeStoreTypeModal}
              disabled={savingStoreType}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingStoreType}>
              {savingStoreType && <Spinner animation="border" size="sm" className="me-2" />}
              {storeTypeForm.id ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ITEM TYPE MODAL */}
      <Modal show={showItemTypeModal} onHide={closeItemTypeModal} centered>
        <Form onSubmit={handleSaveItemType}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold">
              {itemTypeForm.id ? 'Edit Item Type' : 'Add Item Type'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="modalItemTypeCode">
              <Form.Label>
                Type Code <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. CONSUMABLE, FIXED_ASSET"
                value={itemTypeForm.type_code}
                onChange={(e) =>
                  setItemTypeForm({ ...itemTypeForm, type_code: e.target.value.toUpperCase() })
                }
                disabled={savingItemType}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalItemTypeName">
              <Form.Label>
                Type Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Consumable, Returnable, Fixed Asset"
                value={itemTypeForm.type_name}
                onChange={(e) =>
                  setItemTypeForm({ ...itemTypeForm, type_name: e.target.value })
                }
                disabled={savingItemType}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalItemTypeDescription">
              <Form.Label>Description</Form.Label>
              <Form.Control
                as="textarea"
                rows={2}
                placeholder="Optional description..."
                value={itemTypeForm.description}
                onChange={(e) =>
                  setItemTypeForm({ ...itemTypeForm, description: e.target.value })
                }
                disabled={savingItemType}
              />
            </Form.Group>

            {itemTypeForm.id && (
              <Form.Group className="mb-3" controlId="modalItemTypeStatus">
                <Form.Label>Status</Form.Label>
                <AppSelect
                  id="modalItemTypeStatus"
                  options={MASTER_STATUS_OPTIONS}
                  value={findSelectOption(MASTER_STATUS_OPTIONS, String(itemTypeForm.status))}
                  onChange={(opt) =>
                    setItemTypeForm({
                      ...itemTypeForm,
                      status: opt ? Number(opt.value) : 1,
                    })
                  }
                  isSearchable={false}
                  isClearable={false}
                  isDisabled={savingItemType}
                />
              </Form.Group>
            )}

            <Form.Check
              type="switch"
              id="modalItemTypeReturnable"
              checked={Boolean(itemTypeForm.is_returnable_default)}
              onChange={(e) =>
                setItemTypeForm({
                  ...itemTypeForm,
                  is_returnable_default: e.target.checked ? 1 : 0,
                })
              }
              disabled={savingItemType}
              label="Mark items of this type as Returnable by default during issuance"
            />
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeItemTypeModal}
              disabled={savingItemType}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingItemType}>
              {savingItemType && <Spinner animation="border" size="sm" className="me-2" />}
              {itemTypeForm.id ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* CATEGORY MODAL */}
      <Modal show={showCategoryModal} onHide={closeCategoryModal} centered>
        <Form onSubmit={handleSaveCategory}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold">
              {catForm.id ? 'Edit Category' : 'Add Category'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="modalCatCode">
              <Form.Label className="fw-semibold">
                Category Code <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. STATIONERY"
                value={catForm.category_code}
                onChange={(e) => setCatForm({ ...catForm, category_code: e.target.value })}
                disabled={savingCategory}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalCatName">
              <Form.Label className="fw-semibold">
                Category Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Classroom Stationery"
                value={catForm.category_name}
                onChange={(e) => setCatForm({ ...catForm, category_name: e.target.value })}
                disabled={savingCategory}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalCatDefaultType">
              <Form.Label className="fw-semibold">Default Item Type</Form.Label>
              <AppSelect
                id="modalCatDefaultType"
                options={categoryItemTypeOptions}
                value={findSelectOption(categoryItemTypeOptions, catForm.default_item_type_id)}
                onChange={(opt) =>
                  setCatForm({
                    ...catForm,
                    default_item_type_id: opt ? opt.value : '',
                  })
                }
                placeholder="Select Item Type (Optional)"
                isClearable
                isDisabled={savingCategory}
              />
            </Form.Group>

            <Form.Group className={catForm.id ? 'mb-3' : undefined} controlId="modalCatDescription">
              <Form.Label className="fw-semibold">Description</Form.Label>
              <Form.Control
                as="textarea"
                rows={2}
                placeholder="Optional description..."
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                disabled={savingCategory}
              />
            </Form.Group>

            {catForm.id && (
              <Form.Group controlId="modalCatStatus">
                <Form.Label className="fw-semibold">Status</Form.Label>
                <AppSelect
                  id="modalCatStatus"
                  options={MASTER_STATUS_OPTIONS}
                  value={findSelectOption(MASTER_STATUS_OPTIONS, String(catForm.status))}
                  onChange={(opt) =>
                    setCatForm({
                      ...catForm,
                      status: opt ? Number(opt.value) : 1,
                    })
                  }
                  isSearchable={false}
                  isClearable={false}
                  isDisabled={savingCategory}
                />
              </Form.Group>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeCategoryModal}
              disabled={savingCategory}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingCategory}>
              {savingCategory && <Spinner animation="border" size="sm" className="me-2" />}
              {catForm.id ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* UNIT / UOM MODAL */}
      <Modal show={showUnitModal} onHide={closeUnitModal} centered>
        <Form onSubmit={handleSaveUnit}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold">
              {unitForm.id ? 'Edit Unit of Measure' : 'Add Unit of Measure'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="modalUnitName">
              <Form.Label className="fw-semibold">
                Unit Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Pieces, Kilograms, Liters"
                value={unitForm.unit_name}
                onChange={(e) => setUnitForm({ ...unitForm, unit_name: e.target.value })}
                disabled={savingUnit}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="modalUnitSymbol">
              <Form.Label className="fw-semibold">
                Unit Symbol <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. PCS, KG, L"
                value={unitForm.unit_symbol}
                onChange={(e) => setUnitForm({ ...unitForm, unit_symbol: e.target.value })}
                disabled={savingUnit}
                required
              />
            </Form.Group>

            {unitForm.id && (
              <Form.Group className="mb-3" controlId="modalUnitStatus">
                <Form.Label className="fw-semibold">Status</Form.Label>
                <AppSelect
                  id="modalUnitStatus"
                  options={MASTER_STATUS_OPTIONS}
                  value={findSelectOption(MASTER_STATUS_OPTIONS, String(unitForm.status))}
                  onChange={(opt) =>
                    setUnitForm({
                      ...unitForm,
                      status: opt ? Number(opt.value) : 1,
                    })
                  }
                  isSearchable={false}
                  isClearable={false}
                  isDisabled={savingUnit}
                />
              </Form.Group>
            )}

            <Form.Check
              type="checkbox"
              id="modalChkDecimal"
              checked={Boolean(unitForm.allow_decimal)}
              onChange={(e) =>
                setUnitForm({ ...unitForm, allow_decimal: e.target.checked ? 1 : 0 })
              }
              disabled={savingUnit}
              label="Allow Fractional / Decimal Quantities"
            />
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeUnitModal}
              disabled={savingUnit}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingUnit}>
              {savingUnit && <Spinner animation="border" size="sm" className="me-2" />}
              {unitForm.id ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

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
    </div>
  );
};

export default InventorySetupAndRules;
