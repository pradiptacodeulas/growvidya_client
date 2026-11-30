import React, { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  fetchLibraryOptionsApi,
  fetchLibraryPoliciesApi,
  fetchLibrariesApi,
  fetchLibraryBooksApi,
  fetchBookCopiesApi,
  fetchLibraryMembersApi,
  downloadLibraryMemberIdCardPdfApi,
  enrollLibraryMemberApi,
  fetchLibraryCirculationsApi,
  issueLibraryBookApi,
  renewLibraryLoanApi,
  returnLibraryBookApi,
  fetchLibraryReservationsApi,
  createLibraryReservationApi,
  allocateLibraryReservationApi,
  fulfillLibraryReservationApi,
  cancelLibraryReservationApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi, fetchSectionsApi } from '../../../api/adminAcademic.api';
import { fetchStudentsApi } from '../../../api/adminStudent.api';
import { fetchTeachersApi } from '../../../api/adminTeacher.api';
import { fetchStaffApi } from '../../../api/adminStaff.api';
import { encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

const resolveCirculationTabFromPath = (pathname, fallbackTab = 'circulation') => {
  if (pathname.includes('/library/members')) return 'members';
  if (pathname.includes('/library/reservations')) return 'reservations';
  if (pathname.includes('/library/circulation')) return 'circulation';
  return fallbackTab || 'circulation';
};

const LibraryCirculationAndReservations = ({ defaultTab = 'circulation' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = resolveCirculationTabFromPath(location.pathname, defaultTab);
  const [loading, setLoading] = useState(false);

  const handleTabSelect = (tabKey) => {
    if (tabKey === 'members') {
      navigate('/admin/library/members');
    } else if (tabKey === 'reservations') {
      navigate('/admin/library/reservations');
    } else {
      navigate('/admin/library/circulation');
    }
  };

  // Dynamic ENUM options from INFORMATION_SCHEMA.COLUMNS
  const [schemaOptions, setSchemaOptions] = useState({
    memberTypes: [],
    returnConditions: [],
    loanStatuses: [],
    reservationStatuses: [],
  });

  // Data
  const [circulations, setCirculations] = useState([]);
  const [members, setMembers] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [availableCopies, setAvailableCopies] = useState([]);
  const [books, setBooks] = useState([]);
  const [libraries, setLibraries] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);

  // SMS Identity lists for member enrollment
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [staffUsers, setStaffUsers] = useState([]);

  // Filters & Pagination
  const [loanStatusFilter, setLoanStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [circPage, setCircPage] = useState(1);
  const [circLimit, setCircLimit] = useState(10);
  const [memberPage, setMemberPage] = useState(1);
  const [memberLimit, setMemberLimit] = useState(10);
  const [resvPage, setResvPage] = useState(1);
  const [resvLimit, setResvLimit] = useState(10);

  // Forms
  const [issueForm, setIssueForm] = useState({
    member_id: '',
    copy_id: '',
    accession_no_or_barcode: '',
    due_date: '',
    remarks: '',
  });

  const [returnModal, setReturnModal] = useState({
    open: false,
    circulation: null,
    return_condition: '',
    damage_fine_amount: 0,
    remarks: '',
  });

  const [enrollForm, setEnrollForm] = useState({
    member_type: '',
    class_id: '',
    section_id: '',
    member_ref_id: '',
    policy_id: '',
    library_card_no: '',
  });

  const [reservationForm, setReservationForm] = useState({
    library_id: '',
    book_id: '',
    member_id: '',
    notes: '',
  });

  const [selectedMemberModal, setSelectedMemberModal] = useState(null);
  const [downloadingIdCard, setDownloadingIdCard] = useState(false);

  const handleDownloadLibraryIdCard = async () => {
    if (!selectedMemberModal) return;
    try {
      setDownloadingIdCard(true);
      const safeCardNo = String(selectedMemberModal.library_card_no || selectedMemberModal.id).replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );
      const pdfBlob = await downloadLibraryMemberIdCardPdfApi(selectedMemberModal.id);
      const blob = new Blob([pdfBlob], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Library_ID_Card_${safeCardNo}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded Library ID Card (${selectedMemberModal.library_card_no}).`);
    } catch (err) {
      toast.error(err?.message || 'Failed to download Library ID Card.');
    } finally {
      setDownloadingIdCard(false);
    }
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [
        optRes,
        circRes,
        memRes,
        resvRes,
        cpRes,
        bkRes,
        libRes,
        polRes,
        clsRes,
        secRes,
        stuRes,
        tchRes,
        stfRes,
      ] = await Promise.all([
        fetchLibraryOptionsApi(),
        fetchLibraryCirculationsApi({ loan_status: loanStatusFilter, search: searchQuery }),
        fetchLibraryMembersApi({ search: searchQuery }),
        fetchLibraryReservationsApi(),
        fetchBookCopiesApi(),
        fetchLibraryBooksApi(),
        fetchLibrariesApi(),
        fetchLibraryPoliciesApi(),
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
        memberTypes: norm(opts.memberTypes),
        returnConditions: norm(opts.returnConditions),
        loanStatuses: norm(opts.loanStatuses),
        reservationStatuses: norm(opts.reservationStatuses),
      });

      setCirculations(Array.isArray(circRes?.data) ? circRes.data : []);
      setMembers(Array.isArray(memRes?.data) ? memRes.data : []);
      setReservations(Array.isArray(resvRes?.data) ? resvRes.data : []);
      const allCopies = Array.isArray(cpRes?.data) ? cpRes.data : [];
      setAvailableCopies(
        allCopies.filter((cp) => ['AVAILABLE', 'RESERVED_HOLD'].includes(cp.availability_status))
      );
      setBooks(Array.isArray(bkRes?.data) ? bkRes.data : []);
      setLibraries(Array.isArray(libRes?.data) ? libRes.data : []);
      setPolicies(Array.isArray(polRes?.data) ? polRes.data : []);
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

      const stuList = Array.isArray(stuRes?.data?.students)
        ? stuRes.data.students
        : Array.isArray(stuRes?.data)
        ? stuRes.data
        : [];
      const tchList = Array.isArray(tchRes?.data?.teachers)
        ? tchRes.data.teachers
        : Array.isArray(tchRes?.data)
        ? tchRes.data
        : [];
      const stfList = Array.isArray(stfRes?.data?.staff)
        ? stfRes.data.staff
        : Array.isArray(stfRes?.data)
        ? stfRes.data
        : [];

      setStudents(stuList);
      setTeachers(tchList);
      setStaffUsers(stfList);
    } catch (err) {
      toast.error(err?.message || 'Failed to load circulation data.');
    } finally {
      setLoading(false);
    }
  }, [loanStatusFilter, searchQuery]);

  useEffect(() => {
    loadData();
    const onBranchChange = () => loadData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadData]);

  const handleIssueBook = async (e) => {
    e.preventDefault();
    const trimmedScan = String(issueForm.accession_no_or_barcode || '').trim();
    if (!issueForm.copy_id && !trimmedScan) {
      toast.error('Please select an available physical copy or enter/scan an Accession No. or Barcode.');
      return;
    }
    try {
      const payload = {
        ...issueForm,
        accession_no_or_barcode: trimmedScan,
      };
      const res = await issueLibraryBookApi(payload);
      toast.success(`Book issued! Voucher: ${res?.data?.circulation_no || ''}`);
      setIssueForm({ member_id: '', copy_id: '', accession_no_or_barcode: '', due_date: '', remarks: '' });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to issue book.');
    }
  };

  const handleRenewLoan = async (circulationId) => {
    try {
      const res = await renewLibraryLoanApi(circulationId);
      toast.success(`Loan renewed! New due date: ${res?.data?.new_due_date || ''}`);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Renewal failed.');
    }
  };

  const handleConfirmReturn = async (e) => {
    e.preventDefault();
    if (!returnModal.circulation) return;
    try {
      const res = await returnLibraryBookApi(returnModal.circulation.id, {
        return_condition: returnModal.return_condition || schemaOptions.returnConditions[0],
        damage_fine_amount: returnModal.damage_fine_amount,
        remarks: returnModal.remarks,
      });
      const fineAmt = Number(res?.data?.fine_amount || 0);
      toast.success(
        fineAmt > 0
          ? `Book returned. Assessed fine: ₹${fineAmt}`
          : 'Book returned in good order with zero fine.'
      );
      setReturnModal({ open: false, circulation: null, return_condition: '', damage_fine_amount: 0, remarks: '' });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to process book return.');
    }
  };

  const handleEnrollMember = async (e) => {
    e.preventDefault();
    try {
      const selectedType = enrollForm.member_type || schemaOptions.memberTypes[0];
      await enrollLibraryMemberApi({
        ...enrollForm,
        member_type: selectedType,
      });
      toast.success('Library member enrolled.');
      setEnrollForm({
        member_type: '',
        class_id: '',
        section_id: '',
        member_ref_id: '',
        policy_id: '',
        library_card_no: '',
      });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to enroll library member.');
    }
  };

  const handleCreateReservation = async (e) => {
    e.preventDefault();
    try {
      const res = await createLibraryReservationApi(reservationForm);
      toast.success(res?.message || 'Book reservation added to FIFO hold queue.');
      setReservationForm({ library_id: '', book_id: '', member_id: '', notes: '' });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create reservation.');
    }
  };

  const handleAllocateReservation = async (reservationId) => {
    try {
      const res = await allocateLibraryReservationApi(reservationId);
      toast.success(res?.message || 'Available copy allocated to reservation.');
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to allocate copy to reservation.');
    }
  };

  const handleFulfillReservation = async (reservationId) => {
    try {
      const res = await fulfillLibraryReservationApi(reservationId);
      toast.success(res?.message || 'Reservation fulfilled and book issued.');
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to fulfill reservation.');
    }
  };

  const currentMemberType = enrollForm.member_type || schemaOptions.memberTypes[0] || '';

  const totalCirculations = circulations.length;
  const totalCircPages = Math.max(1, Math.ceil(totalCirculations / circLimit));
  const currentCircPage = Math.min(Math.max(1, circPage), totalCircPages);
  const circStartRecord = totalCirculations === 0 ? 0 : (currentCircPage - 1) * circLimit + 1;
  const circEndRecord = Math.min(totalCirculations, currentCircPage * circLimit);
  const paginatedCirculations = circulations.slice(
    (currentCircPage - 1) * circLimit,
    currentCircPage * circLimit
  );
  const circPageRange = getPaginationRange(currentCircPage, totalCircPages);

  const totalMembers = members.length;
  const totalMemberPages = Math.max(1, Math.ceil(totalMembers / memberLimit));
  const currentMemberPage = Math.min(Math.max(1, memberPage), totalMemberPages);
  const memberStartRecord = totalMembers === 0 ? 0 : (currentMemberPage - 1) * memberLimit + 1;
  const memberEndRecord = Math.min(totalMembers, currentMemberPage * memberLimit);
  const paginatedMembers = members.slice(
    (currentMemberPage - 1) * memberLimit,
    currentMemberPage * memberLimit
  );
  const memberPageRange = getPaginationRange(currentMemberPage, totalMemberPages);

  const totalReservations = reservations.length;
  const totalResvPages = Math.max(1, Math.ceil(totalReservations / resvLimit));
  const currentResvPage = Math.min(Math.max(1, resvPage), totalResvPages);
  const resvStartRecord = totalReservations === 0 ? 0 : (currentResvPage - 1) * resvLimit + 1;
  const resvEndRecord = Math.min(totalReservations, currentResvPage * resvLimit);
  const paginatedReservations = reservations.slice(
    (currentResvPage - 1) * resvLimit,
    currentResvPage * resvLimit
  );
  const resvPageRange = getPaginationRange(currentResvPage, totalResvPages);

  return (
    <div className="content">
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-0 fw-bold">Library Circulation Desk, Members &amp; Reservations</h3>
        </div>
        <div className="d-flex gap-2 mt-2 mt-md-0">
          <input
            type="text"
            className="form-control form-control-sm"
            placeholder="Search voucher, card, accession..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCircPage(1);
              setMemberPage(1);
              setResvPage(1);
            }}
          />
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={loadData} disabled={loading}>
            <i className="ti ti-refresh me-1"></i>Refresh
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <ul className="nav nav-tabs nav-tabs gv-module-tabs mb-3" role="tablist">
        {[
          { key: 'members', label: 'Library Members', count: members.length, icon: 'ti-id-badge-2' },
          { key: 'circulation', label: 'Circulation Desk', count: circulations.length, icon: 'ti-arrows-left-right' },
          { key: 'reservations', label: 'Reservation Hold Queue', count: reservations.length, icon: 'ti-clock-pause' },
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

      {/* TAB 1: CIRCULATION DESK (ISSUE, RENEW, RETURN) */}
      {activeTab === 'circulation' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Issue Book to Member</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleIssueBook}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Library Member <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={issueForm.member_id}
                      onChange={(e) => setIssueForm({ ...issueForm, member_id: e.target.value })}
                    >
                      <option value="">Select Active Member</option>
                      {members
                        .filter((m) => m.membership_status === 'ACTIVE')
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.library_card_no} — {m.member_name} ({m.member_type} • Loans: {m.active_loans_count}/{m.max_books_allowed})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Select Available Physical Copy</label>
                    <select
                      className="form-select form-select-sm"
                      value={issueForm.copy_id}
                      onChange={(e) =>
                        setIssueForm({
                          ...issueForm,
                          copy_id: e.target.value,
                          accession_no_or_barcode: e.target.value ? '' : issueForm.accession_no_or_barcode,
                        })
                      }
                    >
                      <option value="">-- Or Scan Barcode Below --</option>
                      {availableCopies.map((cp) => (
                        <option key={cp.id} value={cp.id}>
                          {cp.accession_no} — {cp.book_title} ({cp.library_name})
                          {cp.availability_status === 'RESERVED_HOLD' ? ' [RESERVED HOLD]' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Or Scan Accession No. / Barcode</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Scan or type ACC-... / BC-..."
                      value={issueForm.accession_no_or_barcode}
                      onChange={(e) =>
                        setIssueForm({
                          ...issueForm,
                          accession_no_or_barcode: e.target.value,
                          copy_id: e.target.value.trim() ? '' : issueForm.copy_id,
                        })
                      }
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Due Date (Auto from Policy if blank)</label>
                    <input
                      type="date"
                      className="form-control form-control-sm"
                      value={issueForm.due_date}
                      onChange={(e) => setIssueForm({ ...issueForm, due_date: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    <i className="ti ti-book-upload me-1"></i>Issue Book Now
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
                <h5 className="card-title mb-0 fw-bold">Circulation Ledger</h5>
                <select
                  className="form-select form-select-sm"
                  style={{ width: '170px' }}
                  value={loanStatusFilter}
                  onChange={(e) => {
                    setLoanStatusFilter(e.target.value);
                    setCircPage(1);
                  }}
                >
                  <option value="">All Loan Statuses</option>
                  {schemaOptions.loanStatuses.map((ls) => (
                    <option key={ls} value={ls}>
                      {ls}
                    </option>
                  ))}
                </select>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Voucher / Copy</th>
                        <th>Book Title</th>
                        <th>Member</th>
                        <th>Due Date</th>
                        <th>Status</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedCirculations.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="text-center py-4 text-muted">
                            No circulation transactions recorded yet.
                          </td>
                        </tr>
                      ) : (
                        paginatedCirculations.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <span className="fw-bold text-dark d-block">{c.circulation_no}</span>
                              <small className="text-primary fw-semibold">{c.accession_no}</small>
                            </td>
                            <td>
                              <span className="fw-semibold text-dark d-block">{c.book_title}</span>
                              <small className="text-muted">Renewals: {c.renewal_count}/{c.max_renewals}</small>
                            </td>
                            <td>
                              <span className="fw-medium d-block">{c.member_name}</span>
                              <small className="text-muted">
                                {c.library_card_no} ({c.member_type})
                              </small>
                            </td>
                            <td className="small">
                              <span className="fw-semibold d-block">
                                {c.due_date ? new Date(c.due_date).toLocaleDateString('en-GB') : '-'}
                              </span>
                              {['ISSUED', 'OVERDUE'].includes(c.loan_status) && Number(c.current_days_past_due) > 0 && (
                                <span className="text-danger fw-bold">
                                  {c.current_days_past_due}d overdue
                                </span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  c.loan_status === 'RETURNED'
                                    ? 'bg-success'
                                    : c.loan_status === 'OVERDUE'
                                    ? 'bg-danger'
                                    : c.loan_status === 'ISSUED'
                                    ? 'bg-warning text-dark'
                                    : 'bg-secondary'
                                }`}
                              >
                                {c.loan_status}
                              </span>
                              {Number(c.fine_amount || 0) > 0 && (
                                <small className="d-block text-danger fw-semibold mt-1">
                                  Fine: ₹{c.fine_amount}
                                </small>
                              )}
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="View Details"
                                onClick={() => navigate(`/admin/library/details/circulation/${encodeParam(c.id)}`)}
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

                <div className="gv-pagination-footer">
                  <div className="gv-pagination-info">
                    <span>
                      {totalCirculations === 0 ? (
                        'Showing 0 of 0 loans'
                      ) : (
                        <>
                          Showing <strong className="text-dark">{circStartRecord}</strong>–
                          <strong className="text-dark">{circEndRecord}</strong> of{' '}
                          <strong className="text-dark">{totalCirculations}</strong> loans
                        </>
                      )}
                    </span>
                    <div className="gv-pagination-size-box">
                      <span>Rows:</span>
                      <select
                        className="form-select form-select-sm gv-pagination-size-select"
                        title="Rows per page"
                        value={circLimit}
                        onChange={(e) => {
                          setCircLimit(Number(e.target.value));
                          setCircPage(1);
                        }}
                      >
                        {PAGE_SIZE_OPTIONS.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <nav aria-label="Circulation ledger pagination">
                    <ul className="gv-pagination-list">
                      <li>
                        <button
                          type="button"
                          className="gv-pagination-btn"
                          disabled={currentCircPage <= 1}
                          title="Previous Page"
                          onClick={() => setCircPage(currentCircPage - 1)}
                        >
                          <i className="ti ti-chevron-left me-1"></i>
                          Prev
                        </button>
                      </li>
                      {circPageRange.map((p, idx) =>
                        p === '...' ? (
                          <li key={`ellipsis-${idx}`}>
                            <span className="px-1 text-muted fw-bold">...</span>
                          </li>
                        ) : (
                          <li key={p}>
                            <button
                              type="button"
                              className={`gv-pagination-btn ${Number(p) === currentCircPage ? 'active' : ''}`}
                              onClick={() => setCircPage(Number(p))}
                            >
                              {p}
                            </button>
                          </li>
                        )
                      )}
                      <li>
                        <button
                          type="button"
                          className="gv-pagination-btn"
                          disabled={currentCircPage >= totalCircPages}
                          title="Next Page"
                          onClick={() => setCircPage(currentCircPage + 1)}
                        >
                          Next
                          <i className="ti ti-chevron-right ms-1"></i>
                        </button>
                      </li>
                    </ul>
                  </nav>
                </div>
              </div>
            </div>

            {/* Return Inspection Panel */}
            {returnModal.open && returnModal.circulation && (
              <div className="card border-primary shadow mt-3">
                <div className="card-header bg-primary text-white py-2 d-flex justify-content-between align-items-center">
                  <h6 className="mb-0 fw-bold">
                    Return &amp; Condition Inspection — {returnModal.circulation.accession_no} ({returnModal.circulation.book_title})
                  </h6>
                  <button
                    type="button"
                    className="btn btn-sm btn-light py-0"
                    onClick={() => setReturnModal({ open: false, circulation: null, return_condition: '', damage_fine_amount: 0, remarks: '' })}
                  >
                    &times;
                  </button>
                </div>
                <div className="card-body">
                  <form onSubmit={handleConfirmReturn} className="row g-2 align-items-end">
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">
                        Return Condition <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        required
                        value={returnModal.return_condition}
                        onChange={(e) => setReturnModal({ ...returnModal, return_condition: e.target.value })}
                      >
                        {schemaOptions.returnConditions.map((rc) => (
                          <option key={rc} value={rc}>
                            {rc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold">Damage / Lost Penalty (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={returnModal.damage_fine_amount}
                        onChange={(e) => setReturnModal({ ...returnModal, damage_fine_amount: e.target.value })}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold">Inspection Remarks</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={returnModal.remarks}
                        onChange={(e) => setReturnModal({ ...returnModal, remarks: e.target.value })}
                      />
                    </div>
                    <div className="col-md-2">
                      <button type="submit" className="btn btn-success btn-sm w-100">
                        Confirm Return
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LIBRARY MEMBERS ENROLLMENT */}
      {activeTab === 'members' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Enroll SMS User into Library</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleEnrollMember}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Member Role Type <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={currentMemberType}
                      onChange={(e) =>
                        setEnrollForm({
                          ...enrollForm,
                          member_type: e.target.value,
                          class_id: '',
                          section_id: '',
                          member_ref_id: '',
                        })
                      }
                    >
                      {schemaOptions.memberTypes.map((mt) => (
                        <option key={mt} value={mt}>
                          {mt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {currentMemberType === 'STUDENT' && (
                    <div className="row g-2 mb-2">
                      <div className="col-6">
                        <label className="form-label small fw-semibold">
                          Select Class <span className="text-danger">*</span>
                        </label>
                        <select
                          className="form-select form-select-sm"
                          required
                          value={enrollForm.class_id}
                          onChange={(e) =>
                            setEnrollForm({
                              ...enrollForm,
                              class_id: e.target.value,
                              section_id: '',
                              member_ref_id: '',
                            })
                          }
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
                          disabled={!enrollForm.class_id}
                          value={enrollForm.section_id}
                          onChange={(e) =>
                            setEnrollForm({
                              ...enrollForm,
                              section_id: e.target.value,
                              member_ref_id: '',
                            })
                          }
                        >
                          <option value="">
                            {enrollForm.class_id ? 'Select Section' : 'Select Class First'}
                          </option>
                          {Boolean(enrollForm.class_id) &&
                            sections
                              .filter(
                                (sec) =>
                                  Number(sec.class_id ?? sec.classId ?? sec.class) ===
                                  Number(enrollForm.class_id)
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

                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Select {currentMemberType} <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      disabled={
                        currentMemberType === 'STUDENT' &&
                        (!enrollForm.class_id || !enrollForm.section_id)
                      }
                      value={enrollForm.member_ref_id}
                      onChange={(e) => setEnrollForm({ ...enrollForm, member_ref_id: e.target.value })}
                    >
                      <option value="">
                        {currentMemberType === 'STUDENT' && !enrollForm.class_id
                          ? 'Select Class & Section First'
                          : currentMemberType === 'STUDENT' && !enrollForm.section_id
                          ? 'Select Section First'
                          : `Select ${currentMemberType}`}
                      </option>
                      {currentMemberType === 'STUDENT' &&
                        Boolean(enrollForm.class_id) &&
                        Boolean(enrollForm.section_id) &&
                        students
                          .filter(
                            (s) =>
                              Number(s.class ?? s.class_id ?? s.classId) ===
                                Number(enrollForm.class_id) &&
                              Number(s.section ?? s.section_id ?? s.sectionId) ===
                                Number(enrollForm.section_id)
                          )
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.first_name} {s.last_name} ({s.admission_number || `ID #${s.id}`})
                            </option>
                          ))}
                      {currentMemberType === 'TEACHER' &&
                        teachers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.first_name} {t.last_name} ({t.email_address || `ID #${t.id}`})
                          </option>
                        ))}
                      {currentMemberType === 'STAFF' &&
                        staffUsers.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.first_name} {u.last_name} ({u.email || `ID #${u.id}`})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Borrowing Policy <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={enrollForm.policy_id}
                      onChange={(e) => setEnrollForm({ ...enrollForm, policy_id: e.target.value })}
                    >
                      <option value="">Select Policy</option>
                      {policies
                        .filter((p) => !currentMemberType || p.member_type === currentMemberType)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.policy_name} ({p.max_books_allowed} books / {p.max_loan_days} days)
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold">Library Card No. (Auto if blank)</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Auto-generated if left empty"
                      value={enrollForm.library_card_no}
                      onChange={(e) => setEnrollForm({ ...enrollForm, library_card_no: e.target.value })}
                    />
                  </div>

                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    <i className="ti ti-id-badge-2 me-1"></i>Issue Library Membership Card
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Enrolled Library Members ({members.length})</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Library Card</th>
                        <th>Member Name</th>
                        <th>Policy</th>
                        <th className="text-center">Active Loans</th>
                        <th className="text-end">Unpaid Fines</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedMembers.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="text-center py-4 text-muted">
                            No library members enrolled yet.
                          </td>
                        </tr>
                      ) : (
                        paginatedMembers.map((m) => (
                          <tr key={m.id}>
                            <td className="fw-bold text-primary">{m.library_card_no}</td>
                            <td>
                              <span className="fw-semibold text-dark d-block">{m.member_name}</span>
                              <small className="text-muted">
                                {m.member_type} {m.class_name ? `• Class ${m.class_name}` : ''}
                              </small>
                            </td>
                            <td>
                              <span className="badge bg-light text-dark border">{m.policy_name}</span>
                            </td>
                            <td className="text-center">
                              <span className="fw-bold">{m.active_loans_count || 0}</span> / {m.max_books_allowed}
                            </td>
                            <td className="text-end">
                              {Number(m.unpaid_fine_balance || 0) > 0 ? (
                                <span className="text-danger fw-bold">₹{m.unpaid_fine_balance}</span>
                              ) : (
                                <span className="text-success small">No Dues</span>
                              )}
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="View Member Details & ID Card"
                                onClick={() => setSelectedMemberModal(m)}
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

                <div className="gv-pagination-footer">
                  <div className="gv-pagination-info">
                    <span>
                      {totalMembers === 0 ? (
                        'Showing 0 of 0 members'
                      ) : (
                        <>
                          Showing <strong className="text-dark">{memberStartRecord}</strong>–
                          <strong className="text-dark">{memberEndRecord}</strong> of{' '}
                          <strong className="text-dark">{totalMembers}</strong> members
                        </>
                      )}
                    </span>
                    <div className="gv-pagination-size-box">
                      <span>Rows:</span>
                      <select
                        className="form-select form-select-sm gv-pagination-size-select"
                        title="Rows per page"
                        value={memberLimit}
                        onChange={(e) => {
                          setMemberLimit(Number(e.target.value));
                          setMemberPage(1);
                        }}
                      >
                        {PAGE_SIZE_OPTIONS.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <nav aria-label="Enrolled library members pagination">
                    <ul className="gv-pagination-list">
                      <li>
                        <button
                          type="button"
                          className="gv-pagination-btn"
                          disabled={currentMemberPage <= 1}
                          title="Previous Page"
                          onClick={() => setMemberPage(currentMemberPage - 1)}
                        >
                          <i className="ti ti-chevron-left me-1"></i>
                          Prev
                        </button>
                      </li>
                      {memberPageRange.map((p, idx) =>
                        p === '...' ? (
                          <li key={`ellipsis-${idx}`}>
                            <span className="px-1 text-muted fw-bold">...</span>
                          </li>
                        ) : (
                          <li key={p}>
                            <button
                              type="button"
                              className={`gv-pagination-btn ${Number(p) === currentMemberPage ? 'active' : ''}`}
                              onClick={() => setMemberPage(Number(p))}
                            >
                              {p}
                            </button>
                          </li>
                        )
                      )}
                      <li>
                        <button
                          type="button"
                          className="gv-pagination-btn"
                          disabled={currentMemberPage >= totalMemberPages}
                          title="Next Page"
                          onClick={() => setMemberPage(currentMemberPage + 1)}
                        >
                          Next
                          <i className="ti ti-chevron-right ms-1"></i>
                        </button>
                      </li>
                    </ul>
                  </nav>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: RESERVATIONS FIFO HOLD QUEUE */}
      {activeTab === 'reservations' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Reserve Book (FIFO Queue)</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateReservation}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Library <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={reservationForm.library_id}
                      onChange={(e) => setReservationForm({ ...reservationForm, library_id: e.target.value })}
                    >
                      <option value="">Select Library</option>
                      {libraries.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.library_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Book Title <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={reservationForm.book_id}
                      onChange={(e) => setReservationForm({ ...reservationForm, book_id: e.target.value })}
                    >
                      <option value="">Select Book Title</option>
                      {books.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} (Avail: {b.available_copies}/{b.total_copies})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-3">
                    <label className="form-label small fw-semibold">
                      Member <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={reservationForm.member_id}
                      onChange={(e) => setReservationForm({ ...reservationForm, member_id: e.target.value })}
                    >
                      <option value="">Select Member</option>
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.library_card_no} — {m.member_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    Queue Reservation
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Reservation Queue ({reservations.length})</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Res. No.</th>
                        <th>Book Title</th>
                        <th>Member</th>
                        <th className="text-center">Queue Pos</th>
                        <th>Status / Hold Copy</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedReservations.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="text-center py-4 text-muted">
                            No reservations in queue.
                          </td>
                        </tr>
                      ) : (
                        paginatedReservations.map((r) => (
                          <tr key={r.id}>
                            <td className="fw-bold">{r.reservation_no}</td>
                            <td>{r.book_title}</td>
                            <td>
                              {r.member_name}
                              <small className="d-block text-muted">{r.library_card_no}</small>
                            </td>
                            <td className="text-center fw-bold">#{r.queue_position}</td>
                            <td>
                              <span
                                className={`badge ${
                                  r.reservation_status === 'READY_FOR_PICKUP'
                                    ? 'bg-success'
                                    : r.reservation_status === 'QUEUED'
                                    ? 'bg-warning text-dark'
                                    : 'bg-secondary'
                                }`}
                              >
                                {r.reservation_status}
                              </span>
                              {r.allocated_accession_no && (
                                <small className="d-block text-primary fw-bold">
                                  Copy: {r.allocated_accession_no}
                                </small>
                              )}
                            </td>
                            <td className="text-end">
                              <div className="d-inline-flex align-items-center gap-1">
                                {r.reservation_status === 'QUEUED' &&
                                  Number(r.available_copies_count || 0) > 0 && (
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-outline-info"
                                      title="Allocate Available Copy (Hold for Pickup)"
                                      onClick={() => handleAllocateReservation(r.id)}
                                    >
                                      <i className="ti ti-bookmark-plus me-1"></i>Allocate
                                    </button>
                                  )}
                                {(r.reservation_status === 'READY_FOR_PICKUP' ||
                                  (r.reservation_status === 'QUEUED' &&
                                    Number(r.available_copies_count || 0) > 0)) && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-success"
                                    title="Issue Book & Fulfill Reservation"
                                    onClick={() => handleFulfillReservation(r.id)}
                                  >
                                    <i className="ti ti-book-upload me-1"></i>Fulfill
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-primary"
                                  title="View Details"
                                  onClick={() =>
                                    navigate(`/admin/library/details/reservation/${encodeParam(r.id)}`)
                                  }
                                >
                                  <i className="ti ti-eye"></i>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="gv-pagination-footer">
                  <div className="gv-pagination-info">
                    <span>
                      {totalReservations === 0 ? (
                        'Showing 0 of 0 reservations'
                      ) : (
                        <>
                          Showing <strong className="text-dark">{resvStartRecord}</strong>–
                          <strong className="text-dark">{resvEndRecord}</strong> of{' '}
                          <strong className="text-dark">{totalReservations}</strong> reservations
                        </>
                      )}
                    </span>
                    <div className="gv-pagination-size-box">
                      <span>Rows:</span>
                      <select
                        className="form-select form-select-sm gv-pagination-size-select"
                        title="Rows per page"
                        value={resvLimit}
                        onChange={(e) => {
                          setResvLimit(Number(e.target.value));
                          setResvPage(1);
                        }}
                      >
                        {PAGE_SIZE_OPTIONS.map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <nav aria-label="Reservation queue pagination">
                    <ul className="gv-pagination-list">
                      <li>
                        <button
                          type="button"
                          className="gv-pagination-btn"
                          disabled={currentResvPage <= 1}
                          title="Previous Page"
                          onClick={() => setResvPage(currentResvPage - 1)}
                        >
                          <i className="ti ti-chevron-left me-1"></i>
                          Prev
                        </button>
                      </li>
                      {resvPageRange.map((p, idx) =>
                        p === '...' ? (
                          <li key={`ellipsis-${idx}`}>
                            <span className="px-1 text-muted fw-bold">...</span>
                          </li>
                        ) : (
                          <li key={p}>
                            <button
                              type="button"
                              className={`gv-pagination-btn ${Number(p) === currentResvPage ? 'active' : ''}`}
                              onClick={() => setResvPage(Number(p))}
                            >
                              {p}
                            </button>
                          </li>
                        )
                      )}
                      <li>
                        <button
                          type="button"
                          className="gv-pagination-btn"
                          disabled={currentResvPage >= totalResvPages}
                          title="Next Page"
                          onClick={() => setResvPage(currentResvPage + 1)}
                        >
                          Next
                          <i className="ti ti-chevron-right ms-1"></i>
                        </button>
                      </li>
                    </ul>
                  </nav>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LIBRARY MEMBER DETAILS & ID CARD MODAL */}
      {selectedMemberModal && (() => {
        const m = selectedMemberModal;
        const memberNameClean = String(m.member_name || '').trim();
        const formatDate = (val) => (val ? new Date(val).toLocaleDateString('en-GB') : '');
        const classSectionLabel = m.class_name
          ? `Class ${m.class_name}${m.section_name ? ` - ${m.section_name}` : ''}`
          : '';
        const memberLoans = circulations.filter((c) => Number(c.member_id) === Number(m.id));
        const unpaidFine = Number(m.unpaid_fine_balance || 0);

        return (
          <div
            className="modal fade show d-block"
            tabIndex="-1"
            role="dialog"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', zIndex: 1055 }}
            onClick={() => setSelectedMemberModal(null)}
          >
            <div
              className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable"
              role="document"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
                {/* Modal Header */}
                <div className="modal-header bg-white border-bottom py-3 px-4">
                  <div className="d-flex align-items-center gap-2">
                    <div className="gv-ledger-icon-box" style={{ width: '36px', height: '36px', fontSize: '18px' }}>
                      <i className="ti ti-id-badge-2"></i>
                    </div>
                    <div>
                      <h5 className="modal-title fw-bold text-dark mb-0">
                        Library Member Profile &amp; ID Card
                      </h5>
                      <small className="text-muted">
                        Card No: <strong className="text-primary">{m.library_card_no}</strong>
                      </small>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={() => setSelectedMemberModal(null)}
                  ></button>
                </div>

                {/* Modal Body in Clean Data Table Format */}
                <div className="modal-body p-4">
                  <div>
                    <div className="d-flex align-items-center justify-content-between mb-2">
                      <span className="small fw-bold text-uppercase text-muted">
                        <i className="ti ti-user-check me-1 text-primary"></i>Member Details
                      </span>
                      {m.school_name && (
                        <span className="small text-muted fw-semibold">
                          {m.school_name} {m.school_code ? `(${m.school_code})` : ''}
                        </span>
                      )}
                    </div>

                    <div className="table-responsive border rounded">
                      <table className="table table-bordered table-hover align-middle mb-0">
                        <thead className="table-light">
                          <tr className="small text-muted text-uppercase">
                            <th>Library Card No.</th>
                            <th>Member Name</th>
                            <th>Role</th>
                            <th>Admission / Email ID</th>
                            <th>Class / Section</th>
                            <th>Borrowing Policy</th>
                            <th className="text-center">Active Loans</th>
                            <th className="text-end">Fine Rate</th>
                            <th className="text-end">Unpaid Fine</th>
                            <th>Joined Date</th>
                            <th className="text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="fw-bold text-primary">{m.library_card_no}</td>
                            <td className="fw-semibold text-dark">{memberNameClean}</td>
                            <td>
                              <span className="badge bg-primary-transparent text-primary fw-semibold">
                                {m.member_type}
                              </span>
                            </td>
                            <td className="small text-dark">{m.identifier_info}</td>
                            <td className="small text-dark">{classSectionLabel}</td>
                            <td>
                              <span className="fw-semibold text-dark d-block">{m.policy_name}</span>
                              <small className="text-muted">
                                {m.max_books_allowed ?? 0} Books / {m.max_loan_days ?? 0} Days
                              </small>
                            </td>
                            <td className="text-center fw-bold text-dark">
                              {m.active_loans_count ?? 0} / {m.max_books_allowed ?? 0}
                            </td>
                            <td className="text-end small fw-semibold text-dark">
                              ₹{m.fine_per_day ?? 0}/day
                            </td>
                            <td
                              className={`text-end fw-bold ${
                                unpaidFine > 0 ? 'text-danger' : 'text-success'
                              }`}
                            >
                              {unpaidFine > 0 ? `₹${unpaidFine.toFixed(2)}` : 'No Dues'}
                            </td>
                            <td className="small text-dark">
                              {formatDate(m.joined_date || m.created_at)}
                            </td>
                            <td className="text-center">
                              <span
                                className={`badge ${
                                  m.membership_status === 'ACTIVE' ? 'bg-success' : 'bg-danger'
                                }`}
                              >
                                {m.membership_status}
                              </span>
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Member Circulation Loans Table */}
                  {memberLoans.length > 0 && (
                    <div className="mt-3">
                      <span className="small fw-bold text-uppercase text-muted d-block mb-2">
                        <i className="ti ti-books me-1 text-primary"></i>Member Circulation History ({memberLoans.length})
                      </span>
                      <div className="table-responsive border rounded">
                        <table className="table table-sm table-bordered table-hover align-middle mb-0">
                          <thead className="table-light">
                            <tr className="small text-muted text-uppercase">
                              <th>Loan No.</th>
                              <th>Accession No.</th>
                              <th>Book Title</th>
                              <th>Issued Date</th>
                              <th>Due Date</th>
                              <th>Return Date</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {memberLoans.map((ln) => (
                              <tr key={ln.id} className="small">
                                <td className="fw-bold text-dark">{ln.circulation_no}</td>
                                <td className="text-primary fw-semibold">{ln.accession_no}</td>
                                <td className="fw-semibold text-dark">{ln.book_title}</td>
                                <td>{formatDate(ln.issue_date)}</td>
                                <td>{formatDate(ln.due_date)}</td>
                                <td>{ln.return_date ? formatDate(ln.return_date) : ''}</td>
                                <td>
                                  <span
                                    className={`badge ${
                                      ln.loan_status === 'RETURNED'
                                        ? 'bg-success'
                                        : ln.loan_status === 'OVERDUE' || ln.loan_status === 'LOST_REPORTED'
                                        ? 'bg-danger'
                                        : 'bg-info'
                                    }`}
                                  >
                                    {ln.loan_status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>

                {/* Modal Footer with Single "Download Library ID Card" Button */}
                <div className="modal-footer bg-light border-top py-3 px-4 d-flex justify-content-between">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => setSelectedMemberModal(null)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary d-inline-flex align-items-center"
                    onClick={handleDownloadLibraryIdCard}
                    disabled={downloadingIdCard}
                  >
                    <i className="ti ti-download me-1"></i>
                    {downloadingIdCard ? 'Downloading ID Card...' : 'Download Library ID Card'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default LibraryCirculationAndReservations;
