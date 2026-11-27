import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import {
  fetchTeacherLibraryOverviewApi,
  teacherSelfRenewLoanApi,
  createTeacherReservationApi,
} from '../../../api/teacherLibrary.api';

const TeacherLibrary = () => {
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [data, setData] = useState({
    member: null,
    libraries: [],
    categories: [],
    books: [],
    circulations: [],
    reservations: [],
    fines: [],
    noDues: null,
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchTeacherLibraryOverviewApi({
        search,
        category_id: categoryId,
      });
      if (res?.data) {
        setData(res.data);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to load library catalog.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelfRenew = async (circulationId) => {
    try {
      const res = await teacherSelfRenewLoanApi(circulationId);
      toast.success(`Loan renewed! New due date: ${res?.data?.new_due_date || ''}`);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Renewal not allowed.');
    }
  };

  const handleReserveBook = async (book) => {
    const defaultLib =
      data.libraries.find((l) => Number(l.is_default_library) === 1) || data.libraries[0];
    const defaultLibId = defaultLib?.id;
    if (!defaultLibId) {
      toast.warning('No campus library configured yet.');
      return;
    }
    try {
      await createTeacherReservationApi({
        library_id: defaultLibId,
        book_id: book.id,
      });
      toast.success(`Reserved "${book.title}" in the FIFO queue.`);
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to reserve book.');
    }
  };

  return (
    <div className="content">
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-1 fw-bold">Library OPAC Catalog &amp; My Borrowed Books</h3>
          <p className="text-muted small mb-0">
            Search the campus book catalog, reserve titles, self-renew active loans &amp; view library clearance status
          </p>
        </div>
        {data.member && (
          <span className="badge bg-primary-transparent text-primary border border-primary p-2">
            <i className="ti ti-id-badge-2 me-1"></i>
            Card: {data.member.library_card_no} ({data.member.policy_name})
          </span>
        )}
      </div>

      {/* Top Summary Cards */}
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="card border-0 shadow-sm mb-0">
            <div className="card-body d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted small mb-1">Active Borrowed Books</p>
                <h4 className="fw-bold mb-0 text-primary">
                  {data.noDues?.unreturnedBooksCount || 0} / {data.member?.max_books_allowed || 0}
                </h4>
              </div>
              <span className="avatar avatar-md bg-primary-transparent text-primary rounded-circle">
                <i className="ti ti-book"></i>
              </span>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card border-0 shadow-sm mb-0">
            <div className="card-body d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted small mb-1">Active Reservations</p>
                <h4 className="fw-bold mb-0 text-info">
                  {data.reservations.filter((r) => ['QUEUED', 'READY_FOR_PICKUP'].includes(r.reservation_status)).length}
                </h4>
              </div>
              <span className="avatar avatar-md bg-info-transparent text-info rounded-circle">
                <i className="ti ti-clock"></i>
              </span>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card border-0 shadow-sm mb-0">
            <div className="card-body d-flex align-items-center justify-content-between">
              <div>
                <p className="text-muted small mb-1">Library Clearance Status</p>
                <h5 className={`fw-bold mb-0 ${data.noDues?.isCleared ? 'text-success' : 'text-danger'}`}>
                  {data.noDues?.isCleared ? 'No Pending Fines' : `₹${data.noDues?.unpaidFinesTotal || 0} Due`}
                </h5>
              </div>
              <span className="avatar avatar-md bg-success-transparent text-success rounded-circle">
                <i className="ti ti-Shield-check"></i>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        {/* Left: My Borrowed Books & Reservations */}
        <div className="col-lg-5">
          <div className="card border-0 shadow-sm mb-3">
            <div className="card-header bg-white border-bottom py-3">
              <h5 className="card-title mb-0 fw-bold">My Borrowed Books ({data.circulations.length})</h5>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted text-uppercase">
                      <th>Book / Copy</th>
                      <th>Due Date</th>
                      <th>Status</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.circulations.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="text-center py-4 text-muted">
                          No borrowed books found.
                        </td>
                      </tr>
                    ) : (
                      data.circulations.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <span className="fw-semibold text-dark d-block">{c.book_title}</span>
                            <small className="text-primary">{c.accession_no}</small>
                          </td>
                          <td className="small">
                            {c.due_date ? new Date(c.due_date).toLocaleDateString('en-GB') : '-'}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                c.loan_status === 'RETURNED'
                                  ? 'bg-success'
                                  : c.loan_status === 'OVERDUE'
                                  ? 'bg-danger'
                                  : 'bg-warning text-dark'
                              }`}
                            >
                              {c.loan_status}
                            </span>
                          </td>
                          <td className="text-end">
                            {['ISSUED', 'OVERDUE'].includes(c.loan_status) &&
                              Number(c.renewal_count) < Number(c.max_renewals) && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-primary"
                                  onClick={() => handleSelfRenew(c.id)}
                                >
                                  Renew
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

        {/* Right: OPAC Catalog Search */}
        <div className="col-lg-7">
          <div className="card border-0 shadow-sm">
            <div className="card-header bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
              <h5 className="card-title mb-0 fw-bold">OPAC Book Catalog ({data.books.length})</h5>
              <div className="d-flex gap-2">
                <select
                  className="form-select form-select-sm"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">All Categories</option>
                  {data.categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.category_name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Search title, author, ISBN..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <div className="card-body p-0">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted text-uppercase">
                      <th>Title &amp; Author</th>
                      <th>Category</th>
                      <th className="text-center">Availability</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.books.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="text-center py-4 text-muted">
                          {loading ? 'Searching catalog...' : 'No matching books found.'}
                        </td>
                      </tr>
                    ) : (
                      data.books.map((bk) => (
                        <tr key={bk.id}>
                          <td>
                            <span className="fw-bold text-dark d-block">{bk.title}</span>
                            <small className="text-muted">
                              {bk.authors_list || 'General'} {bk.isbn_13 ? `• ISBN: ${bk.isbn_13}` : ''}
                            </small>
                          </td>
                          <td>
                            <span className="badge bg-light text-dark border">{bk.category_name}</span>
                          </td>
                          <td className="text-center">
                            <span
                              className={`badge ${
                                Number(bk.available_copies) > 0 ? 'bg-success' : 'bg-secondary'
                              }`}
                            >
                              {bk.available_copies || 0} / {bk.total_copies || 0} Avail
                            </span>
                          </td>
                          <td className="text-end">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              onClick={() => handleReserveBook(bk)}
                            >
                              Reserve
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
    </div>
  );
};

export default TeacherLibrary;
