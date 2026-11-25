import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  fetchInventoryIssuesApi,
  createInventoryIssueApi,
  fetchInventoryReturnsApi,
  processInventoryReturnApi,
  checkInventoryNoDuesApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
  fetchInventoryKitsApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';
import { fetchStudentsApi } from '../../../api/adminStudent.api';
import { fetchTeachersApi } from '../../../api/adminTeacher.api';
import { fetchStaffApi } from '../../../api/adminStaff.api';
import { fetchHostelRoomsApi } from '../../../api/adminHostel.api';
import { fetchVehiclesApi } from '../../../api/adminTransport.api';

const InventoryIssuanceAndReturns = () => {
  const location = useLocation();
  const resolveTab = (path) => {
    if (path.includes('/returns')) return 'returns';
    return 'issuance';
  };

  const [activeTab, setActiveTab] = useState(() => resolveTab(location.pathname));
  const [loading, setLoading] = useState(false);

  const [issues, setIssues] = useState([]);
  const [returns, setReturns] = useState([]);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [kits, setKits] = useState([]);

  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [hostelRooms, setHostelRooms] = useState([]);
  const [buses, setBuses] = useState([]);
  const [dbOptions, setDbOptions] = useState({
    recipientTypes: [],
    returnDispositions: [],
  });

  const [issueForm, setIssueForm] = useState({
    store_id: '',
    recipient_type: 'STUDENT',
    student_id: '',
    teacher_id: '',
    staff_id: '',
    hostel_room_id: '',
    bus_id: '',
    kit_bundle_id: '',
    is_chargeable: 1,
    expected_return_date: '',
    remarks: '',
    items: [{ item_id: '', issued_qty: 1, unit_selling_price: 0, is_returnable: 0 }],
  });

  const [returnForm, setReturnForm] = useState({
    issue_item_id: '',
    return_to_store_id: '',
    returned_qty: 1,
    return_disposition: 'GOOD_RESTOCK',
    penalty_amount: 0,
    remarks: '',
  });

  const [noDuesQuery, setNoDuesQuery] = useState({
    recipient_type: 'STUDENT',
    recipient_id: '',
  });
  const [noDuesResult, setNoDuesResult] = useState(null);

  useEffect(() => {
    setActiveTab(resolveTab(location.pathname));
  }, [location.pathname]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [issRes, retRes, stRes, itRes, kitRes, stuRes, tchRes, stfRes, hrRes, busRes, optRes] =
        await Promise.all([
          fetchInventoryIssuesApi().catch(() => ({ data: [] })),
          fetchInventoryReturnsApi().catch(() => ({ data: [] })),
          fetchInventoryStoresApi().catch(() => ({ data: [] })),
          fetchInventoryItemsApi().catch(() => ({ data: [] })),
          fetchInventoryKitsApi().catch(() => ({ data: [] })),
          fetchStudentsApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchTeachersApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchStaffApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchHostelRoomsApi().catch(() => ({ data: [] })),
          fetchVehiclesApi().catch(() => ({ data: [] })),
          fetchInventoryOptionsApi().catch(() => ({ data: null })),
        ]);

      if (optRes?.data) {
        setDbOptions(optRes.data);
      }

      setIssues(Array.isArray(issRes?.data) ? issRes.data : []);
      setReturns(Array.isArray(retRes?.data) ? retRes.data : []);
      setStores(Array.isArray(stRes?.data) ? stRes.data : []);
      setItems(Array.isArray(itRes?.data) ? itRes.data : []);
      setKits(Array.isArray(kitRes?.data) ? kitRes.data : []);

      const stuList = Array.isArray(stuRes?.data?.students)
        ? stuRes.data.students
        : Array.isArray(stuRes?.students)
        ? stuRes.students
        : Array.isArray(stuRes?.data)
        ? stuRes.data
        : [];
      setStudents(stuList);

      const tchList = Array.isArray(tchRes?.data?.teachers)
        ? tchRes.data.teachers
        : Array.isArray(tchRes?.teachers)
        ? tchRes.teachers
        : Array.isArray(tchRes?.data)
        ? tchRes.data
        : [];
      setTeachers(tchList);

      const stf = Array.isArray(stfRes?.data?.staff)
        ? stfRes.data.staff
        : Array.isArray(stfRes?.staff)
        ? stfRes.staff
        : Array.isArray(stfRes?.data)
        ? stfRes.data
        : [];
      setStaffList(stf);

      setHostelRooms(Array.isArray(hrRes?.data) ? hrRes.data : []);
      const vList = Array.isArray(busRes?.data?.vehicles)
        ? busRes.data.vehicles
        : Array.isArray(busRes?.vehicles)
        ? busRes.vehicles
        : Array.isArray(busRes?.data)
        ? busRes.data
        : [];
      setBuses(vList);
    } catch (err) {
      toast.error('Failed to load issuance & return data.');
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

  const handleCreateIssue = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = issueForm.kit_bundle_id
        ? []
        : issueForm.items.filter((i) => Number(i.item_id) > 0);
      const res = await createInventoryIssueApi({
        ...issueForm,
        items: cleanItems,
      });
      toast.success(
        res?.data?.fee_invoice_id
          ? `Stock issued (${res.data.issue_number}) & Student Fee Invoice auto-generated!`
          : `Stock issued (${res?.data?.issue_number || 'Success'}).`
      );
      setIssueForm({
        ...issueForm,
        kit_bundle_id: '',
        remarks: '',
        items: [{ item_id: '', issued_qty: 1, unit_selling_price: 0, is_returnable: 0 }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to issue stock.');
    }
  };

  const handleProcessReturn = async (e) => {
    e.preventDefault();
    try {
      const res = await processInventoryReturnApi(returnForm);
      toast.success(
        res?.data?.damage_fee_invoice_id
          ? 'Return processed & damage penalty Fee Invoice generated!'
          : 'Return processed and stock updated.'
      );
      setReturnForm({
        issue_item_id: '',
        return_to_store_id: '',
        returned_qty: 1,
        return_disposition: 'GOOD_RESTOCK',
        penalty_amount: 0,
        remarks: '',
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to process return.');
    }
  };

  const handleCheckNoDues = async (e) => {
    e.preventDefault();
    if (!noDuesQuery.recipient_id) {
      toast.warning('Please select a student, teacher, or staff member.');
      return;
    }
    try {
      const res = await checkInventoryNoDuesApi(noDuesQuery);
      setNoDuesResult(res?.data || null);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to check No-Dues status.');
    }
  };

  // Flatten returnable unreturned items across all active issues
  const returnableIssueItems = [];
  issues.forEach((iss) => {
    if (iss.issue_status === 'CANCELLED') return;
    (iss.items || []).forEach((ii) => {
      const rem =
        Number(ii.issued_qty || 0) -
        Number(ii.returned_qty || 0) -
        Number(ii.written_off_qty || 0);
      if (rem > 0) {
        returnableIssueItems.push({
          ...ii,
          issue_number: iss.issue_number,
          recipient_name: iss.recipient_name,
          store_id: iss.store_id,
          pending_qty: rem,
        });
      }
    });
  });

  return (
    <div className="content">
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-1 fw-bold">
            Stock Issuance, Kit Distribution, Returns &amp; No-Dues Clearance
          </h3>
          <p className="text-muted small mb-0">
            Issue items or Academic Kits to Students, Faculty, Staff, Hostel Rooms &amp; Buses with automatic Fee Billing
          </p>
        </div>
      </div>

      <ul className="nav nav-tabs nav-tabs-solid mb-4">
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'issuance' ? 'active' : ''}`}
            onClick={() => setActiveTab('issuance')}
          >
            <i className="ti ti-arrows-right-left me-1"></i>
            Stock &amp; Kit Issuance ({issues.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'returns' ? 'active' : ''}`}
            onClick={() => setActiveTab('returns')}
          >
            <i className="ti ti-arrow-back-up me-1"></i>
            Returns &amp; Damage Penalties ({returns.length})
          </button>
        </li>
        <li className="nav-item">
          <button
            type="button"
            className={`nav-link ${activeTab === 'nodues' ? 'active' : ''}`}
            onClick={() => setActiveTab('nodues')}
          >
            <i className="ti ti-shield-check me-1"></i>
            TC &amp; Exit No-Dues Clearance Check
          </button>
        </li>
      </ul>

      {/* TAB 1: ISSUANCE */}
      {activeTab === 'issuance' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Issue Stock or Academic Kit Bundle</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateIssue}>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Source Store *</label>
                      <select
                        className="form-select form-select-sm"
                        value={issueForm.store_id}
                        onChange={(e) =>
                          setIssueForm({ ...issueForm, store_id: e.target.value })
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
                      <label className="form-label small fw-semibold">Recipient Type *</label>
                      <select
                        className="form-select form-select-sm"
                        value={issueForm.recipient_type}
                        onChange={(e) =>
                          setIssueForm({
                            ...issueForm,
                            recipient_type: e.target.value,
                            is_chargeable: e.target.value === 'STUDENT' ? 1 : 0,
                          })
                        }
                      >
                        {(dbOptions.recipientTypes || [])
                          .filter((opt) => opt.code !== 'ADMIN_USER')
                          .map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* Exclusive-Arc Recipient Picker */}
                  <div className="mb-2">
                    {issueForm.recipient_type === 'STUDENT' && (
                      <>
                        <label className="form-label small fw-semibold">Select Student *</label>
                        <select
                          className="form-select form-select-sm"
                          value={issueForm.student_id}
                          onChange={(e) =>
                            setIssueForm({ ...issueForm, student_id: e.target.value })
                          }
                          required
                        >
                          <option value="">Select Student</option>
                          {students.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.first_name} {st.last_name} ({st.admission_number || `#${st.id}`})
                            </option>
                          ))}
                        </select>
                      </>
                    )}

                    {issueForm.recipient_type === 'TEACHER' && (
                      <>
                        <label className="form-label small fw-semibold">Select Teacher *</label>
                        <select
                          className="form-select form-select-sm"
                          value={issueForm.teacher_id}
                          onChange={(e) =>
                            setIssueForm({ ...issueForm, teacher_id: e.target.value })
                          }
                          required
                        >
                          <option value="">Select Teacher</option>
                          {teachers.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.first_name} {t.last_name}
                            </option>
                          ))}
                        </select>
                      </>
                    )}

                    {issueForm.recipient_type === 'STAFF' && (
                      <>
                        <label className="form-label small fw-semibold">Select Staff Member *</label>
                        <select
                          className="form-select form-select-sm"
                          value={issueForm.staff_id}
                          onChange={(e) =>
                            setIssueForm({ ...issueForm, staff_id: e.target.value })
                          }
                          required
                        >
                          <option value="">Select Staff</option>
                          {staffList.map((stf) => (
                            <option key={stf.id} value={stf.id}>
                              {stf.first_name} {stf.last_name} ({stf.role_name || 'Staff'})
                            </option>
                          ))}
                        </select>
                      </>
                    )}

                    {issueForm.recipient_type === 'HOSTEL_ROOM' && (
                      <>
                        <label className="form-label small fw-semibold">Select Hostel Room *</label>
                        <select
                          className="form-select form-select-sm"
                          value={issueForm.hostel_room_id}
                          onChange={(e) =>
                            setIssueForm({ ...issueForm, hostel_room_id: e.target.value })
                          }
                          required
                        >
                          <option value="">Select Hostel Room</option>
                          {hostelRooms.map((hr) => (
                            <option key={hr.id} value={hr.id}>
                              Room {hr.room_number || hr.room_no || hr.id} ({hr.hostel_name || 'Hostel'})
                            </option>
                          ))}
                        </select>
                      </>
                    )}

                    {issueForm.recipient_type === 'TRANSPORT_BUS' && (
                      <>
                        <label className="form-label small fw-semibold">Select Transport Vehicle *</label>
                        <select
                          className="form-select form-select-sm"
                          value={issueForm.bus_id}
                          onChange={(e) =>
                            setIssueForm({ ...issueForm, bus_id: e.target.value })
                          }
                          required
                        >
                          <option value="">Select Bus / Vehicle</option>
                          {buses.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.number_plate || b.name || b.bus_number || `Bus #${b.id}`}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>

                  {issueForm.recipient_type === 'STUDENT' && (
                    <div className="mb-2">
                      <label className="form-label small fw-semibold">
                        One-Click Academic Kit Bundle (Optional)
                      </label>
                      <select
                        className="form-select form-select-sm"
                        value={issueForm.kit_bundle_id}
                        onChange={(e) =>
                          setIssueForm({ ...issueForm, kit_bundle_id: e.target.value })
                        }
                      >
                        <option value="">Custom Individual Items</option>
                        {kits.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.bundle_name} ({k.bundle_code}) - ₹
                            {Number(k.bundle_selling_price || 0).toLocaleString('en-IN')}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {!issueForm.kit_bundle_id && (
                    <div className="border-top pt-2 mb-2">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="small fw-bold">Items to Issue</span>
                        <button
                          type="button"
                          className="btn btn-xs btn-outline-primary"
                          onClick={() =>
                            setIssueForm({
                              ...issueForm,
                              items: [
                                ...issueForm.items,
                                {
                                  item_id: '',
                                  issued_qty: 1,
                                  unit_selling_price: 0,
                                  is_returnable: 0,
                                },
                              ],
                            })
                          }
                        >
                          + Add Line
                        </button>
                      </div>
                      {issueForm.items.map((row, idx) => (
                        <div className="row g-1 mb-1 align-items-center" key={idx}>
                          <div className="col-6">
                            <select
                              className="form-select form-select-sm"
                              value={row.item_id}
                              onChange={(e) => {
                                const sel = items.find(
                                  (it) => Number(it.id) === Number(e.target.value)
                                );
                                const next = [...issueForm.items];
                                next[idx].item_id = e.target.value;
                                if (sel) {
                                  next[idx].unit_selling_price = sel.student_selling_price || 0;
                                  next[idx].is_returnable =
                                    sel.item_type === 'RETURNABLE_ASSET' ? 1 : 0;
                                }
                                setIssueForm({ ...issueForm, items: next });
                              }}
                              required
                            >
                              <option value="">Select Item</option>
                              {items.map((it) => (
                                <option key={it.id} value={it.id}>
                                  {it.item_name} (Avail: {Number(it.total_available || 0)})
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
                              value={row.issued_qty}
                              onChange={(e) => {
                                const next = [...issueForm.items];
                                next[idx].issued_qty = e.target.value;
                                setIssueForm({ ...issueForm, items: next });
                              }}
                              required
                            />
                          </div>
                          <div className="col-3">
                            <input
                              type="number"
                              step="0.01"
                              className="form-control form-control-sm"
                              placeholder="Price ₹"
                              value={row.unit_selling_price}
                              onChange={(e) => {
                                const next = [...issueForm.items];
                                next[idx].unit_selling_price = e.target.value;
                                setIssueForm({ ...issueForm, items: next });
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Expected Return Date (If Returnable)
                      </label>
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={issueForm.expected_return_date}
                        onChange={(e) =>
                          setIssueForm({ ...issueForm, expected_return_date: e.target.value })
                        }
                      />
                    </div>
                    {issueForm.recipient_type === 'STUDENT' && (
                      <div className="col-6 d-flex align-items-end pb-1">
                        <div className="form-check">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            id="chkChargeStudent"
                            checked={Boolean(issueForm.is_chargeable)}
                            onChange={(e) =>
                              setIssueForm({
                                ...issueForm,
                                is_chargeable: e.target.checked ? 1 : 0,
                              })
                            }
                          />
                          <label className="form-check-label small fw-semibold" htmlFor="chkChargeStudent">
                            Bill to Student Fee Invoice
                          </label>
                        </div>
                      </div>
                    )}
                  </div>

                  <button type="submit" className="btn btn-primary btn-sm w-100 mt-2">
                    Complete Issuance
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Stock Issuance &amp; Custody Ledger</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Issue No</th>
                        <th>Recipient</th>
                        <th>Items / Kit</th>
                        <th>Linked Fee Invoice</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {issues.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="text-center py-4 text-muted">
                            No stock issuances recorded yet.
                          </td>
                        </tr>
                      ) : (
                        issues.map((iss) => (
                          <tr key={iss.id}>
                            <td className="fw-bold text-primary">{iss.issue_number}</td>
                            <td>
                              <span className="fw-bold text-dark d-block">
                                {iss.recipient_name}
                              </span>
                              <span className="badge bg-light text-dark border">
                                {iss.recipient_type}
                              </span>
                            </td>
                            <td className="small">
                              {iss.bundle_name && (
                                <span className="badge bg-info-transparent text-info d-inline-block mb-1">
                                  Kit: {iss.bundle_name}
                                </span>
                              )}
                              <div>
                                {(iss.items || [])
                                  .map(
                                    (ii) =>
                                      `${ii.item_name} (${Number(ii.issued_qty)})${
                                        ii.asset_tag_code ? ` [${ii.asset_tag_code}]` : ''
                                      }`
                                  )
                                  .join(', ')}
                              </div>
                            </td>
                            <td>
                              {iss.fee_invoice_no ? (
                                <div>
                                  <span className="fw-semibold text-success d-block small">
                                    {iss.fee_invoice_no}
                                  </span>
                                  <span className="small text-muted">
                                    ₹{Number(iss.total_billable_amount || 0).toLocaleString('en-IN')} ({iss.fee_invoice_status})
                                  </span>
                                </div>
                              ) : (
                                <span className="text-muted small">Non-Chargeable</span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  iss.issue_status === 'CLOSED_RETURNED'
                                    ? 'bg-success'
                                    : iss.issue_status === 'OVERDUE'
                                    ? 'bg-danger'
                                    : 'bg-primary'
                                }`}
                              >
                                {iss.issue_status}
                              </span>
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

      {/* TAB 2: RETURNS & DAMAGE PENALTIES */}
      {activeTab === 'returns' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Inspect &amp; Process Return</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleProcessReturn}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Select Issued Item *</label>
                    <select
                      className="form-select form-select-sm"
                      value={returnForm.issue_item_id}
                      onChange={(e) => {
                        const sel = returnableIssueItems.find(
                          (ri) => Number(ri.id) === Number(e.target.value)
                        );
                        setReturnForm({
                          ...returnForm,
                          issue_item_id: e.target.value,
                          return_to_store_id: sel ? sel.store_id : '',
                          returned_qty: sel ? sel.pending_qty : 1,
                        });
                      }}
                      required
                    >
                      <option value="">Select Issued Line Item</option>
                      {returnableIssueItems.map((ri) => (
                        <option key={ri.id} value={ri.id}>
                          {ri.issue_number} - {ri.recipient_name}: {ri.item_name} (Pending:{' '}
                          {ri.pending_qty})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Return to Store *</label>
                    <select
                      className="form-select form-select-sm"
                      value={returnForm.return_to_store_id}
                      onChange={(e) =>
                        setReturnForm({ ...returnForm, return_to_store_id: e.target.value })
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
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Returned Qty *</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={returnForm.returned_qty}
                        onChange={(e) =>
                          setReturnForm({ ...returnForm, returned_qty: e.target.value })
                        }
                        required
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Inspection Disposition</label>
                      <select
                        className="form-select form-select-sm"
                        value={returnForm.return_disposition}
                        onChange={(e) =>
                          setReturnForm({ ...returnForm, return_disposition: e.target.value })
                        }
                      >
                        {(dbOptions.returnDispositions || []).map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">
                      Damage / Loss Penalty Fine (₹) (Auto-bills Student)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="form-control form-control-sm"
                      value={returnForm.penalty_amount}
                      onChange={(e) =>
                        setReturnForm({ ...returnForm, penalty_amount: e.target.value })
                      }
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    Process Return
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Processed Returns &amp; Penalty Invoices</h5>
              </div>
              <div className="card-body p-0">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th>Return No</th>
                      <th>Issue Ref</th>
                      <th>Item</th>
                      <th>Disposition</th>
                      <th className="text-end">Qty</th>
                      <th className="text-end">Penalty Fine</th>
                    </tr>
                  </thead>
                  <tbody>
                    {returns.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="text-center py-4 text-muted">
                          No returns processed yet.
                        </td>
                      </tr>
                    ) : (
                      returns.map((r) => (
                        <tr key={r.id}>
                          <td className="fw-bold text-primary">{r.return_number}</td>
                          <td>{r.issue_number}</td>
                          <td>
                            {r.item_name}
                            {r.asset_tag_code ? ` [${r.asset_tag_code}]` : ''}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                r.return_disposition === 'GOOD_RESTOCK'
                                  ? 'bg-success'
                                  : 'bg-danger'
                              }`}
                            >
                              {r.return_disposition}
                            </span>
                          </td>
                          <td className="text-end fw-bold">{Number(r.returned_qty)}</td>
                          <td className="text-end">
                            {Number(r.penalty_amount) > 0 ? (
                              <span className="text-danger fw-bold">
                                ₹{Number(r.penalty_amount).toLocaleString('en-IN')}
                                {r.damage_fee_invoice_no ? ` (${r.damage_fee_invoice_no})` : ''}
                              </span>
                            ) : (
                              '-'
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

      {/* TAB 3: NO-DUES CLEARANCE CHECK */}
      {activeTab === 'nodues' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white">
                <h5 className="card-title mb-0 fw-bold">Verify TC / Relieving No-Dues</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCheckNoDues}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Recipient Category</label>
                    <select
                      className="form-select form-select-sm"
                      value={noDuesQuery.recipient_type}
                      onChange={(e) => {
                        setNoDuesQuery({ recipient_type: e.target.value, recipient_id: '' });
                        setNoDuesResult(null);
                      }}
                    >
                      {(dbOptions.recipientTypes || [])
                        .filter((opt) => ['STUDENT', 'TEACHER', 'STAFF'].includes(opt.code))
                        .map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Select Person *</label>
                    <select
                      className="form-select form-select-sm"
                      value={noDuesQuery.recipient_id}
                      onChange={(e) =>
                        setNoDuesQuery({ ...noDuesQuery, recipient_id: e.target.value })
                      }
                      required
                    >
                      <option value="">Select...</option>
                      {noDuesQuery.recipient_type === 'STUDENT' &&
                        students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.first_name} {s.last_name} ({s.admission_number || `#${s.id}`})
                          </option>
                        ))}
                      {noDuesQuery.recipient_type === 'TEACHER' &&
                        teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.first_name} {t.last_name}
                          </option>
                        ))}
                      {noDuesQuery.recipient_type === 'STAFF' &&
                        staffList.map((stf) => (
                          <option key={stf.id} value={stf.id}>
                            {stf.first_name} {stf.last_name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    Check Inventory No-Dues Clearance
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            {noDuesResult && (
              <div className="card border-0 shadow-sm">
                <div className="card-header bg-white d-flex justify-content-between align-items-center">
                  <h5 className="card-title mb-0 fw-bold">No-Dues Clearance Result</h5>
                  <span
                    className={`badge ${
                      noDuesResult.isCleared ? 'bg-success' : 'bg-danger'
                    } fs-13`}
                  >
                    {noDuesResult.isCleared
                      ? 'CLEARED - NO INVENTORY DUES'
                      : 'HOLD - PENDING ASSETS / DUES'}
                  </span>
                </div>
                <div className="card-body">
                  {noDuesResult.isCleared ? (
                    <div className="alert alert-success mb-0">
                      <i className="ti ti-circle-check me-2"></i>
                      All returnable assets have been returned and all inventory fee invoices are settled.
                      Eligible for Transfer Certificate / Relieving Letter.
                    </div>
                  ) : (
                    <>
                      {noDuesResult.unreturnedItems?.length > 0 && (
                        <div className="mb-3">
                          <h6 className="fw-bold text-danger small text-uppercase">
                            Unreturned Custody Assets ({noDuesResult.unreturnedAssetsCount})
                          </h6>
                          <ul className="list-group list-group-flush border rounded">
                            {noDuesResult.unreturnedItems.map((ui) => (
                              <li
                                className="list-group-item d-flex justify-content-between align-items-center small"
                                key={ui.issue_item_id}
                              >
                                <span>
                                  <strong>{ui.item_name}</strong> ({ui.issue_number})
                                  {ui.asset_tag_code ? ` • Asset Tag: ${ui.asset_tag_code}` : ''}
                                </span>
                                <span className="badge bg-danger">
                                  Pending Qty: {Number(ui.pending_return_qty)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {noDuesResult.unpaidInventoryInvoices?.length > 0 && (
                        <div>
                          <h6 className="fw-bold text-danger small text-uppercase">
                            Unpaid Kit / Fine Invoices ({noDuesResult.unpaidInventoryInvoicesCount})
                          </h6>
                          <ul className="list-group list-group-flush border rounded">
                            {noDuesResult.unpaidInventoryInvoices.map((inv) => (
                              <li
                                className="list-group-item d-flex justify-content-between align-items-center small"
                                key={inv.id}
                              >
                                <span>
                                  <strong>{inv.invoice_no}</strong>: {inv.title}
                                </span>
                                <span className="badge bg-warning text-dark">
                                  Due: ₹{Number(inv.due_amount).toLocaleString('en-IN')}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryIssuanceAndReturns;
