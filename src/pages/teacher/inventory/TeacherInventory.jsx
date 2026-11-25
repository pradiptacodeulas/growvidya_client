import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import {
  fetchTeacherInventoryCatalogApi,
  fetchTeacherRequisitionsApi,
  createTeacherRequisitionApi,
  fetchTeacherCustodyApi,
} from '../../../api/teacherInventory.api';

const TeacherInventory = () => {
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [priorities, setPriorities] = useState([]);
  const [requisitions, setRequisitions] = useState([]);
  const [custodyData, setCustodyData] = useState({ issues: [], noDues: null });
  const [loading, setLoading] = useState(false);

  const [reqForm, setReqForm] = useState({
    requisition_type: 'STORE_ISSUE',
    target_store_id: '',
    priority: 'NORMAL',
    required_by_date: '',
    remarks: '',
    items: [{ item_id: '', requested_qty: 1 }],
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [catRes, reqRes, custRes] = await Promise.all([
        fetchTeacherInventoryCatalogApi().catch(() => ({ data: { stores: [], items: [] } })),
        fetchTeacherRequisitionsApi().catch(() => ({ data: [] })),
        fetchTeacherCustodyApi().catch(() => ({ data: { issues: [], noDues: null } })),
      ]);

      setStores(Array.isArray(catRes?.data?.stores) ? catRes.data.stores : []);
      setItems(Array.isArray(catRes?.data?.items) ? catRes.data.items : []);
      setPriorities(Array.isArray(catRes?.data?.options?.priorities) ? catRes.data.options.priorities : []);
      setRequisitions(Array.isArray(reqRes?.data) ? reqRes.data : []);
      setCustodyData({
        issues: Array.isArray(custRes?.data?.issues) ? custRes.data.issues : [],
        noDues: custRes?.data?.noDues || null,
      });
    } catch (err) {
      toast.error('Failed to load teacher inventory portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitRequisition = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = reqForm.items.filter((i) => Number(i.item_id) > 0);
      await createTeacherRequisitionApi({ ...reqForm, items: cleanItems });
      toast.success('Requisition submitted to storekeeper.');
      setReqForm({
        requisition_type: 'STORE_ISSUE',
        target_store_id: '',
        priority: 'NORMAL',
        required_by_date: '',
        remarks: '',
        items: [{ item_id: '', requested_qty: 1 }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit requisition.');
    }
  };

  return (
    <div className="content">
      <div className="d-md-flex d-block align-items-center justify-content-between mb-4">
        <div>
          <h3 className="page-title mb-1 fw-bold">My Requisitions &amp; Asset Custody</h3>
          <p className="text-muted small mb-0">
            Request classroom/lab supplies and view serialized assets currently in your custody
          </p>
        </div>
        {custodyData.noDues && (
          <span
            className={`badge ${
              custodyData.noDues.isCleared ? 'bg-success' : 'bg-warning text-dark'
            } fs-12`}
          >
            {custodyData.noDues.isCleared
              ? 'No Unreturned Asset Dues'
              : `${custodyData.noDues.unreturnedAssetsCount} Active Returnable Asset(s) in Custody`}
          </span>
        )}
      </div>

      <div className="row g-3">
        <div className="col-lg-4">
          <div className="card border-0 shadow-sm">
            <div className="card-header bg-white">
              <h5 className="card-title mb-0 fw-bold">Submit Store / Lab Requisition</h5>
            </div>
            <div className="card-body">
              <form onSubmit={handleSubmitRequisition}>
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
                      {priorities.map((opt) => (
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
                    <span className="small fw-bold">Items Needed</span>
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
                      + Add Item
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
                              {it.item_name}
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
          <div className="card border-0 shadow-sm mb-3">
            <div className="card-header bg-white">
              <h5 className="card-title mb-0 fw-bold">My Requisition Requests</h5>
            </div>
            <div className="card-body p-0">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Voucher No</th>
                    <th>Store</th>
                    <th>Requested Items</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {requisitions.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center py-3 text-muted">
                        {loading ? 'Loading...' : 'No requisitions submitted yet.'}
                      </td>
                    </tr>
                  ) : (
                    requisitions.map((r) => (
                      <tr key={r.id}>
                        <td className="fw-bold text-primary">{r.requisition_no}</td>
                        <td>{r.target_store_name}</td>
                        <td className="small">
                          {(r.items || [])
                            .map((ri) => `${ri.item_name} × ${Number(ri.requested_qty)}`)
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
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card border-0 shadow-sm">
            <div className="card-header bg-white">
              <h5 className="card-title mb-0 fw-bold">Items &amp; Assets Issued to Me</h5>
            </div>
            <div className="card-body p-0">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Issue No</th>
                    <th>Store</th>
                    <th>Issued Items / Asset Tags</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {custodyData.issues.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="text-center py-3 text-muted">
                        No items or fixed assets issued to you yet.
                      </td>
                    </tr>
                  ) : (
                    custodyData.issues.map((iss) => (
                      <tr key={iss.id}>
                        <td className="fw-bold text-primary">{iss.issue_number}</td>
                        <td>{iss.store_name}</td>
                        <td className="small">
                          {(iss.items || [])
                            .map(
                              (ii) =>
                                `${ii.item_name} (${Number(ii.issued_qty)})${
                                  ii.asset_tag_code ? ` [${ii.asset_tag_code}]` : ''
                                }`
                            )
                            .join(', ')}
                        </td>
                        <td>
                          <span className="badge bg-primary">{iss.issue_status}</span>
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
  );
};

export default TeacherInventory;
