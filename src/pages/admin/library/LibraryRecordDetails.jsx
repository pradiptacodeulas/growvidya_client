import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  fetchLibraryAuditDetailsApi,
  fetchLibraryBooksApi,
  fetchBookCopiesApi,
  fetchLibrariesApi,
  fetchRacksShelvesApi,
  fetchLibraryCategoriesApi,
  fetchLibraryAuthorsApi,
  fetchLibraryPublishersApi,
  fetchLibraryPoliciesApi,
  fetchLibraryCirculationsApi,
  fetchLibraryMembersApi,
  fetchLibraryReservationsApi,
  fetchLibraryAcquisitionsApi,
  fetchLibraryVendorsApi,
  fetchLibraryFinesApi,
  fetchLibraryOptionsApi,
  renewLibraryLoanApi,
  returnLibraryBookApi,
  cancelLibraryReservationApi,
  settleOrWaiveLibraryFineApi,
} from '../../../api/adminLibrary.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';
import { exportAuditMemberLedgerToExcel } from '../../../utils/excelExport.util';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const BACK_ROUTES = {
  audit: '/admin/library/audits',
  book: '/admin/library/catalog?tab=books',
  copy: '/admin/library/copies',
  library: '/admin/library/catalog?tab=libraries',
  rack: '/admin/library/catalog?tab=libraries',
  category: '/admin/library/catalog',
  author: '/admin/library/catalog',
  publisher: '/admin/library/catalog',
  policy: '/admin/library/policies',
  circulation: '/admin/library/circulation',
  member: '/admin/library/members',
  reservation: '/admin/library/reservations',
  acquisition: '/admin/library/acquisitions',
  vendor: '/admin/library/acquisitions',
  fine: '/admin/library/fines',
};

const ENTITY_TITLES = {
  audit: 'Shelf Stock Verification & Circulation Audit Report',
  book: 'Bibliographic Book Title Details',
  copy: 'Physical Book Copy (Accession) Details',
  library: 'Campus Library Room Details',
  rack: 'Rack & Shelf Location Details',
  category: 'Library Book Category Details',
  author: 'Author Profile & Catalog Books',
  publisher: 'Publisher Profile & Catalog Books',
  policy: 'Borrowing & Fine Policy Details',
  circulation: 'Book Circulation Loan Details',
  member: 'Library Member Profile & Borrowing History',
  reservation: 'Book Reservation Hold Details',
  acquisition: 'Book Acquisition Batch Details',
  vendor: 'Book Supplier / Donor Details',
  fine: 'Library Fine & Fee Invoice Details',
};

const formatDate = (val) => (val ? new Date(val).toLocaleDateString('en-GB') : '-');

