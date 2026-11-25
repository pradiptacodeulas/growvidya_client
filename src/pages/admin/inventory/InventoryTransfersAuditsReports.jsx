import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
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
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-1 fw-bold">
            Stock Transfers, Physical Audits &amp; Bin Card Reports
          </h3>
          <p className="text-muted small mb-0">
            Two-phase inter-store/campus transfers, blind audit reconciliation &amp; immutable append-only stock ledger
          </p>
        </div>
      </div>

      <ul className="nav nav-tabs nav-tabs-solid mb-4">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'transfers' ? 'active' : ''}`}
            onClick={() => setActiveTab('transfers')}
          >
            <i className="ti ti-arrows-transfer-up me-1"></i>
            Two-Phase Stock Transfers ({transfers.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'audits' ? 'active' : ''}`}
            onClick={() => setActiveTab('audits')}
          >
            <i className="ti ti-clipboard-check me-1"></i>
            Physical Stock Audits ({audits.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() => setActiveTab('reports')}
          >
            <i className="ti ti-report-analytics me-1"></i>
            Bin Card Ledger &amp; Valuation Reports ({ledger.length})
          </button>
        </li>
      </ul>

      {/* TAB 1: TWO-PHASE TRANSFERS */}
      {activeTab === 'transfers' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Initiate Store / Campus Transfer</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateTransfer}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">From Source Store *</label>
                    <select
                      className="form-select form-select-sm"
                      value={transferForm.from_store_id}
                      onChange={(e) =>
                        setTransferForm({ ...transferForm, from_store_id: e.target.value })
                      }
                      required
                    >
                      <option value="">Select Source Store</option>
                      {stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.store_name} ({s.branch_name || 'Main'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">To Destination Store *</label>
                    <select
                      className="form-select form-select-sm"
                      value={transferForm.to_store_id}
                      onChange={(e) =>
                        setTransferForm({ ...transferForm, to_store_id: e.target.value })
                      }
                      required
                    >
                      <option value="">Select Destination Store</option>
                      {stores
                        .filter((s) => String(s.id) !== String(transferForm.from_store_id))
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.store_name} ({s.branch_name || 'Main'})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Vehicle / Challan Ref</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={transferForm.transit_vehicle_ref}
                      onChange={(e) =>
                        setTransferForm({
                          ...transferForm,
                          transit_vehicle_ref: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="border-top pt-2 mb-2">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="small fw-bold">Transfer Items</span>
                      <button
                        type="button"
                        className="btn btn-xs btn-outline-primary"
                        onClick={() =>
                          setTransferForm({
                            ...transferForm,
                            items: [...transferForm.items, { item_id: '', requested_qty: 1 }],
                          })
                        }
                      >
                        + Add Line
                      </button>
                    </div>
                    {transferForm.items.map((row, idx) => (
                      <div className="row g-1 mb-1" key={idx}>
                        <div className="col-8">
                          <select
                            className="form-select form-select-sm"
                            value={row.item_id}
                            onChange={(e) => {
                              const next = [...transferForm.items];
                              next[idx].item_id = e.target.value;
                              setTransferForm({ ...transferForm, items: next });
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
                        <div className="col-4">
                          <input
                            type="number"
                            min="1"
                            className="form-control form-control-sm"
                            value={row.requested_qty}
                            onChange={(e) => {
                              const next = [...transferForm.items];
                              next[idx].requested_qty = e.target.value;
                              setTransferForm({ ...transferForm, items: next });
                            }}
                            required
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <button type="submit" className="btn btn-primary btn-sm w-100 mt-2">
                    Create &amp; Reserve Transfer
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">
                  Inter-Store &amp; Inter-Branch Transfers
                </h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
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
                        <td colSpan="5" className="text-center py-4 text-muted">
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
                            <span
                              className={`badge ${
                                t.transfer_status === 'RECEIVED'
                                  ? 'bg-success'
                                  : t.transfer_status === 'IN_TRANSIT'
                                  ? 'bg-warning text-dark'
                                  : 'bg-info'
                              }`}
                            >
                              {t.transfer_status}
                            </span>
                          </td>
                          <td className="text-end">
                            {t.transfer_status === 'APPROVED' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-warning text-dark fw-semibold"
                                onClick={async () => {
                                  try {
                                    await dispatchInventoryTransferApi(t.id);
                                    toast.success('Dispatched (IN_TRANSIT).');
                                    loadData();
                                  } catch (err) {
                                    toast.error(err?.response?.data?.message || 'Dispatch failed.');
                                  }
                                }}
                              >
                                1. Dispatch Goods
                              </button>
                            )}
                            {t.transfer_status === 'IN_TRANSIT' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={async () => {
                                  try {
                                    await receiveInventoryTransferApi(t.id);
                                    toast.success('Received into destination store.');
                                    loadData();
                                  } catch (err) {
                                    toast.error(err?.response?.data?.message || 'Receipt failed.');
                                  }
                                }}
                              >
                                2. Confirm Receipt
                              </button>
                            )}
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

      {/* TAB 2: PHYSICAL AUDITS */}
      {activeTab === 'audits' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Record Physical Stock Audit</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateAudit}>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Store *</label>
                      <select
                        className="form-select form-select-sm"
                        value={auditForm.store_id}
                        onChange={(e) =>
                          setAuditForm({ ...auditForm, store_id: e.target.value })
                        }
                        required
                      >
                        <option value="">Select Store</option>
                        {stores.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.store_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Audit Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={auditForm.audit_date}
                        onChange={(e) =>
                          setAuditForm({ ...auditForm, audit_date: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="border-top pt-2 mb-2">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="small fw-bold">Physical Counted Quantities</span>
                      <button
                        type="button"
                        className="btn btn-xs btn-outline-primary"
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
                      </button>
                    </div>
                    {auditForm.items.map((row, idx) => (
                      <div className="row g-1 mb-1" key={idx}>
                        <div className="col-5">
                          <select
                            className="form-select form-select-sm"
                            value={row.item_id}
                            onChange={(e) => {
                              const next = [...auditForm.items];
                              next[idx].item_id = e.target.value;
                              setAuditForm({ ...auditForm, items: next });
                            }}
                            required
                          >
                            <option value="">Select Item</option>
                            {items.map((it) => (
                              <option key={it.id} value={it.id}>
                                {it.item_name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-3">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className="form-control form-control-sm"
                            placeholder="Counted"
                            value={row.physical_counted_qty}
                            onChange={(e) => {
                              const next = [...auditForm.items];
                              next[idx].physical_counted_qty = e.target.value;
                              setAuditForm({ ...auditForm, items: next });
                            }}
                            required
                          />
                        </div>
                        <div className="col-4">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Reason"
                            value={row.variance_reason}
                            onChange={(e) => {
                              const next = [...auditForm.items];
                              next[idx].variance_reason = e.target.value;
                              setAuditForm({ ...auditForm, items: next });
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <button type="submit" className="btn btn-primary btn-sm w-100 mt-2">
                    Submit Physical Audit
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Physical Audits &amp; Variance Reconciliation</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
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
                        <td colSpan="5" className="text-center py-4 text-muted">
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
                                  `${ai.item_name}: Sys ${Number(ai.system_qty_snapshot)} -> Count ${Number(
                                    ai.physical_counted_qty
                                  )} (Δ ${Number(ai.variance_qty)})`
                              )
                              .join(' | ')}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                a.audit_status === 'POSTED'
                                  ? 'bg-success'
                                  : 'bg-warning text-dark'
                              }`}
                            >
                              {a.audit_status}
                            </span>
                          </td>
                          <td className="text-end">
                            {a.audit_status !== 'POSTED' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={async () => {
                                  try {
                                    await approveInventoryAuditApi(a.id);
                                    toast.success('Audit reconciled and posted to stock ledger.');
                                    loadData();
                                  } catch (err) {
                                    toast.error(err?.response?.data?.message || 'Approval failed.');
                                  }
                                }}
                              >
                                Approve &amp; Reconcile
                              </button>
                            )}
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

      {/* TAB 3: IMMUTABLE BIN CARD LEDGER & CATEGORY VALUATION REPORT */}
      {activeTab === 'reports' && (
        <div className="row g-3">
          {overview && Array.isArray(overview.byCategory) && overview.byCategory.length > 0 && (
            <div className="col-12">
              <div className="card border-0 shadow-sm">
                <div className="card-header bg-white">
                  <h5 className="card-title mb-0 fw-bold">Category-wise Stock Valuation Summary</h5>
                </div>
                <div className="card-body p-0">
                  <table className="table table-sm table-hover align-middle mb-0">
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
                  </table>
                </div>
              </div>
            </div>
          )}

          <div className="col-12">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white d-flex justify-content-between align-items-center flex-wrap gap-2">
                <h5 className="card-title mb-0 fw-bold">
                  Immutable Append-Only Bin Card Ledger (inv_stock_ledger)
                </h5>
                <div className="d-flex gap-2">
                  <select
                    className="form-select form-select-sm"
                    value={ledgerFilter.storeId}
                    onChange={(e) =>
                      setLedgerFilter({ ...ledgerFilter, storeId: e.target.value })
                    }
                  >
                    <option value="">All Stores</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.store_name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="form-select form-select-sm"
                    value={ledgerFilter.itemId}
                    onChange={(e) =>
                      setLedgerFilter({ ...ledgerFilter, itemId: e.target.value })
                    }
                  >
                    <option value="">All Items</option>
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.item_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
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
                          <td colSpan="9" className="text-center py-4 text-muted">
                            {loading ? 'Loading bin card ledger...' : 'No stock movements recorded yet.'}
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
                              <span
                                className={`badge ${
                                  Number(l.qty_delta) > 0
                                    ? 'bg-success-transparent text-success'
                                    : 'bg-danger-transparent text-danger'
                                }`}
                              >
                                {l.txn_type}
                              </span>
                            </td>
                            <td>{l.store_name}</td>
                            <td>
                              <span className="fw-bold text-dark">{l.item_name}</span> ({l.sku_code})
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
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryTransfersAuditsReports;
