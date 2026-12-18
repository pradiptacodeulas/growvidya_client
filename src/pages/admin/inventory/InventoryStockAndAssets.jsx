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
import {
  EMPTY_PAGINATION,
  PAGE_SIZE_OPTIONS,
  parsePaginatedResponse,
  unwrapListResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../utils/inventoryHelpers';
import {
  fetchInventoryStockApi,
  postInventoryOpeningStockApi,
  fetchInventoryBatchesApi,
  fetchInventorySerialsApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
} from '../../../api/adminInventory.api';

const TAB_ROUTES = {
  balances: '/admin/inventory/stock',
  serials: '/admin/inventory/serials',
};

const LIFECYCLE_STATE_OPTIONS = [
  { value: 'IN_STORE', label: 'In Store' },
  { value: 'ISSUED', label: 'Issued' },
  { value: 'IN_TRANSIT', label: 'In Transit' },
  { value: 'UNDER_MAINTENANCE', label: 'Under Maintenance' },
  { value: 'DISPOSED', label: 'Disposed' },
];

const INITIAL_OPENING_FORM = {
  store_id: '',
  item_id: '',
  quantity: '',
  unit_cost: '',
  rack_bin_code: '',
  batch_no: '',
  expiry_date: '',
  warranty_expiry_date: '',
  remarks: '',
};

const InventoryStockAndAssets = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const resolveTabFromPath = useCallback((pathname) => {
    if (pathname.includes('/serials')) return 'serials';
    return 'balances';
  }, []);

  const [activeTab, setActiveTab] = useState(() => resolveTabFromPath(location.pathname));
  const [branchVersion, setBranchVersion] = useState(0);

  // Reference lookup lists
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);

  // Tab 1: Live Stock Balances state
  const [balances, setBalances] = useState([]);
  const [balancesPagination, setBalancesPagination] = useState(EMPTY_PAGINATION);
  const [balancesLoading, setBalancesLoading] = useState(false);
  const [balPage, setBalPage] = useState(1);
  const [balLimit, setBalLimit] = useState(10);
  const [balSearch, setBalSearch] = useState('');
  const [debouncedBalSearch, setDebouncedBalSearch] = useState('');
  const [balStoreFilter, setBalStoreFilter] = useState('');
  const [lowStockFilter, setLowStockFilter] = useState(false);
  const balancesReqSeq = useRef(0);

  // Opening Stock Modal state
  const [showOpeningModal, setShowOpeningModal] = useState(false);
  const [openingForm, setOpeningForm] = useState(INITIAL_OPENING_FORM);
  const [savingOpening, setSavingOpening] = useState(false);

  // Tab 2: Serialized Fixed Assets state
  const [serials, setSerials] = useState([]);
  const [serialsPagination, setSerialsPagination] = useState(EMPTY_PAGINATION);
  const [serialsLoading, setSerialsLoading] = useState(false);
  const [serPage, setSerPage] = useState(1);
  const [serLimit, setSerLimit] = useState(10);
  const [serSearch, setSerSearch] = useState('');
  const [debouncedSerSearch, setDebouncedSerSearch] = useState('');
  const [serStoreFilter, setSerStoreFilter] = useState('');
  const [serLifecycleFilter, setSerLifecycleFilter] = useState('');
  const [copiedAssetTag, setCopiedAssetTag] = useState('');
  const copyTimerRef = useRef(null);
  const serialsReqSeq = useRef(0);

  // Tab 3: FEFO Batch Lots state
  const [batches, setBatches] = useState([]);
  const [batchesPagination, setBatchesPagination] = useState(EMPTY_PAGINATION);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batPage, setBatPage] = useState(1);
  const [batLimit, setBatLimit] = useState(10);
  const [batSearch, setBatSearch] = useState('');
  const [debouncedBatSearch, setDebouncedBatSearch] = useState('');
  const [batStoreFilter, setBatStoreFilter] = useState('');
  const [expiringSoonFilter, setExpiringSoonFilter] = useState(false);
  const batchesReqSeq = useRef(0);

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const itemOptions = useMemo(
    () => items.map((it) => ({ value: String(it.id), label: `${it.item_name} (${it.sku_code})` })),
    [items]
  );

  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname, resolveTabFromPath]);

  useEffect(() => {
    const onBranchChange = () => {
      setBalPage(1);
      setSerPage(1);
      setBatPage(1);
      setBranchVersion((prev) => prev + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // Debounce search inputs (350ms) and reset page to 1
  useEffect(() => {
    const trimmed = balSearch.trim();
    if (trimmed === debouncedBalSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedBalSearch(trimmed);
      setBalPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [balSearch, debouncedBalSearch]);

  useEffect(() => {
    const trimmed = serSearch.trim();
    if (trimmed === debouncedSerSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedSerSearch(trimmed);
      setSerPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [serSearch, debouncedSerSearch]);

  useEffect(() => {
    const trimmed = batSearch.trim();
    if (trimmed === debouncedBatSearch) return undefined;
    const timer = setTimeout(() => {
      setDebouncedBatSearch(trimmed);
      setBatPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [batSearch, debouncedBatSearch]);

  // Load reference stores & catalog items
  const loadReferenceLookups = useCallback(async () => {
    try {
      const [stRes, itRes] = await Promise.all([
        fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryItemsApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
      ]);
      setStores(unwrapListResponse(stRes));
      setItems(unwrapListResponse(itRes));
    } catch {
      // Non-blocking lookups
    }
  }, []);

  useEffect(() => {
    loadReferenceLookups();
  }, [loadReferenceLookups, branchVersion]);

  // Per-tab server-paginated loaders with request-sequence guards
  const loadBalances = useCallback(async () => {
    const seq = ++balancesReqSeq.current;
    try {
      setBalancesLoading(true);
      const res = await fetchInventoryStockApi({
        page: balPage,
        limit: balLimit,
        search: debouncedBalSearch || undefined,
        storeId: balStoreFilter || undefined,
        lowStockOnly: lowStockFilter || undefined,
      });
      if (seq !== balancesReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, balPage, balLimit);
      setBalances(parsed.items);
      setBalancesPagination(parsed.pagination);
    } catch (err) {
      if (seq !== balancesReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load live stock balances.'));
    } finally {
      if (seq === balancesReqSeq.current) {
        setBalancesLoading(false);
      }
    }
  }, [balPage, balLimit, debouncedBalSearch, balStoreFilter, lowStockFilter]);

  const loadSerials = useCallback(async () => {
    const seq = ++serialsReqSeq.current;
    try {
      setSerialsLoading(true);
      const res = await fetchInventorySerialsApi({
        page: serPage,
        limit: serLimit,
        search: debouncedSerSearch || undefined,
        storeId: serStoreFilter || undefined,
        lifecycleState: serLifecycleFilter || undefined,
      });
      if (seq !== serialsReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, serPage, serLimit);
      setSerials(parsed.items);
      setSerialsPagination(parsed.pagination);
    } catch (err) {
      if (seq !== serialsReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load serialized fixed assets.'));
    } finally {
      if (seq === serialsReqSeq.current) {
        setSerialsLoading(false);
      }
    }
  }, [serPage, serLimit, debouncedSerSearch, serStoreFilter, serLifecycleFilter]);

  const loadBatches = useCallback(async () => {
    const seq = ++batchesReqSeq.current;
    try {
      setBatchesLoading(true);
      const res = await fetchInventoryBatchesApi({
        page: batPage,
        limit: batLimit,
        search: debouncedBatSearch || undefined,
        storeId: batStoreFilter || undefined,
        expiringSoonOnly: expiringSoonFilter || undefined,
      });
      if (seq !== batchesReqSeq.current) return;
      const parsed = parsePaginatedResponse(res, batPage, batLimit);
      setBatches(parsed.items);
      setBatchesPagination(parsed.pagination);
    } catch (err) {
      if (seq !== batchesReqSeq.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load FEFO batch lots.'));
    } finally {
      if (seq === batchesReqSeq.current) {
        setBatchesLoading(false);
      }
    }
  }, [batPage, batLimit, debouncedBatSearch, batStoreFilter, expiringSoonFilter]);

  useEffect(() => {
    if (activeTab === 'balances') {
      loadBalances();
    }
  }, [activeTab, loadBalances, branchVersion]);

  useEffect(() => {
    if (activeTab === 'serials') {
      loadSerials();
    }
  }, [activeTab, loadSerials, branchVersion]);

  useEffect(() => {
    if (activeTab === 'batches') {
      loadBatches();
    }
  }, [activeTab, loadBatches, branchVersion]);

  const handleTabSelect = (key) => {
    if (!key) return;
    setActiveTab(key);
    const targetPath = TAB_ROUTES[key];
    if (targetPath && location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const isCurrentTabLoading =
    activeTab === 'balances'
      ? balancesLoading
      : activeTab === 'serials'
      ? serialsLoading
      : batchesLoading;

  const handleRefreshActiveTab = () => {
    loadReferenceLookups();
    if (activeTab === 'balances') loadBalances();
    else if (activeTab === 'serials') loadSerials();
    else if (activeTab === 'batches') loadBatches();
  };

  // Opening Stock modal handlers
  const openOpeningModal = () => {
    setOpeningForm({
      ...INITIAL_OPENING_FORM,
      store_id: balStoreFilter || '',
    });
    setShowOpeningModal(true);
  };

  const closeOpeningModal = () => {
    if (savingOpening) return;
    setShowOpeningModal(false);
    setOpeningForm(INITIAL_OPENING_FORM);
  };

  const handlePostOpeningStock = async (e) => {
    e.preventDefault();
    if (!openingForm.store_id) {
      toast.warning('Please select a Target Store.');
      return;
    }
    if (!openingForm.item_id) {
      toast.warning('Please select a Catalog Item.');
      return;
    }
    try {
      setSavingOpening(true);
      await postInventoryOpeningStockApi(openingForm);
      toast.success('Opening stock posted to balance & immutable ledger.');
      setShowOpeningModal(false);
      setOpeningForm(INITIAL_OPENING_FORM);
      loadBalances();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to post opening stock.'));
    } finally {
      setSavingOpening(false);
    }
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyAssetTag = async (tagCode) => {
    if (!tagCode) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(tagCode);
      } else {
        const el = document.createElement('textarea');
        el.value = tagCode;
        el.setAttribute('readonly', '');
        el.style.position = 'absolute';
        el.style.left = '-9999px';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedAssetTag(tagCode);
      toast.success('Asset tag copied to clipboard.');
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedAssetTag(''), 1500);
    } catch {
      toast.error('Failed to copy asset tag.');
    }
  };

  const getLifecycleBadgeProps = (state) => {
    if (state === 'IN_STORE') return { bg: 'success', text: undefined };
    if (state === 'ISSUED') return { bg: 'primary', text: undefined };
    if (state === 'DISPOSED') return { bg: 'danger', text: undefined };
    return { bg: 'warning', text: 'dark' };
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Live Stock, FEFO Batches &amp; Serialized Assets</h3>
          <p className="text-muted small mb-0">
            Real-time store stock snapshots, Weighted Average Cost valuation, expiry lots &amp; QR
            fixed asset tags
          </p>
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
        id="inventory-stock-assets-tabs"
        activeKey={activeTab}
        onSelect={handleTabSelect}
        className="mb-3"
      >
        {/* TAB 1: LIVE STOCK BALANCES */}
        <Tab eventKey="balances" title="Live Stock Balances">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Store-wise Live Stock Snapshot
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap align-items-center">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search SKU / Item / Bin..."
                    value={balSearch}
                    onChange={(e) => setBalSearch(e.target.value)}
                  />
                  {balSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setBalSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <div style={{ minWidth: '195px' }}>
                  <AppSelect
                    id="balances-store-filter"
                    options={storeOptions}
                    value={findSelectOption(storeOptions, balStoreFilter)}
                    onChange={(opt) => {
                      setBalStoreFilter(opt ? opt.value : '');
                      setBalPage(1);
                    }}
                    placeholder="All Campus Stores"
                    isClearable
                  />
                </div>
                <div
                  className="border rounded px-3 py-1 d-flex align-items-center bg-white"
                  style={{ minHeight: '36px' }}
                >
                  <Form.Check
                    type="checkbox"
                    id="chkLowOnly"
                    className="mb-0"
                    checked={lowStockFilter}
                    onChange={(e) => {
                      setLowStockFilter(e.target.checked);
                      setBalPage(1);
                    }}
                    label={
                      <span className="fw-semibold text-danger text-nowrap">Low Stock Only</span>
                    }
                  />
                </div>
                <Button type="button" variant="primary" onClick={openOpeningModal}>
                  <i className="ti ti-plus me-1"></i>
                  Post Opening Stock
                </Button>
              </Stack>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Store / Bin</th>
                    <th>Item (SKU)</th>
                    <th className="text-end">On Hand</th>
                    <th className="text-end">Reserved</th>
                    <th className="text-end">Available</th>
                    <th className="text-end">Avg Cost (₹)</th>
                    <th className="text-end">Valuation (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {balancesLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading live stock balances...
                      </td>
                    </tr>
                  ) : balances.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        {debouncedBalSearch || balStoreFilter || lowStockFilter
                          ? 'No stock balances match your filters.'
                          : 'No stock balances recorded yet.'}
                      </td>
                    </tr>
                  ) : (
                    balances.map((b) => {
                      const isLow =
                        Number(b.effective_reorder_level) > 0 &&
                        Number(b.available_qty) <= Number(b.effective_reorder_level);
                      return (
                        <tr key={b.id}>
                          <td>
                            <span className="fw-semibold d-block">{b.store_name}</span>
                            {b.rack_bin_code && (
                              <span className="small text-muted">Bin: {b.rack_bin_code}</span>
                            )}
                          </td>
                          <td>
                            <span className="fw-bold text-dark d-block">{b.item_name}</span>
                            <span className="small text-primary">{b.sku_code}</span>
                          </td>
                          <td className="text-end fw-semibold">
                            {Number(b.on_hand_qty)} {b.unit_symbol || ''}
                          </td>
                          <td className="text-end text-warning">{Number(b.reserved_qty)}</td>
                          <td className="text-end">
                            <Badge bg={isLow ? 'danger' : 'success'}>
                              {Number(b.available_qty)} {b.unit_symbol || ''}
                            </Badge>
                          </td>
                          <td className="text-end">
                            ₹{Number(b.avg_unit_cost || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="text-end fw-bold text-dark">
                            ₹{Number(b.stock_valuation || 0).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={balancesPagination.page}
              limit={balancesPagination.limit}
              total={balancesPagination.total}
              totalPages={balancesPagination.totalPages}
              onPageChange={setBalPage}
              onLimitChange={(newLimit) => {
                setBalLimit(newLimit);
                setBalPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="stock balances"
              loading={balancesLoading}
            />
          </Card>
        </Tab>

        {/* TAB 2: SERIALIZED FIXED ASSETS */}
        <Tab eventKey="serials" title="Serialized Fixed Assets">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Serialized Fixed Assets &amp; Custody Register
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search Asset Tag / SKU..."
                    value={serSearch}
                    onChange={(e) => setSerSearch(e.target.value)}
                  />
                  {serSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setSerSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <div style={{ minWidth: '185px' }}>
                  <AppSelect
                    id="serials-store-filter"
                    options={storeOptions}
                    value={findSelectOption(storeOptions, serStoreFilter)}
                    onChange={(opt) => {
                      setSerStoreFilter(opt ? opt.value : '');
                      setSerPage(1);
                    }}
                    placeholder="All Campus Stores"
                    isClearable
                  />
                </div>
                <div style={{ minWidth: '180px' }}>
                  <AppSelect
                    id="serials-lifecycle-filter"
                    options={LIFECYCLE_STATE_OPTIONS}
                    value={findSelectOption(LIFECYCLE_STATE_OPTIONS, serLifecycleFilter)}
                    onChange={(opt) => {
                      setSerLifecycleFilter(opt ? opt.value : '');
                      setSerPage(1);
                    }}
                    placeholder="All Lifecycle States"
                    isSearchable={false}
                    isClearable
                  />
                </div>
              </Stack>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Asset Tag Code</th>
                    <th>Item Name (SKU)</th>
                    <th>Store / Campus</th>
                    <th>Condition</th>
                    <th>Lifecycle State</th>
                    <th>Active Custodian</th>
                    <th className="text-end">Acquisition Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {serialsLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading serialized fixed assets...
                      </td>
                    </tr>
                  ) : serials.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        {debouncedSerSearch || serStoreFilter || serLifecycleFilter
                          ? 'No serialized fixed assets match your filters.'
                          : 'No serialized fixed assets found.'}
                      </td>
                    </tr>
                  ) : (
                    serials.map((s) => {
                      const badgeProps = getLifecycleBadgeProps(s.lifecycle_state);
                      return (
                        <tr key={s.id}>
                          <td>
                            <div className="d-inline-flex align-items-center gap-2">
                              <Badge bg="dark" className="font-monospace">
                                {s.asset_tag_code}
                              </Badge>
                              <Button
                                type="button"
                                variant="outline-secondary"
                                size="sm"
                                className="py-0 px-1"
                                title="Copy Asset Tag"
                                aria-label={`Copy ${s.asset_tag_code}`}
                                onClick={() => handleCopyAssetTag(s.asset_tag_code)}
                              >
                                <i
                                  className={`ti ${
                                    copiedAssetTag === s.asset_tag_code
                                      ? 'ti-check text-success'
                                      : 'ti-copy'
                                  }`}
                                ></i>
                              </Button>
                            </div>
                          </td>
                          <td>
                            <span className="fw-bold text-dark d-block">{s.item_name}</span>
                            <span className="small text-muted">{s.sku_code}</span>
                          </td>
                          <td>
                            {s.store_name}
                            {s.branch_name && (
                              <span className="d-block small text-muted">{s.branch_name}</span>
                            )}
                          </td>
                          <td>
                            <Badge bg="light" text="dark" className="border">
                              {s.condition_status}
                            </Badge>
                          </td>
                          <td>
                            <Badge bg={badgeProps.bg} text={badgeProps.text}>
                              {s.lifecycle_state}
                            </Badge>
                          </td>
                          <td>
                            {s.custodian_name ? (
                              <div>
                                <span className="fw-semibold text-dark d-block">
                                  {s.custodian_name}
                                </span>
                                <span className="small text-muted">
                                  {s.recipient_type} ({s.issue_number})
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted small">In Store</span>
                            )}
                          </td>
                          <td className="text-end fw-bold">
                            ₹{Number(s.acquisition_cost || 0).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={serialsPagination.page}
              limit={serialsPagination.limit}
              total={serialsPagination.total}
              totalPages={serialsPagination.totalPages}
              onPageChange={setSerPage}
              onLimitChange={(newLimit) => {
                setSerLimit(newLimit);
                setSerPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="serialized assets"
              loading={serialsLoading}
            />
          </Card>
        </Tab>

        {/* TAB 3: FEFO BATCH LOTS */}
        <Tab eventKey="batches" title="FEFO Batch Lots">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Batch &amp; Expiry Layers (FEFO Picking Queue)
              </Card.Title>
              <Stack direction="horizontal" gap={2} className="flex-wrap align-items-center">
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search Batch / SKU / Item..."
                    value={batSearch}
                    onChange={(e) => setBatSearch(e.target.value)}
                  />
                  {batSearch && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setBatSearch('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
                <div style={{ minWidth: '195px' }}>
                  <AppSelect
                    id="batches-store-filter"
                    options={storeOptions}
                    value={findSelectOption(storeOptions, batStoreFilter)}
                    onChange={(opt) => {
                      setBatStoreFilter(opt ? opt.value : '');
                      setBatPage(1);
                    }}
                    placeholder="All Campus Stores"
                    isClearable
                  />
                </div>
                <div
                  className="border rounded px-3 py-1 d-flex align-items-center bg-white"
                  style={{ minHeight: '36px' }}
                >
                  <Form.Check
                    type="checkbox"
                    id="chkExpiringSoon"
                    className="mb-0"
                    checked={expiringSoonFilter}
                    onChange={(e) => {
                      setExpiringSoonFilter(e.target.checked);
                      setBatPage(1);
                    }}
                    label={
                      <span className="fw-semibold text-danger text-nowrap">
                        Expiring Soon
                      </span>
                    }
                  />
                </div>
              </Stack>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Batch No</th>
                    <th>Item</th>
                    <th>Store</th>
                    <th>Expiry Date</th>
                    <th className="text-end">Initial Qty</th>
                    <th className="text-end">Remaining Qty</th>
                    <th className="text-end">Batch Cost (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {batchesLoading ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading FEFO batch lots...
                      </td>
                    </tr>
                  ) : batches.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        {debouncedBatSearch || batStoreFilter || expiringSoonFilter
                          ? 'No batch lots match your filters.'
                          : 'No batch-tracked lots recorded yet.'}
                      </td>
                    </tr>
                  ) : (
                    batches.map((b) => {
                      const hasDays =
                        b.days_to_expiry !== null && b.days_to_expiry !== undefined;
                      const daysToExpiry = hasDays ? Number(b.days_to_expiry) : null;
                      const isDanger = hasDays && daysToExpiry <= 30;
                      const isWarning = hasDays && daysToExpiry > 30 && daysToExpiry <= 90;
                      const badgeBg = isDanger ? 'danger' : isWarning ? 'warning' : 'light';
                      const badgeText = isDanger ? undefined : 'dark';
                      const badgeClass = isDanger || isWarning ? '' : 'border';

                      return (
                        <tr key={b.id}>
                          <td className="fw-bold text-primary">{b.batch_no}</td>
                          <td>
                            {b.item_name} ({b.sku_code})
                          </td>
                          <td>{b.store_name}</td>
                          <td>
                            {b.expiry_date ? (
                              <Badge bg={badgeBg} text={badgeText} className={badgeClass}>
                                {new Date(b.expiry_date).toLocaleDateString('en-GB')}
                                {hasDays ? ` (${daysToExpiry}d)` : ''}
                              </Badge>
                            ) : (
                              <span className="text-muted small">No Expiry</span>
                            )}
                          </td>
                          <td className="text-end">{Number(b.initial_qty)}</td>
                          <td className="text-end fw-bold">{Number(b.remaining_qty)}</td>
                          <td className="text-end">
                            ₹{Number(b.batch_unit_cost || 0).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={batchesPagination.page}
              limit={batchesPagination.limit}
              total={batchesPagination.total}
              totalPages={batchesPagination.totalPages}
              onPageChange={setBatPage}
              onLimitChange={(newLimit) => {
                setBatLimit(newLimit);
                setBatPage(1);
              }}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="batch lots"
              loading={batchesLoading}
            />
          </Card>
        </Tab>
      </Tabs>

      {/* POST OPENING STOCK MODAL */}
      <Modal show={showOpeningModal} onHide={closeOpeningModal} centered size="lg">
        <Form onSubmit={handlePostOpeningStock}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold">
              Post Opening Stock
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="modalOpeningStore">
                  <Form.Label className="fw-semibold">
                    Target Store <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="modalOpeningStore"
                    options={storeOptions}
                    value={findSelectOption(storeOptions, openingForm.store_id)}
                    onChange={(opt) =>
                      setOpeningForm({ ...openingForm, store_id: opt ? opt.value : '' })
                    }
                    placeholder="Select Store"
                    isClearable={false}
                    isDisabled={savingOpening}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalOpeningItem">
                  <Form.Label className="fw-semibold">
                    Catalog Item <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="modalOpeningItem"
                    options={itemOptions}
                    value={findSelectOption(itemOptions, openingForm.item_id)}
                    onChange={(opt) => {
                      const val = opt ? opt.value : '';
                      const sel = items.find((i) => Number(i.id) === Number(val));
                      setOpeningForm({
                        ...openingForm,
                        item_id: val,
                        unit_cost: sel ? sel.standard_purchase_price ?? '' : '',
                      });
                    }}
                    placeholder="Select Item"
                    isClearable={false}
                    isDisabled={savingOpening}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalOpeningQty">
                  <Form.Label className="fw-semibold">
                    Quantity <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={openingForm.quantity}
                    onChange={(e) => setOpeningForm({ ...openingForm, quantity: e.target.value })}
                    disabled={savingOpening}
                    required
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalOpeningUnitCost">
                  <Form.Label className="fw-semibold">Unit Cost (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    min="0"
                    step="0.01"
                    value={openingForm.unit_cost}
                    onChange={(e) => setOpeningForm({ ...openingForm, unit_cost: e.target.value })}
                    disabled={savingOpening}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalOpeningRackBin">
                  <Form.Label className="fw-semibold">Rack / Bin Code</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. RACK-A2"
                    value={openingForm.rack_bin_code}
                    onChange={(e) =>
                      setOpeningForm({ ...openingForm, rack_bin_code: e.target.value })
                    }
                    disabled={savingOpening}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalOpeningBatchNo">
                  <Form.Label className="fw-semibold">Batch No (If Batch)</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. BATCH-2026-01"
                    value={openingForm.batch_no}
                    onChange={(e) => setOpeningForm({ ...openingForm, batch_no: e.target.value })}
                    disabled={savingOpening}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalOpeningExpiryDate">
                  <Form.Label className="fw-semibold">Expiry Date</Form.Label>
                  <Form.Control
                    type="date"
                    value={openingForm.expiry_date}
                    onChange={(e) =>
                      setOpeningForm({ ...openingForm, expiry_date: e.target.value })
                    }
                    disabled={savingOpening}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="modalOpeningWarrantyExpiry">
                  <Form.Label className="fw-semibold">Warranty Expiry</Form.Label>
                  <Form.Control
                    type="date"
                    value={openingForm.warranty_expiry_date}
                    onChange={(e) =>
                      setOpeningForm({
                        ...openingForm,
                        warranty_expiry_date: e.target.value,
                      })
                    }
                    disabled={savingOpening}
                  />
                </Form.Group>
              </Col>
              <Col md={12}>
                <Form.Group controlId="modalOpeningRemarks">
                  <Form.Label className="fw-semibold">Remarks</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={2}
                    placeholder="Optional notes for this opening stock entry..."
                    value={openingForm.remarks}
                    onChange={(e) => setOpeningForm({ ...openingForm, remarks: e.target.value })}
                    disabled={savingOpening}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeOpeningModal}
              disabled={savingOpening}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingOpening}>
              {savingOpening && <Spinner animation="border" size="sm" className="me-2" />}
              Post Opening Stock
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default InventoryStockAndAssets;
