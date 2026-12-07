import { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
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
  fetchInventoryTransfersApi,
  createInventoryTransferApi,
  dispatchInventoryTransferApi,
  receiveInventoryTransferApi,
  fetchInventoryAuditsApi,
  createInventoryAuditApi,
  approveInventoryAuditApi,
  fetchInventoryLedgerApi,
  fetchInventoryOverviewApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
} from '../../../api/adminInventory.api';

const findOption = (options, value) =>
  value !== '' && value !== null && value !== undefined
    ? options.find((opt) => String(opt.value) === String(value)) || null
    : null;

const InventoryTransfersAuditsReports = () => {
  const location = useLocation();
  const resolveTab = (path) => {
    if (path.includes('/transfers')) return 'transfers';
    if (path.includes('/audits')) return 'audits';
    return 'reports';
  };

  const [activeTab, setActiveTab] = useState(() => resolveTab(location.pathname));
  const [loading, setLoading] = useState(false);

  const [transfers, setTransfers] = useState([]);
  const [audits, setAudits] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [overview, setOverview] = useState(null);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);

  const [ledgerFilter, setLedgerFilter] = useState({
    storeId: '',
    itemId: '',
    txnType: '',
  });

  const [transferForm, setTransferForm] = useState({
    from_store_id: '',
    to_store_id: '',
    transit_vehicle_ref: '',
    remarks: '',
    items: [{ item_id: '', requested_qty: 1 }],
  });

  const [auditForm, setAuditForm] = useState({
    store_id: '',
    audit_date: new Date().toISOString().slice(0, 10),
    remarks: '',
    items: [{ item_id: '', physical_counted_qty: 0, variance_reason: '' }],
  });

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const storeWithBranchOptions = useMemo(
    () =>
      stores.map((s) => ({
        value: String(s.id),
        label: `${s.store_name} (${s.branch_name || 'Main'})`,
      })),
    [stores]
  );

  const destinationStoreOptions = useMemo(
    () =>
      stores
        .filter((s) => String(s.id) !== String(transferForm.from_store_id))
        .map((s) => ({
          value: String(s.id),
          label: `${s.store_name} (${s.branch_name || 'Main'})`,
        })),
    [stores, transferForm.from_store_id]
  );

  const itemOptions = useMemo(
    () => items.map((it) => ({ value: String(it.id), label: `${it.item_name} (${it.sku_code})` })),
    [items]
  );

  useEffect(() => {
    setActiveTab(resolveTab(location.pathname));
  }, [location.pathname]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [trfRes, audRes, ledRes, ovRes, stRes, itRes] = await Promise.all([
        fetchInventoryTransfersApi().catch(() => ({ data: [] })),
        fetchInventoryAuditsApi().catch(() => ({ data: [] })),
        fetchInventoryLedgerApi(ledgerFilter).catch(() => ({ data: [] })),
        fetchInventoryOverviewApi().catch(() => ({ data: null })),
        fetchInventoryStoresApi().catch(() => ({ data: [] })),
        fetchInventoryItemsApi().catch(() => ({ data: [] })),
      ]);

      setTransfers(Array.isArray(trfRes?.data) ? trfRes.data : []);
      setAudits(Array.isArray(audRes?.data) ? audRes.data : []);
      setLedger(Array.isArray(ledRes?.data) ? ledRes.data : []);
      if (ovRes?.data) setOverview(ovRes.data);
      setStores(Array.isArray(stRes?.data) ? stRes.data : []);
      setItems(Array.isArray(itRes?.data) ? itRes.data : []);
    } catch (err) {
      toast.error('Failed to load transfers, audits & ledger reports.');
    } finally {
      setLoading(false);
    }
  }, [ledgerFilter]);

  useEffect(() => {
    loadData();
    const onBranchChange = () => loadData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadData]);

  const handleCreateTransfer = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = transferForm.items.filter((i) => Number(i.item_id) > 0);
      await createInventoryTransferApi({ ...transferForm, items: cleanItems });
      toast.success('Transfer created and stock reserved at source store.');
      setTransferForm({
        from_store_id: '',
        to_store_id: '',
        transit_vehicle_ref: '',
        remarks: '',
        items: [{ item_id: '', requested_qty: 1 }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create stock transfer.');
    }
  };

  const handleCreateAudit = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = auditForm.items.filter((i) => Number(i.item_id) > 0);
      await createInventoryAuditApi({ ...auditForm, items: cleanItems });
      toast.success('Physical stock audit recorded.');
      setAuditForm({
        store_id: '',
        audit_date: new Date().toISOString().slice(0, 10),
        remarks: '',
        items: [{ item_id: '', physical_counted_qty: 0, variance_reason: '' }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to record physical audit.');
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">
            Stock Transfers, Physical Audits &amp; Bin Card Reports
          </h3>
          <p className="text-muted small mb-0">
            Two-phase inter-store/campus transfers, blind audit reconciliation &amp; immutable
            append-only stock ledger
          </p>
        </Col>
        <Col xs="auto">
          <Button variant="outline-primary" size="sm" onClick={loadData} disabled={loading}>
            {loading ? (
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
        onSelect={(key) => key && setActiveTab(key)}
        className="mb-3"
      >
        {/* TAB 1: TWO-PHASE TRANSFERS */}
        <Tab
          eventKey="transfers"
          title={
            <>
              <i className="ti ti-arrows-transfer-up me-1"></i>
              Two-Phase Stock Transfers ({transfers.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Initiate Store / Campus Transfer
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCreateTransfer}>
                    <Form.Group className="mb-2" controlId="transferFromStore">
                      <Form.Label className="small fw-semibold">
                        From Source Store <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="transferFromStore"
                        size="sm"
                        options={storeWithBranchOptions}
                        value={findOption(storeWithBranchOptions, transferForm.from_store_id)}
                        onChange={(opt) => {
                          const nextFrom = opt ? opt.value : '';
                          setTransferForm((prev) => ({
                            ...prev,
                            from_store_id: nextFrom,
                            to_store_id:
                              String(prev.to_store_id) === String(nextFrom)
                                ? ''
                                : prev.to_store_id,
                          }));
                        }}
                        placeholder="Select Source Store"
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="transferToStore">
                      <Form.Label className="small fw-semibold">
                        To Destination Store <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="transferToStore"
                        size="sm"
                        options={destinationStoreOptions}
                        value={findOption(destinationStoreOptions, transferForm.to_store_id)}
                        onChange={(opt) =>
                          setTransferForm({ ...transferForm, to_store_id: opt ? opt.value : '' })
                        }
                        placeholder="Select Destination Store"
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-3" controlId="transferVehicleRef">
                      <Form.Label className="small fw-semibold">Vehicle / Challan Ref</Form.Label>
                      <Form.Control
                        type="text"
                        size="sm"
                        value={transferForm.transit_vehicle_ref}
                        onChange={(e) =>
                          setTransferForm({
                            ...transferForm,
                            transit_vehicle_ref: e.target.value,
                          })
                        }
                      />
                    </Form.Group>

                    <div className="border-top pt-2 mb-2">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-bold">Transfer Items</span>
                        <Button
                          type="button"
                          variant="outline-primary"
                          size="sm"
                          onClick={() =>
                            setTransferForm({
                              ...transferForm,
                              items: [...transferForm.items, { item_id: '', requested_qty: 1 }],
                            })
                          }
                        >
                          + Add Line
                        </Button>
                      </div>
                      {transferForm.items.map((row, idx) => (
                        <Row className="g-1 mb-2 align-items-center" key={idx}>
                          <Col xs={8}>
                            <AppSelect
                              size="sm"
                              options={itemOptions}
                              value={findOption(itemOptions, row.item_id)}
                              onChange={(opt) => {
                                const next = [...transferForm.items];
                                next[idx] = { ...next[idx], item_id: opt ? opt.value : '' };
                                setTransferForm({ ...transferForm, items: next });
                              }}
                              placeholder="Select Item"
                              required
                            />
                          </Col>
                          <Col xs={4}>
                            <Form.Control
                              type="number"
                              size="sm"
                              min="1"
                              value={row.requested_qty}
                              onChange={(e) => {
                                const next = [...transferForm.items];
                                next[idx] = { ...next[idx], requested_qty: e.target.value };
                                setTransferForm({ ...transferForm, items: next });
                              }}
                              required
                            />
                          </Col>
                        </Row>
                      ))}
                    </div>

                    <Button type="submit" variant="primary" size="sm" className="w-100 mt-2">
                      Create &amp; Reserve Transfer
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Inter-Store &amp; Inter-Branch Transfers
                  </Card.Title>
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
                      {transfers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-4 text-muted">
                            No stock transfers found.
                          </td>
                        </tr>
                      ) : (
                        transfers.map((t) => (
                          <tr key={t.id}>
                            <td className="fw-bold text-primary">{t.transfer_number}</td>
                            <td>
                              <span className="fw-semibold">{t.from_store_name}</span> &rarr;{' '}
                              <span className="fw-bold text-dark">{t.to_store_name}</span>
                            </td>
                            <td className="small">
                              {(t.items || [])
                                .map((ti) => `${ti.item_name} (${Number(ti.requested_qty)})`)
                                .join(', ')}
                            </td>
                            <td>
                              <Badge
                                bg={
                                  t.transfer_status === 'RECEIVED'
                                    ? 'success'
                                    : t.transfer_status === 'IN_TRANSIT'
                                    ? 'warning'
                                    : 'info'
                                }
                                text={t.transfer_status !== 'RECEIVED' ? 'dark' : undefined}
                              >
                                {t.transfer_status}
                              </Badge>
                            </td>
                            <td className="text-end">
                              {t.transfer_status === 'APPROVED' && (
                                <Button
                                  type="button"
                                  variant="warning"
                                  size="sm"
                                  className="text-dark fw-semibold"
                                  onClick={async () => {
                                    try {
                                      await dispatchInventoryTransferApi(t.id);
                                      toast.success('Dispatched (IN_TRANSIT).');
                                      loadData();
                                    } catch (err) {
                                      toast.error(
                                        err?.response?.data?.message || 'Dispatch failed.'
                                      );
                                    }
                                  }}
                                >
                                  1. Dispatch Goods
                                </Button>
                              )}
                              {t.transfer_status === 'IN_TRANSIT' && (
                                <Button
                                  type="button"
                                  variant="success"
                                  size="sm"
                                  onClick={async () => {
                                    try {
                                      await receiveInventoryTransferApi(t.id);
                                      toast.success('Received into destination store.');
                                      loadData();
                                    } catch (err) {
                                      toast.error(
                                        err?.response?.data?.message || 'Receipt failed.'
                                      );
                                    }
                                  }}
                                >
                                  2. Confirm Receipt
                                </Button>
                              )}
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

        {/* TAB 2: PHYSICAL AUDITS */}
        <Tab
          eventKey="audits"
          title={
            <>
              <i className="ti ti-clipboard-check me-1"></i>
              Physical Stock Audits ({audits.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={5}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Record Physical Stock Audit
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCreateAudit}>
                    <Row className="g-2 mb-3">
                      <Col xs={6}>
                        <Form.Group controlId="auditStore">
                          <Form.Label className="small fw-semibold">
                            Store <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="auditStore"
                            size="sm"
                            options={storeOptions}
                            value={findOption(storeOptions, auditForm.store_id)}
                            onChange={(opt) =>
                              setAuditForm({ ...auditForm, store_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Store"
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="auditDate">
                          <Form.Label className="small fw-semibold">Audit Date</Form.Label>
                          <Form.Control
                            type="date"
                            size="sm"
                            value={auditForm.audit_date}
                            onChange={(e) =>
                              setAuditForm({ ...auditForm, audit_date: e.target.value })
                            }
                            required
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <div className="border-top pt-2 mb-2">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-bold">Physical Counted Quantities</span>
                        <Button
                          type="button"
                          variant="outline-primary"
                          size="sm"
                          onClick={() =>
                            setAuditForm({
                              ...auditForm,
                              items: [
                                ...auditForm.items,
                                { item_id: '', physical_counted_qty: 0, variance_reason: '' },
                              ],
                            })
                          }
                        >
                          + Add Item
                        </Button>
                      </div>
                      {auditForm.items.map((row, idx) => (
                        <Row className="g-1 mb-2 align-items-center" key={idx}>
                          <Col xs={5}>
                            <AppSelect
                              size="sm"
                              options={itemOptions}
                              value={findOption(itemOptions, row.item_id)}
                              onChange={(opt) => {
                                const next = [...auditForm.items];
                                next[idx] = { ...next[idx], item_id: opt ? opt.value : '' };
                                setAuditForm({ ...auditForm, items: next });
                              }}
                              placeholder="Select Item"
                              required
                            />
                          </Col>
                          <Col xs={3}>
                            <Form.Control
                              type="number"
                              size="sm"
                              min="0"
                              step="0.01"
                              placeholder="Counted"
                              value={row.physical_counted_qty}
                              onChange={(e) => {
                                const next = [...auditForm.items];
                                next[idx] = { ...next[idx], physical_counted_qty: e.target.value };
                                setAuditForm({ ...auditForm, items: next });
                              }}
                              required
                            />
                          </Col>
                          <Col xs={4}>
                            <Form.Control
                              type="text"
                              size="sm"
                              placeholder="Reason"
                              value={row.variance_reason}
                              onChange={(e) => {
                                const next = [...auditForm.items];
                                next[idx] = { ...next[idx], variance_reason: e.target.value };
                                setAuditForm({ ...auditForm, items: next });
                              }}
                            />
                          </Col>
                        </Row>
                      ))}
                    </div>

                    <Button type="submit" variant="primary" size="sm" className="w-100 mt-2">
                      Submit Physical Audit
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={7}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Physical Audits &amp; Variance Reconciliation
                  </Card.Title>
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
                      {audits.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-4 text-muted">
                            No physical audits recorded yet.
                          </td>
                        </tr>
                      ) : (
                        audits.map((a) => (
                          <tr key={a.id}>
                            <td className="fw-bold text-primary">{a.audit_number}</td>
                            <td>
                              <span className="fw-bold d-block">{a.store_name}</span>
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
                              <Badge
                                bg={a.audit_status === 'POSTED' ? 'success' : 'warning'}
                                text={a.audit_status === 'POSTED' ? undefined : 'dark'}
                              >
                                {a.audit_status}
                              </Badge>
                            </td>
                            <td className="text-end">
                              {a.audit_status !== 'POSTED' && (
                                <Button
                                  type="button"
                                  variant="success"
                                  size="sm"
                                  onClick={async () => {
                                    try {
                                      await approveInventoryAuditApi(a.id);
                                      toast.success(
                                        'Audit reconciled and posted to stock ledger.'
                                      );
                                      loadData();
                                    } catch (err) {
                                      toast.error(
                                        err?.response?.data?.message || 'Approval failed.'
                                      );
                                    }
                                  }}
                                >
                                  Approve &amp; Reconcile
                                </Button>
                              )}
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

        {/* TAB 3: IMMUTABLE BIN CARD LEDGER & CATEGORY VALUATION REPORT */}
        <Tab
          eventKey="reports"
          title={
            <>
              <i className="ti ti-report-analytics me-1"></i>
              Bin Card Ledger &amp; Valuation Reports ({ledger.length})
            </>
          }
        >
          <Row className="g-3">
            {overview && Array.isArray(overview.byCategory) && overview.byCategory.length > 0 && (
              <Col xs={12}>
                <Card className="shadow-sm">
                  <Card.Header className="bg-white">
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
                            <td>{cat.default_item_type}</td>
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

            <Col xs={12}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Immutable Append-Only Bin Card Ledger (inv_stock_ledger)
                  </Card.Title>
                  <Stack direction="horizontal" gap={2} className="flex-wrap">
                    <div style={{ minWidth: '185px' }}>
                      <AppSelect
                        id="ledger-store-filter"
                        size="sm"
                        options={storeOptions}
                        value={findOption(storeOptions, ledgerFilter.storeId)}
                        onChange={(opt) =>
                          setLedgerFilter({ ...ledgerFilter, storeId: opt ? opt.value : '' })
                        }
                        placeholder="All Stores"
                        isClearable
                      />
                    </div>
                    <div style={{ minWidth: '215px' }}>
                      <AppSelect
                        id="ledger-item-filter"
                        size="sm"
                        options={itemOptions}
                        value={findOption(itemOptions, ledgerFilter.itemId)}
                        onChange={(opt) =>
                          setLedgerFilter({ ...ledgerFilter, itemId: opt ? opt.value : '' })
                        }
                        placeholder="All Items"
                        isClearable
                      />
                    </div>
                  </Stack>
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
                      {ledger.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="text-center py-4 text-muted">
                            {loading ? (
                              <>
                                <Spinner animation="border" size="sm" className="me-2" />
                                Loading bin card ledger...
                              </>
                            ) : (
                              'No stock movements recorded yet.'
                            )}
                          </td>
                        </tr>
                      ) : (
                        ledger.map((l) => (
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
              </Card>
            </Col>
          </Row>
        </Tab>
      </Tabs>
    </div>
  );
};

export default InventoryTransfersAuditsReports;