const LibraryRecordDetails = ({ fixedType = null }) => {
  const params = useParams();
  const navigate = useNavigate();
  const entityType = fixedType || params.type || 'audit';
  const recordId = Number(decodeParam(params.id));

  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState(null);
  const [auditData, setAuditData] = useState(null);
  const [relatedCopies, setRelatedCopies] = useState([]);
  const [relatedCirculations, setRelatedCirculations] = useState([]);
  const [relatedFines, setRelatedFines] = useState([]);
  const [relatedBooks, setRelatedBooks] = useState([]);
  const [schemaOptions, setSchemaOptions] = useState({
    returnConditions: [],
    loanStatuses: [],
    scanResults: [],
    availabilityStatuses: [],
  });

  const [returnForm, setReturnForm] = useState({
    return_condition: '',
    damage_fine_amount: '',
    remarks: '',
  });

  // Audit View Pagination, Search & Filter state (Circulation Ledger)
  const [circPage, setCircPage] = useState(1);
  const [circLimit, setCircLimit] = useState(10);
  const [circSearch, setCircSearch] = useState('');
  const [circStatusFilter, setCircStatusFilter] = useState('');
  const [circQuickFilter, setCircQuickFilter] = useState('ALL');
  const [exportingExcel, setExportingExcel] = useState(false);

  const handleBack = () => {
    const target = BACK_ROUTES[entityType] || '/admin/library/catalog';
    navigate(target);
  };

  const handleExportAuditExcel = async () => {
    if (!auditData?.audit) return;
    try {
      setExportingExcel(true);
      const res = await fetchLibraryAuditDetailsApi(recordId, {
        circ_page: 1,
        circ_limit: 5000,
      });
      const fullData = res?.data || auditData;
      const allLogs =
        Array.isArray(fullData?.circulationLogs) && fullData.circulationLogs.length > 0
          ? fullData.circulationLogs
          : auditData.circulationLogs || [];

      if (allLogs.length === 0) {
        toast.info('No member borrowing records available to export.');
        return;
      }

      exportAuditMemberLedgerToExcel({
        audit: fullData.audit || auditData.audit,
        summaryMetrics: fullData.summaryMetrics || auditData.summaryMetrics || {},
        logs: allLogs,
      });
      toast.success(`Exported ${allLogs.length} member ledger record(s) to Excel.`);
    } catch (err) {
      toast.error(err?.message || 'Failed to export member ledger to Excel.');
    } finally {
      setExportingExcel(false);
    }
  };

  const loadDetails = useCallback(async () => {
    try {
      setLoading(true);

      if (entityType === 'audit') {
        const [res, optRes] = await Promise.all([
          fetchLibraryAuditDetailsApi(recordId, {
            circ_page: circPage,
            circ_limit: circLimit,
            circ_search: circSearch,
            circ_status: circStatusFilter,
            circ_quick_filter: circQuickFilter !== 'ALL' ? circQuickFilter : '',
          }),
          fetchLibraryOptionsApi().catch(() => ({ data: {} })),
        ]);
        const opts = optRes?.data || {};
        const norm = (arr) =>
          Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)) : [];
        setSchemaOptions({
          returnConditions: norm(opts.returnConditions),
          loanStatuses: norm(opts.loanStatuses),
          scanResults: norm(opts.scanResults),
          availabilityStatuses: norm(opts.availabilityStatuses),
        });
        setAuditData(res?.data || null);
        setRecord(res?.data?.audit || null);
        return;
      }

      const [
        bkRes,
        cpRes,
        libRes,
        rkRes,
        catRes,
        autRes,
        pubRes,
        polRes,
        circRes,
        memRes,
        resvRes,
        acqRes,
        venRes,
        fnRes,
        optRes,
      ] = await Promise.all([
        fetchLibraryBooksApi().catch(() => ({ data: [] })),
        fetchBookCopiesApi().catch(() => ({ data: [] })),
        fetchLibrariesApi().catch(() => ({ data: [] })),
        fetchRacksShelvesApi().catch(() => ({ data: [] })),
        fetchLibraryCategoriesApi().catch(() => ({ data: [] })),
        fetchLibraryAuthorsApi().catch(() => ({ data: [] })),
        fetchLibraryPublishersApi().catch(() => ({ data: [] })),
        fetchLibraryPoliciesApi().catch(() => ({ data: [] })),
        fetchLibraryCirculationsApi().catch(() => ({ data: [] })),
        fetchLibraryMembersApi().catch(() => ({ data: [] })),
        fetchLibraryReservationsApi().catch(() => ({ data: [] })),
        fetchLibraryAcquisitionsApi().catch(() => ({ data: [] })),
        fetchLibraryVendorsApi().catch(() => ({ data: [] })),
        fetchLibraryFinesApi().catch(() => ({ data: [] })),
        fetchLibraryOptionsApi().catch(() => ({ data: {} })),
      ]);

      const books = Array.isArray(bkRes?.data) ? bkRes.data : [];
      const copies = Array.isArray(cpRes?.data) ? cpRes.data : [];
      const libraries = Array.isArray(libRes?.data) ? libRes.data : [];
      const racks = Array.isArray(rkRes?.data) ? rkRes.data : [];
      const categories = Array.isArray(catRes?.data) ? catRes.data : [];
      const authors = Array.isArray(autRes?.data) ? autRes.data : [];
      const publishers = Array.isArray(pubRes?.data) ? pubRes.data : [];
      const policies = Array.isArray(polRes?.data) ? polRes.data : [];
      const circulations = Array.isArray(circRes?.data) ? circRes.data : [];
      const members = Array.isArray(memRes?.data) ? memRes.data : [];
      const reservations = Array.isArray(resvRes?.data) ? resvRes.data : [];
      const acquisitions = Array.isArray(acqRes?.data) ? acqRes.data : [];
      const vendors = Array.isArray(venRes?.data) ? venRes.data : [];
      const fines = Array.isArray(fnRes?.data) ? fnRes.data : [];

      const opts = optRes?.data || {};
      const norm = (arr) =>
        Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)) : [];
      const rcList = norm(opts.returnConditions);
      setSchemaOptions({
        returnConditions: rcList,
        loanStatuses: norm(opts.loanStatuses),
        scanResults: norm(opts.scanResults),
        availabilityStatuses: norm(opts.availabilityStatuses),
      });
      setReturnForm((prev) => ({
        ...prev,
        return_condition: prev.return_condition || rcList[0] || '',
      }));

      const findMatch = (list) => list.find((item) => Number(item.id) === recordId);

      let found = null;
      if (entityType === 'book') {
        found = findMatch(books);
        setRelatedCopies(copies.filter((c) => Number(c.book_id) === recordId));
        setRelatedCirculations(circulations.filter((c) => Number(c.book_id) === recordId));
      } else if (entityType === 'copy') {
        found = findMatch(copies);
        setRelatedCirculations(circulations.filter((c) => Number(c.copy_id) === recordId));
        setRelatedFines(fines.filter((f) => f.accession_no === found?.accession_no));
      } else if (entityType === 'library') {
        found = findMatch(libraries);
        setRelatedCopies(copies.filter((c) => Number(c.library_id) === recordId));
        setRelatedCirculations(circulations.filter((c) => Number(c.library_id) === recordId));
      } else if (entityType === 'rack') {
        found = findMatch(racks);
        setRelatedCopies(copies.filter((c) => Number(c.rack_shelf_id) === recordId));
      } else if (entityType === 'category') {
        found = findMatch(categories);
        setRelatedBooks(books.filter((b) => Number(b.category_id) === recordId));
      } else if (entityType === 'author') {
        found = findMatch(authors);
        setRelatedBooks(
          books.filter(
            (b) =>
              (Array.isArray(b.author_ids) && b.author_ids.includes(recordId)) ||
              (b.authors_list && found?.author_name && b.authors_list.includes(found.author_name))
          )
        );
      } else if (entityType === 'publisher') {
        found = findMatch(publishers);
        setRelatedBooks(books.filter((b) => Number(b.publisher_id) === recordId));
      } else if (entityType === 'policy') {
        found = findMatch(policies);
      } else if (entityType === 'circulation') {
        found = findMatch(circulations);
        setRelatedFines(fines.filter((f) => Number(f.circulation_id) === recordId));
      } else if (entityType === 'member') {
        found = findMatch(members);
        setRelatedCirculations(circulations.filter((c) => Number(c.member_id) === recordId));
        setRelatedFines(fines.filter((f) => Number(f.member_id) === recordId));
      } else if (entityType === 'reservation') {
        found = findMatch(reservations);
      } else if (entityType === 'acquisition') {
        found = findMatch(acquisitions);
      } else if (entityType === 'vendor') {
        found = findMatch(vendors);
      } else if (entityType === 'fine') {
        found = findMatch(fines);
      }

      setRecord(found || null);
    } catch (err) {
      toast.error(err?.message || 'Failed to load record details.');
    } finally {
      setLoading(false);
    }
  }, [
    entityType,
    recordId,
    circPage,
    circLimit,
    circSearch,
    circStatusFilter,
    circQuickFilter,
  ]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleRenewLoan = async () => {
    if (!record) return;
    try {
      const res = await renewLibraryLoanApi(record.id);
      toast.success(`Loan renewed! New due date: ${res?.data?.new_due_date || ''}`);
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to renew loan.');
    }
  };

  const handleReturnBook = async (e) => {
    e.preventDefault();
    if (!record) return;
    try {
      const res = await returnLibraryBookApi(record.id, returnForm);
      const fineAmt = Number(res?.data?.fine_amount || 0);
      toast.success(
        fineAmt > 0 ? `Book returned. Assessed fine: ₹${fineAmt}` : 'Book returned with zero fine.'
      );
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to return book.');
    }
  };

  const handleCancelReservation = async () => {
    if (!record) return;
    try {
      await cancelLibraryReservationApi(record.id);
      toast.success('Reservation cancelled.');
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to cancel reservation.');
    }
  };

  const handleSettleOrWaiveFine = async (fineId, action) => {
    try {
      await settleOrWaiveLibraryFineApi(fineId, { action });
      toast.success(`Fine ${action === 'WAIVE' ? 'waived' : 'collected'} successfully.`);
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to update fine.');
    }
  };

  const renderFieldGrid = (pairs) => (
    <div className="row g-3">
      { pairs.map((item, idx) => (
        <div className="col-md-4 col-sm-6" key={idx}>
          <div className="p-3 border rounded bg-light h-100">
            <span className="text-muted small d-block mb-1">{item.label}</span>
            <div className="fw-bold text-dark">{item.value ?? '-'}</div>
          </div>
        </div>
      ))}
    </div>
  );

  const renderPaginationFooter = ({ total, page, limit, onPageChange, onLimitChange, label = 'records' }) => {
    const safeTotal = Number(total) || 0;
    const totalPages = Math.max(1, Math.ceil(safeTotal / limit));
    const currentPage = Math.min(Math.max(1, page), totalPages);
    const startRecord = safeTotal === 0 ? 0 : (currentPage - 1) * limit + 1;
    const endRecord = Math.min(safeTotal, currentPage * limit);
    const pageRange = getPaginationRange(currentPage, totalPages);

    return (
      <div className="card-footer bg-white border-top py-2 px-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <span className="text-muted small">
            {safeTotal === 0
              ? `Showing 0 of 0 ${label}`
              : `Showing ${startRecord}–${endRecord} of ${safeTotal} ${label}`}
          </span>
          <div className="d-flex align-items-center gap-1 ms-md-2">
            <span className="text-muted small">Show</span>
            <select
              className="form-select form-select-sm"
              style={{ width: '74px' }}
              value={limit}
              onChange={(e) => {
                onLimitChange(Number(e.target.value));
                onPageChange(1);
              }}
            >
              {PAGE_SIZE_OPTIONS.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
            <span className="text-muted small">per page</span>
          </div>
        </div>

        <nav aria-label="Audit table pagination">
          <ul className="pagination pagination-sm mb-0 gap-1">
            <li className={`page-item ${currentPage <= 1 ? 'disabled' : ''}`}>
              <button
                type="button"
                className="page-link rounded"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
              >
                <i className="ti ti-chevron-left me-1"></i>Previous
              </button>
            </li>
            {pageRange.map((p, idx) =>
              p === '...' ? (
                <li className="page-item disabled" key={`ellipsis-${idx}`}>
                  <span className="page-link border-0 bg-transparent">...</span>
                </li>
              ) : (
                <li className={`page-item ${Number(p) === currentPage ? 'active' : ''}`} key={p}>
                  <button
                    type="button"
                    className={`page-link rounded fw-semibold ${
                      Number(p) === currentPage ? 'bg-primary text-white border-primary' : ''
                    }`}
                    onClick={() => onPageChange(Number(p))}
                  >
                    {p}
                  </button>
                </li>
              )
            )}
            <li className={`page-item ${currentPage >= totalPages ? 'disabled' : ''}`}>
              <button
                type="button"
                className="page-link rounded"
                disabled={currentPage >= totalPages}
                onClick={() => onPageChange(currentPage + 1)}
              >
                Next<i className="ti ti-chevron-right ms-1"></i>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    );
  };

  return (
    <div className="content">
      {/* Page Header with Back Button */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-1 fw-bold">
            {ENTITY_TITLES[entityType] || 'Library Record Details'}
          </h3>
          <p className="text-muted small mb-0">
            Detailed view of library record, circulation activity, and status history
          </p>
        </div>
        <div className="d-flex flex-wrap gap-2 mt-2 mt-md-0">
          {entityType === 'audit' && auditData && (
            <button
              type="button"
              className="btn btn-sm btn-success d-inline-flex align-items-center"
              onClick={handleExportAuditExcel}
              disabled={loading || exportingExcel}
              title="Download all member borrowing, return, lost item, and fine ledger data in one Excel file"
            >
              <i className="ti ti-file-spreadsheet me-1"></i>
              {exportingExcel ? 'Exporting Excel...' : 'Excel Export'}
            </button>
          )}
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={handleBack}>
            <i className="ti ti-arrow-left me-1"></i>Back
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            onClick={loadDetails}
            disabled={loading}
          >
            <i className="ti ti-refresh me-1"></i>Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card border-0 shadow-sm">
          <div className="card-body text-center py-5 text-muted">
            Loading record details...
          </div>
        </div>
      ) : !record ? (
        <div className="card border-0 shadow-sm">
          <div className="card-body text-center py-5">
            <h5 className="fw-bold text-dark mb-2">Record Not Found</h5>
            <p className="text-muted small mb-3">
              The requested library record could not be found or has been removed.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleBack}>
              <i className="ti ti-arrow-left me-1"></i>Back to List
            </button>
          </div>
        </div>
      ) : entityType === 'audit' && auditData ? (
        /* =========================================================
           DEDICATED AUDIT REPORT & CIRCULATION LOG PAGE
           ========================================================= */
        <>
          {/* MEMBER BORROWING, RETURNS, LOST ITEMS & FINE LEDGER */}
          <div className="card border-0 shadow-sm mb-0 gv-ledger-card">
            {/* Top Modern Header with Summary Chips */}
            <div className="gv-ledger-header d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div className="d-flex align-items-center gap-3">
                <div className="gv-ledger-icon-box">
                  <i className="ti ti-book-2"></i>
                </div>
                <div>
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h5 className="card-title mb-0 fw-bold text-dark">
                      Member Borrowing, Returns, Lost Items, and Fine Ledger
                    </h5>
                    <span className="badge bg-primary rounded-pill px-2 py-1">
                      {auditData.circulationPagination?.total ??
                        (auditData.circulationLogs || []).length}{' '}
                      Records
                    </span>
                  </div>
                </div>
              </div>

              {/* Financial & Status Mini Ribbon */}
              <div className="gv-ledger-stat-ribbon">
                <div className="gv-ledger-stat-chip">
                  <i className="ti ti-circle-check text-success fs-15"></i>
                  <span className="text-muted">Returned:</span>
                  <strong className="text-dark">
                    {auditData.summaryMetrics?.returnedLoansCount ?? 0}
                  </strong>
                </div>
                <div className="gv-ledger-stat-chip">
                  <i className="ti ti-clock-hour-4 text-warning fs-15"></i>
                  <span className="text-muted">Out / Overdue:</span>
                  <strong className="text-dark">
                    {auditData.summaryMetrics?.activeLoansCount ?? 0}
                    {Number(auditData.summaryMetrics?.overdueLoansCount) > 0 && (
                      <span className="text-danger ms-1">
                        ({auditData.summaryMetrics.overdueLoansCount} Late)
                      </span>
                    )}
                  </strong>
                </div>
                <div className="gv-ledger-stat-chip">
                  <i className="ti ti-alert-triangle text-danger fs-15"></i>
                  <span className="text-muted">Lost:</span>
                  <strong className="text-danger">
                    {auditData.summaryMetrics?.lostLoansCount ?? 0}
                  </strong>
                </div>
                <div className="gv-ledger-stat-chip">
                  <i className="ti ti-currency-rupee text-primary fs-15"></i>
                  <span className="text-muted">Fines Collected:</span>
                  <strong className="text-success">
                    ₹{Number(auditData.summaryMetrics?.totalFinesPaid ?? 0).toFixed(2)}
                  </strong>
                  <span className="text-muted">
                    / ₹{Number(auditData.summaryMetrics?.totalFinesAssessed ?? 0).toFixed(2)}
                  </span>
                  {Number(auditData.summaryMetrics?.totalFinesBalance) > 0 && (
                    <span className="badge bg-danger-transparent text-danger ms-1">
                      ₹{Number(auditData.summaryMetrics.totalFinesBalance).toFixed(2)} Due
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Interactive Quick-Filter Pills & Search Bar */}
            <div className="gv-ledger-toolbar">
              <div className="gv-ledger-filter-pills" role="tablist" aria-label="Quick ledger filters">
                {[
                  {
                    key: 'ALL',
                    label: 'All Records',
                    icon: 'ti-list-details',
                    count:
                      auditData.summaryMetrics?.totalLoansCount ??
                      auditData.circulationPagination?.total ??
                      0,
                  },
                  {
                    key: 'RETURNED',
                    label: 'Returned',
                    icon: 'ti-circle-check',
                    count: auditData.summaryMetrics?.returnedLoansCount ?? 0,
                  },
                  {
                    key: 'ACTIVE',
                    label: 'Currently Out',
                    icon: 'ti-book-upload',
                    count: auditData.summaryMetrics?.activeLoansCount ?? 0,
                  },
                  {
                    key: 'OVERDUE',
                    label: 'Overdue / Late',
                    icon: 'ti-alarm',
                    count: auditData.summaryMetrics?.overdueLoansCount ?? 0,
                  },
                  {
                    key: 'LOST',
                    label: 'Lost Items',
                    icon: 'ti-alert-octagon',
                    count: auditData.summaryMetrics?.lostLoansCount ?? 0,
                  },
                  {
                    key: 'FINED',
                    label: 'With Fines',
                    icon: 'ti-receipt-2',
                    count: auditData.summaryMetrics?.finedLoansCount ?? 0,
                  },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`gv-ledger-pill-btn ${circQuickFilter === tab.key ? 'active' : ''}`}
                    onClick={() => {
                      setCircQuickFilter(tab.key);
                      setCircStatusFilter('');
                      setCircPage(1);
                    }}
                  >
                    <i className={`ti ${tab.icon}`}></i>
                    <span>{tab.label}</span>
                    <span className="gv-ledger-pill-count">{tab.count}</span>
                  </button>
                ))}
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2">
                <div className="gv-ledger-search-wrap">
                  <i className="ti ti-search gv-search-icon"></i>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Search loan, book, member, card..."
                    value={circSearch}
                    onChange={(e) => {
                      setCircSearch(e.target.value);
                      setCircPage(1);
                    }}
                  />
                  {circSearch && (
                    <button
                      type="button"
                      className="gv-ledger-search-clear"
                      title="Clear search"
                      onClick={() => {
                        setCircSearch('');
                        setCircPage(1);
                      }}
                    >
                      <i className="ti ti-x"></i>
                    </button>
                  )}
                </div>

                <select
                  className="form-select form-select-sm"
                  style={{ width: '175px', borderRadius: '8px' }}
                  value={circStatusFilter}
                  onChange={(e) => {
                    setCircStatusFilter(e.target.value);
                    if (e.target.value) setCircQuickFilter('ALL');
                    setCircPage(1);
                  }}
                >
                  <option value="">All Loan Statuses</option>
                  {schemaOptions.loanStatuses.map((ls) => (
                    <option key={ls} value={ls}>
                      {ls.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>

                {(circSearch || circStatusFilter || circQuickFilter !== 'ALL') && (
                  <button
                    type="button"
                    className="btn btn-sm btn-light border text-muted"
                    style={{ borderRadius: '8px' }}
                    onClick={() => {
                      setCircSearch('');
                      setCircStatusFilter('');
                      setCircQuickFilter('ALL');
                      setCircPage(1);
                    }}
                  >
                    <i className="ti ti-filter-off me-1"></i>Reset
                  </button>
                )}
              </div>
            </div>

            {/* Organized Ledger Data Table */}
            <div className="card-body p-0">
              <div className="table-responsive table-scrollable accession-register-table-scroll">
                <table className="table table-hover align-middle mb-0 gv-ledger-table">
                  <thead className="table-light sticky-top">
                    <tr>
                      <th>Loan &amp; Copy ID</th>
                      <th>Book Title &amp; Reach</th>
                      <th>Borrower (Member)</th>
                      <th>Issue &amp; Due Timeline</th>
                      <th>Return &amp; Overdue Status</th>
                      <th>Loan &amp; Copy Condition</th>
                      <th>Fine &amp; Settlement</th>
                      <th className="text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(auditData.circulationLogs || []).length === 0 ? (
                      <tr>
                        <td colSpan="8" className="text-center py-5">
                          <div className="py-2">
                            <i className="ti ti-mood-empty fs-24 text-muted d-block mb-2"></i>
                            <h6 className="fw-bold text-dark mb-1">No Matching Ledger Records</h6>
                            <p className="text-muted small mb-2">
                              No borrowing, return, lost, or fine transactions matched your active
                              search or filter.
                            </p>
                            {(circSearch || circStatusFilter || circQuickFilter !== 'ALL') && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                onClick={() => {
                                  setCircSearch('');
                                  setCircStatusFilter('');
                                  setCircQuickFilter('ALL');
                                  setCircPage(1);
                                }}
                              >
                                <i className="ti ti-refresh me-1"></i>Show All Records
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : (
                      auditData.circulationLogs.map((log) => {
                        const isLost =
                          log.loan_status === 'LOST_REPORTED' ||
                          log.return_condition === 'LOST' ||
                          log.copy_current_status === 'LOST';
                        const isReturned = Boolean(log.returned_at);
                        const daysPastDue = Number(log.days_past_due || 0);
                        const isOverdueActive = !isReturned && !isLost && daysPastDue > 0;
                        const fineAssessed = Number(log.fine_assessed || 0);
                        const finePaid = Number(log.fine_paid || 0);
                        const fineWaived = Number(log.fine_waived || 0);
                        const fineBalance = Number(log.fine_balance || 0);

                        const memberNameClean = String(log.member_name || '-').trim();
                        const initials = memberNameClean
                          .split(/\s+/)
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((part) => part[0]?.toUpperCase() || '')
                          .join('');

                        const avatarTheme =
                          log.member_type === 'TEACHER'
                            ? 'bg-info-transparent text-info'
                            : log.member_type === 'STAFF'
                            ? 'bg-secondary-transparent text-secondary'
                            : 'bg-primary-transparent text-primary';

                        const rowClass = isLost
                          ? 'gv-row-lost'
                          : isOverdueActive
                          ? 'gv-row-overdue'
                          : '';

                        return (
                          <tr key={log.id} className={rowClass}>
                            {/* 1. Loan & Copy ID */}
                            <td>
                              <div className="fw-bold text-dark d-flex align-items-center gap-1 mb-1">
                                <i className="ti ti-file-invoice text-primary"></i>
                                <span>{log.circulation_no}</span>
                              </div>
                              <div className="d-flex flex-wrap align-items-center gap-1">
                                <span className="badge bg-primary-transparent text-primary fw-semibold">
                                  <i className="ti ti-barcode me-1"></i>
                                  {log.accession_no}
                                </span>
                                {log.barcode_code && (
                                  <span className="badge bg-light text-muted border">
                                    {log.barcode_code}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* 2. Book Title & Reach */}
                            <td style={{ minWidth: '220px', maxWidth: '280px' }}>
                              <div
                                className="fw-bold text-dark text-wrap mb-1"
                                style={{ lineHeight: '1.35' }}
                              >
                                {log.book_title}
                              </div>
                              <div className="d-flex flex-wrap align-items-center gap-1">
                                <span className="badge bg-light text-dark border">
                                  <i className="ti ti-category me-1 text-muted"></i>
                                  {log.category_name}
                                </span>
                                <span
                                  className="badge bg-info-transparent text-info"
                                  title="Unique members who borrowed this book title and total loans"
                                >
                                  <i className="ti ti-users me-1"></i>
                                  {log.book_unique_members || 1} Member(s) &bull;{' '}
                                  {log.book_total_borrows || 1}x Borrowed
                                </span>
                              </div>
                            </td>

                            {/* 3. Borrower (Member) */}
                            <td style={{ minWidth: '195px' }}>
                              <div className="d-flex align-items-center gap-2">
                                <div className={`gv-member-avatar ${avatarTheme}`}>
                                  {initials || '-'}
                                </div>
                                <div>
                                  <div className="fw-bold text-dark">{memberNameClean}</div>
                                  <div className="small text-muted d-flex flex-wrap align-items-center gap-1">
                                    <span className="fw-semibold text-primary">
                                      {log.library_card_no}
                                    </span>
                                    <span>&bull;</span>
                                    <span>
                                      {log.member_type}
                                      {log.class_name
                                        ? ` (${log.class_name}${
                                            log.section_name ? `-${log.section_name}` : ''
                                          })`
                                        : ''}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* 4. Issue & Due Timeline */}
                            <td style={{ minWidth: '165px' }}>
                              <div className="gv-timeline-box">
                                <div className="d-flex align-items-center justify-content-between gap-2">
                                  <span className="text-muted">
                                    <i className="ti ti-calendar-up me-1 text-primary"></i>Issued:
                                  </span>
                                  <strong className="text-dark">
                                    {formatDate(log.issued_at)}
                                  </strong>
                                </div>
                                <div className="d-flex align-items-center justify-content-between gap-2 mt-1">
                                  <span className="text-muted">
                                    <i className="ti ti-calendar-event me-1 text-warning"></i>Due:
                                  </span>
                                  <strong
                                    className={
                                      isOverdueActive ? 'text-danger' : 'text-dark'
                                    }
                                  >
                                    {formatDate(log.due_date)}
                                  </strong>
                                </div>
                                {Number(log.renewal_count) > 0 && (
                                  <div className="mt-1 pt-1 border-top d-flex align-items-center justify-content-between">
                                    <span className="text-muted">Renewals:</span>
                                    <span className="badge bg-white text-dark border">
                                      <i className="ti ti-refresh me-1"></i>
                                      {log.renewal_count}x
                                    </span>
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* 5. Return & Overdue Status */}
                            <td style={{ minWidth: '175px' }}>
                              {isLost ? (
                                <div>
                                  <span className="badge bg-danger d-inline-flex align-items-center gap-1 mb-1">
                                    <i className="ti ti-alert-octagon"></i>
                                    LOST &mdash; Not Returned
                                  </span>
                                  {log.returned_at && (
                                    <div className="small text-muted">
                                      Reported: <strong>{formatDate(log.returned_at)}</strong>
                                    </div>
                                  )}
                                </div>
                              ) : isReturned ? (
                                <div>
                                  <div className="d-flex align-items-center gap-1 text-success fw-bold small mb-1">
                                    <i className="ti ti-circle-check-filled fs-14"></i>
                                    <span>Returned {formatDate(log.returned_at)}</span>
                                  </div>
                                  {daysPastDue > 0 ? (
                                    <span className="badge bg-warning-transparent text-warning">
                                      <i className="ti ti-clock-exclamation me-1"></i>
                                      Returned {daysPastDue} day(s) late
                                    </span>
                                  ) : (
                                    <span className="badge bg-success-transparent text-success">
                                      <i className="ti ti-check me-1"></i>Returned on time
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <div>
                                  <span
                                    className={`badge d-inline-flex align-items-center gap-1 mb-1 ${
                                      daysPastDue > 0 ? 'bg-danger' : 'bg-warning text-dark'
                                    }`}
                                  >
                                    <i
                                      className={`ti ${
                                        daysPastDue > 0 ? 'ti-alarm' : 'ti-clock-hour-4'
                                      }`}
                                    ></i>
                                    {daysPastDue > 0
                                      ? `Overdue by ${daysPastDue} day(s)`
                                      : 'Currently Checked Out'}
                                  </span>
                                  <div className="small text-muted">
                                    {daysPastDue > 0
                                      ? 'Awaiting return & fine settlement'
                                      : 'Within allowed due date'}
                                  </div>
                                </div>
                              )}
                            </td>

                            {/* 6. Loan & Copy Condition */}
                            <td>
                              <span
                                className={`badge ${
                                  isLost
                                    ? 'bg-danger'
                                    : log.loan_status === 'RETURNED'
                                    ? 'bg-success'
                                    : log.loan_status === 'OVERDUE'
                                    ? 'bg-danger'
                                    : log.loan_status === 'DAMAGED_RETURN'
                                    ? 'bg-warning text-dark'
                                    : 'bg-info'
                                }`}
                              >
                                {String(log.loan_status || '').replace(/_/g, ' ')}
                              </span>
                              <div className="small text-muted mt-1">
                                Condition:{' '}
                                <strong className="text-dark">
                                  {String(
                                    log.return_condition || log.copy_current_condition || '-'
                                  ).replace(/_/g, ' ')}
                                </strong>
                              </div>
                            </td>

                            {/* 7. Fine & Settlement */}
                            <td>
                              {fineAssessed > 0 ? (
                                <div
                                  className={`gv-fine-box small ${
                                    fineBalance > 0 ? 'has-due' : 'is-settled'
                                  }`}
                                >
                                  <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                                    <span className="fw-bold text-dark">
                                      ₹{fineAssessed.toFixed(2)}
                                    </span>
                                    <span
                                      className={`badge ${
                                        log.fine_statuses === 'PAID'
                                          ? 'bg-success'
                                          : log.fine_statuses === 'WAIVED'
                                          ? 'bg-info'
                                          : 'bg-danger'
                                      }`}
                                    >
                                      {log.fine_statuses || '-'}
                                    </span>
                                  </div>
                                  <div className="text-muted d-flex flex-wrap align-items-center gap-1">
                                    {log.fine_types && (
                                      <span className="badge bg-white text-dark border">
                                        {String(log.fine_types).replace(/_/g, ' ')}
                                      </span>
                                    )}
                                    <span>
                                      Paid:{' '}
                                      <strong className="text-success">
                                        ₹{finePaid.toFixed(2)}
                                      </strong>
                                    </span>
                                    {fineWaived > 0 && (
                                      <span>
                                        &bull; Waived:{' '}
                                        <strong className="text-info">
                                          ₹{fineWaived.toFixed(2)}
                                        </strong>
                                      </span>
                                    )}
                                    {fineBalance > 0 && (
                                      <span>
                                        &bull; Due:{' '}
                                        <strong className="text-danger">
                                          ₹{fineBalance.toFixed(2)}
                                        </strong>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <span className="badge bg-success-transparent text-success px-2 py-1">
                                  <i className="ti ti-shield-check me-1"></i>₹0.00 &bull; No Fine
                                </span>
                              )}
                            </td>

                            {/* 8. Action (View Loan Detail) */}
                            <td className="text-center">
                              <button
                                type="button"
                                className="btn btn-sm btn-icon btn-light border"
                                title="View Loan Details"
                                onClick={() =>
                                  navigate(
                                    `/admin/library/details/circulation/${encodeParam(log.id)}`
                                  )
                                }
                              >
                                <i className="ti ti-eye text-primary"></i>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            {renderPaginationFooter({
              total:
                auditData.circulationPagination?.total ?? (auditData.circulationLogs || []).length,
              page: auditData.circulationPagination?.page ?? circPage,
              limit: auditData.circulationPagination?.limit ?? circLimit,
              onPageChange: setCircPage,
              onLimitChange: setCircLimit,
              label: 'borrowing records',
            })}
          </div>
        </>
      ) : (
        /* =========================================================
           DEDICATED DETAILS VIEW FOR OTHER LIBRARY RECORDS
           ========================================================= */
        <>
          <div className="card border-0 shadow-sm mb-3">
            <div className="card-header bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
              <h5 className="card-title mb-0 fw-bold">
                {record.title ||
                  record.book_title ||
                  record.accession_no ||
                  record.library_name ||
                  record.category_name ||
                  record.author_name ||
                  record.publisher_name ||
                  record.policy_name ||
                  record.circulation_no ||
                  record.member_name ||
                  record.reservation_no ||
                  record.accession_batch_no ||
                  record.vendor_name ||
                  record.fine_no ||
                  `Record #${record.id}`}
              </h5>
              {entityType === 'circulation' && ['ISSUED', 'OVERDUE'].includes(record.loan_status) && (
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={handleRenewLoan}>
                  <i className="ti ti-refresh me-1"></i>Renew Loan
                </button>
              )}
              {entityType === 'reservation' &&
                ['QUEUED', 'READY_FOR_PICKUP'].includes(record.reservation_status) && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={handleCancelReservation}
                  >
                    Cancel Reservation
                  </button>
                )}
              {entityType === 'fine' && ['UNPAID', 'PARTIAL'].includes(record.fine_status) && (
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    onClick={() => handleSettleOrWaiveFine(record.id, 'PAY')}
                  >
                    Collect Fine
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => handleSettleOrWaiveFine(record.id, 'WAIVE')}
                  >
                    Waive Fine
                  </button>
                </div>
              )}
            </div>
            <div className="card-body">
              {entityType === 'book' &&
                renderFieldGrid([
                  { label: 'Book Title', value: record.title },
                  { label: 'Subtitle', value: record.subtitle || '-' },
                  { label: 'Category', value: `${record.category_name} (${record.category_code})` },
                  { label: 'Resource Type', value: record.resource_type },
                  { label: 'Authors', value: record.authors_list || '-' },
                  { label: 'Publisher', value: record.publisher_name || '-' },
                  { label: 'ISBN-13', value: record.isbn_13 || '-' },
                  { label: 'DDC / Call No.', value: record.ddc_classification || '-' },
                  { label: 'Edition & Year', value: `${record.edition || '-'} (${record.publication_year || '-'})` },
                  { label: 'Class / Subject', value: `${record.class_name || 'All'} / ${record.subject_name || 'All'}` },
                  { label: 'Cover Price', value: `₹${record.default_price || 0}` },
                  {
                    label: 'Copies (Avail / Total)',
                    value: `${record.available_copies || 0} Available / ${record.total_copies || 0} Total (${record.issued_copies || 0} Issued)`,
                  },
                ])}

              {entityType === 'copy' &&
                renderFieldGrid([
                  { label: 'Accession No.', value: record.accession_no },
                  { label: 'Barcode', value: record.barcode_code },
                  { label: 'Book Title', value: record.book_title },
                  { label: 'Category', value: record.category_name },
                  { label: 'Physical Library', value: `${record.library_name} (${record.library_code})` },
                  {
                    label: 'Rack & Shelf',
                    value: record.rack_code ? `Rack ${record.rack_code} / Shelf ${record.shelf_code}` : 'Unassigned',
                  },
                  { label: 'Physical Condition', value: record.copy_condition },
                  { label: 'Availability Status', value: record.availability_status },
                  { label: 'Purchase Cost', value: `₹${record.cost_price || 0}` },
                ])}

              {entityType === 'library' &&
                renderFieldGrid([
                  { label: 'Library Code', value: record.library_code },
                  { label: 'Library Name', value: record.library_name },
                  { label: 'Location / Floor', value: record.location_details || '-' },
                  { label: 'Librarian In-Charge', value: record.librarian_name?.trim() || '-' },
                  { label: 'Total Racks / Shelves', value: record.total_racks || 0 },
                  { label: 'Total Physical Copies', value: record.total_copies || 0 },
                ])}

              {entityType === 'rack' &&
                renderFieldGrid([
                  { label: 'Campus Library', value: record.library_name },
                  { label: 'Rack Code', value: record.rack_code },
                  { label: 'Shelf Code', value: record.shelf_code },
                  { label: 'Shelf Capacity', value: `${record.capacity || 100} Books` },
                  { label: 'Copies Currently Stored', value: record.copies_stored || 0 },
                ])}

              {entityType === 'category' &&
                renderFieldGrid([
                  { label: 'Category Code', value: record.category_code },
                  { label: 'Category Name', value: record.category_name },
                  { label: 'DDC Prefix', value: record.ddc_code || '-' },
                  { label: 'Total Catalog Titles', value: record.total_books || relatedBooks.length },
                  { label: 'Description', value: record.description || '-' },
                ])}

              {entityType === 'author' &&
                renderFieldGrid([
                  { label: 'Author Name', value: record.author_name },
                  { label: 'Nationality', value: record.nationality || '-' },
                  { label: 'Linked Catalog Titles', value: record.books_count || relatedBooks.length },
                  { label: 'Biography', value: record.biography || '-' },
                ])}

              {entityType === 'publisher' &&
                renderFieldGrid([
                  { label: 'Publisher Name', value: record.publisher_name },
                  { label: 'City', value: record.city || '-' },
                  { label: 'Contact Email', value: record.contact_email || '-' },
                  { label: 'Website', value: record.website || '-' },
                  { label: 'Linked Catalog Titles', value: record.books_count || relatedBooks.length },
                ])}

              {entityType === 'policy' &&
                renderFieldGrid([
                  { label: 'Policy Name', value: record.policy_name },
                  { label: 'Member Role Type', value: record.member_type },
                  { label: 'Max Books Allowed', value: `${record.max_books_allowed} Books` },
                  { label: 'Max Loan Duration', value: `${record.max_loan_days} Days` },
                  { label: 'Max Renewals', value: `${record.max_renewals}x (${record.renewal_days} Days each)` },
                  { label: 'Overdue Fine Rate', value: `₹${record.fine_per_day} / Day` },
                  { label: 'Overdue Grace Period', value: `${record.overdue_grace_days || 0} Days` },
                  { label: 'Max Fine Cap', value: record.max_fine_per_book ? `₹${record.max_fine_per_book}` : 'No Cap' },
                  { label: 'Max Active Reservations', value: record.max_reservations || 2 },
                ])}

              {entityType === 'circulation' &&
                renderFieldGrid([
                  { label: 'Loan Voucher No.', value: record.circulation_no },
                  { label: 'Accession No. / Barcode', value: `${record.accession_no} (${record.barcode_code})` },
                  { label: 'Book Title', value: record.book_title },
                  { label: 'Member Name & Card', value: `${record.member_name} (${record.library_card_no})` },
                  { label: 'Member Role', value: record.member_type },
                  { label: 'Issued Date', value: formatDate(record.issue_date) },
                  { label: 'Due Date', value: formatDate(record.due_date) },
                  { label: 'Return Date', value: record.return_date ? formatDate(record.return_date) : 'Not Returned Yet' },
                  { label: 'Loan Status', value: record.loan_status },
                  { label: 'Renewals Used', value: `${record.renewal_count || 0} / ${record.max_renewals || 1}` },
                  { label: 'Return Condition', value: record.return_condition || '-' },
                  { label: 'Assessed Fine', value: `₹${record.fine_amount || 0}` },
                ])}

              {entityType === 'member' &&
                renderFieldGrid([
                  { label: 'Library Card No.', value: record.library_card_no },
                  { label: 'Member Name', value: record.member_name },
                  { label: 'Member Role', value: record.member_type },
                  { label: 'Class / Identifier', value: record.class_name ? `Class ${record.class_name}` : record.identifier_info || '-' },
                  { label: 'Borrowing Policy', value: record.policy_name },
                  { label: 'Active Borrowed Books', value: `${record.active_loans_count || 0} / ${record.max_books_allowed}` },
                  { label: 'Unpaid Fine Balance', value: `₹${record.unpaid_fine_balance || 0}` },
                  { label: 'Membership Status', value: record.membership_status },
                  { label: 'Joined Date', value: formatDate(record.joined_date) },
                ])}

              {entityType === 'reservation' &&
                renderFieldGrid([
                  { label: 'Reservation No.', value: record.reservation_no },
                  { label: 'Book Title', value: record.book_title },
                  { label: 'Library', value: record.library_name },
                  { label: 'Member Name & Card', value: `${record.member_name} (${record.library_card_no})` },
                  { label: 'FIFO Queue Position', value: `#${record.queue_position}` },
                  { label: 'Reservation Status', value: record.reservation_status },
                  { label: 'Allocated Hold Copy', value: record.allocated_accession_no || 'Waiting for next return' },
                  { label: 'Requested Date', value: formatDate(record.requested_at) },
                  { label: 'Hold Expires At', value: formatDate(record.hold_expires_at) },
                ])}

              {entityType === 'acquisition' &&
                renderFieldGrid([
                  { label: 'Accession Batch No.', value: record.accession_batch_no },
                  { label: 'Acquisition Type', value: record.acquisition_type },
                  { label: 'Receiving Library', value: record.library_name },
                  { label: 'Vendor / Donor', value: record.vendor_name || record.donor_name || 'Direct' },
                  { label: 'Invoice No.', value: record.invoice_no || '-' },
                  { label: 'Order / Received Date', value: formatDate(record.order_date) },
                  { label: 'Total Cost', value: `₹${record.total_amount || 0}` },
                  { label: 'Physical Copies Generated', value: `${record.generated_copies_count || 0} Copies` },
                  { label: 'Status', value: record.acq_status },
                ])}

              {entityType === 'vendor' &&
                renderFieldGrid([
                  { label: 'Vendor Code', value: record.vendor_code },
                  { label: 'Vendor / Donor Name', value: record.vendor_name },
                  { label: 'Contact Person', value: record.contact_person || '-' },
                  { label: 'Phone', value: record.phone || '-' },
                  { label: 'Email', value: record.email || '-' },
                  { label: 'GST / Tax No.', value: record.gst_tax_no || '-' },
                ])}

              {entityType === 'fine' &&
                renderFieldGrid([
                  { label: 'Fine Voucher No.', value: record.fine_no },
                  { label: 'Fine Type', value: record.fine_type },
                  { label: 'Member Name & Card', value: `${record.member_name} (${record.library_card_no})` },
                  { label: 'Book Title & Copy', value: `${record.book_title} (${record.accession_no})` },
                  { label: 'Loan Voucher No.', value: record.circulation_no },
                  { label: 'Assessed Amount', value: `₹${record.fine_amount || 0}` },
                  { label: 'Paid Amount', value: `₹${record.paid_amount || 0}` },
                  { label: 'Waived Amount', value: `₹${record.waived_amount || 0}` },
                  { label: 'Fine Status', value: record.fine_status },
                ])}
            </div>
          </div>

          {/* Return Inspection Form when viewing an active Circulation Loan */}
          {entityType === 'circulation' && ['ISSUED', 'OVERDUE'].includes(record.loan_status) && (
            <div className="card border-primary shadow-sm mb-3">
              <div className="card-header bg-primary text-white py-2">
                <h6 className="mb-0 fw-bold text-white">
                  Process Book Return &amp; Condition Inspection — {record.accession_no}
                </h6>
              </div>
              <div className="card-body">
                <form onSubmit={handleReturnBook} className="row g-2 align-items-end">
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">
                      Return Condition <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={returnForm.return_condition}
                      onChange={(e) => setReturnForm({ ...returnForm, return_condition: e.target.value })}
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
                      value={returnForm.damage_fine_amount}
                      onChange={(e) => setReturnForm({ ...returnForm, damage_fine_amount: e.target.value })}
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">Inspection Remarks</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={returnForm.remarks}
                      onChange={(e) => setReturnForm({ ...returnForm, remarks: e.target.value })}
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

          {/* Related Circulation History Table (for Book, Copy, Library, Member) */}
          {relatedCirculations.length > 0 && (
            <div className="card border-0 shadow-sm mb-3">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">
                  Borrowing, Return &amp; Fine History ({relatedCirculations.length})
                </h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Loan No. / Copy</th>
                        <th>Book Title</th>
                        <th>Member</th>
                        <th>Issued Date</th>
                        <th>Due Date</th>
                        <th>Returned Date</th>
                        <th>Status / Fine</th>
                      </tr>
                    </thead>
                    <tbody>
                      {relatedCirculations.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <span className="fw-bold d-block">{c.circulation_no}</span>
                            <small className="text-primary">{c.accession_no}</small>
                          </td>
                          <td className="fw-semibold">{c.book_title}</td>
                          <td>
                            {c.member_name}
                            <small className="d-block text-muted">{c.library_card_no}</small>
                          </td>
                          <td>{formatDate(c.issue_date)}</td>
                          <td>{formatDate(c.due_date)}</td>
                          <td>
                            {c.loan_status === 'LOST_REPORTED' ? (
                              <span className="badge bg-danger">LOST — Not Returned</span>
                            ) : c.return_date ? (
                              formatDate(c.return_date)
                            ) : (
                              <span className="badge bg-warning text-dark">Not Returned Yet</span>
                            )}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                c.loan_status === 'RETURNED'
                                  ? 'bg-success'
                                  : c.loan_status === 'LOST_REPORTED' || c.loan_status === 'OVERDUE'
                                  ? 'bg-danger'
                                  : 'bg-info'
                              }`}
                            >
                              {c.loan_status}
                            </span>
                            {Number(c.fine_amount || 0) > 0 && (
                              <small className="d-block text-danger fw-bold mt-1">
                                Fine: ₹{c.fine_amount}
                              </small>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Related Physical Copies Table (for Book, Library, Rack) */}
          {relatedCopies.length > 0 && (
            <div className="card border-0 shadow-sm mb-3">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">
                  Associated Physical Copies ({relatedCopies.length})
                </h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Accession / Barcode</th>
                        <th>Book Title</th>
                        <th>Library &amp; Rack</th>
                        <th>Condition</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {relatedCopies.map((cp) => (
                        <tr key={cp.id}>
                          <td>
                            <span className="fw-bold text-primary d-block">{cp.accession_no}</span>
                            <small className="text-muted">BC: {cp.barcode_code}</small>
                          </td>
                          <td className="fw-semibold">{cp.book_title}</td>
                          <td>
                            {cp.library_name}
                            {cp.rack_code ? ` • Rack ${cp.rack_code} / Shelf ${cp.shelf_code}` : ''}
                          </td>
                          <td>
                            <span className="badge bg-light text-dark border">{cp.copy_condition}</span>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                cp.availability_status === 'AVAILABLE'
                                  ? 'bg-success'
                                  : cp.availability_status === 'LOST'
                                  ? 'bg-danger'
                                  : 'bg-warning text-dark'
                              }`}
                            >
                              {cp.availability_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default LibraryRecordDetails;
