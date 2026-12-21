import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Alert,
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
  fetchInventoryTransfersApi,
  dispatchInventoryTransferApi,
  receiveInventoryTransferApi,
  fetchInventoryAuditsApi,
  approveInventoryAuditApi,
  fetchInventoryLedgerApi,
  fetchInventoryOverviewApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';

const TAB_ROUTES = {
  transfers: '/admin/inventory/transfers',
  audits: '/admin/inventory/audits',
  reports: '/admin/inventory/reports',
};

const TRANSFER_STATUS_OPTIONS = [
  { value: 'REQUESTED', label: 'Requested' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'IN_TRANSIT', label: 'In Transit' },
  { value: 'PARTIALLY_RECEIVED', label: 'Partially Received' },
  { value: 'RECEIVED', label: 'Received' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const AUDIT_STATUS_OPTIONS = [
  { value: 'COUNTING', label: 'Counting' },
  { value: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { value: 'POSTED', label: 'Posted' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const TXN_TYPE_FALLBACK = [
  { value: 'OPENING_STOCK', label: 'Opening Stock' },
  { value: 'GRN_IN', label: 'GRN In' },
  { value: 'GRN_REVERSAL_OUT', label: 'GRN Reversal Out' },
  { value: 'ISSUE_OUT', label: 'Issue Out' },
  { value: 'RETURN_RESTOCK_IN', label: 'Return Restock In' },
  { value: 'TRANSFER_DISPATCH_OUT', label: 'Transfer Dispatch Out' },
  { value: 'TRANSFER_RECEIPT_IN', label: 'Transfer Receipt In' },
  { value: 'TRANSIT_LOSS_OUT', label: 'Transit Loss Out' },
  { value: 'AUDIT_SURPLUS_IN', label: 'Audit Surplus In' },
  { value: 'AUDIT_SHORTAGE_OUT', label: 'Audit Shortage Out' },
  { value: 'SCRAP_WRITEOFF_OUT', label: 'Scrap Writeoff Out' },
];

const resolveTabFromPath = (path) => {
  if (path.includes('/transfers')) return 'transfers';
  if (path.includes('/audits')) return 'audits';
  return 'reports';
};

const getTransferStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'RECEIVED') return { bg: 'success', text: undefined };
  if (s === 'IN_TRANSIT' || s === 'PARTIALLY_RECEIVED') return { bg: 'warning', text: 'dark' };
  if (s === 'REJECTED' || s === 'CANCELLED') return { bg: 'danger', text: undefined };
  return { bg: 'info', text: 'dark' };
};

const getAuditStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'POSTED') return { bg: 'success', text: undefined };
  if (s === 'CANCELLED') return { bg: 'danger', text: undefined };
  if (s === 'COUNTING') return { bg: 'info', text: 'dark' };
  return { bg: 'warning', text: 'dark' };
};

const InventoryTransfersAuditsReports = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(() => resolveTabFromPath(location.pathname));
  const [branchVersion, setBranchVersion] = useState(0);

  // Shared lookups
  const [stores, setStores] = useState([]);
  const [schoolStores, setSchoolStores] = useState([]);
  const [items, setItems] = useState([]);
  const [dbOptions, setDbOptions] = useState({ txnTypes: [] });

  // Tab 1: Transfers
  const [transferRows, setTransferRows] = useState([]);
  const [transferPagination, setTransferPagination] = useState(EMPTY_PAGINATION);
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferPage, setTransferPage] = useState(1);
  const [transferLimit, setTransferLimit] = useState(10);
  const [transferSearchInput, setTransferSearchInput] = useState('');
  const [transferSearch, setTransferSearch] = useState('');
  const [transferStatusFilter, setTransferStatusFilter] = useState('');
  const [transferActionId, setTransferActionId] = useState(null);
  const transferSeqRef = useRef(0);

  // Receive Goods Modal state
  const [receiveModalTransfer, setReceiveModalTransfer] = useState(null);
  const [receiveLines, setReceiveLines] = useState([]);
  const [receiveSaving, setReceiveSaving] = useState(false);
  const receiveSubmitLockRef = useRef(false);

  // Tab 2: Physical Audits
  const [auditRows, setAuditRows] = useState([]);
  const [auditPagination, setAuditPagination] = useState(EMPTY_PAGINATION);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditPage, setAuditPage] = useState(1);
  const [auditLimit, setAuditLimit] = useState(10);
  const [auditSearchInput, setAuditSearchInput] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditStoreFilter, setAuditStoreFilter] = useState('');
  const [auditStatusFilter, setAuditStatusFilter] = useState('');
  const [auditActionId, setAuditActionId] = useState(null);
  const auditSeqRef = useRef(0);

  // Tab 3: Overview & Bin Card Ledger
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const overviewSeqRef = useRef(0);

  const [ledgerRows, setLedgerRows] = useState([]);
  const [ledgerPagination, setLedgerPagination] = useState(EMPTY_PAGINATION);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerLimit, setLedgerLimit] = useState(10);
  const [ledgerSearchInput, setLedgerSearchInput] = useState('');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerStoreFilter, setLedgerStoreFilter] = useState('');
  const [ledgerItemFilter, setLedgerItemFilter] = useState('');
  const [ledgerTxnTypeFilter, setLedgerTxnTypeFilter] = useState('');
  const [ledgerFromDate, setLedgerFromDate] = useState('');
  const [ledgerToDate, setLedgerToDate] = useState('');
  const ledgerSeqRef = useRef(0);

  // Sync URL pathname -> tab
  useEffect(() => {
    setActiveTab(resolveTabFromPath(location.pathname));
  }, [location.pathname]);

  // Branch switch handler
  useEffect(() => {
    const onBranchChange = () => {
      setTransferPage(1);
      setAuditPage(1);
      setLedgerPage(1);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  // Load shared lookup dropdowns
  useEffect(() => {
    let active = true;
    Promise.all([
      fetchInventoryStoresApi({ limit: 500 }).catch(() => ({ data: [] })),
      fetchInventoryStoresApi({ limit: 500, scope: 'school' }).catch(() => ({ data: [] })),
      fetchInventoryItemsApi({ limit: 500 }).catch(() => ({ data: [] })),
      fetchInventoryOptionsApi().catch(() => ({ data: null })),
    ]).then(([stRes, schoolStRes, itRes, optRes]) => {
      if (!active) return;
      setStores(unwrapListResponse(stRes));
      setSchoolStores(unwrapListResponse(schoolStRes));
      setItems(unwrapListResponse(itRes));
      if (optRes?.data) {
        setDbOptions(optRes.data);
      }
    });
    return () => {
      active = false;
    };
  }, [branchVersion]);

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const auditStoreOptions = useMemo(
    () =>
      schoolStores.map((s) => ({
        value: String(s.id),
        label: s.branch_name ? `${s.store_name} (${s.branch_name})` : s.store_name,
      })),
    [schoolStores]
  );

  const itemOptions = useMemo(
    () => items.map((it) => ({ value: String(it.id), label: `${it.item_name} (${it.sku_code})` })),
    [items]
  );

  const txnTypeOptions = useMemo(() => {
    const dynamic = (dbOptions.txnTypes || []).map((opt) => ({
      value: opt.code,
      label: opt.label,
    }));
    return dynamic.length > 0 ? dynamic : TXN_TYPE_FALLBACK;
  }, [dbOptions.txnTypes]);

  // Debounce searches (350ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setTransferSearch(transferSearchInput.trim());
      setTransferPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [transferSearchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setAuditSearch(auditSearchInput.trim());
      setAuditPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [auditSearchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLedgerSearch(ledgerSearchInput.trim());
      setLedgerPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [ledgerSearchInput]);

  // Fetch Tab 1: Transfers
  const loadTransfers = useCallback(async () => {
    const seq = ++transferSeqRef.current;
    try {
      setTransferLoading(true);
      const res = await fetchInventoryTransfersApi({
        page: transferPage,
        limit: transferLimit,
        search: transferSearch || undefined,
        transferStatus: transferStatusFilter || undefined,
      });
      if (seq !== transferSeqRef.current) return;
      const parsed = parsePaginatedResponse(res, transferPage, transferLimit);
      setTransferRows(parsed.items);
      setTransferPagination(parsed.pagination);
    } catch (err) {
      if (seq !== transferSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load stock transfers.'));
    } finally {
      if (seq === transferSeqRef.current) {
        setTransferLoading(false);
      }
    }
  }, [transferPage, transferLimit, transferSearch, transferStatusFilter, branchVersion]);

  // Fetch Tab 2: Audits
  const loadAudits = useCallback(async () => {
    const seq = ++auditSeqRef.current;
    try {
      setAuditLoading(true);
      const res = await fetchInventoryAuditsApi({
        page: auditPage,
        limit: auditLimit,
        search: auditSearch || undefined,
        storeId: auditStoreFilter || undefined,
        auditStatus: auditStatusFilter || undefined,
      });
      if (seq !== auditSeqRef.current) return;
      const parsed = parsePaginatedResponse(res, auditPage, auditLimit);
      setAuditRows(parsed.items);
      setAuditPagination(parsed.pagination);
    } catch (err) {
      if (seq !== auditSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load physical stock audits.'));
    } finally {
      if (seq === auditSeqRef.current) {
        setAuditLoading(false);
      }
    }
  }, [auditPage, auditLimit, auditSearch, auditStoreFilter, auditStatusFilter, branchVersion]);

  // Fetch Tab 3a: Overview Metrics
  const loadOverview = useCallback(async () => {
    const seq = ++overviewSeqRef.current;
    try {
      setOverviewLoading(true);
      const res = await fetchInventoryOverviewApi();
      if (seq !== overviewSeqRef.current) return;
      setOverview(res?.data || null);
    } catch (err) {
      if (seq !== overviewSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load inventory valuation overview.'));
    } finally {
      if (seq === overviewSeqRef.current) {
        setOverviewLoading(false);
      }
    }
  }, [branchVersion]);

  // Fetch Tab 3b: Bin Card Ledger
  const loadLedger = useCallback(async () => {
    const seq = ++ledgerSeqRef.current;
    try {
      setLedgerLoading(true);
      const res = await fetchInventoryLedgerApi({
        page: ledgerPage,
        limit: ledgerLimit,
        search: ledgerSearch || undefined,
        storeId: ledgerStoreFilter || undefined,
        itemId: ledgerItemFilter || undefined,
        txnType: ledgerTxnTypeFilter || undefined,
        fromDate: ledgerFromDate || undefined,
        toDate: ledgerToDate || undefined,
      });
      if (seq !== ledgerSeqRef.current) return;
      const parsed = parsePaginatedResponse(res, ledgerPage, ledgerLimit);
      setLedgerRows(parsed.items);
      setLedgerPagination(parsed.pagination);
    } catch (err) {
      if (seq !== ledgerSeqRef.current) return;
      toast.error(getApiErrorMessage(err, 'Failed to load bin card stock ledger.'));
    } finally {
      if (seq === ledgerSeqRef.current) {
        setLedgerLoading(false);
      }
    }
  }, [
    ledgerPage,
    ledgerLimit,
    ledgerSearch,
    ledgerStoreFilter,
    ledgerItemFilter,
    ledgerTxnTypeFilter,
    ledgerFromDate,
    ledgerToDate,
    branchVersion,
  ]);

  useEffect(() => {
    if (activeTab === 'transfers') loadTransfers();
  }, [activeTab, loadTransfers]);

  useEffect(() => {
    if (activeTab === 'audits') loadAudits();
  }, [activeTab, loadAudits]);

  useEffect(() => {
    if (activeTab === 'reports') {
      loadOverview();
    }
  }, [activeTab, loadOverview]);

  useEffect(() => {
    if (activeTab === 'reports') {
      loadLedger();
    }
  }, [activeTab, loadLedger]);

  const handleTabSelect = (key) => {
    if (!key) return;
    setActiveTab(key);
    const targetPath = TAB_ROUTES[key];
    if (targetPath && location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };

  const handleRefreshActive = () => {
    if (activeTab === 'transfers') loadTransfers();
    else if (activeTab === 'audits') loadAudits();
    else {
      loadOverview();
      loadLedger();
    }
  };

  const activeLoading =
    activeTab === 'transfers'
      ? transferLoading
      : activeTab === 'audits'
      ? auditLoading
      : overviewLoading || ledgerLoading;

  // Dispatch Transfer Action
  const handleDispatchTransfer = async (transfer) => {
    const confirmed = await confirmAction({
      title: 'Dispatch Stock Transfer',
      message: `Dispatch transfer ${transfer.transfer_number} from ${transfer.from_store_name} to ${transfer.to_store_name}? Stock will be deducted from the source store and moved to IN_TRANSIT.`,
      confirmText: 'Dispatch Goods',
      variant: 'warning',
    });
    if (!confirmed) return;

    try {
      setTransferActionId(transfer.id);
      await dispatchInventoryTransferApi(transfer.id);
      toast.success(`Transfer ${transfer.transfer_number} dispatched (IN_TRANSIT).`);
      loadTransfers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to dispatch stock transfer.'));
    } finally {
      setTransferActionId(null);
    }
  };

  // Receive Goods Modal handlers
  const handleOpenReceiveModal = (transfer) => {
    const lines = (transfer.items || []).map((ti) => {
      const dispatchedQty = Number(ti.dispatched_qty || ti.requested_qty || 0);
      return {
        id: ti.id,
        item_id: ti.item_id,
        item_name: ti.item_name,
        sku_code: ti.sku_code,
        unit_symbol: ti.unit_symbol,
        asset_tag_code: ti.asset_tag_code,
        dispatched_qty: dispatchedQty,
        received_qty: dispatchedQty,
        discrepancy_note: ti.discrepancy_note || '',
      };
    });
    setReceiveModalTransfer(transfer);
    setReceiveLines(lines);
  };

  const handleCloseReceiveModal = () => {
    if (receiveSaving) return;
    setReceiveModalTransfer(null);
    setReceiveLines([]);
  };

  const handleSubmitReceiveTransfer = async (e) => {
    e.preventDefault();
    if (!receiveModalTransfer || receiveSubmitLockRef.current) return;

    for (const line of receiveLines) {
      const rec = Number(line.received_qty);
      if (!Number.isFinite(rec) || rec < 0 || rec > line.dispatched_qty) {
        toast.warning(
          `Received qty for "${line.item_name}" must be between 0 and ${line.dispatched_qty}.`
        );
        return;
      }
    }

    try {
      receiveSubmitLockRef.current = true;
      setReceiveSaving(true);
      await receiveInventoryTransferApi(receiveModalTransfer.id, {
        items: receiveLines.map((line) => ({
          id: line.id,
          item_id: line.item_id,
          received_qty: Number(line.received_qty),
          discrepancy_note: line.discrepancy_note?.trim() || null,
        })),
      });
      toast.success(
        `Transfer ${receiveModalTransfer.transfer_number} received into ${receiveModalTransfer.to_store_name}.`
      );
      setReceiveModalTransfer(null);
      setReceiveLines([]);
      loadTransfers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to confirm transfer receipt.'));
    } finally {
      setReceiveSaving(false);
      receiveSubmitLockRef.current = false;
    }
  };

  // Approve & Reconcile Audit Action
  const handleApproveAudit = async (audit) => {
    const confirmed = await confirmAction({
      title: 'Approve & Reconcile Stock Audit',
      message: `Approve audit ${audit.audit_number} for ${audit.store_name}? All counted variances will be permanently posted to the stock balance and immutable bin card ledger.`,
      confirmText: 'Approve & Reconcile',
      variant: 'success',
    });
    if (!confirmed) return;

    try {
      setAuditActionId(audit.id);
      await approveInventoryAuditApi(audit.id);
      toast.success(`Audit ${audit.audit_number} reconciled and posted to stock ledger.`);
      loadAudits();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to approve & reconcile audit.'));
    } finally {
      setAuditActionId(null);
    }
  };

  const hasActiveLedgerFilters = Boolean(
    ledgerSearchInput ||
      ledgerStoreFilter ||
      ledgerItemFilter ||
      ledgerTxnTypeFilter ||
      ledgerFromDate ||
      ledgerToDate
  );

  const handleClearLedgerFilters = () => {
    setLedgerSearchInput('');
    setLedgerSearch('');
    setLedgerStoreFilter('');
    setLedgerItemFilter('');
    setLedgerTxnTypeFilter('');
    setLedgerFromDate('');
    setLedgerToDate('');
    setLedgerPage(1);
  };

  const hasShortageInModal = useMemo(
    () => receiveLines.some((l) => Number(l.received_qty) < Number(l.dispatched_qty)),
    [receiveLines]
  );

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">
            Stock Transfers, Physical Audits &amp; Bin Card Reports
          </h3>
          <p className="text-muted small mb-0">
            Two-phase school-wide store-to-store transfers, blind audit reconciliation &amp; immutable
            append-only stock ledger
          </p>
        </Col>
        <Col xs="auto">
          <Button
            variant="outline-primary"
            onClick={handleRefreshActive}
            disabled={activeLoading}
          >
            {activeLoading ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      <Tabs
        id="inventory-transfers-audits-reports-tabs"
        activeKey={activeTab}
        onSelect={handleTabSelect}
        className="mb-3"
      >
        {/* TAB 1: TWO-PHASE STOCK TRANSFERS */}
        <Tab eventKey="transfers" title="Two-Phase Stock Transfers">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs={12} md="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Inter-Store Stock Transfers (School-Wide)
                  </Card.Title>
                </Col>
                <Col xs={12} md>
                  <Stack
                    direction="horizontal"
                    gap={2}
                    className="flex-wrap justify-content-md-end"
                  >
                    <InputGroup className="datatable-search-input">
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search transfer no or store..."
                        value={transferSearchInput}
                        onChange={(e) => setTransferSearchInput(e.target.value)}
                      />
                      {transferSearchInput && (
                        <Button
                          variant="outline-secondary"
                          onClick={() => setTransferSearchInput('')}
                          aria-label="Clear search"
                        >
                          <i className="ti ti-x"></i>
                        </Button>
                      )}
                    </InputGroup>

                    <div style={{ minWidth: '195px' }}>
                      <AppSelect
                        id="transfer-status-filter"
                        options={TRANSFER_STATUS_OPTIONS}
                        value={findSelectOption(TRANSFER_STATUS_OPTIONS, transferStatusFilter)}
                        onChange={(opt) => {
                          setTransferStatusFilter(opt ? opt.value : '');
                          setTransferPage(1);
                        }}
                        placeholder="All Statuses"
                        isClearable
                        isSearchable={false}
                      />
                    </div>

                    <Button
                      variant="primary"
                      onClick={() => navigate('/admin/inventory/transfers/new')}
                    >
                      <i className="ti ti-plus me-1"></i>
                      Add
                    </Button>
                  </Stack>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Transfer No</th>
                    <th>From Store &rarr; To Store</th>
                    <th>Items</th>
                    <th>Status</th>
                    <th className="text-end">Workflow Action</th>
                  </tr>
                </thead>
                <tbody>
                  {transferLoading ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading stock transfers...
                      </td>
                    </tr>
                  ) : transferRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-muted">
                        No stock transfers found.
                      </td>
                    </tr>
                  ) : (
                    transferRows.map((t) => {
                      const badge = getTransferStatusBadge(t.transfer_status);
                      const isActing = transferActionId === t.id;
                      const canDispatch = ['REQUESTED', 'APPROVED'].includes(t.transfer_status);
                      const canReceive = t.transfer_status === 'IN_TRANSIT';

                      return (
                        <tr key={t.id}>
                          <td>
                            <span className="fw-bold text-primary d-block">
                              {t.transfer_number}
                            </span>
                            {t.transit_vehicle_ref && (
                              <span className="small text-muted">Ref: {t.transit_vehicle_ref}</span>
                            )}
                          </td>
                          <td>
                            <span className="fw-semibold">{t.from_store_name}</span> &rarr;{' '}
                            <span className="fw-bold text-dark">{t.to_store_name}</span>
                            {(t.from_branch_name || t.to_branch_name) && (
                              <span className="d-block small text-muted">
                                {t.from_branch_name || '-'} &rarr; {t.to_branch_name || '-'}
                              </span>
                            )}
                          </td>
                          <td className="small">
                            {(t.items || [])
                              .map((ti) => `${ti.item_name} (${Number(ti.requested_qty)})`)
                              .join(', ')}
                          </td>
                          <td>
                            <Badge bg={badge.bg} text={badge.text}>
                              {t.transfer_status}
                            </Badge>
                          </td>
                          <td className="text-end">
                            {canDispatch && (
                              <Button
                                type="button"
                                variant="warning"
                                size="sm"
                                className="text-dark fw-semibold"
                                disabled={isActing}
                                onClick={() => handleDispatchTransfer(t)}
                              >
                                {isActing ? (
                                  <Spinner animation="border" size="sm" />
                                ) : (
                                  '1. Dispatch Goods'
                                )}
                              </Button>
                            )}
                            {canReceive && (
                              <Button
                                type="button"
                                variant="success"
                                size="sm"
                                disabled={isActing}
                                onClick={() => handleOpenReceiveModal(t)}
                              >
                                2. Receive Goods
                              </Button>
                            )}
                            {!canDispatch && !canReceive && (
                              <span className="text-muted small">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={transferPagination.page}
              limit={transferLimit}
              total={transferPagination.total}
              totalPages={transferPagination.totalPages}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="transfers"
              loading={transferLoading}
              onPageChange={setTransferPage}
              onLimitChange={(sz) => {
                setTransferLimit(sz);
                setTransferPage(1);
              }}
            />
          </Card>
        </Tab>

        {/* TAB 2: PHYSICAL STOCK AUDITS */}
        <Tab eventKey="audits" title="Physical Stock Audits">
          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs={12} xl="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Physical Audits &amp; Variance Reconciliation (School-Wide)
                  </Card.Title>
                </Col>
                <Col xs={12} xl>
                  <Stack
                    direction="horizontal"
                    gap={2}
                    className="flex-wrap justify-content-xl-end"
                  >
                    <InputGroup className="datatable-search-input">
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search audit no or store..."
                        value={auditSearchInput}
                        onChange={(e) => setAuditSearchInput(e.target.value)}
                      />
                      {auditSearchInput && (
                        <Button
                          variant="outline-secondary"
                          onClick={() => setAuditSearchInput('')}
                          aria-label="Clear search"
                        >
                          <i className="ti ti-x"></i>
                        </Button>
                      )}
                    </InputGroup>

                    <div style={{ minWidth: '185px' }}>
                      <AppSelect
                        id="audit-store-filter"
                        options={auditStoreOptions}
                        value={findSelectOption(auditStoreOptions, auditStoreFilter)}
                        onChange={(opt) => {
                          setAuditStoreFilter(opt ? opt.value : '');
                          setAuditPage(1);
                        }}
                        placeholder="All Stores"
                        isClearable
                      />
                    </div>

                    <div style={{ minWidth: '185px' }}>
                      <AppSelect
                        id="audit-status-filter"
                        options={AUDIT_STATUS_OPTIONS}
                        value={findSelectOption(AUDIT_STATUS_OPTIONS, auditStatusFilter)}
                        onChange={(opt) => {
                          setAuditStatusFilter(opt ? opt.value : '');
                          setAuditPage(1);
                        }}
                        placeholder="All Statuses"
                        isClearable
                        isSearchable={false}
                      />
                    </div>

                    <Button
                      variant="primary"
                      onClick={() => navigate('/admin/inventory/audits/new')}
                    >
                      <i className="ti ti-plus me-1"></i>
                      Add
                    </Button>
                  </Stack>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Audit No</th>
                    <th>Store / Date</th>
                    <th>Variances</th>
                    <th>Status</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLoading ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading physical stock audits...
                      </td>
                    </tr>
                  ) : auditRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-4 text-muted">
                        No physical audits recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditRows.map((a) => {
                      const badge = getAuditStatusBadge(a.audit_status);
                      const isActing = auditActionId === a.id;
                      return (
                        <tr key={a.id}>
                          <td className="fw-bold text-primary">{a.audit_number}</td>
                          <td>
                            <span className="fw-bold d-block">
                              {a.store_name}
                              {a.branch_name ? (
                                <span className="fw-normal text-muted ms-1">({a.branch_name})</span>
                              ) : null}
                            </span>
                            <span className="small text-muted">
                              {a.audit_date
                                ? new Date(a.audit_date).toLocaleDateString('en-GB')
                                : ''}
                            </span>
                          </td>
                          <td className="small">
                            {(a.items || [])
                              .map(
                                (ai) =>
                                  `${ai.item_name}: Sys ${Number(
                                    ai.system_qty_snapshot
                                  )} -> Count ${Number(ai.physical_counted_qty)} (Δ ${Number(
                                    ai.variance_qty
                                  )})`
                              )
                              .join(' | ')}
                          </td>
                          <td>
                            <Badge bg={badge.bg} text={badge.text}>
                              {a.audit_status}
                            </Badge>
                          </td>
                          <td className="text-end">
                            {a.audit_status === 'PENDING_APPROVAL' ? (
                              <Button
                                type="button"
                                variant="success"
                                size="sm"
                                disabled={isActing}
                                onClick={() => handleApproveAudit(a)}
                              >
                                {isActing ? (
                                  <Spinner animation="border" size="sm" />
                                ) : (
                                  'Approve & Reconcile'
                                )}
                              </Button>
                            ) : (
                              <span className="text-muted small">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={auditPagination.page}
              limit={auditLimit}
              total={auditPagination.total}
              totalPages={auditPagination.totalPages}
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              itemLabel="audits"
              loading={auditLoading}
              onPageChange={setAuditPage}
              onLimitChange={(sz) => {
                setAuditLimit(sz);
                setAuditPage(1);
              }}
            />
          </Card>
        </Tab>

        {/* TAB 3: BIN CARD LEDGER & VALUATION REPORTS */}
        <Tab eventKey="reports" title="Bin Card Ledger & Valuation Reports">
          <Row className="g-3">
            {/* KPI OVERVIEW CARDS */}
            {overview && (
              <Col xs={12}>
                <Row className="g-3">
                  <Col xs={12} sm={6} lg={3}>
                    <Card className="shadow-sm h-100">
                      <Card.Body>
                        <div className="text-muted small fw-semibold mb-1">
                          Total Stock Valuation
                        </div>
                        <h4 className="fw-bold text-primary mb-0">
                          ₹{Number(overview.totalValuation || 0).toLocaleString('en-IN')}
                        </h4>
                        <div className="small text-muted mt-1">
                          {Number(overview.totalUnitsOnHand || 0).toLocaleString('en-IN')} units on
                          hand
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>

                  <Col xs={12} sm={6} lg={3}>
                    <Card className="shadow-sm h-100">
                      <Card.Body>
                        <div className="text-muted small fw-semibold mb-1">
                          Active Catalog &amp; Stores
                        </div>
                        <h4 className="fw-bold text-dark mb-0">
                          {Number(overview.totalItems || 0)} SKUs
                        </h4>
                        <div className="small text-muted mt-1">
                          Across {Number(overview.totalStores || 0)} active stores
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>

                  <Col xs={12} sm={6} lg={3}>
                    <Card className="shadow-sm h-100">
                      <Card.Body>
                        <div className="text-muted small fw-semibold mb-1">
                          Open Purchase Orders
                        </div>
                        <h4 className="fw-bold text-info mb-0">
                          {Number(overview.openPurchaseOrders || 0)} POs
                        </h4>
                        <div className="small text-muted mt-1">
                          Value: ₹{Number(overview.openPoValue || 0).toLocaleString('en-IN')}
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>

                  <Col xs={12} sm={6} lg={3}>
                    <Card className="shadow-sm h-100">
                      <Card.Body>
                        <div className="text-muted small fw-semibold mb-1">
                          Low-Stock Reorder Alerts
                        </div>
                        <h4
                          className={`fw-bold mb-0 ${
                            Number(overview.lowStockCount || 0) > 0
                              ? 'text-danger'
                              : 'text-success'
                          }`}
                        >
                          {Number(overview.lowStockCount || 0)} Items
                        </h4>
                        <div className="small text-muted mt-1">
                          {Number(overview.pendingRequisitions || 0)} pending requisitions
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                </Row>
              </Col>
            )}

            {/* CATEGORY VALUATION BREAKDOWN */}
            {overview && Array.isArray(overview.byCategory) && overview.byCategory.length > 0 && (
              <Col xs={12}>
                <Card className="shadow-sm">
                  <Card.Header className="bg-white py-3">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Category-wise Stock Valuation Summary
                    </Card.Title>
                  </Card.Header>
                  <Card.Body className="p-0">
                    <Table striped bordered hover responsive size="sm" className="align-middle mb-0">
                      <thead className="table-light">
                        <tr className="small text-muted">
                          <th>Category Name</th>
                          <th>Classification</th>
                          <th className="text-center">Catalog SKUs</th>
                          <th className="text-end">Total Units On Hand</th>
                          <th className="text-end">Total Valuation (₹)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.byCategory.map((cat, idx) => (
                          <tr key={idx}>
                            <td className="fw-bold text-dark">{cat.category_name}</td>
                            <td>{cat.default_item_type_name || cat.default_item_type || '—'}</td>
                            <td className="text-center">{cat.items_count}</td>
                            <td className="text-end fw-semibold">{Number(cat.total_qty)}</td>
                            <td className="text-end fw-bold text-primary">
                              ₹{Number(cat.valuation || 0).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </Card.Body>
                </Card>
              </Col>
            )}

            {/* SERVER-PAGINATED BIN CARD LEDGER */}
            <Col xs={12}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Row className="align-items-center justify-content-between g-2 mb-2">
                    <Col xs={12} md="auto">
                      <Card.Title as="h5" className="mb-0 fw-bold">
                        Immutable Append-Only Bin Card Ledger
                      </Card.Title>
                    </Col>
                    {hasActiveLedgerFilters && (
                      <Col xs="auto">
                        <Button
                          variant="outline-secondary"
                          onClick={handleClearLedgerFilters}
                        >
                          <i className="ti ti-filter-off me-1"></i>
                          Clear Filters
                        </Button>
                      </Col>
                    )}
                  </Row>

                  <Row className="g-2 align-items-center">
                    <Col xs={12} md={6} lg={3}>
                      <InputGroup>
                        <InputGroup.Text>
                          <i className="ti ti-search"></i>
                        </InputGroup.Text>
                        <Form.Control
                          type="text"
                          placeholder="Search voucher, item, SKU..."
                          value={ledgerSearchInput}
                          onChange={(e) => setLedgerSearchInput(e.target.value)}
                        />
                        {ledgerSearchInput && (
                          <Button
                            variant="outline-secondary"
                            onClick={() => setLedgerSearchInput('')}
                            aria-label="Clear search"
                          >
                            <i className="ti ti-x"></i>
                          </Button>
                        )}
                      </InputGroup>
                    </Col>

                    <Col xs={12} sm={6} lg={2}>
                      <AppSelect
                        id="ledger-store-filter"
                        options={storeOptions}
                        value={findSelectOption(storeOptions, ledgerStoreFilter)}
                        onChange={(opt) => {
                          setLedgerStoreFilter(opt ? opt.value : '');
                          setLedgerPage(1);
                        }}
                        placeholder="All Stores"
                        isClearable
                      />
                    </Col>

                    <Col xs={12} sm={6} lg={3}>
                      <AppSelect
                        id="ledger-item-filter"
                        options={itemOptions}
                        value={findSelectOption(itemOptions, ledgerItemFilter)}
                        onChange={(opt) => {
                          setLedgerItemFilter(opt ? opt.value : '');
                          setLedgerPage(1);
                        }}
                        placeholder="All Items"
                        isClearable
                      />
                    </Col>

                    <Col xs={12} sm={6} lg={2}>
                      <AppSelect
                        id="ledger-txn-type-filter"
                        options={txnTypeOptions}
                        value={findSelectOption(txnTypeOptions, ledgerTxnTypeFilter)}
                        onChange={(opt) => {
                          setLedgerTxnTypeFilter(opt ? opt.value : '');
                          setLedgerPage(1);
                        }}
                        placeholder="All Txn Types"
                        isClearable
                      />
                    </Col>

                    <Col xs={6} sm={3} lg={1}>
                      <Form.Control
                        type="date"
                        aria-label="From Date"
                        title="From Date"
                        value={ledgerFromDate}
                        onChange={(e) => {
                          setLedgerFromDate(e.target.value);
                          setLedgerPage(1);
                        }}
                      />
                    </Col>

                    <Col xs={6} sm={3} lg={1}>
                      <Form.Control
                        type="date"
                        aria-label="To Date"
                        title="To Date"
                        value={ledgerToDate}
                        onChange={(e) => {
                          setLedgerToDate(e.target.value);
                          setLedgerPage(1);
                        }}
                      />
                    </Col>
                  </Row>
                </Card.Header>

                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Timestamp</th>
                        <th>Voucher Ref</th>
                        <th>Transaction Type</th>
                        <th>Store</th>
                        <th>Item (SKU)</th>
                        <th className="text-end">Before</th>
                        <th className="text-end">Delta</th>
                        <th className="text-end">After</th>
                        <th className="text-end">Unit Cost (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledgerLoading ? (
                        <tr>
                          <td colSpan={9} className="text-center py-4 text-muted">
                            <Spinner animation="border" size="sm" className="me-2" />
                            Loading bin card ledger...
                          </td>
                        </tr>
                      ) : ledgerRows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="text-center py-4 text-muted">
                            No stock movements recorded yet.
                          </td>
                        </tr>
                      ) : (
                        ledgerRows.map((l) => (
                          <tr key={l.id}>
                            <td className="small text-muted">
                              {l.created_at
                                ? new Date(l.created_at).toLocaleString('en-GB')
                                : ''}
                            </td>
                            <td className="fw-semibold text-primary">{l.ref_voucher_no}</td>
                            <td>
                              <Badge bg={Number(l.qty_delta) > 0 ? 'success' : 'danger'}>
                                {l.txn_type}
                              </Badge>
                            </td>
                            <td>{l.store_name}</td>
                            <td>
                              <span className="fw-bold text-dark">{l.item_name}</span> ({l.sku_code}
                              )
                            </td>
                            <td className="text-end">{Number(l.qty_before)}</td>
                            <td
                              className={`text-end fw-bold ${
                                Number(l.qty_delta) > 0 ? 'text-success' : 'text-danger'
                              }`}
                            >
                              {Number(l.qty_delta) > 0
                                ? `+${Number(l.qty_delta)}`
                                : Number(l.qty_delta)}
                            </td>
                            <td className="text-end fw-bold text-dark">{Number(l.qty_after)}</td>
                            <td className="text-end">
                              ₹{Number(l.unit_cost || 0).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </Card.Body>

                <TablePaginationFooter
                  page={ledgerPagination.page}
                  limit={ledgerLimit}
                  total={ledgerPagination.total}
                  totalPages={ledgerPagination.totalPages}
                  pageSizeOptions={PAGE_SIZE_OPTIONS}
                  itemLabel="ledger entries"
                  loading={ledgerLoading}
                  onPageChange={setLedgerPage}
                  onLimitChange={(sz) => {
                    setLedgerLimit(sz);
                    setLedgerPage(1);
                  }}
                />
              </Card>
            </Col>
          </Row>
        </Tab>
      </Tabs>

      {/* RECEIVE GOODS MODAL (FOR IN_TRANSIT TRANSFERS) */}
      <Modal
        show={Boolean(receiveModalTransfer)}
        onHide={handleCloseReceiveModal}
        size="lg"
        centered
        backdrop="static"
      >
        <Modal.Header closeButton={!receiveSaving}>
          <Modal.Title as="h5" className="fw-bold">
            Receive Transfer Goods
            {receiveModalTransfer ? ` — ${receiveModalTransfer.transfer_number}` : ''}
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSubmitReceiveTransfer}>
          <Modal.Body>
            {receiveModalTransfer && (
              <>
                <div className="bg-light border rounded p-2 mb-3 small">
                  <Row className="g-2">
                    <Col sm={6}>
                      <span className="text-muted d-block">From Source Store</span>
                      <strong>{receiveModalTransfer.from_store_name}</strong>
                    </Col>
                    <Col sm={6}>
                      <span className="text-muted d-block">To Destination Store</span>
                      <strong>{receiveModalTransfer.to_store_name}</strong>
                    </Col>
                  </Row>
                </div>

                {hasShortageInModal && (
                  <Alert variant="warning" className="py-2 small">
                    One or more items have received quantity less than dispatched quantity. The
                    transfer will be marked <strong>PARTIALLY_RECEIVED</strong> and the shortage
                    logged as transit loss.
                  </Alert>
                )}

                <Table striped bordered hover responsive size="sm" className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th>Item</th>
                      <th className="text-end" style={{ width: '110px' }}>
                        Dispatched
                      </th>
                      <th style={{ width: '130px' }}>Received Qty</th>
                      <th className="text-end" style={{ width: '90px' }}>
                        Shortage
                      </th>
                      <th>Discrepancy Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receiveLines.map((line, idx) => {
                      const recQty = Number(line.received_qty);
                      const shortage = Math.max(
                        0,
                        Number((line.dispatched_qty - (Number.isFinite(recQty) ? recQty : 0)).toFixed(4))
                      );
                      return (
                        <tr key={line.id || idx}>
                          <td className="small">
                            <span className="fw-semibold d-block">{line.item_name}</span>
                            <span className="text-muted">
                              {line.sku_code}
                              {line.asset_tag_code ? ` • Tag: ${line.asset_tag_code}` : ''}
                            </span>
                          </td>
                          <td className="text-end fw-semibold">
                            {line.dispatched_qty} {line.unit_symbol || ''}
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="0"
                              max={line.dispatched_qty}
                              step="0.01"
                              value={line.received_qty}
                              disabled={receiveSaving}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReceiveLines((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, received_qty: val } : row
                                  )
                                );
                              }}
                              required
                            />
                          </td>
                          <td
                            className={`text-end fw-bold ${
                              shortage > 0 ? 'text-danger' : 'text-muted'
                            }`}
                          >
                            {shortage}
                          </td>
                          <td>
                            <Form.Control
                              type="text"
                              placeholder={shortage > 0 ? 'Explain shortage/damage...' : 'Optional'}
                              value={line.discrepancy_note}
                              disabled={receiveSaving}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReceiveLines((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, discrepancy_note: val } : row
                                  )
                                );
                              }}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="outline-secondary"
              onClick={handleCloseReceiveModal}
              disabled={receiveSaving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="success" disabled={receiveSaving}>
              {receiveSaving ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Confirming Receipt...
                </>
              ) : (
                'Confirm Receipt'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default InventoryTransfersAuditsReports;
