import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import {
  fetchInventoryStockApi,
  postInventoryOpeningStockApi,
  fetchInventoryBatchesApi,
  fetchInventorySerialsApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
} from '../../../api/adminInventory.api';

const InventoryStockAndAssets = () => {
  const [activeTab, setActiveTab] = useState('balances');
  const [loading, setLoading] = useState(false);

  const [balances, setBalances] = useState([]);
  const [batches, setBatches] = useState([]);
  const [serials, setSerials] = useState([]);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);

  const [storeFilter, setStoreFilter] = useState('');
  const [lowStockFilter, setLowStockFilter] = useState(false);
  const [search, setSearch] = useState('');

  const [openingForm, setOpeningForm] = useState({
    store_id: '',
    item_id: '',
    quantity: '',
    unit_cost: '',
    rack_bin_code: '',
    batch_no: '',
    expiry_date: '',
    warranty_expiry_date: '',
    remarks: '',
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [balRes, batRes, serRes, stRes, itRes] = await Promise.all([
        fetchInventoryStockApi({
          storeId: storeFilter,
          lowStockOnly: lowStockFilter,
          search,
        }).catch(() => ({ data: [] })),
        fetchInventoryBatchesApi({ storeId: storeFilter }).catch(() => ({ data: [] })),
        fetchInventorySerialsApi({ storeId: storeFilter, search }).catch(() => ({ data: [] })),
        fetchInventoryStoresApi().catch(() => ({ data: [] })),
        fetchInventoryItemsApi().catch(() => ({ data: [] })),
      ]);

      setBalances(Array.isArray(balRes?.data) ? balRes.data : []);
      setBatches(Array.isArray(batRes?.data) ? batRes.data : []);
      setSerials(Array.isArray(serRes?.data) ? serRes.data : []);
      setStores(Array.isArray(stRes?.data) ? stRes.data : []);
      setItems(Array.isArray(itRes?.data) ? itRes.data : []);
    } catch (err) {
      toast.error('Failed to load stock & serialized assets.');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, lowStockFilter, search]);

  useEffect(() => {
    loadData();
    const onBranchChange = () => loadData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadData]);

  const handlePostOpeningStock = async (e) => {
    e.preventDefault();
    try {
      await postInventoryOpeningStockApi(openingForm);
      toast.success('Opening stock posted to balance & immutable ledger.');
      setOpeningForm({
        store_id: '',
        item_id: '',
        quantity: '',
        unit_cost: '',
        rack_bin_code: '',
        batch_no: '',
        expiry_date: '',
        warranty_expiry_date: '',
        remarks: '',
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to post opening stock.');
    }
  };

  return (
    <div className="content">
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-1 fw-bold">Live Stock, FEFO Batches &amp; Serialized Assets</h3>
          <p className="text-muted small mb-0">
            Real-time store stock snapshots, Weighted Average Cost valuation, expiry lots &amp; QR fixed asset tags
          </p>
        </div>
        <div className="d-flex align-items-center gap-2">
          <select
            className="form-select form-select-sm"
            style={{ width: '190px' }}
            value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
          >
            <option value="">All Campus Stores</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.store_name}
              </option>
            ))}
          </select>
          <input
            type="text"
            className="form-control form-control-sm"
            placeholder="Search SKU / Item / Asset Tag..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: '210px' }}
          />
        </div>
      </div>

      <ul className="nav nav-tabs nav-tabs-solid mb-4">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'balances' ? 'active' : ''}`}
            onClick={() => setActiveTab('balances')}
          >
            <i className="ti ti-database me-1"></i>
            Live Stock Balances ({balances.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'serials' ? 'active' : ''}`}
            onClick={() => setActiveTab('serials')}
          >
            <i className="ti ti-qrcode me-1"></i>
            Serialized Fixed Assets ({serials.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'batches' ? 'active' : ''}`}
            onClick={() => setActiveTab('batches')}
          >
            <i className="ti ti-calendar-time me-1"></i>
            FEFO Batch Lots ({batches.length})
          </button>
        </li>
      </ul>

      {/* TAB 1: LIVE STOCK BALANCES + OPENING STOCK ENTRY */}
      {activeTab === 'balances' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Post Opening Stock</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handlePostOpeningStock}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Target Store *</label>
                    <select
                      className="form-select form-select-sm"
                      value={openingForm.store_id}
                      onChange={(e) =>
                        setOpeningForm({ ...openingForm, store_id: e.target.value })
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
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Catalog Item *</label>
                    <select
                      className="form-select form-select-sm"
                      value={openingForm.item_id}
                      onChange={(e) => {
                        const sel = items.find((i) => Number(i.id) === Number(e.target.value));
                        setOpeningForm({
                          ...openingForm,
                          item_id: e.target.value,
                          unit_cost: sel ? sel.standard_purchase_price || '' : '',
                        });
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
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Quantity *</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={openingForm.quantity}
                        onChange={(e) =>
                          setOpeningForm({ ...openingForm, quantity: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Unit Cost (₹) *</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={openingForm.unit_cost}
                        onChange={(e) =>
                          setOpeningForm({ ...openingForm, unit_cost: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Rack / Bin Code</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={openingForm.rack_bin_code}
                        onChange={(e) =>
                          setOpeningForm({ ...openingForm, rack_bin_code: e.target.value })
                        }
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Batch No (If Batch)</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={openingForm.batch_no}
                        onChange={(e) =>
                          setOpeningForm({ ...openingForm, batch_no: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Expiry Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={openingForm.expiry_date}
                        onChange={(e) =>
                          setOpeningForm({ ...openingForm, expiry_date: e.target.value })
                        }
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Warranty Expiry</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={openingForm.warranty_expiry_date}
                        onChange={(e) =>
                          setOpeningForm({
                            ...openingForm,
                            warranty_expiry_date: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    Post Opening Stock
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white d-flex justify-content-between align-items-center">
                <h5 className="card-title mb-0 fw-bold">Store-wise Live Stock Snapshot</h5>
                <div className="form-check mb-0">
                  <input
                    type="checkbox"
                    className="form-check-input"
                    id="chkLowOnly"
                    checked={lowStockFilter}
                    onChange={(e) => setLowStockFilter(e.target.checked)}
                  />
                  <label className="form-check-label small fw-semibold text-danger" htmlFor="chkLowOnly">
                    Low-Stock Reorder Alerts Only
                  </label>
                </div>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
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
                      {balances.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center py-4 text-muted">
                            {loading ? 'Loading stock...' : 'No stock balances recorded yet.'}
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
                                {Number(b.on_hand_qty)} {b.unit_symbol}
                              </td>
                              <td className="text-end text-warning">
                                {Number(b.reserved_qty)}
                              </td>
                              <td className="text-end">
                                <span
                                  className={`badge ${
                                    isLow ? 'bg-danger text-white' : 'bg-success-transparent text-success'
                                  }`}
                                >
                                  {Number(b.available_qty)} {b.unit_symbol}
                                </span>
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
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SERIALIZED FIXED ASSETS */}
      {activeTab === 'serials' && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white d-flex justify-content-between align-items-center">
            <h5 className="card-title mb-0 fw-bold">Serialized Fixed Assets &amp; Custody Register</h5>
            <button
              type="button"
              className="btn btn-sm btn-outline-dark"
              onClick={() => window.print()}
            >
              <i className="ti ti-printer me-1"></i>Print Asset Tag Register
            </button>
          </div>
          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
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
                  {serials.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="text-center py-4 text-muted">
                        No serialized fixed assets found.
                      </td>
                    </tr>
                  ) : (
                    serials.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <span className="badge bg-dark text-white font-monospace">
                            <i className="ti ti-qrcode me-1"></i>
                            {s.asset_tag_code}
                          </span>
                        </td>
                        <td>
                          <span className="fw-bold text-dark d-block">{s.item_name}</span>
                          <span className="small text-muted">{s.sku_code}</span>
                        </td>
                        <td>
                          {s.store_name}
                          <span className="d-block small text-muted">{s.branch_name}</span>
                        </td>
                        <td>
                          <span className="badge bg-light text-dark border">
                            {s.condition_status}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              s.lifecycle_state === 'IN_STORE'
                                ? 'bg-success'
                                : s.lifecycle_state === 'ISSUED'
                                ? 'bg-primary'
                                : 'bg-warning text-dark'
                            }`}
                          >
                            {s.lifecycle_state}
                          </span>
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
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FEFO BATCH LOTS */}
      {activeTab === 'batches' && (
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-white">
            <h5 className="card-title mb-0 fw-bold">Batch &amp; Expiry Layers (FEFO Picking Queue)</h5>
          </div>
          <div className="card-body p-0">
            <table className="table table-hover align-middle mb-0">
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
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="text-center py-4 text-muted">
                      No batch-tracked lots recorded yet.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => (
                    <tr key={b.id}>
                      <td className="fw-bold text-primary">{b.batch_no}</td>
                      <td>
                        {b.item_name} ({b.sku_code})
                      </td>
                      <td>{b.store_name}</td>
                      <td>
                        {b.expiry_date ? (
                          <span
                            className={`badge ${
                              Number(b.days_to_expiry) <= 30
                                ? 'bg-danger text-white'
                                : 'bg-light text-dark border'
                            }`}
                          >
                            {new Date(b.expiry_date).toLocaleDateString('en-GB')} ({b.days_to_expiry}d)
                          </span>
                        ) : (
                          'No Expiry'
                        )}
                      </td>
                      <td className="text-end">{Number(b.initial_qty)}</td>
                      <td className="text-end fw-bold">{Number(b.remaining_qty)}</td>
                      <td className="text-end">
                        ₹{Number(b.batch_unit_cost || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryStockAndAssets;
