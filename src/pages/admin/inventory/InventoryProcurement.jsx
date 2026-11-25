import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  fetchInventoryRequisitionsApi,
  createInventoryRequisitionApi,
  reviewInventoryRequisitionApi,
  fetchInventoryPurchaseOrdersApi,
  createInventoryPurchaseOrderApi,
  updateInventoryPurchaseOrderStatusApi,
  fetchInventoryGrnsApi,
  postInventoryGrnApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
  fetchInventorySuppliersApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';

const InventoryProcurement = () => {
  const location = useLocation();
  const resolveTab = (path) => {
    if (path.includes('/requisitions')) return 'requisitions';
    if (path.includes('/grn')) return 'grn';
    return 'po';
  };

  const [activeTab, setActiveTab] = useState(() => resolveTab(location.pathname));
  const [loading, setLoading] = useState(false);

  const [requisitions, setRequisitions] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [grns, setGrns] = useState([]);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [dbOptions, setDbOptions] = useState({
    requisitionTypes: [],
    priorities: [],
    paymentStatuses: [],
  });

  const [reqForm, setReqForm] = useState({
    requisition_type: 'PURCHASE_PROCUREMENT',
    target_store_id: '',
    priority: 'NORMAL',
    required_by_date: '',
    remarks: '',
    items: [{ item_id: '', requested_qty: 1, remarks: '' }],
  });

  const [poForm, setPoForm] = useState({
    supplier_id: '',
    receiving_store_id: '',
    requisition_id: '',
    order_date: new Date().toISOString().slice(0, 10),
    expected_delivery_date: '',
    freight_charges: 0,
    remarks: '',
    items: [{ item_id: '', ordered_qty: 1, unit_price: 0, discount_pct: 0, tax_pct: 0 }],
  });

  const [grnForm, setGrnForm] = useState({
    po_id: '',
    supplier_id: '',
    store_id: '',
    delivery_challan_no: '',
    vendor_invoice_no: '',
    vendor_invoice_date: new Date().toISOString().slice(0, 10),
    payment_status: 'UNPAID',
    remarks: '',
    items: [
      {
        po_item_id: '',
        item_id: '',
        challan_qty: 1,
        accepted_qty: 1,
        rejected_qty: 0,
        landed_unit_cost: 0,
        batch_no: '',
        expiry_date: '',
      },
    ],
  });

  useEffect(() => {
    setActiveTab(resolveTab(location.pathname));
  }, [location.pathname]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [reqRes, poRes, grnRes, stRes, itRes, supRes, optRes] = await Promise.all([
        fetchInventoryRequisitionsApi().catch(() => ({ data: [] })),
        fetchInventoryPurchaseOrdersApi().catch(() => ({ data: [] })),
        fetchInventoryGrnsApi().catch(() => ({ data: [] })),
        fetchInventoryStoresApi().catch(() => ({ data: [] })),
        fetchInventoryItemsApi().catch(() => ({ data: [] })),
        fetchInventorySuppliersApi().catch(() => ({ data: [] })),
        fetchInventoryOptionsApi().catch(() => ({ data: null })),
      ]);

      if (optRes?.data) {
        setDbOptions(optRes.data);
      }

      setRequisitions(Array.isArray(reqRes?.data) ? reqRes.data : []);
      setPurchaseOrders(Array.isArray(poRes?.data) ? poRes.data : []);
      setGrns(Array.isArray(grnRes?.data) ? grnRes.data : []);
      setStores(Array.isArray(stRes?.data) ? stRes.data : []);
      setItems(Array.isArray(itRes?.data) ? itRes.data : []);
      setSuppliers(Array.isArray(supRes?.data) ? supRes.data : []);
    } catch (err) {
      toast.error('Failed to load procurement records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const onBranchChange = () => loadData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadData]);

  const handleCreateRequisition = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = reqForm.items.filter((i) => Number(i.item_id) > 0);
      await createInventoryRequisitionApi({ ...reqForm, items: cleanItems });
      toast.success('Requisition submitted.');
      setReqForm({
        requisition_type: 'PURCHASE_PROCUREMENT',
        target_store_id: '',
        priority: 'NORMAL',
        required_by_date: '',
        remarks: '',
        items: [{ item_id: '', requested_qty: 1, remarks: '' }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit requisition.');
    }
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = poForm.items.filter((i) => Number(i.item_id) > 0);
      await createInventoryPurchaseOrderApi({ ...poForm, items: cleanItems });
      toast.success('Purchase Order created.');
      setPoForm({
        supplier_id: '',
        receiving_store_id: '',
        requisition_id: '',
        order_date: new Date().toISOString().slice(0, 10),
        expected_delivery_date: '',
        freight_charges: 0,
        remarks: '',
        items: [{ item_id: '', ordered_qty: 1, unit_price: 0, discount_pct: 0, tax_pct: 0 }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create Purchase Order.');
    }
  };

  const handleSelectPoForGrn = (poId) => {
    const selectedPo = purchaseOrders.find((p) => Number(p.id) === Number(poId));
    if (!selectedPo) {
      setGrnForm({ ...grnForm, po_id: '' });
      return;
    }
    const mappedItems = (selectedPo.items || []).map((pi) => {
      const rem = Math.max(0, Number(pi.ordered_qty) - Number(pi.received_accepted_qty || 0));
      return {
        po_item_id: pi.id,
        item_id: pi.item_id,
        challan_qty: rem,
        accepted_qty: rem,
        rejected_qty: 0,
        landed_unit_cost: pi.unit_price,
        batch_no: '',
        expiry_date: '',
      };
    });
    setGrnForm({
      ...grnForm,
      po_id: selectedPo.id,
      supplier_id: selectedPo.supplier_id,
      store_id: selectedPo.receiving_store_id,
      items: mappedItems.length > 0 ? mappedItems : grnForm.items,
    });
  };

  const handlePostGrn = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = grnForm.items.filter(
        (i) => Number(i.item_id) > 0 && (Number(i.accepted_qty) > 0 || Number(i.rejected_qty) > 0)
      );
      await postInventoryGrnApi({ ...grnForm, items: cleanItems });
      toast.success('GRN posted and stock balances + weighted average cost updated.');
      setGrnForm({
        po_id: '',
        supplier_id: '',
        store_id: '',
        delivery_challan_no: '',
        vendor_invoice_no: '',
        vendor_invoice_date: new Date().toISOString().slice(0, 10),
        payment_status: 'UNPAID',
        remarks: '',
        items: [
          {
            po_item_id: '',
            item_id: '',
            challan_qty: 1,
            accepted_qty: 1,
            rejected_qty: 0,
            landed_unit_cost: 0,
            batch_no: '',
            expiry_date: '',
          },
        ],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to post GRN.');
    }
  };

  return (
    <div className="content">
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-1 fw-bold">Procurement Pipeline (PR &rarr; PO &rarr; GRN)</h3>
          <p className="text-muted small mb-0">
            Requisitions, approval-gated Purchase Orders, and Goods Receipt Notes with Weighted Average Valuation
          </p>
        </div>
      </div>

      <ul className="nav nav-tabs nav-tabs-solid mb-4">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'requisitions' ? 'active' : ''}`}
            onClick={() => setActiveTab('requisitions')}
          >
            <i className="ti ti-file-description me-1"></i>
            1. Requisitions ({requisitions.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'po' ? 'active' : ''}`}
            onClick={() => setActiveTab('po')}
          >
            <i className="ti ti-shopping-cart me-1"></i>
            2. Purchase Orders ({purchaseOrders.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'grn' ? 'active' : ''}`}
            onClick={() => setActiveTab('grn')}
          >
            <i className="ti ti-truck-delivery me-1"></i>
            3. Goods Receipt / GRN ({grns.length})
          </button>
        </li>
      </ul>

      {/* TAB 1: REQUISITIONS */}
      {activeTab === 'requisitions' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">New Requisition</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateRequisition}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Type</label>
                    <select
                      className="form-select form-select-sm"
                      value={reqForm.requisition_type}
                      onChange={(e) =>
                        setReqForm({ ...reqForm, requisition_type: e.target.value })
                      }
                    >
                      {(dbOptions.requisitionTypes || []).map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Target Store *</label>
                    <select
                      className="form-select form-select-sm"
                      value={reqForm.target_store_id}
                      onChange={(e) =>
                        setReqForm({ ...reqForm, target_store_id: e.target.value })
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
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Priority</label>
                      <select
                        className="form-select form-select-sm"
                        value={reqForm.priority}
                        onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value })}
                      >
                        {(dbOptions.priorities || []).map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Required By</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={reqForm.required_by_date}
                        onChange={(e) =>
                          setReqForm({ ...reqForm, required_by_date: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="border-top pt-2 mb-2">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="small fw-bold">Requested Items</span>
                      <button
                        type="button"
                        className="btn btn-xs btn-outline-primary"
                        onClick={() =>
                          setReqForm({
                            ...reqForm,
                            items: [...reqForm.items, { item_id: '', requested_qty: 1 }],
                          })
                        }
                      >
                        + Add Line
                      </button>
                    </div>
                    {reqForm.items.map((row, idx) => (
                      <div className="row g-1 mb-1" key={idx}>
                        <div className="col-8">
                          <select
                            className="form-select form-select-sm"
                            value={row.item_id}
                            onChange={(e) => {
                              const next = [...reqForm.items];
                              next[idx].item_id = e.target.value;
                              setReqForm({ ...reqForm, items: next });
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
                              const next = [...reqForm.items];
                              next[idx].requested_qty = e.target.value;
                              setReqForm({ ...reqForm, items: next });
                            }}
                            required
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <button type="submit" className="btn btn-primary btn-sm w-100 mt-2">
                    Submit Requisition
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Requisitions Queue</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th>Voucher No</th>
                      <th>Store / Type</th>
                      <th>Requester</th>
                      <th>Items</th>
                      <th>Status</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requisitions.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="text-center py-4 text-muted">
                          No requisitions found.
                        </td>
                      </tr>
                    ) : (
                      requisitions.map((r) => (
                        <tr key={r.id}>
                          <td className="fw-bold text-primary">{r.requisition_no}</td>
                          <td>
                            <span className="d-block fw-semibold">{r.target_store_name}</span>
                            <span className="small text-muted">{r.requisition_type}</span>
                          </td>
                          <td>
                            {r.requester_name || r.requester_role_type}
                            <span className="badge bg-light text-dark border ms-1">
                              {r.priority}
                            </span>
                          </td>
                          <td className="small">
                            {(r.items || [])
                              .map((ri) => `${ri.item_name} (${Number(ri.requested_qty)})`)
                              .join(', ')}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                r.req_status === 'APPROVED' || r.req_status === 'FULFILLED'
                                  ? 'bg-success'
                                  : r.req_status === 'REJECTED'
                                  ? 'bg-danger'
                                  : 'bg-warning text-dark'
                              }`}
                            >
                              {r.req_status}
                            </span>
                          </td>
                          <td className="text-end">
                            {r.req_status === 'PENDING' && (
                              <div className="btn-group btn-group-sm">
                                <button
                                  type="button"
                                  className="btn btn-outline-success"
                                  onClick={async () => {
                                    await reviewInventoryRequisitionApi(r.id, {
                                      action: 'APPROVE',
                                    });
                                    toast.success('Requisition approved.');
                                    loadData();
                                  }}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline-danger"
                                  onClick={async () => {
                                    await reviewInventoryRequisitionApi(r.id, {
                                      action: 'REJECT',
                                    });
                                    toast.info('Requisition rejected.');
                                    loadData();
                                  }}
                                >
                                  Reject
                                </button>
                              </div>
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

      {/* TAB 2: PURCHASE ORDERS */}
      {activeTab === 'po' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Create Purchase Order (PO)</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreatePo}>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Supplier *</label>
                      <select
                        className="form-select form-select-sm"
                        value={poForm.supplier_id}
                        onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })}
                        required
                      >
                        <option value="">Select Supplier</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.company_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Receiving Store *</label>
                      <select
                        className="form-select form-select-sm"
                        value={poForm.receiving_store_id}
                        onChange={(e) =>
                          setPoForm({ ...poForm, receiving_store_id: e.target.value })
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
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Order Date</label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={poForm.order_date}
                        onChange={(e) => setPoForm({ ...poForm, order_date: e.target.value })}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Freight Charges (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={poForm.freight_charges}
                        onChange={(e) =>
                          setPoForm({ ...poForm, freight_charges: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="border-top pt-2 mb-2">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="small fw-bold">PO Line Items</span>
                      <button
                        type="button"
                        className="btn btn-xs btn-outline-primary"
                        onClick={() =>
                          setPoForm({
                            ...poForm,
                            items: [
                              ...poForm.items,
                              {
                                item_id: '',
                                ordered_qty: 1,
                                unit_price: 0,
                                discount_pct: 0,
                                tax_pct: 0,
                              },
                            ],
                          })
                        }
                      >
                        + Add Line
                      </button>
                    </div>
                    {poForm.items.map((row, idx) => (
                      <div className="row g-1 mb-1 align-items-center" key={idx}>
                        <div className="col-6">
                          <select
                            className="form-select form-select-sm"
                            value={row.item_id}
                            onChange={(e) => {
                              const selected = items.find(
                                (it) => Number(it.id) === Number(e.target.value)
                              );
                              const next = [...poForm.items];
                              next[idx].item_id = e.target.value;
                              if (selected) {
                                next[idx].unit_price = selected.standard_purchase_price || 0;
                                next[idx].tax_pct = selected.tax_rate_pct || 0;
                              }
                              setPoForm({ ...poForm, items: next });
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
                            min="1"
                            className="form-control form-control-sm"
                            placeholder="Qty"
                            value={row.ordered_qty}
                            onChange={(e) => {
                              const next = [...poForm.items];
                              next[idx].ordered_qty = e.target.value;
                              setPoForm({ ...poForm, items: next });
                            }}
                            required
                          />
                        </div>
                        <div className="col-3">
                          <input
                            type="number"
                            step="0.01"
                            className="form-control form-control-sm"
                            placeholder="Price"
                            value={row.unit_price}
                            onChange={(e) => {
                              const next = [...poForm.items];
                              next[idx].unit_price = e.target.value;
                              setPoForm({ ...poForm, items: next });
                            }}
                            required
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <button type="submit" className="btn btn-primary btn-sm w-100 mt-2">
                    Create Purchase Order
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Purchase Orders</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th>PO Number</th>
                      <th>Supplier / Store</th>
                      <th>Items</th>
                      <th className="text-end">Grand Total</th>
                      <th>Status</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchaseOrders.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="text-center py-4 text-muted">
                          No purchase orders found.
                        </td>
                      </tr>
                    ) : (
                      purchaseOrders.map((po) => (
                        <tr key={po.id}>
                          <td className="fw-bold text-primary">{po.po_number}</td>
                          <td>
                            <span className="fw-bold d-block">{po.supplier_name}</span>
                            <span className="small text-muted">{po.receiving_store_name}</span>
                          </td>
                          <td className="small">
                            {(po.items || [])
                              .map(
                                (pi) =>
                                  `${pi.item_name} (${Number(pi.received_accepted_qty)}/${Number(
                                    pi.ordered_qty
                                  )})`
                              )
                              .join(', ')}
                          </td>
                          <td className="text-end fw-bold">
                            ₹{Number(po.grand_total || 0).toLocaleString('en-IN')}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                po.po_status === 'FULLY_RECEIVED' || po.po_status === 'APPROVED'
                                  ? 'bg-success'
                                  : po.po_status === 'PENDING_APPROVAL'
                                  ? 'bg-warning text-dark'
                                  : 'bg-info'
                              }`}
                            >
                              {po.po_status}
                            </span>
                          </td>
                          <td className="text-end">
                            {po.po_status === 'PENDING_APPROVAL' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success me-1"
                                onClick={async () => {
                                  try {
                                    await updateInventoryPurchaseOrderStatusApi(po.id, {
                                      po_status: 'APPROVED',
                                    });
                                    toast.success('PO approved.');
                                    loadData();
                                  } catch (err) {
                                    toast.error(err?.response?.data?.message || 'Approval failed.');
                                  }
                                }}
                              >
                                Approve
                              </button>
                            )}
                            {['APPROVED', 'SENT_TO_VENDOR', 'PARTIALLY_RECEIVED'].includes(
                              po.po_status
                            ) && (
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => {
                                  handleSelectPoForGrn(po.id);
                                  setActiveTab('grn');
                                }}
                              >
                                Receive GRN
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

      {/* TAB 3: GOODS RECEIPT NOTE (GRN) */}
      {activeTab === 'grn' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Post Goods Receipt Note (GRN)</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handlePostGrn}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Link Purchase Order (Optional)</label>
                    <select
                      className="form-select form-select-sm"
                      value={grnForm.po_id}
                      onChange={(e) => handleSelectPoForGrn(e.target.value)}
                    >
                      <option value="">Direct GRN (Without PO)</option>
                      {purchaseOrders
                        .filter((p) =>
                          ['APPROVED', 'SENT_TO_VENDOR', 'PARTIALLY_RECEIVED'].includes(p.po_status)
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.po_number} - {p.supplier_name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Supplier *</label>
                      <select
                        className="form-select form-select-sm"
                        value={grnForm.supplier_id}
                        onChange={(e) => setGrnForm({ ...grnForm, supplier_id: e.target.value })}
                        required
                      >
                        <option value="">Select Supplier</option>
                        {suppliers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.company_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Receiving Store *</label>
                      <select
                        className="form-select form-select-sm"
                        value={grnForm.store_id}
                        onChange={(e) => setGrnForm({ ...grnForm, store_id: e.target.value })}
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
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Vendor Invoice No</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={grnForm.vendor_invoice_no}
                        onChange={(e) =>
                          setGrnForm({ ...grnForm, vendor_invoice_no: e.target.value })
                        }
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Payment Status</label>
                      <select
                        className="form-select form-select-sm"
                        value={grnForm.payment_status}
                        onChange={(e) =>
                          setGrnForm({ ...grnForm, payment_status: e.target.value })
                        }
                      >
                        {(dbOptions.paymentStatuses || []).map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="border-top pt-2 mb-2">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="small fw-bold">Received Items (Accepted / Rejected / Cost)</span>
                      <button
                        type="button"
                        className="btn btn-xs btn-outline-primary"
                        onClick={() =>
                          setGrnForm({
                            ...grnForm,
                            items: [
                              ...grnForm.items,
                              {
                                po_item_id: '',
                                item_id: '',
                                challan_qty: 1,
                                accepted_qty: 1,
                                rejected_qty: 0,
                                landed_unit_cost: 0,
                                batch_no: '',
                                expiry_date: '',
                              },
                            ],
                          })
                        }
                      >
                        + Add Line
                      </button>
                    </div>
                    {grnForm.items.map((row, idx) => (
                      <div className="border rounded p-2 mb-2 bg-light" key={idx}>
                        <div className="mb-1">
                          <select
                            className="form-select form-select-sm"
                            value={row.item_id}
                            onChange={(e) => {
                              const sel = items.find(
                                (it) => Number(it.id) === Number(e.target.value)
                              );
                              const next = [...grnForm.items];
                              next[idx].item_id = e.target.value;
                              if (sel) next[idx].landed_unit_cost = sel.standard_purchase_price || 0;
                              setGrnForm({ ...grnForm, items: next });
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
                        <div className="row g-1">
                          <div className="col-4">
                            <label className="small text-muted" style={{ fontSize: '10px' }}>
                              Accepted Qty
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="form-control form-control-sm"
                              value={row.accepted_qty}
                              onChange={(e) => {
                                const next = [...grnForm.items];
                                next[idx].accepted_qty = e.target.value;
                                setGrnForm({ ...grnForm, items: next });
                              }}
                              required
                            />
                          </div>
                          <div className="col-4">
                            <label className="small text-muted" style={{ fontSize: '10px' }}>
                              Rejected Qty
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="form-control form-control-sm"
                              value={row.rejected_qty}
                              onChange={(e) => {
                                const next = [...grnForm.items];
                                next[idx].rejected_qty = e.target.value;
                                setGrnForm({ ...grnForm, items: next });
                              }}
                            />
                          </div>
                          <div className="col-4">
                            <label className="small text-muted" style={{ fontSize: '10px' }}>
                              Unit Cost (₹)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="form-control form-control-sm"
                              value={row.landed_unit_cost}
                              onChange={(e) => {
                                const next = [...grnForm.items];
                                next[idx].landed_unit_cost = e.target.value;
                                setGrnForm({ ...grnForm, items: next });
                              }}
                              required
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button type="submit" className="btn btn-success btn-sm w-100 mt-2">
                    Post GRN &amp; Update Stock Ledger
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Posted Goods Receipt Notes (GRN)</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th>GRN No</th>
                      <th>Supplier / Store</th>
                      <th>PO / Invoice</th>
                      <th>Accepted Items</th>
                      <th className="text-end">Accepted Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grns.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="text-center py-4 text-muted">
                          No GRN receipts posted yet.
                        </td>
                      </tr>
                    ) : (
                      grns.map((g) => (
                        <tr key={g.id}>
                          <td className="fw-bold text-success">{g.grn_number}</td>
                          <td>
                            <span className="fw-bold d-block">{g.supplier_name}</span>
                            <span className="small text-muted">{g.store_name}</span>
                          </td>
                          <td className="small">
                            {g.po_number ? `PO: ${g.po_number}` : 'Direct'}
                            {g.vendor_invoice_no ? ` • Inv: ${g.vendor_invoice_no}` : ''}
                          </td>
                          <td className="small">
                            {(g.items || [])
                              .map((gi) => `${gi.item_name} (+${Number(gi.accepted_qty)})`)
                              .join(', ')}
                          </td>
                          <td className="text-end fw-bold text-dark">
                            ₹{Number(g.total_accepted_value || 0).toLocaleString('en-IN')}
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
    </div>
  );
};

export default InventoryProcurement;
