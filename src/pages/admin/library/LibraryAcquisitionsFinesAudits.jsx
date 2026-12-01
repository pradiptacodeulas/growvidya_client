import React, { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  fetchLibraryOptionsApi,
  fetchLibrariesApi,
  fetchLibraryBooksApi,
  fetchBookCopiesApi,
  fetchLibraryVendorsApi,
  createLibraryVendorApi,
  deleteLibraryVendorApi,
  fetchLibraryAcquisitionsApi,
  createLibraryAcquisitionApi,
  fetchLibraryMembersApi,
  fetchLibraryFinesApi,
  createLibraryFineApi,
  settleOrWaiveLibraryFineApi,
  checkLibraryNoDuesApi,
  fetchLibraryAuditsApi,
  fetchLibraryAuditDetailsApi,
  createLibraryAuditApi,
  fetchLibraryOverviewApi,
} from '../../../api/adminLibrary.api';
import { fetchAcademicYearsApi, fetchClassesApi, fetchSectionsApi } from '../../../api/adminAcademic.api';
import { fetchStudentsApi } from '../../../api/adminStudent.api';
import { fetchTeachersApi } from '../../../api/adminTeacher.api';
import { fetchStaffApi } from '../../../api/adminStaff.api';
import { encodeParam } from '../../../utils/idHelper';

const resolveAcqTabFromPath = (pathname, fallbackTab = 'acquisitions') => {
  if (pathname.includes('/library/fines')) return 'fines';
  if (pathname.includes('/library/audits') || pathname.includes('/library/reports')) return 'audits';
  if (pathname.includes('/library/acquisitions')) return 'acquisitions';
  return fallbackTab || 'acquisitions';
};

