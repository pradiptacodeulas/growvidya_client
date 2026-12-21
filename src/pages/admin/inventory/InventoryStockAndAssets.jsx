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
  fetchInventoryBatchesApi,
  fetchInventorySerialsApi,
  fetchInventoryStoresApi,
} from '../../../api/adminInventory.api';

const TAB_ROUTES = {
  serials: '/admin/inventory/serials',
  batches: '/admin/inventory/batches',
};

const LIFECYCLE_STATE_OPTIONS = [
  { value: 'IN_STORE', label: 'In Store' },
  { value: 'ISSUED', label: 'Issued' },
  { value: 'IN_TRANSIT', label: 'In Transit' },
  { value: 'UNDER_MAINTENANCE', label: 'Under Maintenance' },
  { value: 'DISPOSED', label: 'Disposed' },
];

const InventoryStockAndAssets = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const resolveTabFromPath = useCallback((pathname) => {
    if (pathname.includes('/batches')) return 'batches';
    return 'serials';
  }, []);

  const [activeTab, setActiveTab] = useState(() => resolveTabFromPath(location.pathname));
  const [branchVersion, setBranchVersion] = useState(0);

  // Reference store lookup list
  const [stores, setStores] = useState([]);

  // Tab 1: Serialized Fixed Assets state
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

  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname, resolveTabFromPath]);

  useEffect(() => {
    const onBranchChange = () => {
      setSerPage(1);
      setBatPage(1);
      setBranchVersion((prev) => prev + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // Debounce search inputs (350ms) and reset page to 1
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

  // Load reference stores
  const loadReferenceLookups = useCallback(async () => {
    try {
      const stRes = await fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({
        data: [],
      }));
      setStores(unwrapListResponse(stRes));
    } catch {
      // Non-blocking lookup
    }
  }, []);

  useEffect(() => {
    loadReferenceLookups();
  }, [loadReferenceLookups, branchVersion]);

  // Per-tab server-paginated loaders with request-sequence guards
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

  const isCurrentTabLoading = activeTab === 'serials' ? serialsLoading : batchesLoading;

  const handleRefreshActiveTab = () => {
    loadReferenceLookups();
    if (activeTab === 'serials') loadSerials();
    else if (activeTab === 'batches') loadBatches();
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
          <h3 className="mb-1 fw-bold">Fixed Assets &amp; FEFO Batch Lots</h3>
          <p className="text-muted small mb-0">
            Serialized fixed asset custody register, warranty tracking &amp; batch expiry lots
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
        {/* TAB 1: SERIALIZED FIXED ASSETS */}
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
    </div>
  );
};

export default InventoryStockAndAssets;
