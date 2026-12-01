import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  fetchLibraryAuditDetailsApi,
  fetchLibraryBooksApi,
  fetchBookCopiesApi,
  fetchLibrariesApi,
  updateLibraryApi,
  fetchRacksShelvesApi,
  fetchLibraryCategoriesApi,
  fetchLibraryAuthorsApi,
  updateLibraryAuthorApi,
  fetchLibraryPublishersApi,
  updateLibraryPublisherApi,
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
  allocateLibraryReservationApi,
  fulfillLibraryReservationApi,
  cancelLibraryReservationApi,
  settleOrWaiveLibraryFineApi,
} from '../../../api/adminLibrary.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { fetchTeachersApi } from '../../../api/adminTeacher.api';
import { fetchStaffApi } from '../../../api/adminStaff.api';
import { getPaginationRange } from '../../../utils/pagination.util';
import { exportAuditMemberLedgerToExcel } from '../../../utils/excelExport.util';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

const BACK_ROUTES = {
  audit: '/admin/library/audits',
  book: '/admin/library/catalog?tab=books',
  copy: '/admin/library/copies',
  library: '/admin/library/catalog',
  rack: '/admin/library/catalog',
  category: '/admin/library/catalog?tab=taxonomy',
  author: '/admin/library/catalog?tab=taxonomy',
  publisher: '/admin/library/catalog?tab=taxonomy',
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
    countries: [],
    cities: [],
  });

  const [returnForm, setReturnForm] = useState({
    return_condition: '',
    damage_fine_amount: '',
    remarks: '',
  });

  const [teacherList, setTeacherList] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [editingLibrary, setEditingLibrary] = useState(false);
  const [librarianDropdownOpen, setLibrarianDropdownOpen] = useState(false);
  const [librarianSearch, setLibrarianSearch] = useState('');
  const librarianDropdownRef = useRef(null);
  const [libraryEditForm, setLibraryEditForm] = useState({
    library_code: '',
    library_name: '',
    building_floor: '',
    member_role_type: '',
    librarian_user_id: '',
    librarian_user_ids: [],
    seating_capacity: 0,
    is_default_library: false,
  });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (librarianDropdownRef.current && !librarianDropdownRef.current.contains(e.target)) {
        setLibrarianDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [editingAuthor, setEditingAuthor] = useState(false);
  const [authorEditForm, setAuthorEditForm] = useState({
    author_name: '',
    nationality: '',
  });

  const [editingPublisher, setEditingPublisher] = useState(false);
  const [publisherEditForm, setPublisherEditForm] = useState({
    publisher_name: '',
    city: '',
    website: '',
    contact_email: '',
  });
  const [circPage, setCircPage] = useState(1);
  const [circLimit, setCircLimit] = useState(10);
  const [circSearch, setCircSearch] = useState('');
  const [circStatusFilter, setCircStatusFilter] = useState('');
  const [circQuickFilter, setCircQuickFilter] = useState('ALL');
  const [exportingExcel, setExportingExcel] = useState(false);

  // Detail View Related Tables Pagination, Search & Filter state
  const [relCircPage, setRelCircPage] = useState(1);
  const [relCircLimit, setRelCircLimit] = useState(10);
  const [relCircSearch, setRelCircSearch] = useState('');
  const [relCircStatus, setRelCircStatus] = useState('');

  const [relCopyPage, setRelCopyPage] = useState(1);
  const [relCopyLimit, setRelCopyLimit] = useState(10);
  const [relCopySearch, setRelCopySearch] = useState('');
  const [relCopyStatus, setRelCopyStatus] = useState('');

  const [relBookPage, setRelBookPage] = useState(1);
  const [relBookLimit, setRelBookLimit] = useState(10);
  const [relBookSearch, setRelBookSearch] = useState('');

  useEffect(() => {
    setRelCircPage(1);
    setRelCircSearch('');
    setRelCircStatus('');
    setRelCopyPage(1);
    setRelCopySearch('');
    setRelCopyStatus('');
    setRelBookPage(1);
    setRelBookSearch('');
  }, [entityType, recordId]);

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
        countries: Array.isArray(opts.countries) ? opts.countries : [],
        cities: Array.isArray(opts.cities) ? opts.cities : [],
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
        if (found) {
          const existingIds =
            Array.isArray(found.librarian_user_ids) && found.librarian_user_ids.length > 0
              ? found.librarian_user_ids.map(String)
              : found.librarian_user_ids_csv
              ? String(found.librarian_user_ids_csv)
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : found.librarian_user_id
              ? [String(found.librarian_user_id)]
              : [];
          setLibraryEditForm({
            library_code: found.library_code || '',
            library_name: found.library_name || '',
            building_floor: found.building_floor || found.location_details || '',
            member_role_type:
              found.librarian_role_type ||
              found.member_role_type ||
              (existingIds.length > 0 ? 'STAFF' : ''),
            librarian_user_id: existingIds[0] || '',
            librarian_user_ids: existingIds,
            seating_capacity: found.seating_capacity ?? 0,
            is_default_library: Number(found.is_default_library) === 1 || found.is_default_library === true,
          });
        }
        const [tchRes, stfRes] = await Promise.all([
          fetchTeachersApi({ limit: 500 }).catch(() => ({ data: [] })),
          fetchStaffApi({ limit: 500 }).catch(() => ({ data: [] })),
        ]);
        setTeacherList(
          Array.isArray(tchRes?.data?.teachers)
            ? tchRes.data.teachers
            : Array.isArray(tchRes?.data)
            ? tchRes.data
            : []
        );
        setStaffList(
          Array.isArray(stfRes?.data)
            ? stfRes.data
            : Array.isArray(stfRes?.data?.staff)
            ? stfRes.data.staff
            : []
        );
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
        if (found) {
          const countryList = Array.isArray(opts.countries) ? opts.countries : [];
          const rawVal = found.country_id ?? found.nationality ?? '';
          const matchedCountry =
            countryList.find((c) => String(c.id) === String(rawVal)) ||
            countryList.find(
              (c) =>
                String(c.name || c.country_name || '').toLowerCase() ===
                String(rawVal).trim().toLowerCase()
            );
          setAuthorEditForm({
            author_name: found.author_name || '',
            nationality: matchedCountry ? String(matchedCountry.id) : rawVal ? String(rawVal) : '',
          });
        }
      } else if (entityType === 'publisher') {
        found = findMatch(publishers);
        setRelatedBooks(books.filter((b) => Number(b.publisher_id) === recordId));
        if (found) {
          const cityList = Array.isArray(opts.cities) ? opts.cities : [];
          const rawCity = found.city_id ?? found.city ?? '';
          const matchedCity =
            cityList.find((ct) => String(ct.id) === String(rawCity)) ||
            cityList.find(
              (ct) =>
                String(ct.name || ct.city_name || '').toLowerCase() ===
                String(rawCity).trim().toLowerCase()
            );
          setPublisherEditForm({
            publisher_name: found.publisher_name || '',
            city: matchedCity ? String(matchedCity.id) : rawCity ? String(rawCity) : '',
            website: found.website || '',
            contact_email: found.contact_email || '',
          });
        }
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

  const handleAllocateReservation = async () => {
    if (!record) return;
    try {
      const res = await allocateLibraryReservationApi(record.id);
      toast.success(res?.message || 'Available copy allocated to reservation.');
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to allocate copy to reservation.');
    }
  };

  const handleFulfillReservation = async () => {
    if (!record) return;
    try {
      const res = await fulfillLibraryReservationApi(record.id);
      toast.success(res?.message || 'Reservation fulfilled and book issued.');
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to fulfill reservation.');
    }
  };

  const handleCancelReservation = async () => {
    if (!record) return;
    try {
      const res = await cancelLibraryReservationApi(record.id);
      toast.success(res?.message || 'Reservation cancelled.');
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

  const handleUpdateLibrary = async (e) => {
    e.preventDefault();
    if (!record) return;
    try {
      const selectedIds = Array.isArray(libraryEditForm.librarian_user_ids)
        ? libraryEditForm.librarian_user_ids.map(Number).filter(Boolean)
        : [];
      await updateLibraryApi(record.id, {
        ...libraryEditForm,
        location_details: libraryEditForm.building_floor,
        librarian_role_type: libraryEditForm.member_role_type || null,
        librarian_user_id:
          libraryEditForm.member_role_type && selectedIds.length > 0 ? selectedIds[0] : null,
        librarian_user_ids:
          libraryEditForm.member_role_type && selectedIds.length > 0 ? selectedIds : [],
        seating_capacity:
          libraryEditForm.seating_capacity !== ''
            ? Math.max(0, parseInt(libraryEditForm.seating_capacity, 10) || 0)
            : 0,
        is_default_library: libraryEditForm.is_default_library ? 1 : 0,
      });
      toast.success('Campus library updated successfully.');
      setEditingLibrary(false);
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to update campus library.');
    }
  };

  const handleUpdateAuthor = async (e) => {
    e.preventDefault();
    if (!record) return;
    try {
      await updateLibraryAuthorApi(record.id, {
        author_name: authorEditForm.author_name,
        nationality: authorEditForm.nationality
          ? Number(authorEditForm.nationality) || authorEditForm.nationality
          : null,
      });
      toast.success('Author updated successfully.');
      setEditingAuthor(false);
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to update author.');
    }
  };

  const handleUpdatePublisher = async (e) => {
    e.preventDefault();
    if (!record) return;
    try {
      await updateLibraryPublisherApi(record.id, {
        ...publisherEditForm,
        city: publisherEditForm.city
          ? Number(publisherEditForm.city) || publisherEditForm.city
          : null,
      });
      toast.success('Publisher updated successfully.');
      setEditingPublisher(false);
      loadDetails();
    } catch (err) {
      toast.error(err?.message || 'Failed to update publisher.');
    }
  };

  const renderFieldGrid = (pairs) => {
    const colClass =
      pairs.length === 4 ? 'col-lg-3 col-md-6 col-sm-6' : 'col-lg-4 col-md-6 col-sm-6';
    return (
      <div className="row g-3">
        {pairs.map((item, idx) => (
          <div className={colClass} key={idx}>
            <div className="gv-detail-field-card">
              <span className="gv-detail-field-label">{item.label}</span>
              <div className="gv-detail-field-value">{item.value ?? '-'}</div>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderPaginationFooter = ({ total, page, limit, onPageChange, onLimitChange, label = 'records' }) => {
    const safeTotal = Number(total) || 0;
    const totalPages = Math.max(1, Math.ceil(safeTotal / limit));
    const currentPage = Math.min(Math.max(1, page), totalPages);
    const startRecord = safeTotal === 0 ? 0 : (currentPage - 1) * limit + 1;
    const endRecord = Math.min(safeTotal, currentPage * limit);
    const pageRange = getPaginationRange(currentPage, totalPages);

    return (
      <div className="gv-pagination-footer">
        <div className="gv-pagination-info">
          <span>
            {safeTotal === 0 ? (
              `Showing 0 of 0 ${label}`
            ) : (
              <>
                Showing <strong className="text-dark">{startRecord}</strong>–
                <strong className="text-dark">{endRecord}</strong> of{' '}
                <strong className="text-dark">{safeTotal}</strong> {label}
              </>
            )}
          </span>
          <div className="gv-pagination-size-box">
            <span>Rows:</span>
            <select
              className="form-select form-select-sm gv-pagination-size-select"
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
          </div>
        </div>

        <nav aria-label="Table pagination">
          <ul className="gv-pagination-list">
            <li>
              <button
                type="button"
                className="gv-pagination-btn"
                disabled={currentPage <= 1}
                onClick={() => onPageChange(currentPage - 1)}
              >
                <i className="ti ti-chevron-left me-1"></i>Prev
              </button>
            </li>
            {pageRange.map((p, idx) =>
              p === '...' ? (
                <li key={`ellipsis-${idx}`}>
                  <span className="px-1 text-muted fw-bold">...</span>
                </li>
              ) : (
                <li key={p}>
                  <button
                    type="button"
                    className={`gv-pagination-btn ${Number(p) === currentPage ? 'active' : ''}`}
                    onClick={() => onPageChange(Number(p))}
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
                  className="form-select form-select-sm gv-ledger-status-select"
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
                    </tr>
                  </thead>
                  <tbody>
                    {(auditData.circulationLogs || []).length === 0 ? (
                      <tr>
                        <td colSpan="7" className="text-center py-5">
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
          <div className="card border-0 shadow-sm mb-3 gv-ledger-card">
            <div className="gv-ledger-header d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div className="d-flex align-items-center gap-3">
                <div className="gv-ledger-icon-box">
                  <i className="ti ti-building-bank"></i>
                </div>
                <div>
                  <h5 className="card-title mb-0 fw-bold text-dark">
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
                </div>
              </div>
              {entityType === 'library' && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => setEditingLibrary((prev) => !prev)}
                >
                  <i className={`ti ${editingLibrary ? 'ti-x' : 'ti-edit'} me-1`}></i>
                  {editingLibrary ? 'Cancel Edit' : 'Edit Campus Library'}
                </button>
              )}
              {entityType === 'author' && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => setEditingAuthor((prev) => !prev)}
                >
                  <i className={`ti ${editingAuthor ? 'ti-x' : 'ti-edit'} me-1`}></i>
                  {editingAuthor ? 'Cancel Edit' : 'Edit Author'}
                </button>
              )}
              {entityType === 'publisher' && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => setEditingPublisher((prev) => !prev)}
                >
                  <i className={`ti ${editingPublisher ? 'ti-x' : 'ti-edit'} me-1`}></i>
                  {editingPublisher ? 'Cancel Edit' : 'Edit Publisher'}
                </button>
              )}
              {entityType === 'circulation' && ['ISSUED', 'OVERDUE'].includes(record.loan_status) && (
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={handleRenewLoan}>
                  <i className="ti ti-refresh me-1"></i>Renew Loan
                </button>
              )}
              {entityType === 'reservation' &&
                ['QUEUED', 'READY_FOR_PICKUP'].includes(record.reservation_status) && (
                  <div className="d-flex flex-wrap gap-2">
                    {record.reservation_status === 'QUEUED' && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-info"
                        onClick={handleAllocateReservation}
                      >
                        <i className="ti ti-bookmark-plus me-1"></i>Allocate Copy
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-success"
                      onClick={handleFulfillReservation}
                    >
                      <i className="ti ti-book-upload me-1"></i>
                      {record.reservation_status === 'READY_FOR_PICKUP'
                        ? 'Issue & Fulfill Hold'
                        : 'Issue & Fulfill'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={handleCancelReservation}
                    >
                      Cancel Reservation
                    </button>
                  </div>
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
            <div className={['book', 'copy', 'library', 'rack', 'policy', 'circulation', 'reservation', 'acquisition', 'vendor', 'fine'].includes(entityType) ? 'card-body p-0' : 'card-body'}>
              {entityType === 'book' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Book Title &amp; Subtitle</th>
                        <th>Category / Resource</th>
                        <th>Authors &amp; Publisher</th>
                        <th>ISBN-13</th>
                        <th>DDC / Call No.</th>
                        <th>Edition &amp; Year</th>
                        <th>Class / Subject</th>
                        <th className="text-center">Cover Price</th>
                        <th className="text-center">Copies (Avail / Total)</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <span className="fw-bold text-dark d-block">{record.title || '-'}</span>
                          {record.subtitle && (
                            <small className="text-muted d-block">{record.subtitle}</small>
                          )}
                        </td>
                        <td>
                          <span className="badge bg-primary-transparent text-primary d-inline-block mb-1">
                            {record.category_name
                              ? `${record.category_name}${record.category_code ? ` (${record.category_code})` : ''}`
                              : '-'}
                          </span>
                          {record.resource_type && (
                            <span className="badge bg-light text-dark border d-block" style={{ width: 'fit-content' }}>
                              {String(record.resource_type).replace(/_/g, ' ')}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="fw-semibold text-dark d-block">
                            {record.authors_list || '-'}
                          </span>
                          <small className="text-muted d-block">
                            {record.publisher_name || '-'}
                          </small>
                        </td>
                        <td className="text-dark fw-medium">{record.isbn_13 || '-'}</td>
                        <td>
                          <span className="badge bg-light text-dark border fw-semibold">
                            {record.ddc_classification || record.ddc_call_number || '-'}
                          </span>
                        </td>
                        <td className="text-dark">
                          {record.edition || '-'} ({record.publication_year || '-'})
                        </td>
                        <td className="text-dark">
                          {record.class_name || '-'} / {record.subject_name || '-'}
                        </td>
                        <td className="text-center fw-semibold text-dark">
                          ₹{record.default_price ?? 0}
                        </td>
                        <td className="text-center">
                          <span className="badge bg-success-transparent text-success fw-bold">
                            {record.available_copies ?? 0} Available
                          </span>{' '}
                          <span className="fw-semibold text-dark">
                            / {record.total_copies ?? 0} Total
                          </span>
                          <small className="text-muted d-block mt-1">
                            ({record.issued_copies ?? 0} Issued)
                          </small>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'copy' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Accession / Barcode</th>
                        <th>Book Title</th>
                        <th>Category</th>
                        <th>Physical Library</th>
                        <th>Rack &amp; Shelf</th>
                        <th className="text-center">Physical Condition</th>
                        <th className="text-center">Availability Status</th>
                        <th className="text-center">Purchase Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <span className="fw-bold text-primary d-block">
                            {record.accession_no || '-'}
                          </span>
                          {record.barcode_code && (
                            <small className="text-muted">BC: {record.barcode_code}</small>
                          )}
                        </td>
                        <td className="fw-semibold text-dark">{record.book_title || '-'}</td>
                        <td>
                          <span className="badge bg-primary-transparent text-primary">
                            {record.category_name || '-'}
                          </span>
                        </td>
                        <td>
                          <span className="fw-medium text-dark d-block">
                            {record.library_name || '-'}
                          </span>
                          {record.library_code && (
                            <small className="text-muted">{record.library_code}</small>
                          )}
                        </td>
                        <td className="text-dark">
                          {record.rack_code
                            ? `Rack ${record.rack_code} / Shelf ${record.shelf_code || '-'}`
                            : '-'}
                        </td>
                        <td className="text-center">
                          <span className="badge bg-light text-dark border">
                            {String(record.copy_condition || '-').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="text-center">
                          <span
                            className={`badge ${
                              record.availability_status === 'AVAILABLE'
                                ? 'bg-success'
                                : record.availability_status === 'LOST'
                                ? 'bg-danger'
                                : 'bg-warning text-dark'
                            }`}
                          >
                            {String(record.availability_status || '-').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="text-center fw-semibold text-dark">
                          ₹{record.cost_price ?? 0}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'library' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Library Code</th>
                        <th>Library Name</th>
                        <th>Location / Floor</th>
                        <th>Librarian In-Charge</th>
                        <th className="text-center">Seating Capacity</th>
                        <th className="text-center">Default Library</th>
                        <th className="text-center">Total Racks / Shelves</th>
                        <th className="text-center">Total Physical Copies</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-bold text-dark">{record.library_code || '-'}</td>
                        <td className="fw-semibold text-dark">{record.library_name || '-'}</td>
                        <td>
                          {record.location_details || record.building_floor ? (
                            <span className="text-dark">
                              <i className="ti ti-map-pin me-1 text-muted"></i>
                              {record.location_details || record.building_floor}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="fw-medium text-dark">
                          {record.librarian_name?.trim() || '-'}
                        </td>
                        <td className="text-center">
                          <span className="badge bg-light text-dark border">
                            <i className="ti ti-armchair me-1 text-muted"></i>
                            {record.seating_capacity ?? 0} Seats
                          </span>
                        </td>
                        <td className="text-center">
                          {Number(record.is_default_library) === 1 ? (
                            <span className="badge bg-success-transparent text-success">
                              <i className="ti ti-star-filled me-1"></i>
                              Yes (Default)
                            </span>
                          ) : (
                            <span className="badge bg-light text-dark border">No</span>
                          )}
                        </td>
                        <td className="text-center">
                          <span className="badge bg-light text-dark border fw-semibold">
                            {record.total_racks ?? 0}
                          </span>
                        </td>
                        <td className="text-center">
                          <span className="badge bg-primary-transparent text-primary fw-semibold">
                            {record.total_copies ?? 0}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'rack' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Campus Library</th>
                        <th>Rack Code</th>
                        <th>Shelf Code</th>
                        <th className="text-center">Shelf Capacity</th>
                        <th className="text-center">Copies Currently Stored</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>
                          <span className="fw-semibold text-dark d-block">
                            {record.library_name || '-'}
                          </span>
                          {record.library_code && (
                            <small className="text-muted">{record.library_code}</small>
                          )}
                        </td>
                        <td className="fw-bold text-dark">{record.rack_code || '-'}</td>
                        <td>
                          <span className="badge bg-light text-dark border fw-semibold">
                            {record.shelf_code || record.shelf_label || '-'}
                          </span>
                        </td>
                        <td className="text-center">
                          <span className="badge bg-light text-dark border fw-semibold">
                            {record.capacity ?? record.capacity_books ?? '-'}
                          </span>
                        </td>
                        <td className="text-center">
                          <span className="badge bg-primary-transparent text-primary fw-semibold">
                            {record.copies_stored ?? 0}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'category' &&
                renderFieldGrid([
                  { label: 'Category Code', value: record.category_code },
                  { label: 'Category Name', value: record.category_name },
                  { label: 'DDC Prefix', value: record.ddc_prefix || record.ddc_code || '-' },
                  { label: 'Total Catalog Titles', value: record.total_books || relatedBooks.length },
                ])}

              {entityType === 'author' &&
                renderFieldGrid([
                  { label: 'Author Name', value: record.author_name },
                  {
                    label: 'Country / Nationality',
                    value:
                      record.country_name ||
                      schemaOptions.countries.find(
                        (c) => String(c.id) === String(record.country_id ?? record.nationality)
                      )?.name ||
                      record.nationality ||
                      '-',
                  },
                  { label: 'Linked Catalog Titles', value: record.books_count || relatedBooks.length },
                ])}

              {entityType === 'publisher' &&
                renderFieldGrid([
                  { label: 'Publisher Name', value: record.publisher_name },
                  {
                    label: 'City',
                    value:
                      record.city_name ||
                      schemaOptions.cities.find(
                        (ct) => String(ct.id) === String(record.city_id ?? record.city)
                      )?.name ||
                      record.city ||
                      '-',
                  },
                  { label: 'Contact Email', value: record.contact_email || '-' },
                  { label: 'Website', value: record.website || '-' },
                  { label: 'Linked Catalog Titles', value: record.books_count || relatedBooks.length },
                ])}

              {entityType === 'policy' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Policy Name</th>
                        <th>Member Role Type</th>
                        <th className="text-center">Max Books Allowed</th>
                        <th className="text-center">Max Loan Duration</th>
                        <th className="text-center">Max Renewals</th>
                        <th className="text-center">Overdue Fine Rate</th>
                        <th className="text-center">Overdue Grace Period</th>
                        <th className="text-center">Max Fine Cap</th>
                        <th className="text-center">Max Active Reservations</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-bold text-dark">{record.policy_name || '-'}</td>
                        <td>
                          <span className="badge bg-primary-transparent text-primary fw-semibold">
                            {record.member_type || '-'}
                          </span>
                        </td>
                        <td className="text-center">
                          <span className="badge bg-light text-dark border fw-semibold">
                            {record.max_books_allowed ?? 0} Books
                          </span>
                        </td>
                        <td className="text-center fw-semibold text-dark">
                          {record.max_loan_days ?? 0} Days
                        </td>
                        <td className="text-center text-dark">
                          {record.max_renewals ?? 0}x ({record.renewal_days ?? 0} Days each)
                        </td>
                        <td className="text-center fw-semibold text-danger">
                          ₹{record.fine_per_day ?? 0} / Day
                        </td>
                        <td className="text-center text-dark">
                          {record.overdue_grace_days ?? 0} Days
                        </td>
                        <td className="text-center fw-semibold text-dark">
                          {record.max_fine_per_book ? `₹${record.max_fine_per_book}` : '-'}
                        </td>
                        <td className="text-center">
                          <span className="badge bg-light text-dark border fw-semibold">
                            {record.max_reservations ?? '-'}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'circulation' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Loan Voucher No.</th>
                        <th>Accession / Barcode</th>
                        <th>Book Title</th>
                        <th>Member &amp; Role</th>
                        <th>Issued Date</th>
                        <th>Due Date</th>
                        <th>Return Date</th>
                        <th className="text-center">Loan Status</th>
                        <th className="text-center">Renewals Used</th>
                        <th className="text-center">Return Condition</th>
                        <th className="text-center">Assessed Fine</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-bold text-primary">{record.circulation_no || '-'}</td>
                        <td>
                          <span className="badge bg-primary-transparent text-primary fw-semibold d-inline-block">
                            {record.accession_no || '-'}
                          </span>
                          {record.barcode_code && (
                            <small className="text-muted d-block mt-1">
                              BC: {record.barcode_code}
                            </small>
                          )}
                        </td>
                        <td className="fw-semibold text-dark">{record.book_title || '-'}</td>
                        <td>
                          <span className="fw-semibold text-dark d-block">
                            {record.member_name?.trim() || '-'}
                          </span>
                          <div className="d-flex flex-wrap align-items-center gap-1 mt-1">
                            {record.library_card_no && (
                              <small className="text-muted">{record.library_card_no}</small>
                            )}
                            {record.member_type && (
                              <span className="badge bg-primary-transparent text-primary fw-semibold">
                                {record.member_type}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="text-dark">{formatDate(record.issue_date)}</td>
                        <td className="text-dark">
                          <span className="fw-medium d-block">{formatDate(record.due_date)}</span>
                          {['ISSUED', 'OVERDUE'].includes(record.loan_status) &&
                            Number(record.current_days_past_due) > 0 && (
                              <small className="text-danger fw-semibold">
                                {record.current_days_past_due}d overdue
                              </small>
                            )}
                        </td>
                        <td className="text-dark">
                          {record.return_date ? (
                            <span
                              className={
                                record.loan_status === 'LOST_REPORTED'
                                  ? 'text-danger fw-semibold'
                                  : 'text-success fw-semibold'
                              }
                            >
                              {formatDate(record.return_date)}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="text-center">
                          <span
                            className={`badge ${
                              record.loan_status === 'RETURNED'
                                ? 'bg-success'
                                : record.loan_status === 'OVERDUE' ||
                                  record.loan_status === 'LOST_REPORTED'
                                ? 'bg-danger'
                                : record.loan_status === 'DAMAGED_RETURN' ||
                                  record.loan_status === 'ISSUED'
                                ? 'bg-warning text-dark'
                                : 'bg-info'
                            }`}
                          >
                            {String(record.loan_status || '-').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="text-center">
                          <span className="badge bg-light text-dark border fw-semibold">
                            {record.renewal_count ?? 0} / {record.max_renewals ?? '-'}
                          </span>
                        </td>
                        <td className="text-center">
                          {record.return_condition ? (
                            <span className="badge bg-light text-dark border">
                              {String(record.return_condition).replace(/_/g, ' ')}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="text-center">
                          <span
                            className={
                              Number(record.fine_amount || 0) > 0
                                ? 'fw-bold text-danger'
                                : 'fw-semibold text-dark'
                            }
                          >
                            ₹{record.fine_amount ?? 0}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'member' &&
                renderFieldGrid([
                  { label: 'Library Card No.', value: record.library_card_no },
                  { label: 'Member Name', value: record.member_name },
                  { label: 'Member Role', value: record.member_type },
                  { label: 'Class / Identifier', value: record.class_name ? `Class ${record.class_name}` : record.identifier_info || '-' },
                  { label: 'Borrowing Policy', value: record.policy_name },
                  { label: 'Active Borrowed Books', value: `${record.active_loans_count ?? 0} / ${record.max_books_allowed}` },
                  { label: 'Unpaid Fine Balance', value: `₹${record.unpaid_fine_balance ?? 0}` },
                  { label: 'Membership Status', value: record.membership_status },
                  { label: 'Joined Date', value: formatDate(record.joined_date) },
                ])}

              {entityType === 'reservation' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Reservation No.</th>
                        <th>Book Title</th>
                        <th>Library</th>
                        <th>Member Name &amp; Card</th>
                        <th className="text-center">FIFO Queue Position</th>
                        <th className="text-center">Reservation Status</th>
                        <th className="text-center">Allocated Hold Copy</th>
                        <th>Requested Date</th>
                        <th>Hold Expires At</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-bold text-primary">{record.reservation_no || '-'}</td>
                        <td className="fw-semibold text-dark">{record.book_title || '-'}</td>
                        <td className="text-dark">{record.library_name || '-'}</td>
                        <td>
                          <span className="fw-semibold text-dark d-block">
                            {record.member_name || '-'}
                          </span>
                          {record.library_card_no && (
                            <small className="text-muted">{record.library_card_no}</small>
                          )}
                        </td>
                        <td className="text-center">
                          <span className="badge bg-light text-dark border fw-semibold">
                            {record.queue_position !== undefined && record.queue_position !== null
                              ? `#${record.queue_position}`
                              : '-'}
                          </span>
                        </td>
                        <td className="text-center">
                          <span
                            className={`badge ${
                              record.reservation_status === 'FULFILLED' ||
                              record.reservation_status === 'READY_FOR_PICKUP'
                                ? 'bg-success'
                                : record.reservation_status === 'CANCELLED' ||
                                  record.reservation_status === 'EXPIRED'
                                ? 'bg-danger'
                                : 'bg-info'
                            }`}
                          >
                            {String(record.reservation_status || '-').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="text-center">
                          {record.allocated_accession_no ? (
                            <span className="badge bg-primary-transparent text-primary fw-semibold">
                              {record.allocated_accession_no}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="text-dark">{formatDate(record.requested_at)}</td>
                        <td className="text-dark">{formatDate(record.hold_expires_at)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'acquisition' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Accession Batch No.</th>
                        <th>Acquisition Type</th>
                        <th>Receiving Library</th>
                        <th>Vendor / Donor</th>
                        <th>Invoice No.</th>
                        <th>Order / Received Date</th>
                        <th className="text-center">Total Cost</th>
                        <th className="text-center">Physical Copies Generated</th>
                        <th className="text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-bold text-primary">
                          {record.accession_batch_no || '-'}
                        </td>
                        <td>
                          <span className="badge bg-info-transparent text-info fw-semibold">
                            {String(record.acquisition_type || '-').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td>
                          <span className="fw-semibold text-dark d-block">
                            {record.library_name || '-'}
                          </span>
                          {record.library_code && (
                            <small className="text-muted">{record.library_code}</small>
                          )}
                        </td>
                        <td className="fw-medium text-dark">
                          {record.vendor_name || record.donor_name || '-'}
                        </td>
                        <td className="text-dark">{record.invoice_no || '-'}</td>
                        <td className="text-dark">{formatDate(record.order_date)}</td>
                        <td className="text-center fw-bold text-dark">
                          ₹{record.total_amount ?? 0}
                        </td>
                        <td className="text-center">
                          <span className="badge bg-success-transparent text-success fw-semibold">
                            {record.generated_copies_count ?? 0} Copies
                          </span>
                        </td>
                        <td className="text-center">
                          <span
                            className={`badge ${
                              record.acq_status === 'RECEIVED'
                                ? 'bg-success'
                                : record.acq_status === 'CANCELLED'
                                ? 'bg-danger'
                                : record.acq_status === 'ORDERED'
                                ? 'bg-warning text-dark'
                                : 'bg-info'
                            }`}
                          >
                            {String(record.acq_status || '-').replace(/_/g, ' ')}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'vendor' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Vendor Code</th>
                        <th>Vendor / Donor Name</th>
                        <th>Contact Person</th>
                        <th>Phone</th>
                        <th>Email</th>
                        <th>GST / Tax No.</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-bold text-primary">{record.vendor_code || '-'}</td>
                        <td className="fw-semibold text-dark">{record.vendor_name || '-'}</td>
                        <td className="text-dark">{record.contact_person || '-'}</td>
                        <td className="text-dark">{record.phone || '-'}</td>
                        <td className="text-dark">{record.email || '-'}</td>
                        <td>
                          {record.gst_tax_no || record.gst_no ? (
                            <span className="badge bg-light text-dark border fw-semibold">
                              {record.gst_tax_no || record.gst_no}
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {entityType === 'fine' && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0 gv-ledger-table">
                    <thead className="table-light">
                      <tr>
                        <th>Fine Voucher No.</th>
                        <th>Fine Type</th>
                        <th>Member Name &amp; Card</th>
                        <th>Book Title &amp; Copy</th>
                        <th>Loan Voucher No.</th>
                        <th className="text-center">Assessed Amount</th>
                        <th className="text-center">Paid Amount</th>
                        <th className="text-center">Waived Amount</th>
                        <th className="text-center">Fine Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="fw-bold text-primary">{record.fine_no || '-'}</td>
                        <td>
                          <span className="badge bg-light text-dark border fw-semibold">
                            {String(record.fine_type || '-').replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td>
                          <span className="fw-semibold text-dark d-block">
                            {record.member_name || '-'}
                          </span>
                          {record.library_card_no && (
                            <small className="text-muted">{record.library_card_no}</small>
                          )}
                        </td>
                        <td>
                          <span className="fw-semibold text-dark d-block">
                            {record.book_title || '-'}
                          </span>
                          {record.accession_no && (
                            <span className="badge bg-primary-transparent text-primary mt-1">
                              {record.accession_no}
                            </span>
                          )}
                        </td>
                        <td className="fw-medium text-dark">{record.circulation_no || '-'}</td>
                        <td className="text-center fw-bold text-dark">
                          ₹{record.fine_amount || 0}
                        </td>
                        <td className="text-center fw-semibold text-success">
                          ₹{record.paid_amount || 0}
                        </td>
                        <td className="text-center fw-semibold text-info">
                          ₹{record.waived_amount || 0}
                        </td>
                        <td className="text-center">
                          <span
                            className={`badge ${
                              record.fine_status === 'PAID'
                                ? 'bg-success'
                                : record.fine_status === 'WAIVED'
                                ? 'bg-info'
                                : record.fine_status === 'PARTIAL'
                                ? 'bg-warning text-dark'
                                : 'bg-danger'
                            }`}
                          >
                            {String(record.fine_status || '-').replace(/_/g, ' ')}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Inline Edit Form for Campus Library */}
          {entityType === 'library' && editingLibrary && (
            <div className="card border-0 shadow-sm mb-3 gv-ledger-card">
              <div className="gv-ledger-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div className="d-flex align-items-center gap-2">
                  <span className="avatar avatar-sm bg-primary-transparent text-primary rounded">
                    <i className="ti ti-edit fs-16"></i>
                  </span>
                  <div>
                    <h6 className="mb-0 fw-bold text-dark">
                      Edit Campus Library &mdash; {record.library_name} ({record.library_code})
                    </h6>
                    <small className="text-muted">
                      Update library code, location, librarian in-charge, seating capacity, or default status
                    </small>
                  </div>
                </div>
              </div>
              <div className="card-body">
                <form onSubmit={handleUpdateLibrary} className="row g-3 align-items-end">
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold mb-1">
                      Library Code <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      required
                      value={libraryEditForm.library_code}
                      onChange={(e) =>
                        setLibraryEditForm({
                          ...libraryEditForm,
                          library_code: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </div>
                  <div className="col-md-5">
                    <label className="form-label small fw-semibold mb-1">
                      Library Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      required
                      value={libraryEditForm.library_name}
                      onChange={(e) =>
                        setLibraryEditForm({ ...libraryEditForm, library_name: e.target.value })
                      }
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold mb-1">Building / Floor Location</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="e.g. Main Block - 1st Floor"
                      value={libraryEditForm.building_floor}
                      onChange={(e) =>
                        setLibraryEditForm({ ...libraryEditForm, building_floor: e.target.value })
                      }
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold mb-1">Member Role Type</label>
                    <select
                      className="form-select form-select-sm"
                      value={libraryEditForm.member_role_type}
                      onChange={(e) => {
                        setLibrarianDropdownOpen(false);
                        setLibrarianSearch('');
                        setLibraryEditForm({
                          ...libraryEditForm,
                          member_role_type: e.target.value,
                          librarian_user_id: '',
                          librarian_user_ids: [],
                        });
                      }}
                    >
                      <option value="">Select Role Type</option>
                      {['TEACHER', 'STAFF'].map((roleType) => (
                        <option key={roleType} value={roleType}>
                          {roleType}
                        </option>
                      ))}
                    </select>
                  </div>
                  {Boolean(libraryEditForm.member_role_type) && (() => {
                    const candidates =
                      libraryEditForm.member_role_type === 'TEACHER' ? teacherList : staffList;
                    const selectedIds = Array.isArray(libraryEditForm.librarian_user_ids)
                      ? libraryEditForm.librarian_user_ids.map(String)
                      : [];
                    const selectedNames = candidates
                      .filter((c) => selectedIds.includes(String(c.id)))
                      .map((c) => `${c.first_name || ''} ${c.last_name || ''}`.trim())
                      .filter(Boolean);
                    const filteredCandidates = candidates.filter((c) => {
                      if (!librarianSearch.trim()) return true;
                      const fullName = `${c.first_name || ''} ${c.last_name || ''}`.toLowerCase();
                      return fullName.includes(librarianSearch.trim().toLowerCase());
                    });

                    return (
                      <div className="col-md-3 position-relative" ref={librarianDropdownRef}>
                        <label className="form-label small fw-semibold mb-1">Librarian In-Charge</label>
                        <div
                          onClick={() => setLibrarianDropdownOpen((prev) => !prev)}
                          className="form-select form-select-sm d-flex align-items-center justify-content-between bg-white"
                          style={{ cursor: 'pointer', minHeight: '31px' }}
                        >
                          <span
                            className={`text-truncate small ${
                              selectedNames.length > 0 ? 'text-dark fw-medium' : 'text-muted'
                            }`}
                          >
                            {selectedNames.length === 0
                              ? `Select ${
                                  libraryEditForm.member_role_type === 'TEACHER'
                                    ? 'Teacher(s)'
                                    : 'Staff'
                                } (Optional)`
                              : selectedNames.join(', ')}
                          </span>
                        </div>

                        {librarianDropdownOpen && (
                          <div
                            className="card border shadow-lg mt-1 position-absolute start-0 end-0 mx-1 rounded-2 overflow-hidden"
                            style={{ zIndex: 1060 }}
                          >
                            <div className="p-2 border-bottom bg-light d-flex align-items-center justify-content-between gap-2">
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder={`Search ${
                                  libraryEditForm.member_role_type === 'TEACHER'
                                    ? 'teacher'
                                    : 'staff'
                                }...`}
                                value={librarianSearch}
                                onChange={(e) => setLibrarianSearch(e.target.value)}
                              />
                              {selectedIds.length > 0 && (
                                <button
                                  type="button"
                                  className="btn btn-xs btn-link text-danger text-decoration-none p-0 text-nowrap small"
                                  onClick={() =>
                                    setLibraryEditForm((prev) => ({
                                      ...prev,
                                      librarian_user_id: '',
                                      librarian_user_ids: [],
                                    }))
                                  }
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                            <div className="overflow-auto py-1" style={{ maxHeight: '190px' }}>
                              {filteredCandidates.length === 0 ? (
                                <div className="px-3 py-2 text-muted small text-center">
                                  No matching records found.
                                </div>
                              ) : (
                                filteredCandidates.map((item) => {
                                  const idStr = String(item.id);
                                  const checked = selectedIds.includes(idStr);
                                  const fullName = `${item.first_name || ''} ${
                                    item.last_name || ''
                                  }`.trim();
                                  return (
                                    <div
                                      key={item.id}
                                      onClick={() => {
                                        const nextIds = checked
                                          ? selectedIds.filter((x) => x !== idStr)
                                          : [...selectedIds, idStr];
                                        setLibraryEditForm((prev) => ({
                                          ...prev,
                                          librarian_user_ids: nextIds,
                                          librarian_user_id: nextIds[0] || '',
                                        }));
                                      }}
                                      className={`d-flex align-items-center gap-2 px-3 py-1 ${
                                        checked ? 'bg-primary-transparent' : ''
                                      }`}
                                      style={{ cursor: 'pointer' }}
                                    >
                                      <input
                                        type="checkbox"
                                        className="form-check-input mt-0"
                                        checked={checked}
                                        readOnly
                                      />
                                      <span className="text-dark small">{fullName}</span>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold mb-1">Seating Capacity</label>
                    <div className="input-group input-group-sm">
                      <span className="input-group-text bg-white text-muted">
                        <i className="ti ti-armchair"></i>
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="form-control form-control-sm"
                        value={libraryEditForm.seating_capacity}
                        onChange={(e) =>
                          setLibraryEditForm({ ...libraryEditForm, seating_capacity: e.target.value })
                        }
                      />
                      <span className="input-group-text bg-white text-muted small">Seats</span>
                    </div>
                  </div>
                  <div className="col-md-3">
                    <label
                      htmlFor="detailsIsDefaultLibCheck"
                      className={`w-100 d-flex align-items-center justify-content-between px-3 rounded border mb-0 ${
                        libraryEditForm.is_default_library
                          ? 'bg-primary-transparent border-primary'
                          : 'bg-light'
                      }`}
                      style={{ minHeight: '31px', cursor: 'pointer' }}
                    >
                      <span className="small fw-semibold text-dark d-flex align-items-center gap-1">
                        <i
                          className={`ti ti-star${
                            libraryEditForm.is_default_library
                              ? '-filled text-warning'
                              : ' text-muted'
                          }`}
                        ></i>
                        Default Library
                      </span>
                      <div className="form-check form-switch mb-0">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          id="detailsIsDefaultLibCheck"
                          role="switch"
                          checked={Boolean(libraryEditForm.is_default_library)}
                          onChange={(e) =>
                            setLibraryEditForm({
                              ...libraryEditForm,
                              is_default_library: e.target.checked,
                            })
                          }
                        />
                      </div>
                    </label>
                  </div>
                  <div className="col-md-2 d-flex gap-2">
                    <button type="submit" className="btn btn-primary btn-sm w-100">
                      <i className="ti ti-device-floppy me-1"></i>Save
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Inline Edit Form for Author */}
          {entityType === 'author' && editingAuthor && (
            <div className="card border-0 shadow-sm mb-3 gv-ledger-card">
              <div className="gv-ledger-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div className="d-flex align-items-center gap-2">
                  <span className="avatar avatar-sm bg-info-transparent text-info rounded">
                    <i className="ti ti-edit fs-16"></i>
                  </span>
                  <div>
                    <h6 className="mb-0 fw-bold text-dark">
                      Edit Author &mdash; {record.author_name}
                    </h6>
                  </div>
                </div>
              </div>
              <div className="card-body">
                <form onSubmit={handleUpdateAuthor} className="row g-3 align-items-end">
                  <div className="col-md-5">
                    <label className="form-label small fw-semibold mb-1">
                      Author Full Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      required
                      value={authorEditForm.author_name}
                      onChange={(e) =>
                        setAuthorEditForm({ ...authorEditForm, author_name: e.target.value })
                      }
                    />
                  </div>
                  <div className="col-md-5">
                    <label className="form-label small fw-semibold mb-1">Country / Nationality</label>
                    <select
                      className="form-select form-select-sm"
                      value={authorEditForm.nationality}
                      onChange={(e) =>
                        setAuthorEditForm({ ...authorEditForm, nationality: e.target.value })
                      }
                    >
                      <option value="">Select Country</option>
                      {schemaOptions.countries.map((c) => {
                        const cName = c.name || c.country_name;
                        return (
                          <option key={c.id} value={String(c.id)}>
                            {cName}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <button type="submit" className="btn btn-primary btn-sm w-100">
                      <i className="ti ti-device-floppy me-1"></i>Save
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Inline Edit Form for Publisher */}
          {entityType === 'publisher' && editingPublisher && (
            <div className="card border-0 shadow-sm mb-3 gv-ledger-card">
              <div className="gv-ledger-header d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div className="d-flex align-items-center gap-2">
                  <span className="avatar avatar-sm bg-success-transparent text-success rounded">
                    <i className="ti ti-edit fs-16"></i>
                  </span>
                  <div>
                    <h6 className="mb-0 fw-bold text-dark">
                      Edit Publisher &mdash; {record.publisher_name}
                    </h6>
                  </div>
                </div>
              </div>
              <div className="card-body">
                <form onSubmit={handleUpdatePublisher} className="row g-3 align-items-end">
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold mb-1">
                      Publisher Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      required
                      value={publisherEditForm.publisher_name}
                      onChange={(e) =>
                        setPublisherEditForm({
                          ...publisherEditForm,
                          publisher_name: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold mb-1">City</label>
                    <select
                      className="form-select form-select-sm"
                      value={publisherEditForm.city}
                      onChange={(e) =>
                        setPublisherEditForm({ ...publisherEditForm, city: e.target.value })
                      }
                    >
                      <option value="">Select City</option>
                      {schemaOptions.cities.map((ct) => {
                        const ctName = ct.name || ct.city_name;
                        return (
                          <option key={ct.id} value={String(ct.id)}>
                            {ctName}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold mb-1">Contact Email</label>
                    <input
                      type="email"
                      className="form-control form-control-sm"
                      value={publisherEditForm.contact_email}
                      onChange={(e) =>
                        setPublisherEditForm({
                          ...publisherEditForm,
                          contact_email: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold mb-1">Website</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={publisherEditForm.website}
                      onChange={(e) =>
                        setPublisherEditForm({ ...publisherEditForm, website: e.target.value })
                      }
                    />
                  </div>
                  <div className="col-12 d-flex justify-content-end">
                    <button type="submit" className="btn btn-primary btn-sm px-3">
                      <i className="ti ti-device-floppy me-1"></i>Save
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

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
          {relatedCirculations.length > 0 && (() => {
            const q = relCircSearch.trim().toLowerCase();
            const filteredRelCircs = relatedCirculations.filter((c) => {
              if (relCircStatus && c.loan_status !== relCircStatus) return false;
              if (!q) return true;
              return (
                String(c.circulation_no || '').toLowerCase().includes(q) ||
                String(c.accession_no || '').toLowerCase().includes(q) ||
                String(c.book_title || '').toLowerCase().includes(q) ||
                String(c.member_name || '').toLowerCase().includes(q) ||
                String(c.library_card_no || '').toLowerCase().includes(q)
              );
            });
            const totalRelCircs = filteredRelCircs.length;
            const totalPages = Math.max(1, Math.ceil(totalRelCircs / relCircLimit));
            const safePage = Math.min(Math.max(1, relCircPage), totalPages);
            const pagedRelCircs = filteredRelCircs.slice(
              (safePage - 1) * relCircLimit,
              safePage * relCircLimit
            );

            return (
              <div className="card border-0 shadow-sm mb-3 gv-ledger-card">
                <div className="gv-ledger-header d-flex flex-wrap align-items-center justify-content-between gap-3">
                  <div className="d-flex align-items-center gap-2">
                    <i className="ti ti-arrows-left-right text-primary fs-18"></i>
                    <h5 className="card-title mb-0 fw-bold text-dark">
                      Borrowing, Return &amp; Fine History
                    </h5>
                    <span className="badge bg-primary rounded-pill px-2 py-1">
                      {totalRelCircs} Records
                    </span>
                  </div>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="gv-ledger-search-wrap">
                      <i className="ti ti-search gv-search-icon"></i>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Search loan, copy, book, member..."
                        value={relCircSearch}
                        onChange={(e) => {
                          setRelCircSearch(e.target.value);
                          setRelCircPage(1);
                        }}
                      />
                      {relCircSearch && (
                        <button
                          type="button"
                          className="gv-ledger-search-clear"
                          title="Clear search"
                          onClick={() => {
                            setRelCircSearch('');
                            setRelCircPage(1);
                          }}
                        >
                          <i className="ti ti-x"></i>
                        </button>
                      )}
                    </div>
                    <select
                      className="form-select form-select-sm gv-ledger-status-select"
                      value={relCircStatus}
                      onChange={(e) => {
                        setRelCircStatus(e.target.value);
                        setRelCircPage(1);
                      }}
                    >
                      <option value="">All Loan Statuses</option>
                      {schemaOptions.loanStatuses.map((ls) => (
                        <option key={ls} value={ls}>
                          {ls.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="card-body p-0">
                  <div className="table-responsive table-scrollable accession-register-table-scroll">
                    <table className="table table-hover align-middle mb-0 gv-ledger-table">
                      <thead className="table-light sticky-top">
                        <tr>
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
                        {pagedRelCircs.length === 0 ? (
                          <tr>
                            <td colSpan="7" className="text-center py-4 text-muted">
                              No matching borrowing history records found.
                            </td>
                          </tr>
                        ) : (
                          pagedRelCircs.map((c) => (
                            <tr key={c.id}>
                              <td>
                                <span className="fw-bold text-dark d-block">{c.circulation_no}</span>
                                <span className="badge bg-primary-transparent text-primary">
                                  {c.accession_no}
                                </span>
                              </td>
                              <td className="fw-semibold text-dark">{c.book_title}</td>
                              <td>
                                <span className="fw-semibold text-dark d-block">{c.member_name}</span>
                                <small className="text-muted">{c.library_card_no}</small>
                              </td>
                              <td>{formatDate(c.issue_date)}</td>
                              <td>{formatDate(c.due_date)}</td>
                              <td>
                                {c.loan_status === 'LOST_REPORTED' ? (
                                  <span className="badge bg-danger">LOST — Not Returned</span>
                                ) : c.return_date ? (
                                  <span className="text-success fw-semibold">
                                    {formatDate(c.return_date)}
                                  </span>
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
                                  {String(c.loan_status || '').replace(/_/g, ' ')}
                                </span>
                                {Number(c.fine_amount || 0) > 0 && (
                                  <small className="d-block text-danger fw-bold mt-1">
                                    Fine: ₹{c.fine_amount}
                                  </small>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                {renderPaginationFooter({
                  total: totalRelCircs,
                  page: safePage,
                  limit: relCircLimit,
                  onPageChange: setRelCircPage,
                  onLimitChange: setRelCircLimit,
                  label: 'borrowing records',
                })}
              </div>
            );
          })()}

          {/* Related Physical Copies Table (for Book, Library, Rack) */}
          {relatedCopies.length > 0 && (() => {
            const q = relCopySearch.trim().toLowerCase();
            const filteredRelCopies = relatedCopies.filter((cp) => {
              if (relCopyStatus && cp.availability_status !== relCopyStatus) return false;
              if (!q) return true;
              return (
                String(cp.accession_no || '').toLowerCase().includes(q) ||
                String(cp.barcode_code || '').toLowerCase().includes(q) ||
                String(cp.book_title || '').toLowerCase().includes(q) ||
                String(cp.library_name || '').toLowerCase().includes(q) ||
                String(cp.rack_code || '').toLowerCase().includes(q)
              );
            });
            const totalRelCopies = filteredRelCopies.length;
            const totalPages = Math.max(1, Math.ceil(totalRelCopies / relCopyLimit));
            const safePage = Math.min(Math.max(1, relCopyPage), totalPages);
            const pagedRelCopies = filteredRelCopies.slice(
              (safePage - 1) * relCopyLimit,
              safePage * relCopyLimit
            );

            return (
              <div className="card border-0 shadow-sm mb-3 gv-ledger-card">
                <div className="gv-ledger-header d-flex flex-wrap align-items-center justify-content-between gap-3">
                  <div className="d-flex align-items-center gap-2">
                    <i className="ti ti-barcode text-primary fs-18"></i>
                    <h5 className="card-title mb-0 fw-bold text-dark">
                      Associated Physical Copies
                    </h5>
                    <span className="badge bg-primary rounded-pill px-2 py-1">
                      {totalRelCopies} Copies
                    </span>
                  </div>
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <div className="gv-ledger-search-wrap">
                      <i className="ti ti-search gv-search-icon"></i>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Search accession, barcode, book, rack..."
                        value={relCopySearch}
                        onChange={(e) => {
                          setRelCopySearch(e.target.value);
                          setRelCopyPage(1);
                        }}
                      />
                      {relCopySearch && (
                        <button
                          type="button"
                          className="gv-ledger-search-clear"
                          title="Clear search"
                          onClick={() => {
                            setRelCopySearch('');
                            setRelCopyPage(1);
                          }}
                        >
                          <i className="ti ti-x"></i>
                        </button>
                      )}
                    </div>
                    <select
                      className="form-select form-select-sm gv-ledger-status-select"
                      value={relCopyStatus}
                      onChange={(e) => {
                        setRelCopyStatus(e.target.value);
                        setRelCopyPage(1);
                      }}
                    >
                      <option value="">All Copy Statuses</option>
                      {schemaOptions.availabilityStatuses.map((as) => (
                        <option key={as} value={as}>
                          {as.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="card-body p-0">
                  <div className="table-responsive table-scrollable accession-register-table-scroll">
                    <table className="table table-hover align-middle mb-0 gv-ledger-table">
                      <thead className="table-light sticky-top">
                        <tr>
                          <th>Accession / Barcode</th>
                          <th>Book Title</th>
                          <th>Library &amp; Rack</th>
                          <th>Condition</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedRelCopies.length === 0 ? (
                          <tr>
                            <td colSpan="5" className="text-center py-4 text-muted">
                              No matching physical copies found.
                            </td>
                          </tr>
                        ) : (
                          pagedRelCopies.map((cp) => (
                            <tr key={cp.id}>
                              <td>
                                <span className="fw-bold text-primary d-block">{cp.accession_no}</span>
                                <small className="text-muted">BC: {cp.barcode_code}</small>
                              </td>
                              <td className="fw-semibold text-dark">{cp.book_title}</td>
                              <td>
                                <span className="text-dark">{cp.library_name}</span>
                                {cp.rack_code ? (
                                  <small className="d-block text-muted">
                                    Rack {cp.rack_code} / Shelf {cp.shelf_code}
                                  </small>
                                ) : null}
                              </td>
                              <td>
                                <span className="badge bg-light text-dark border">
                                  {String(cp.copy_condition || '').replace(/_/g, ' ')}
                                </span>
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
                                  {String(cp.availability_status || '').replace(/_/g, ' ')}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                {renderPaginationFooter({
                  total: totalRelCopies,
                  page: safePage,
                  limit: relCopyLimit,
                  onPageChange: setRelCopyPage,
                  onLimitChange: setRelCopyLimit,
                  label: 'physical copies',
                })}
              </div>
            );
          })()}

          {/* Related Catalog Books Table (for Category, Author, Publisher) */}
          {relatedBooks.length > 0 && (() => {
            const q = relBookSearch.trim().toLowerCase();
            const filteredRelBooks = relatedBooks.filter((bk) => {
              if (!q) return true;
              return (
                String(bk.title || '').toLowerCase().includes(q) ||
                String(bk.isbn_13 || '').toLowerCase().includes(q) ||
                String(bk.category_name || '').toLowerCase().includes(q)
              );
            });
            const totalRelBooks = filteredRelBooks.length;
            const totalPages = Math.max(1, Math.ceil(totalRelBooks / relBookLimit));
            const safePage = Math.min(Math.max(1, relBookPage), totalPages);
            const pagedRelBooks = filteredRelBooks.slice(
              (safePage - 1) * relBookLimit,
              safePage * relBookLimit
            );

            return (
              <div className="card border-0 shadow-sm mb-3 gv-ledger-card">
                <div className="gv-ledger-header d-flex flex-wrap align-items-center justify-content-between gap-3">
                  <div className="d-flex align-items-center gap-2">
                    <i className="ti ti-books text-primary fs-18"></i>
                    <h5 className="card-title mb-0 fw-bold text-dark">
                      Linked Catalog Books
                    </h5>
                    <span className="badge bg-primary rounded-pill px-2 py-1">
                      {totalRelBooks} Titles
                    </span>
                  </div>
                  <div className="gv-ledger-search-wrap">
                    <i className="ti ti-search gv-search-icon"></i>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Search title, ISBN, category..."
                      value={relBookSearch}
                      onChange={(e) => {
                        setRelBookSearch(e.target.value);
                        setRelBookPage(1);
                      }}
                    />
                    {relBookSearch && (
                      <button
                        type="button"
                        className="gv-ledger-search-clear"
                        title="Clear search"
                        onClick={() => {
                          setRelBookSearch('');
                          setRelBookPage(1);
                        }}
                      >
                        <i className="ti ti-x"></i>
                      </button>
                    )}
                  </div>
                </div>
                <div className="card-body p-0">
                  <div className="table-responsive table-scrollable accession-register-table-scroll">
                    <table className="table table-hover align-middle mb-0 gv-ledger-table">
                      <thead className="table-light sticky-top">
                        <tr>
                          <th>Book Title</th>
                          <th>Category / Resource</th>
                          <th>ISBN-13</th>
                          <th className="text-center">Copies (Avail / Total)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedRelBooks.length === 0 ? (
                          <tr>
                            <td colSpan="4" className="text-center py-4 text-muted">
                              No matching catalog book titles found.
                            </td>
                          </tr>
                        ) : (
                          pagedRelBooks.map((bk) => (
                            <tr key={bk.id}>
                              <td className="fw-semibold text-dark">{bk.title}</td>
                              <td>
                                <span className="badge bg-primary-transparent text-primary me-1">
                                  {bk.category_name}
                                </span>
                                <span className="badge bg-light text-dark border">
                                  {bk.resource_type}
                                </span>
                              </td>
                              <td>{bk.isbn_13 || '-'}</td>
                              <td className="text-center">
                                <span className="badge bg-success-transparent text-success fw-bold">
                                  {bk.available_copies ?? 0} Avail
                                </span>{' '}
                                / <span className="fw-semibold">{bk.total_copies ?? 0} Total</span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                {renderPaginationFooter({
                  total: totalRelBooks,
                  page: safePage,
                  limit: relBookLimit,
                  onPageChange: setRelBookPage,
                  onLimitChange: setRelBookLimit,
                  label: 'catalog books',
                })}
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
};

export default LibraryRecordDetails;