const LibraryAcquisitionsFinesAudits = ({ defaultTab = 'acquisitions' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = resolveAcqTabFromPath(location.pathname, defaultTab);
  const [loading, setLoading] = useState(false);

  const handleTabSelect = (tabKey) => {
    if (tabKey === 'fines') {
      navigate('/admin/library/fines');
    } else if (tabKey === 'audits') {
      navigate('/admin/library/audits');
    } else {
      navigate('/admin/library/acquisitions');
    }
  };

  // Dynamic ENUM options from INFORMATION_SCHEMA.COLUMNS
  const [schemaOptions, setSchemaOptions] = useState({
    acquisitionTypes: [],
    acquisitionStatuses: [],
    fineTypes: [],
    fineStatuses: [],
    memberTypes: [],
  });

  // Data
  const [vendors, setVendors] = useState([]);
  const [acquisitions, setAcquisitions] = useState([]);
  const [fines, setFines] = useState([]);
  const [libraryMembers, setLibraryMembers] = useState([]);
  const [audits, setAudits] = useState([]);
  const [overview, setOverview] = useState(null);
  const [libraries, setLibraries] = useState([]);
  const [books, setBooks] = useState([]);
  const [copies, setCopies] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);

  // SMS Identity lists for No-Dues Verification
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [staffUsers, setStaffUsers] = useState([]);

  // Forms
  const [vendorForm, setVendorForm] = useState({
    vendor_code: '',
    vendor_name: '',
    contact_person: '',
    phone: '',
    email: '',
    gst_tax_no: '',
  });

  const [acqForm, setAcqForm] = useState({
    library_id: '',
    vendor_id: '',
    academic_year_id: '',
    acquisition_type: '',
    acq_status: '',
    invoice_no: '',
    invoice_date: '',
    book_id: '',
    received_qty: 1,
    unit_price: '',
    discount_pct: 0,
  });

  const todayDateStr = new Date().toISOString().slice(0, 10);
  const [fineForm, setFineForm] = useState({
    member_id: '',
    fine_type: '',
    amount: '',
    due_date: todayDateStr,
    remarks: '',
  });
  const [submittingFine, setSubmittingFine] = useState(false);

  const [noDuesQuery, setNoDuesQuery] = useState({
    member_type: '',
    class_id: '',
    section_id: '',
    member_ref_id: '',
  });
  const [noDuesResult, setNoDuesResult] = useState(null);

  const [auditForm, setAuditForm] = useState({
    library_id: '',
    academic_year_id: '',
    remarks: '',
    missing_copy_ids: [],
  });
  const [auditCopySearch, setAuditCopySearch] = useState('');
  const [auditCopyFilter, setAuditCopyFilter] = useState('ALL');
  const [selectedAuditDetails, setSelectedAuditDetails] = useState(null);
  const [auditDetailsLoading, setAuditDetailsLoading] = useState(false);

  const handleViewAuditDetails = async (auditId) => {
    try {
      setAuditDetailsLoading(true);
      const res = await fetchLibraryAuditDetailsApi(auditId);
      setSelectedAuditDetails(res?.data || null);
    } catch (err) {
      toast.error(err?.message || 'Failed to load shelf audit details.');
    } finally {
      setAuditDetailsLoading(false);
    }
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [
        optRes,
        venRes,
        acqRes,
        fnRes,
        memRes,
        audRes,
        ovRes,
        libRes,
        bkRes,
        cpRes,
        ayRes,
        clsRes,
        secRes,
        stuRes,
        tchRes,
        stfRes,
      ] = await Promise.all([
        fetchLibraryOptionsApi(),
        fetchLibraryVendorsApi(),
        fetchLibraryAcquisitionsApi(),
        fetchLibraryFinesApi(),
        fetchLibraryMembersApi().catch(() => ({ data: [] })),
        fetchLibraryAuditsApi(),
        fetchLibraryOverviewApi(),
        fetchLibrariesApi(),
        fetchLibraryBooksApi(),
        fetchBookCopiesApi(),
        fetchAcademicYearsApi().catch(() => ({ data: [] })),
        fetchClassesApi().catch(() => ({ data: [] })),
        fetchSectionsApi().catch(() => ({ data: [] })),
        fetchStudentsApi({ limit: 500 }).catch(() => ({ data: [] })),
        fetchTeachersApi({ limit: 500 }).catch(() => ({ data: [] })),
        fetchStaffApi({ limit: 500 }).catch(() => ({ data: [] })),
      ]);

      const opts = optRes?.data || {};
      const norm = (arr) =>
        Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)) : [];
      setSchemaOptions({
        acquisitionTypes: norm(opts.acquisitionTypes),
        acquisitionStatuses: norm(opts.acquisitionStatuses),
        fineTypes: norm(opts.fineTypes),
        fineStatuses: norm(opts.fineStatuses),
        memberTypes: norm(opts.memberTypes),
      });

      setVendors(Array.isArray(venRes?.data) ? venRes.data : []);
      setAcquisitions(Array.isArray(acqRes?.data) ? acqRes.data : []);
      setFines(Array.isArray(fnRes?.data) ? fnRes.data : []);
      setLibraryMembers(Array.isArray(memRes?.data) ? memRes.data : []);
      setAudits(Array.isArray(audRes?.data) ? audRes.data : []);
      setOverview(ovRes?.data || null);
      setLibraries(Array.isArray(libRes?.data) ? libRes.data : []);
      setBooks(Array.isArray(bkRes?.data) ? bkRes.data : []);
      setCopies(Array.isArray(cpRes?.data) ? cpRes.data : []);
      setAcademicYears(Array.isArray(ayRes?.data) ? ayRes.data : Array.isArray(ayRes) ? ayRes : []);
      setClasses(
        Array.isArray(clsRes?.data?.classes)
          ? clsRes.data.classes
          : Array.isArray(clsRes?.data)
          ? clsRes.data
          : Array.isArray(clsRes)
          ? clsRes
          : []
      );
      setSections(
        Array.isArray(secRes?.data?.sections)
          ? secRes.data.sections
          : Array.isArray(secRes?.data)
          ? secRes.data
          : Array.isArray(secRes)
          ? secRes
          : []
      );

      setStudents(
        Array.isArray(stuRes?.data?.students) ? stuRes.data.students : Array.isArray(stuRes?.data) ? stuRes.data : []
      );
      setTeachers(
        Array.isArray(tchRes?.data?.teachers) ? tchRes.data.teachers : Array.isArray(tchRes?.data) ? tchRes.data : []
      );
      setStaffUsers(
        Array.isArray(stfRes?.data?.staff) ? stfRes.data.staff : Array.isArray(stfRes?.data) ? stfRes.data : []
      );
    } catch (err) {
      toast.error(err?.message || 'Failed to load library acquisitions and fines.');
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

  const handleCreateVendor = async (e) => {
    e.preventDefault();
    try {
      await createLibraryVendorApi(vendorForm);
      toast.success('Library vendor added.');
      setVendorForm({ vendor_code: '', vendor_name: '', contact_person: '', phone: '', email: '', gst_tax_no: '' });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to add vendor.');
    }
  };

  const handleCreateAcquisition = async (e) => {
    e.preventDefault();
    try {
      const res = await createLibraryAcquisitionApi({
        library_id: acqForm.library_id,
        vendor_id: acqForm.vendor_id || null,
        academic_year_id: acqForm.academic_year_id || null,
        acquisition_type: acqForm.acquisition_type || schemaOptions.acquisitionTypes[0],
        acq_status: acqForm.acq_status || schemaOptions.acquisitionStatuses[0],
        invoice_no: acqForm.invoice_no,
        invoice_date: acqForm.invoice_date,
        items: [
          {
            book_id: Number(acqForm.book_id),
            ordered_qty: Number(acqForm.received_qty),
            received_qty: Number(acqForm.received_qty),
            unit_price: Number(acqForm.unit_price || 0),
            discount_pct: Number(acqForm.discount_pct || 0),
          },
        ],
      });
      toast.success(
        `Acquisition saved! ${res?.data?.copies_generated || 0} physical copies auto-accessioned.`
      );
      setAcqForm({
        library_id: '',
        vendor_id: '',
        academic_year_id: '',
        acquisition_type: '',
        acq_status: '',
        invoice_no: '',
        invoice_date: '',
        book_id: '',
        received_qty: 1,
        unit_price: '',
        discount_pct: 0,
      });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to record acquisition.');
    }
  };

  const handleCreateFine = async (e) => {
    e.preventDefault();
    const fineType = fineForm.fine_type || schemaOptions.fineTypes[0] || '';
    if (!fineForm.member_id || !fineType || !fineForm.amount || Number(fineForm.amount) <= 0) {
      toast.warning('Please select a member, fine type, and valid amount.');
      return;
    }
    try {
      setSubmittingFine(true);
      const res = await createLibraryFineApi({
        member_id: Number(fineForm.member_id),
        fine_type: fineType,
        amount: Number(fineForm.amount),
        due_date: fineForm.due_date || todayDateStr,
        remarks: fineForm.remarks.trim() || null,
      });
      const fineNo = res?.data?.fine_no || '';
      toast.success(
        res?.data?.fee_invoice_id
          ? `Library fine ${fineNo} added and Fee Invoice generated for Parent Portal.`
          : `Library fine ${fineNo} added.`
      );
      setFineForm({
        member_id: '',
        fine_type: '',
        amount: '',
        due_date: todayDateStr,
        remarks: '',
      });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to add library fine.');
    } finally {
      setSubmittingFine(false);
    }
  };

  const handleSettleOrWaive = async (fineId, action) => {
    try {
      await settleOrWaiveLibraryFineApi(fineId, { action });
      toast.success(`Fine ${action === 'WAIVE' ? 'waived' : 'marked paid'} successfully.`);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to update fine.');
    }
  };

  const handleCheckNoDues = async (e) => {
    e.preventDefault();
    try {
      const mType = noDuesQuery.member_type || schemaOptions.memberTypes[0];
      const res = await checkLibraryNoDuesApi({
        member_type: mType,
        member_ref_id: noDuesQuery.member_ref_id,
      });
      setNoDuesResult(res?.data || null);
    } catch (err) {
      toast.error(err?.message || 'No-dues check failed.');
    }
  };

  const handleCreateAudit = async (e) => {
    e.preventDefault();
    try {
      const res = await createLibraryAuditApi(auditForm);
      toast.success(`Shelf audit ${res?.data?.audit_no || ''} completed.`);
      setAuditForm({ library_id: '', academic_year_id: '', remarks: '', missing_copy_ids: [] });
      setAuditCopySearch('');
      setAuditCopyFilter('ALL');
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create audit.');
    }
  };

  const currentNoDuesType = noDuesQuery.member_type || schemaOptions.memberTypes[0] || '';

  return (
    <div className="content">
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-1 fw-bold">Library Acquisitions, Fines, No-Dues &amp; Shelf Audits</h3>
          <p className="text-muted small mb-0">
            Auto-accession purchased/donated books, settle or waive overdue fines, verify TC No-Dues clearance &amp; run shelf stock verifications
          </p>
        </div>
        <button type="button" className="btn btn-sm btn-outline-primary" onClick={loadData} disabled={loading}>
          <i className="ti ti-refresh me-1"></i>Refresh
        </button>
      </div>

      {/* Navigation Tabs */}
      <ul className="nav nav-tabs nav-tabs gv-module-tabs mb-3" role="tablist">
        {[
          { key: 'acquisitions', label: 'Acquisitions & Vendors', count: acquisitions.length, icon: 'ti-truck-delivery' },
          { key: 'fines', label: 'Fines & TC No-Dues', count: fines.length, icon: 'ti-receipt-2' },
          { key: 'audits', label: 'Shelf Stock Audits & Reports', count: audits.length, icon: 'ti-clipboard-check' },
        ].map((tab) => {
          const isSelected = activeTab === tab.key;
          return (
            <li className="nav-item" key={tab.key} role="presentation">
              <button
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={`nav-link ${isSelected ? 'active' : ''}`}
                onClick={() => handleTabSelect(tab.key)}
              >
                <i className={`ti ${tab.icon}`}></i>
                <span>{tab.label}</span>
                <span className="gv-tab-count">{tab.count}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {/* TAB 1: ACQUISITIONS & VENDORS */}
      {activeTab === 'acquisitions' && (
        <div className="row g-3">
          <div className="col-lg-5">
            <div className="card border-0 shadow-sm mb-3">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Receive Books &amp; Auto-Generate Copies</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateAcquisition}>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Receiving Library <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        required
                        value={acqForm.library_id}
                        onChange={(e) => setAcqForm({ ...acqForm, library_id: e.target.value })}
                      >
                        <option value="">Select Library</option>
                        {libraries.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.library_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Acquisition Type <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        required
                        value={acqForm.acquisition_type || schemaOptions.acquisitionTypes[0] || ''}
                        onChange={(e) => setAcqForm({ ...acqForm, acquisition_type: e.target.value })}
                      >
                        {schemaOptions.acquisitionTypes.map((at) => (
                          <option key={at} value={at}>
                            {at}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Book Supplier / Donor</label>
                      <select
                        className="form-select form-select-sm"
                        value={acqForm.vendor_id}
                        onChange={(e) => setAcqForm({ ...acqForm, vendor_id: e.target.value })}
                      >
                        <option value="">Select Vendor</option>
                        {vendors.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.vendor_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Invoice / Ref No.</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={acqForm.invoice_no}
                        onChange={(e) => setAcqForm({ ...acqForm, invoice_no: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Book Title <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={acqForm.book_id}
                      onChange={(e) => setAcqForm({ ...acqForm, book_id: e.target.value })}
                    >
                      <option value="">Select Bibliographic Book Title</option>
                      {books.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.category_name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-4">
                      <label className="form-label small fw-semibold">
                        Copies Qty <span className="text-danger">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        className="form-control form-control-sm"
                        required
                        value={acqForm.received_qty}
                        onChange={(e) => setAcqForm({ ...acqForm, received_qty: e.target.value })}
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Unit Cost (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={acqForm.unit_price}
                        onChange={(e) => setAcqForm({ ...acqForm, unit_price: e.target.value })}
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Discount %</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={acqForm.discount_pct}
                        onChange={(e) => setAcqForm({ ...acqForm, discount_pct: e.target.value })}
                      />
                    </div>
                  </div>

                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    <i className="ti ti-barcode me-1"></i>Receive &amp; Auto-Accession Copies
                  </button>
                </form>
              </div>
            </div>

            {/* Vendors Card */}
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Book Suppliers &amp; Donors ({vendors.length})</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateVendor} className="row g-2 mb-3 align-items-end">
                  <div className="col-4">
                    <label className="form-label small fw-semibold mb-1">
                      Code <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Code"
                      required
                      value={vendorForm.vendor_code}
                      onChange={(e) => setVendorForm({ ...vendorForm, vendor_code: e.target.value })}
                    />
                  </div>
                  <div className="col-5">
                    <label className="form-label small fw-semibold mb-1">
                      Vendor / Donor Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Vendor / Donor Name"
                      required
                      value={vendorForm.vendor_name}
                      onChange={(e) => setVendorForm({ ...vendorForm, vendor_name: e.target.value })}
                    />
                  </div>
                  <div className="col-3">
                    <button type="submit" className="btn btn-outline-primary btn-sm w-100">
                      Add
                    </button>
                  </div>
                </form>
                <ul className="list-group list-group-flush">
                  {vendors.map((v) => (
                    <li key={v.id} className="list-group-item d-flex justify-content-between align-items-center px-0">
                      <div>
                        <span className="fw-semibold">{v.vendor_name}</span>{' '}
                        <span className="badge bg-light text-dark border">{v.vendor_code}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary py-0 px-2"
                        title="View Details"
                        onClick={() => navigate(`/admin/library/details/vendor/${encodeParam(v.id)}`)}
                      >
                        <i className="ti ti-eye"></i>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Acquisition History ({acquisitions.length})</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Batch No.</th>
                        <th>Library / Vendor</th>
                        <th>Books &amp; Qty</th>
                        <th className="text-end">Total Cost</th>
                        <th className="text-center">Copies Generated</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {acquisitions.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="text-center py-4 text-muted">
                            No acquisitions recorded yet.
                          </td>
                        </tr>
                      ) : (
                        acquisitions.map((a) => (
                          <tr key={a.id}>
                            <td>
                              <span className="fw-bold text-dark d-block">{a.accession_batch_no}</span>
                              <span className="badge bg-info-transparent text-info">{a.acquisition_type}</span>
                            </td>
                            <td>
                              <span className="fw-semibold d-block">{a.library_name}</span>
                              <small className="text-muted">{a.vendor_name || 'Direct / Donation'}</small>
                            </td>
                            <td className="small">
                              {(a.items || []).map((it) => (
                                <div key={it.id}>
                                  {it.book_title} &times; <strong>{it.received_qty}</strong>
                                </div>
                              ))}
                            </td>
                            <td className="text-end fw-bold">₹{a.total_amount}</td>
                            <td className="text-center">
                              <span className="badge bg-success">{a.generated_copies_count || 0} Copies</span>
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="View Details"
                                onClick={() => navigate(`/admin/library/details/acquisition/${encodeParam(a.id)}`)}
                              >
                                <i className="ti ti-eye"></i>
                              </button>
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

      {/* TAB 2: FINES & TC NO-DUES CLEARANCE */}
      {activeTab === 'fines' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm mb-3">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Add Library Fine</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateFine}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Library Member <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={fineForm.member_id}
                      onChange={(e) => setFineForm({ ...fineForm, member_id: e.target.value })}
                    >
                      <option value="">Select Library Member</option>
                      {libraryMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.member_name} ({m.member_type} - {m.library_card_no})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Fine Type <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        required
                        value={fineForm.fine_type || schemaOptions.fineTypes[0] || ''}
                        onChange={(e) => setFineForm({ ...fineForm, fine_type: e.target.value })}
                      >
                        {schemaOptions.fineTypes.map((ft) => (
                          <option key={ft} value={ft}>
                            {ft.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Amount (₹) <span className="text-danger">*</span>
                      </label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        required
                        min="1"
                        step="0.01"
                        placeholder="e.g. 50"
                        value={fineForm.amount}
                        onChange={(e) => setFineForm({ ...fineForm, amount: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Due Date</label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={fineForm.due_date}
                      onChange={(e) => setFineForm({ ...fineForm, due_date: e.target.value })}
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Remarks / Reason</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Optional note for this fine"
                      value={fineForm.remarks}
                      onChange={(e) => setFineForm({ ...fineForm, remarks: e.target.value })}
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm w-100"
                    disabled={submittingFine}
                  >
                    {submittingFine ? 'Adding Fine...' : 'Add Library Fine'}
                  </button>
                  <small className="text-muted d-block mt-2">
                    For student members, a Fee Invoice is created automatically so parents can pay from the Parent Portal.
                  </small>
                </form>
              </div>
            </div>

            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">TC / Exit Library No-Dues Check</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCheckNoDues}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Member Role <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={currentNoDuesType}
                      onChange={(e) => {
                        setNoDuesQuery({
                          member_type: e.target.value,
                          class_id: '',
                          section_id: '',
                          member_ref_id: '',
                        });
                        setNoDuesResult(null);
                      }}
                    >
                      {schemaOptions.memberTypes.map((mt) => (
                        <option key={mt} value={mt}>
                          {mt}
                        </option>
                      ))}
                    </select>
                  </div>
                  {currentNoDuesType === 'STUDENT' && (
                    <div className="row g-2 mb-2">
                      <div className="col-6">
                        <label className="form-label small fw-semibold">
                          Select Class <span className="text-danger">*</span>
                        </label>
                        <select
                          className="form-select form-select-sm"
                          required
                          value={noDuesQuery.class_id}
                          onChange={(e) => {
                            setNoDuesQuery({
                              ...noDuesQuery,
                              class_id: e.target.value,
                              section_id: '',
                              member_ref_id: '',
                            });
                            setNoDuesResult(null);
                          }}
                        >
                          <option value="">Select Class</option>
                          {classes.map((cls) => (
                            <option key={cls.id} value={cls.id}>
                              {cls.class_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-6">
                        <label className="form-label small fw-semibold">
                          Select Section <span className="text-danger">*</span>
                        </label>
                        <select
                          className="form-select form-select-sm"
                          required
                          disabled={!noDuesQuery.class_id}
                          value={noDuesQuery.section_id}
                          onChange={(e) => {
                            setNoDuesQuery({
                              ...noDuesQuery,
                              section_id: e.target.value,
                              member_ref_id: '',
                            });
                            setNoDuesResult(null);
                          }}
                        >
                          <option value="">
                            {noDuesQuery.class_id ? 'Select Section' : 'Select Class First'}
                          </option>
                          {Boolean(noDuesQuery.class_id) &&
                            sections
                              .filter(
                                (sec) =>
                                  Number(sec.class_id ?? sec.classId ?? sec.class) ===
                                  Number(noDuesQuery.class_id)
                              )
                              .map((sec) => (
                                <option key={sec.id} value={sec.id}>
                                  {sec.section_name}
                                </option>
                              ))}
                        </select>
                      </div>
                    </div>
                  )}
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">
                      Select {currentNoDuesType} <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      disabled={
                        currentNoDuesType === 'STUDENT' &&
                        (!noDuesQuery.class_id || !noDuesQuery.section_id)
                      }
                      value={noDuesQuery.member_ref_id}
                      onChange={(e) => {
                        setNoDuesQuery({ ...noDuesQuery, member_ref_id: e.target.value });
                        setNoDuesResult(null);
                      }}
                    >
                      <option value="">
                        {currentNoDuesType === 'STUDENT' && !noDuesQuery.class_id
                          ? 'Select Class & Section First'
                          : currentNoDuesType === 'STUDENT' && !noDuesQuery.section_id
                          ? 'Select Section First'
                          : `Select ${currentNoDuesType}`}
                      </option>
                      {currentNoDuesType === 'STUDENT' &&
                        Boolean(noDuesQuery.class_id) &&
                        Boolean(noDuesQuery.section_id) &&
                        students
                          .filter(
                            (s) =>
                              Number(s.class ?? s.class_id ?? s.classId) ===
                                Number(noDuesQuery.class_id) &&
                              Number(s.section ?? s.section_id ?? s.sectionId) ===
                                Number(noDuesQuery.section_id)
                          )
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.first_name} {s.last_name} ({s.admission_number || `#${s.id}`})
                            </option>
                          ))}
                      {currentNoDuesType === 'TEACHER' &&
                        teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.first_name} {t.last_name}
                          </option>
                        ))}
                      {currentNoDuesType === 'STAFF' &&
                        staffUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.first_name} {u.last_name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    Verify Library Clearance
                  </button>
                </form>

                {noDuesResult && (
                  <div
                    className={`alert mt-3 mb-0 ${
                      noDuesResult.isCleared ? 'alert-success border-success' : 'alert-danger border-danger'
                    }`}
                  >
                    <h6 className="fw-bold mb-1">
                      {noDuesResult.isCleared
                        ? 'CLEARED — Zero Library Dues'
                        : 'HOLD — Pending Library Books / Fines'}
                    </h6>
                    <p className="small mb-1">
                      Unreturned Books: <strong>{noDuesResult.unreturnedBooksCount}</strong>
                    </p>
                    <p className="small mb-0">
                      Unpaid Fines: <strong>₹{noDuesResult.unpaidFinesTotal}</strong> ({noDuesResult.unpaidFinesCount} bill(s))
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Library Fines Ledger ({fines.length})</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Fine No. / Type</th>
                        <th>Member</th>
                        <th>Book / Copy</th>
                        <th className="text-end">Amount / Balance</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fines.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="text-center py-4 text-muted">
                            No library fines assessed.
                          </td>
                        </tr>
                      ) : (
                        fines.map((f) => {
                          const balance = Number(
                            (Number(f.fine_amount) - Number(f.paid_amount) - Number(f.waived_amount)).toFixed(2)
                          );
                          return (
                            <tr key={f.id}>
                              <td>
                                <span className="fw-bold text-dark d-block">{f.fine_no}</span>
                                <span className="badge bg-light text-dark border">{f.fine_type}</span>
                              </td>
                              <td>
                                <span className="fw-semibold d-block">{f.member_name}</span>
                                <small className="text-muted">{f.library_card_no}</small>
                              </td>
                              <td>
                                <span className="d-block">{f.book_title || '-'}</span>
                                {f.accession_no && <small className="text-primary">{f.accession_no}</small>}
                              </td>
                              <td className="text-end">
                                <span className="fw-bold text-dark d-block">₹{f.fine_amount}</span>
                                {balance > 0 && <small className="text-danger fw-bold">Due: ₹{balance}</small>}
                              </td>
                              <td>
                                <span
                                  className={`badge ${
                                    f.fine_status === 'PAID'
                                      ? 'bg-success'
                                      : f.fine_status === 'WAIVED'
                                      ? 'bg-info'
                                      : 'bg-danger'
                                  }`}
                                >
                                  {f.fine_status}
                                </span>
                              </td>
                              <td className="text-end">
                                <div className="d-inline-flex gap-1">
                                  {f.fee_invoice_id && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-outline-secondary"
                                      title="View Fee Invoice"
                                      onClick={() => navigate(`/admin/fees/invoices/view/${encodeParam(f.fee_invoice_id)}`)}
                                    >
                                      <i className="ti ti-file-invoice"></i>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    title="View Details"
                                    onClick={() => navigate(`/admin/library/details/fine/${encodeParam(f.id)}`)}
                                  >
                                    <i className="ti ti-eye"></i>
                                  </button>
                                </div>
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

      {/* TAB 3: SHELF STOCK AUDITS & OVERVIEW REPORTS */}
      {activeTab === 'audits' && (
        <div className="row g-3">
          <div className="col-xl-5 col-lg-6">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Run Physical Shelf Verification</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateAudit}>
                  <div className="row g-2 mb-3">
                    <div className="col-sm-7">
                      <label className="form-label small fw-semibold">
                        Library to Verify <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        required
                        value={auditForm.library_id}
                        onChange={(e) => {
                          setAuditForm({ ...auditForm, library_id: e.target.value, missing_copy_ids: [] });
                          setAuditCopySearch('');
                          setAuditCopyFilter('ALL');
                        }}
                      >
                        <option value="">Select Library</option>
                        {libraries.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.library_name} ({l.total_copies || 0} copies)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-sm-5">
                      <label className="form-label small fw-semibold">Academic Year</label>
                      <select
                        className="form-select form-select-sm"
                        value={auditForm.academic_year_id}
                        onChange={(e) => setAuditForm({ ...auditForm, academic_year_id: e.target.value })}
                      >
                        <option value="">Select Session</option>
                        {academicYears.map((ay) => (
                          <option key={ay.id} value={ay.id}>
                            {ay.academic_year}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {auditForm.library_id && (() => {
                    const libCopies = copies.filter(
                      (cp) => Number(cp.library_id) === Number(auditForm.library_id)
                    );
                    const lostOrMarkedCount = libCopies.filter(
                      (cp) =>
                        cp.availability_status === 'LOST' ||
                        auditForm.missing_copy_ids.includes(Number(cp.id))
                    ).length;
                    const foundCount = Math.max(0, libCopies.length - lostOrMarkedCount);
                    const newlyMarkedCount = auditForm.missing_copy_ids.length;

                    const searchLower = auditCopySearch.trim().toLowerCase();
                    const filteredCopies = libCopies.filter((cp) => {
                      const isAlreadyLost = cp.availability_status === 'LOST';
                      const isChecked =
                        isAlreadyLost || auditForm.missing_copy_ids.includes(Number(cp.id));
                      if (auditCopyFilter === 'CHECKED' && !isChecked) return false;
                      if (auditCopyFilter === 'UNCHECKED' && isChecked) return false;
                      if (searchLower) {
                        const haystack = `${cp.accession_no || ''} ${cp.barcode_code || ''} ${
                          cp.book_title || ''
                        } ${cp.rack_code || ''} ${cp.shelf_code || ''}`.toLowerCase();
                        if (!haystack.includes(searchLower)) return false;
                      }
                      return true;
                    });

                    return (
                      <div className="mb-3">
                        <div className="d-flex justify-content-between align-items-baseline mb-1">
                          <div>
                            <label className="form-label small fw-semibold mb-0">
                              Mark Unaccounted / Missing Copies
                            </label>
                            <div className="gv-audit-helper">
                              Tick copies missing from shelves. Checked copies will be marked Lost.
                            </div>
                          </div>
                          {newlyMarkedCount > 0 && (
                            <button
                              type="button"
                              className="btn btn-link btn-sm p-0 text-decoration-none gv-audit-clear-btn"
                              onClick={() => setAuditForm({ ...auditForm, missing_copy_ids: [] })}
                            >
                              Clear ({newlyMarkedCount})
                            </button>
                          )}
                        </div>

                        {/* Clean 3-column summary strip (5px radius matching inputs) */}
                        <div className="gv-audit-summary-bar mb-2">
                          <div className="gv-audit-summary-cell">
                            <span className="gv-audit-summary-label">Expected</span>
                            <strong className="gv-audit-summary-value">{libCopies.length}</strong>
                          </div>
                          <div className="gv-audit-summary-cell">
                            <span className="gv-audit-summary-label">Found</span>
                            <strong className="gv-audit-summary-value text-success">{foundCount}</strong>
                          </div>
                          <div className="gv-audit-summary-cell">
                            <span className="gv-audit-summary-label">Missing</span>
                            <strong className="gv-audit-summary-value text-danger">
                              {lostOrMarkedCount}
                            </strong>
                          </div>
                        </div>

                        {/* Minimal search + filter row */}
                        {libCopies.length > 0 && (
                          <div className="gv-audit-list-toolbar mb-2">
                            <div className="gv-audit-search-box">
                              <i className="ti ti-search gv-audit-search-icon"></i>
                              <input
                                type="text"
                                className="form-control form-control-sm gv-audit-search-input"
                                placeholder="Search title or accession no..."
                                value={auditCopySearch}
                                onChange={(e) => setAuditCopySearch(e.target.value)}
                              />
                              {auditCopySearch && (
                                <button
                                  type="button"
                                  className="gv-audit-search-clear"
                                  title="Clear search"
                                  onClick={() => setAuditCopySearch('')}
                                >
                                  <i className="ti ti-x"></i>
                                </button>
                              )}
                            </div>
                            <div className="gv-audit-filter-group" role="group" aria-label="Filter copies">
                              {[
                                { key: 'ALL', label: 'All' },
                                { key: 'UNCHECKED', label: 'Unchecked' },
                                { key: 'CHECKED', label: 'Missing' },
                              ].map((opt) => (
                                <button
                                  key={opt.key}
                                  type="button"
                                  className={`gv-audit-filter-btn ${
                                    auditCopyFilter === opt.key ? 'active' : ''
                                  }`}
                                  onClick={() => setAuditCopyFilter(opt.key)}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Spacious, clean checklist box */}
                        <div className="gv-audit-copy-list">
                          {libCopies.length === 0 ? (
                            <div className="gv-audit-empty">No copies found in this library.</div>
                          ) : filteredCopies.length === 0 ? (
                            <div className="gv-audit-empty">
                              No copies match your current search or filter.
                            </div>
                          ) : (
                            filteredCopies.map((cp) => {
                              const isAlreadyLost = cp.availability_status === 'LOST';
                              const isNewlyChecked = auditForm.missing_copy_ids.includes(Number(cp.id));
                              const isChecked = isAlreadyLost || isNewlyChecked;

                              let statusTagClass = 'is-other';
                              let statusTagLabel = String(cp.availability_status || '-')
                                .replace(/_/g, ' ')
                                .toLowerCase()
                                .replace(/\b\w/g, (ch) => ch.toUpperCase());

                              if (isAlreadyLost) {
                                statusTagClass = 'is-lost';
                                statusTagLabel = 'Already Lost';
                              } else if (isNewlyChecked) {
                                statusTagClass = 'is-missing';
                                statusTagLabel = 'Marked Missing';
                              } else if (cp.availability_status === 'AVAILABLE') {
                                statusTagClass = 'is-available';
                                statusTagLabel = 'Available';
                              } else if (cp.availability_status === 'ISSUED') {
                                statusTagClass = 'is-issued';
                                statusTagLabel = 'Issued';
                              }

                              const shelfLocation = [cp.rack_code, cp.shelf_code]
                                .filter(Boolean)
                                .join(' / ');

                              return (
                                <label
                                  key={cp.id}
                                  htmlFor={`audit-copy-${cp.id}`}
                                  className={`gv-audit-copy-row ${
                                    isAlreadyLost
                                      ? 'is-locked'
                                      : isNewlyChecked
                                      ? 'is-checked'
                                      : ''
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    className="form-check-input gv-audit-checkbox"
                                    id={`audit-copy-${cp.id}`}
                                    checked={isChecked}
                                    disabled={isAlreadyLost}
                                    onChange={(e) => {
                                      const idNum = Number(cp.id);
                                      const nextIds = e.target.checked
                                        ? [...auditForm.missing_copy_ids, idNum]
                                        : auditForm.missing_copy_ids.filter((x) => x !== idNum);
                                      setAuditForm({ ...auditForm, missing_copy_ids: nextIds });
                                    }}
                                  />
                                  <div className="gv-audit-copy-info">
                                    <div className="gv-audit-copy-title">{cp.book_title}</div>
                                    <div className="gv-audit-copy-meta">
                                      <span className="gv-audit-acc-no">{cp.accession_no}</span>
                                      {shelfLocation && (
                                        <>
                                          <span className="gv-audit-dot">&middot;</span>
                                          <span>{shelfLocation}</span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                  <span className={`gv-audit-status-tag ${statusTagClass}`}>
                                    {statusTagLabel}
                                  </span>
                                </label>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })()}
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Audit Notes / Observations</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Optional notes from this physical stock check..."
                      value={auditForm.remarks}
                      onChange={(e) => setAuditForm({ ...auditForm, remarks: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary w-100 gv-audit-submit-btn">
                    <i className="ti ti-clipboard-check"></i>
                    <span>Record Shelf Verification</span>
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-xl-7 col-lg-6">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Shelf Stock Verification History</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Audit No.</th>
                        <th>Library</th>
                        <th>Date</th>
                        <th className="text-center">Expected</th>
                        <th className="text-center">Found</th>
                        <th className="text-center">Missing</th>
                        <th>Status</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audits.length === 0 ? (
                        <tr>
                          <td colSpan="8" className="text-center py-4 text-muted">
                            No shelf stock verifications performed yet.
                          </td>
                        </tr>
                      ) : (
                        audits.map((a) => (
                          <tr key={a.id}>
                            <td className="fw-bold">{a.audit_no}</td>
                            <td>{a.library_name}</td>
                            <td>{a.audit_date ? new Date(a.audit_date).toLocaleDateString('en-GB') : '-'}</td>
                            <td className="text-center">{a.total_expected}</td>
                            <td className="text-center text-success fw-bold">{a.total_scanned}</td>
                            <td className="text-center text-danger fw-bold">{a.total_missing}</td>
                            <td>
                              <span className="badge bg-success">{a.audit_status}</span>
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="View Audit Details"
                                onClick={() => navigate(`/admin/library/audits/view/${encodeParam(a.id)}`)}
                              >
                                <i className="ti ti-eye"></i>
                              </button>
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

export default LibraryAcquisitionsFinesAudits;
