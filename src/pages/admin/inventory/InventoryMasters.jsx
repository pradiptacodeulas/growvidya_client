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
  fetchInventoryItemTypesApi,
  fetchInventoryItemsApi,
  fetchInventoryItemByIdApi,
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
  suppliers: '/admin/inventory/suppliers',
  kits: '/admin/inventory/kits',
};

const MASTER_STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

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
  const [itemTypes, setItemTypes] = useState([]);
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
  const [deletingItemId, setDeletingItemId] = useState(null);
  const itemsReqSeq = useRef(0);

  // Tab 2: Suppliers state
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
      const [catRes, itemTypeRes, clsRes, ayRes] = await Promise.all([
        fetchInventoryCategoriesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryItemTypesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchClassesApi().catch(() => ({ data: [] })),
        fetchAcademicYearsApi().catch(() => ({ data: [] })),
      ]);

      setCategories(unwrapListResponse(catRes));
      setItemTypes(unwrapListResponse(itemTypeRes));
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
      : activeTab === 'suppliers'
      ? suppliersLoading
      : kitsLoading;

  const handleRefreshActiveTab = () => {
    loadReferenceLookups();
    if (activeTab === 'items') loadItems();
    else if (activeTab === 'suppliers') loadSuppliers();
    else if (activeTab === 'kits') loadKits();
  };

  // Catalog Items delete handler
  const handleDeleteItem = async (it) => {
    if (deletingItemId) return;

    let itemDetail;
    try {
      setDeletingItemId(it.id);
      const detailRes = await fetchInventoryItemByIdApi(it.id);
      itemDetail = detailRes?.data ?? detailRes;
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to check deletion eligibility for this item.'));
      setDeletingItemId(null);
      return;
    }

    if (itemDetail?.delete_mode === 'BLOCKED') {
      toast.error(
        itemDetail.delete_block_reason ||
          'This catalog item cannot be deleted due to active stock or operational dependencies. Set its status to Inactive instead.'
      );
      setDeletingItemId(null);
      return;
    }

    const isUntouchedHardDelete = itemDetail?.delete_mode === 'HARD_DELETE_UNTOUCHED';
    const onHandQty = Number(itemDetail?.total_on_hand ?? it.total_on_hand ?? 0);
    const unitLabel = itemDetail?.base_unit_symbol || it.base_unit_symbol || '';

    const modalConfig = isUntouchedHardDelete
      ? {
          title: 'Permanently Delete Unused Catalog Item',
          message:
            onHandQty > 0
              ? `"${it.item_name}" (${it.sku_code}) has never been used in any operational transaction. Permanently deleting it will remove the item along with its initial opening stock (${onHandQty}${unitLabel ? ` ${unitLabel}` : ''}), untouched serial/batch records, and opening ledger entry, and immediately release SKU "${it.sku_code}" for reuse. This action is permanent and cannot be undone.`
              : `"${it.item_name}" (${it.sku_code}) has never been used in any operational transaction. Permanently deleting it will remove the catalog item and immediately release SKU "${it.sku_code}" for reuse. This action is permanent and cannot be undone.`,
          confirmText: 'Delete Permanently',
          variant: 'danger',
        }
      : {
          title: 'Soft Delete (Archive) Catalog Item',
          message: `"${it.item_name}" (${it.sku_code}) has closed historical transactions with zero active stock and no open dependencies. Permanent deletion is not allowed for historically used items; confirming will soft-delete (archive) this item while preserving all historical ledger and document records, and release SKU "${it.sku_code}" for reuse. Alternatively, cancel and edit the item to mark it Inactive.`,
          confirmText: 'Soft Delete Item',
          variant: 'warning',
        };

    setDeletingItemId(null);
    const ok = await confirmAction(modalConfig);
    if (!ok) return;

    try {
      setDeletingItemId(it.id);
      const res = await deleteInventoryItemApi(it.id);
      toast.success(res?.message || 'Catalog item deleted successfully.');
      if (items.length === 1 && itemPage > 1) {
        setItemPage((prev) => prev - 1);
      } else {
        loadItems();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete item.'));
    } finally {
      setDeletingItemId(null);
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
                              disabled={deletingItemId === it.id}
                              onClick={() => handleDeleteItem(it)}
                            >
                              {deletingItemId === it.id ? (
                                <Spinner animation="border" size="sm" />
                              ) : (
                                <i className="ti ti-trash"></i>
                              )}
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

        {/* TAB 2: SUPPLIERS */}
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
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {kitsLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading academic kit bundles...
                      </td>
                    </tr>
                  ) : kits.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        {debouncedKitSearch || kitClassFilter || kitAcademicYearFilter
                          ? 'No academic kit bundles match your filters.'
                          : 'No academic kit bundles configured yet.'}
                      </td>
                    </tr>
                  ) : (
                    kits.map((k) => {
                      const classLabel =
                        Array.isArray(k.classes) && k.classes.length > 0
                          ? k.classes.map((c) => `Class ${c.class_name}`).join(', ')
                          : k.class_name
                          ? `Class ${k.class_name}`
                          : 'All Classes';
                      return (
                      <tr key={k.id}>
                        <td className="fw-semibold text-primary">{k.bundle_code}</td>
                        <td className="fw-bold text-dark">{k.bundle_name}</td>
                        <td>
                          {classLabel}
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
                      );
                    })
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
