import React, { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  fetchLibraryOptionsApi,
  fetchLibrarySettingsApi,
  updateLibrarySettingsApi,
  fetchLibraryPoliciesApi,
  createLibraryPolicyApi,
  deleteLibraryPolicyApi,
  fetchLibrariesApi,
  createLibraryApi,
  updateLibraryApi,
  deleteLibraryApi,
  fetchRacksShelvesApi,
  createRackShelfApi,
  deleteRackShelfApi,
  fetchLibraryCategoriesApi,
  createLibraryCategoryApi,
  deleteLibraryCategoryApi,
  fetchLibraryAuthorsApi,
  createLibraryAuthorApi,
  deleteLibraryAuthorApi,
  fetchLibraryPublishersApi,
  createLibraryPublisherApi,
  deleteLibraryPublisherApi,
  fetchLibraryBooksApi,
  createLibraryBookApi,
  deleteLibraryBookApi,
  fetchBookCopiesApi,
  createBookCopyApi,
  deleteBookCopyApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi, fetchSubjectsApi } from '../../../api/adminAcademic.api';
import { fetchStaffApi } from '../../../api/adminStaff.api';
import adminFeesApi from '../../../api/adminFees.api';
import { encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const VALID_CATALOG_TABS = ['taxonomy', 'libraries', 'books', 'copies', 'policies'];

const resolveCatalogTabFromLocation = (pathname, search, fallbackTab = 'taxonomy') => {
  if (pathname.includes('/library/copies')) return 'copies';
  if (pathname.includes('/library/policies') || pathname.includes('/library/settings')) return 'policies';
  const params = new URLSearchParams(search || '');
  const queryTab = params.get('tab');
  if (queryTab && VALID_CATALOG_TABS.includes(queryTab)) return queryTab;
  return VALID_CATALOG_TABS.includes(fallbackTab) ? fallbackTab : 'taxonomy';
};

const LibraryCatalogAndCopies = ({ defaultTab = 'taxonomy' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = resolveCatalogTabFromLocation(location.pathname, location.search, defaultTab);
  const [loading, setLoading] = useState(false);

  const handleTabSelect = (tabKey) => {
    if (tabKey === 'copies') {
      navigate('/admin/library/copies');
    } else if (tabKey === 'policies') {
      navigate('/admin/library/policies');
    } else if (tabKey === 'taxonomy') {
      navigate('/admin/library/catalog');
    } else {
      navigate(`/admin/library/catalog?tab=${tabKey}`);
    }
  };

  // Dynamic ENUM schema options from MySQL INFORMATION_SCHEMA.COLUMNS
  const [schemaOptions, setSchemaOptions] = useState({
    memberTypes: [],
    resourceTypes: [],
    copyConditions: [],
    availabilityStatuses: [],
  });

  // Database lists
  const [books, setBooks] = useState([]);
  const [copies, setCopies] = useState([]);
  const [libraries, setLibraries] = useState([]);
  const [racks, setRacks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [publishers, setPublishers] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [settings, setSettings] = useState(null);

  // SMS relational masters
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [feeComponents, setFeeComponents] = useState([]);

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination state for Libraries & Racks tables
  const [libPage, setLibPage] = useState(1);
  const [libLimit, setLibLimit] = useState(5);
  const [rackPage, setRackPage] = useState(1);
  const [rackLimit, setRackLimit] = useState(5);

  // Forms
  const [bookForm, setBookForm] = useState({
    title: '',
    subtitle: '',
    category_id: '',
    publisher_id: '',
    class_id: '',
    subject_id: '',
    author_id: '',
    isbn_13: '',
    edition: '',
    publication_year: '',
    language: '',
    pages: '',
    resource_type: '',
    ddc_classification: '',
    default_price: '',
    is_reference_only: false,
  });

  const [copyForm, setCopyForm] = useState({
    library_id: '',
    book_id: '',
    rack_shelf_id: '',
    accession_no: '',
    barcode_code: '',
    copy_condition: '',
    cost_price: '',
    is_reference_copy: false,
  });

  const [libraryForm, setLibraryForm] = useState({
    library_code: '',
    library_name: '',
    location_details: '',
    librarian_user_id: '',
    seating_capacity: '',
    is_default_library: false,
  });
  const [editingLibraryId, setEditingLibraryId] = useState(null);

  const [rackForm, setRackForm] = useState({
    library_id: '',
    rack_code: '',
    shelf_code: '',
    section_name: '',
    capacity: 100,
  });

  const [categoryForm, setCategoryForm] = useState({
    category_code: '',
    category_name: '',
    parent_id: '',
    ddc_code: '',
  });

  const [authorForm, setAuthorForm] = useState({
    author_name: '',
    nationality: '',
  });

  const [publisherForm, setPublisherForm] = useState({
    publisher_name: '',
    contact_email: '',
    contact_phone: '',
  });

  const [policyForm, setPolicyForm] = useState({
    policy_name: '',
    member_type: '',
    max_books_allowed: 2,
    max_loan_days: 14,
    max_renewals: 1,
    renewal_days: 7,
    max_reservations: 2,
    fine_per_day: 2,
    overdue_grace_days: 0,
    max_fine_per_book: 500,
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [
        optRes,
        bkRes,
        cpRes,
        libRes,
        rkRes,
        catRes,
        autRes,
        pubRes,
        polRes,
        setRes,
        clsRes,
        subRes,
        stfRes,
        feeRes,
      ] = await Promise.all([
        fetchLibraryOptionsApi(),
        fetchLibraryBooksApi({ search: searchQuery }),
        fetchBookCopiesApi({ search: searchQuery }),
        fetchLibrariesApi(),
        fetchRacksShelvesApi(),
        fetchLibraryCategoriesApi(),
        fetchLibraryAuthorsApi(),
        fetchLibraryPublishersApi(),
        fetchLibraryPoliciesApi(),
        fetchLibrarySettingsApi(),
        fetchClassesApi().catch(() => ({ data: [] })),
        fetchSubjectsApi().catch(() => ({ data: [] })),
        fetchStaffApi().catch(() => ({ data: [] })),
        adminFeesApi.getAllComponents().catch(() => ({ data: [] })),
      ]);

      const opts = optRes?.data || {};
      const norm = (arr) =>
        Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)) : [];
      setSchemaOptions({
        memberTypes: norm(opts.memberTypes),
        resourceTypes: norm(opts.resourceTypes),
        copyConditions: norm(opts.copyConditions),
        availabilityStatuses: norm(opts.availabilityStatuses),
      });

      setBooks(Array.isArray(bkRes?.data) ? bkRes.data : []);
      setCopies(Array.isArray(cpRes?.data) ? cpRes.data : []);
      const loadedLibraries = Array.isArray(libRes?.data) ? libRes.data : [];
      setLibraries(loadedLibraries);
      const defaultLib = loadedLibraries.find((l) => Number(l.is_default_library) === 1);
      if (defaultLib) {
        setCopyForm((prev) => (prev.library_id ? prev : { ...prev, library_id: String(defaultLib.id) }));
        setRackForm((prev) => (prev.library_id ? prev : { ...prev, library_id: String(defaultLib.id) }));
      }
      setRacks(Array.isArray(rkRes?.data) ? rkRes.data : []);
      setCategories(Array.isArray(catRes?.data) ? catRes.data : []);
      setAuthors(Array.isArray(autRes?.data) ? autRes.data : []);
      setPublishers(Array.isArray(pubRes?.data) ? pubRes.data : []);
      setPolicies(Array.isArray(polRes?.data) ? polRes.data : []);
      if (setRes?.data) setSettings(setRes.data);

      setClasses(Array.isArray(clsRes?.data) ? clsRes.data : Array.isArray(clsRes) ? clsRes : []);
      setSubjects(Array.isArray(subRes?.data) ? subRes.data : Array.isArray(subRes) ? subRes : []);
      setStaffList(Array.isArray(stfRes?.data) ? stfRes.data : Array.isArray(stfRes?.data?.staff) ? stfRes.data.staff : []);
      setFeeComponents(Array.isArray(feeRes?.data) ? feeRes.data : []);
    } catch (err) {
      toast.error(err?.message || 'Failed to load library catalog data.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    loadData();
    const onBranchChange = () => loadData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadData]);

  // Handlers
  const handleCreateBook = async (e) => {
    e.preventDefault();
    try {
      await createLibraryBookApi({
        ...bookForm,
        resource_type: bookForm.resource_type || schemaOptions.resourceTypes[0] || undefined,
        author_ids: bookForm.author_id ? [Number(bookForm.author_id)] : [],
      });
      toast.success('Book title added to catalog.');
      setBookForm({
        title: '',
        subtitle: '',
        category_id: '',
        publisher_id: '',
        class_id: '',
        subject_id: '',
        author_id: '',
        isbn_13: '',
        edition: '',
        publication_year: '',
        language: '',
        pages: '',
        resource_type: '',
        ddc_classification: '',
        default_price: '',
        is_reference_only: false,
      });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create book.');
    }
  };

  const handleCreateCopy = async (e) => {
    e.preventDefault();
    try {
      await createBookCopyApi({
        ...copyForm,
        copy_condition: copyForm.copy_condition || schemaOptions.copyConditions[0] || undefined,
      });
      toast.success('Physical book copy accessioned.');
      setCopyForm({
        library_id: '',
        book_id: '',
        rack_shelf_id: '',
        accession_no: '',
        barcode_code: '',
        copy_condition: '',
        cost_price: '',
        is_reference_copy: false,
      });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create physical copy.');
    }
  };

  const resetLibraryForm = () => {
    setEditingLibraryId(null);
    setLibraryForm({
      library_code: '',
      library_name: '',
      location_details: '',
      librarian_user_id: '',
      seating_capacity: '',
      is_default_library: false,
    });
  };

  const handleEditLibraryClick = (lib) => {
    setEditingLibraryId(lib.id);
    setLibraryForm({
      library_code: lib.library_code || '',
      library_name: lib.library_name || '',
      location_details: lib.building_floor || lib.location_details || '',
      librarian_user_id: lib.librarian_user_id ? String(lib.librarian_user_id) : '',
      seating_capacity:
        lib.seating_capacity !== undefined && lib.seating_capacity !== null
          ? String(lib.seating_capacity)
          : '0',
      is_default_library: Number(lib.is_default_library) === 1 || lib.is_default_library === true,
    });
  };

  const handleCreateLibrary = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...libraryForm,
        building_floor: libraryForm.location_details,
        seating_capacity:
          libraryForm.seating_capacity !== ''
            ? Math.max(0, parseInt(libraryForm.seating_capacity, 10) || 0)
            : 0,
        is_default_library: libraryForm.is_default_library ? 1 : 0,
      };
      if (editingLibraryId) {
        await updateLibraryApi(editingLibraryId, payload);
        toast.success('Physical library updated.');
      } else {
        await createLibraryApi(payload);
        toast.success('Physical library created.');
      }
      resetLibraryForm();
      loadData();
    } catch (err) {
      toast.error(err?.message || `Failed to ${editingLibraryId ? 'update' : 'create'} library.`);
    }
  };

  const handleCreateRack = async (e) => {
    e.preventDefault();
    try {
      await createRackShelfApi(rackForm);
      toast.success('Rack & shelf location created.');
      setRackForm({ library_id: '', rack_code: '', shelf_code: '', section_name: '', capacity: 100 });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create rack/shelf.');
    }
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    try {
      await createLibraryCategoryApi(categoryForm);
      toast.success('Library category created.');
      setCategoryForm({ category_code: '', category_name: '', parent_id: '', ddc_code: '' });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create category.');
    }
  };

  const handleCreateAuthor = async (e) => {
    e.preventDefault();
    try {
      await createLibraryAuthorApi(authorForm);
      toast.success('Author added.');
      setAuthorForm({ author_name: '', nationality: '' });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create author.');
    }
  };

  const handleCreatePublisher = async (e) => {
    e.preventDefault();
    try {
      await createLibraryPublisherApi(publisherForm);
      toast.success('Publisher added.');
      setPublisherForm({ publisher_name: '', contact_email: '', contact_phone: '' });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create publisher.');
    }
  };

  const handleCreatePolicy = async (e) => {
    e.preventDefault();
    try {
      await createLibraryPolicyApi({
        ...policyForm,
        member_type: policyForm.member_type || schemaOptions.memberTypes[0] || undefined,
      });
      toast.success('Library member policy created.');
      setPolicyForm({
        policy_name: '',
        member_type: '',
        max_books_allowed: 2,
        max_loan_days: 14,
        max_renewals: 1,
        renewal_days: 7,
        max_reservations: 2,
        fine_per_day: 2,
        overdue_grace_days: 0,
        max_fine_per_book: 500,
      });
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to create policy.');
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      await updateLibrarySettingsApi(settings);
      toast.success('Library governance settings saved.');
      loadData();
    } catch (err) {
      toast.error(err?.message || 'Failed to update settings.');
    }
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
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div>
          <h3 className="page-title mb-0 fw-bold">Library Catalog, Accession Register &amp; Policies</h3>
        </div>
        <div className="d-flex gap-2 mt-2 mt-md-0">
          <input
            type="text"
            className="form-control form-control-sm"
            placeholder="Search books, ISBN, accession no..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ minWidth: '230px' }}
          />
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={loadData} disabled={loading}>
            <i className="ti ti-refresh me-1"></i>Refresh
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <ul className="nav nav-tabs nav-tabs-solid gv-module-tabs mb-3" role="tablist">
        {[
          {
            key: 'taxonomy',
            label: 'Categories, Authors & Publishers',
            count: categories.length + authors.length + publishers.length,
            icon: 'ti-category',
          },
          {
            key: 'libraries',
            label: 'Libraries & Racks',
            count: libraries.length,
            icon: 'ti-building-bank',
          },
          {
            key: 'books',
            label: 'Bibliographic Catalog',
            count: books.length,
            icon: 'ti-books',
          },
          {
            key: 'copies',
            label: 'Physical Copies / Accession',
            count: copies.length,
            icon: 'ti-barcode',
          },
          {
            key: 'policies',
            label: 'Policies & Governance',
            count: policies.length,
            icon: 'ti-adjustments',
          },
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

      {/* TAB 1: BIBLIOGRAPHIC BOOKS CATALOG */}
      {activeTab === 'books' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Add Bibliographic Book Title</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateBook}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Book Title <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      required
                      value={bookForm.title}
                      onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                    />
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Category <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        required
                        value={bookForm.category_id}
                        onChange={(e) => setBookForm({ ...bookForm, category_id: e.target.value })}
                      >
                        <option value="">Select Category</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.category_name} ({c.category_code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">
                        Resource Type <span className="text-danger">*</span>
                      </label>
                      <select
                        className="form-select form-select-sm"
                        required
                        value={bookForm.resource_type || schemaOptions.resourceTypes[0] || ''}
                        onChange={(e) => setBookForm({ ...bookForm, resource_type: e.target.value })}
                      >
                        {schemaOptions.resourceTypes.map((rt) => (
                          <option key={rt} value={rt}>
                            {rt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Primary Author</label>
                      <select
                        className="form-select form-select-sm"
                        value={bookForm.author_id}
                        onChange={(e) => setBookForm({ ...bookForm, author_id: e.target.value })}
                      >
                        <option value="">Select Author</option>
                        {authors.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.author_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Publisher</label>
                      <select
                        className="form-select form-select-sm"
                        value={bookForm.publisher_id}
                        onChange={(e) => setBookForm({ ...bookForm, publisher_id: e.target.value })}
                      >
                        <option value="">Select Publisher</option>
                        {publishers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.publisher_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Class (Optional)</label>
                      <select
                        className="form-select form-select-sm"
                        value={bookForm.class_id}
                        onChange={(e) =>
                          setBookForm({ ...bookForm, class_id: e.target.value, subject_id: '' })
                        }
                      >
                        <option value="">All Classes</option>
                        {classes.map((cls) => (
                          <option key={cls.id} value={cls.id}>
                            {cls.class_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Subject (Optional)</label>
                      <select
                        className="form-select form-select-sm"
                        value={bookForm.subject_id}
                        disabled={!bookForm.class_id}
                        onChange={(e) => setBookForm({ ...bookForm, subject_id: e.target.value })}
                      >
                        <option value="">
                          {bookForm.class_id ? 'All Subjects' : 'Select Class First'}
                        </option>
                        {subjects
                          .filter(
                            (sub) =>
                              Boolean(bookForm.class_id) &&
                              Number(sub.class_id ?? sub.classId ?? sub.class) ===
                                Number(bookForm.class_id)
                          )
                          .map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.subject_name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">ISBN-13</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={bookForm.isbn_13}
                        onChange={(e) => setBookForm({ ...bookForm, isbn_13: e.target.value })}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">DDC / Call No.</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={bookForm.ddc_classification}
                        onChange={(e) => setBookForm({ ...bookForm, ddc_classification: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Edition</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={bookForm.edition}
                        onChange={(e) => setBookForm({ ...bookForm, edition: e.target.value })}
                      />
                    </div>
                    <div className="col-4">
                      <label className="form-label small fw-semibold">Cover Price (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={bookForm.default_price}
                        onChange={(e) => setBookForm({ ...bookForm, default_price: e.target.value })}
                      />
                    </div>
                    <div className="col-4 d-flex align-items-end">
                      <div className="form-check mb-1">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          id="refOnlyBook"
                          checked={bookForm.is_reference_only}
                          onChange={(e) => setBookForm({ ...bookForm, is_reference_only: e.target.checked })}
                        />
                        <label className="form-check-label small" htmlFor="refOnlyBook">
                          Ref. Only
                        </label>
                      </div>
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    <i className="ti ti-plus me-1"></i>Save Book Title
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Bibliographic Titles ({books.length})</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Title &amp; Authors</th>
                        <th>Category / Subject</th>
                        <th>ISBN / DDC</th>
                        <th className="text-center">Copies (Avail / Total)</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {books.length === 0 ? (
                        <tr>
                          <td colSpan="5" className="text-center py-4 text-muted">
                            No books found in catalog. Add a category and book title on the left.
                          </td>
                        </tr>
                      ) : (
                        books.map((bk) => (
                          <tr key={bk.id}>
                            <td>
                              <span className="fw-bold text-dark d-block">{bk.title}</span>
                              <span className="small text-muted">
                                {bk.authors_list || 'No author linked'}
                                {bk.publisher_name ? ` • ${bk.publisher_name}` : ''}
                              </span>
                            </td>
                            <td>
                              <span className="badge bg-primary-transparent text-primary me-1">
                                {bk.category_name}
                              </span>
                              <span className="badge bg-light text-dark border">{bk.resource_type}</span>
                              {(bk.class_name || bk.subject_name) && (
                                <small className="d-block text-muted mt-1">
                                  {bk.class_name ? `Class ${bk.class_name}` : ''}{' '}
                                  {bk.subject_name ? `• ${bk.subject_name}` : ''}
                                </small>
                              )}
                            </td>
                            <td className="small">
                              <div>{bk.isbn_13 || bk.isbn_10 || '-'}</div>
                              {bk.ddc_classification && (
                                <span className="text-muted">DDC: {bk.ddc_classification}</span>
                              )}
                            </td>
                            <td className="text-center">
                              <span className="badge bg-success-transparent text-success fw-bold">
                                {bk.available_copies || 0} Avail
                              </span>{' '}
                              / <span className="fw-semibold">{bk.total_copies || 0} Total</span>
                              {Number(bk.issued_copies || 0) > 0 && (
                                <small className="d-block text-warning">{bk.issued_copies} Issued</small>
                              )}
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="View Details"
                                onClick={() => navigate(`/admin/library/details/book/${encodeParam(bk.id)}`)}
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

      {/* TAB 2: PHYSICAL BOOK COPIES / ACCESSION REGISTER */}
      {activeTab === 'copies' && (
        <div className="row g-3">
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Accession Physical Copy</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateCopy}>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">
                      Physical Library <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={copyForm.library_id}
                      onChange={(e) => setCopyForm({ ...copyForm, library_id: e.target.value })}
                    >
                      <option value="">Select Library</option>
                      {libraries.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.library_name} ({l.library_code})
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
                      value={copyForm.book_id}
                      onChange={(e) => setCopyForm({ ...copyForm, book_id: e.target.value })}
                    >
                      <option value="">Select Book Title</option>
                      {books.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.isbn_13 || b.category_name})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="mb-2">
                    <label className="form-label small fw-semibold">Rack &amp; Shelf</label>
                    <select
                      className="form-select form-select-sm"
                      value={copyForm.rack_shelf_id}
                      onChange={(e) => setCopyForm({ ...copyForm, rack_shelf_id: e.target.value })}
                    >
                      <option value="">Unassigned Rack/Shelf</option>
                      {racks
                        .filter((r) => !copyForm.library_id || Number(r.library_id) === Number(copyForm.library_id))
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            Rack {r.rack_code} - Shelf {r.shelf_code} ({r.section_name || r.library_name})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Accession No. (Auto if blank)</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Auto-generated"
                        value={copyForm.accession_no}
                        onChange={(e) => setCopyForm({ ...copyForm, accession_no: e.target.value })}
                      />
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Barcode (Auto if blank)</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Auto-generated"
                        value={copyForm.barcode_code}
                        onChange={(e) => setCopyForm({ ...copyForm, barcode_code: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Condition</label>
                      <select
                        className="form-select form-select-sm"
                        value={copyForm.copy_condition || schemaOptions.copyConditions[0] || ''}
                        onChange={(e) => setCopyForm({ ...copyForm, copy_condition: e.target.value })}
                      >
                        {schemaOptions.copyConditions.map((cc) => (
                          <option key={cc} value={cc}>
                            {cc}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-6">
                      <label className="form-label small fw-semibold">Cost Price (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        className="form-control form-control-sm"
                        value={copyForm.cost_price}
                        onChange={(e) => setCopyForm({ ...copyForm, cost_price: e.target.value })}
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm w-100">
                    <i className="ti ti-barcode me-1"></i>Accession Physical Copy
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-lg-8">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Accession Register ({copies.length} Copies)</h5>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive table-scrollable accession-register-table-scroll">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light sticky-top">
                      <tr className="small text-muted text-uppercase">
                        <th>Accession / Barcode</th>
                        <th>Book Title</th>
                        <th>Library &amp; Rack</th>
                        <th>Condition</th>
                        <th>Status</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {copies.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="text-center py-4 text-muted">
                            No physical copies accessioned yet.
                          </td>
                        </tr>
                      ) : (
                        copies.map((cp) => (
                          <tr key={cp.id}>
                            <td>
                              <span className="fw-bold text-primary d-block">{cp.accession_no}</span>
                              <small className="text-muted">BC: {cp.barcode_code}</small>
                            </td>
                            <td>
                              <span className="fw-semibold text-dark d-block">{cp.book_title}</span>
                              <small className="text-muted">{cp.category_name}</small>
                            </td>
                            <td className="small">
                              <span className="fw-medium d-block">{cp.library_name}</span>
                              {cp.rack_code && (
                                <span className="text-muted">
                                  Rack {cp.rack_code} / Shelf {cp.shelf_code}
                                </span>
                              )}
                            </td>
                            <td>
                              <span className="badge bg-light text-dark border">{cp.copy_condition}</span>
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  cp.availability_status === 'AVAILABLE'
                                    ? 'bg-success'
                                    : cp.availability_status === 'ISSUED'
                                    ? 'bg-warning text-dark'
                                    : cp.availability_status === 'RESERVED_HOLD'
                                    ? 'bg-info'
                                    : 'bg-danger'
                                }`}
                              >
                                {cp.availability_status}
                              </span>
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="View Details"
                                onClick={() => navigate(`/admin/library/details/copy/${encodeParam(cp.id)}`)}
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

      {/* TAB 3: PHYSICAL LIBRARIES & RACKS/SHELVES */}
      {activeTab === 'libraries' && (() => {
        const totalLibraries = libraries.length;
        const libTotalPages = Math.max(1, Math.ceil(totalLibraries / libLimit));
        const safeLibPage = Math.min(Math.max(1, libPage), libTotalPages);
        const pagedLibraries = libraries.slice(
          (safeLibPage - 1) * libLimit,
          safeLibPage * libLimit
        );

        const totalRacks = racks.length;
        const rackTotalPages = Math.max(1, Math.ceil(totalRacks / rackLimit));
        const safeRackPage = Math.min(Math.max(1, rackPage), rackTotalPages);
        const pagedRacks = racks.slice(
          (safeRackPage - 1) * rackLimit,
          safeRackPage * rackLimit
        );

        return (
          <div className="row g-3 align-items-start">
            {/* LEFT COLUMN: CAMPUS LIBRARIES */}
            <div className="col-lg-6">
              <div className="card border-0 shadow-sm mb-0">
                <div className="card-header bg-white border-bottom py-2 px-3 d-flex align-items-center justify-content-between">
                  <div className="d-flex align-items-center gap-2">
                    <span className="avatar avatar-sm bg-primary-transparent text-primary rounded">
                      <i className={`ti ${editingLibraryId ? 'ti-edit' : 'ti-building-bank'} fs-16`}></i>
                    </span>
                    <div>
                      <h5 className="card-title mb-0 fw-bold">
                        {editingLibraryId ? 'Edit Campus Library' : 'Add Campus Library'}
                      </h5>
                      <small className="text-muted">
                        {editingLibraryId
                          ? `Updating ${libraryForm.library_name || libraryForm.library_code}`
                          : 'Configure physical library rooms, seating capacity & default branch library'}
                      </small>
                    </div>
                  </div>
                  <span className="badge bg-primary-transparent text-primary">
                    {totalLibraries} {totalLibraries === 1 ? 'Library' : 'Libraries'}
                  </span>
                </div>

                <div className="card-body py-2 px-3 border-bottom bg-light bg-opacity-50 flex-grow-0">
                  <form onSubmit={handleCreateLibrary}>
                    <div className="row g-2">
                      <div className="col-sm-4">
                        <label className="form-label small fw-semibold mb-1">
                          Library Code <span className="text-danger">*</span>
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="e.g. MAIN-LIB"
                          required
                          value={libraryForm.library_code}
                          onChange={(e) =>
                            setLibraryForm({
                              ...libraryForm,
                              library_code: e.target.value.toUpperCase(),
                            })
                          }
                        />
                      </div>
                      <div className="col-sm-8">
                        <label className="form-label small fw-semibold mb-1">
                          Library Name <span className="text-danger">*</span>
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="e.g. Central Academic Library"
                          required
                          value={libraryForm.library_name}
                          onChange={(e) =>
                            setLibraryForm({ ...libraryForm, library_name: e.target.value })
                          }
                        />
                      </div>

                      <div className="col-sm-6">
                        <label className="form-label small fw-semibold mb-1">
                          Building / Floor Location
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="e.g. Main Block - 1st Floor"
                          value={libraryForm.location_details}
                          onChange={(e) =>
                            setLibraryForm({ ...libraryForm, location_details: e.target.value })
                          }
                        />
                      </div>
                      <div className="col-sm-6">
                        <label className="form-label small fw-semibold mb-1">
                          Librarian In-Charge
                        </label>
                        <select
                          className="form-select form-select-sm"
                          value={libraryForm.librarian_user_id}
                          onChange={(e) =>
                            setLibraryForm({ ...libraryForm, librarian_user_id: e.target.value })
                          }
                        >
                          <option value="">Select Librarian (Optional)</option>
                          {staffList.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.first_name} {u.last_name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-sm-5">
                        <label className="form-label small fw-semibold mb-1">
                          Seating Capacity
                        </label>
                        <div className="input-group input-group-sm">
                          <span className="input-group-text bg-white text-muted">
                            <i className="ti ti-armchair"></i>
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className="form-control form-control-sm"
                            placeholder="e.g. 60"
                            value={libraryForm.seating_capacity}
                            onChange={(e) =>
                              setLibraryForm({ ...libraryForm, seating_capacity: e.target.value })
                            }
                          />
                          <span className="input-group-text bg-white text-muted small">Seats</span>
                        </div>
                      </div>

                      <div className="col-sm-7 d-flex align-items-end">
                        <label
                          htmlFor="isDefaultLibraryCheck"
                          className={`w-100 d-flex align-items-center justify-content-between px-3 rounded border mb-0 ${
                            libraryForm.is_default_library
                              ? 'bg-primary-transparent border-primary'
                              : 'bg-white'
                          }`}
                          style={{ minHeight: '31px', cursor: 'pointer' }}
                        >
                          <span className="small fw-semibold text-dark d-flex align-items-center gap-1">
                            <i
                              className={`ti ti-star${
                                libraryForm.is_default_library
                                  ? '-filled text-warning'
                                  : ' text-muted'
                              }`}
                            ></i>
                            Default Campus Library
                          </span>
                          <div className="form-check form-switch mb-0">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              id="isDefaultLibraryCheck"
                              role="switch"
                              checked={Boolean(libraryForm.is_default_library)}
                              onChange={(e) =>
                                setLibraryForm({
                                  ...libraryForm,
                                  is_default_library: e.target.checked,
                                })
                              }
                            />
                          </div>
                        </label>
                      </div>

                      <div className="col-12 d-flex justify-content-end gap-2 mt-2">
                        {editingLibraryId && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary"
                            onClick={resetLibraryForm}
                          >
                            <i className="ti ti-x me-1"></i>Cancel
                          </button>
                        )}
                        <button type="submit" className="btn btn-primary btn-sm px-3">
                          <i
                            className={`ti ${
                              editingLibraryId ? 'ti-device-floppy' : 'ti-plus'
                            } me-1`}
                          ></i>
                          {editingLibraryId ? 'Update Campus Library' : 'Add Campus Library'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>

                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Code</th>
                        <th>Library &amp; Location</th>
                        <th>Librarian</th>
                        <th className="text-center">Seats</th>
                        <th className="text-center">Copies</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedLibraries.length === 0 ? (
                        <tr>
                          <td colSpan="6" className="text-center py-4 text-muted">
                            No campus libraries configured yet. Add your first library above.
                          </td>
                        </tr>
                      ) : (
                        pagedLibraries.map((l) => {
                          const isEditingRow = Number(editingLibraryId) === Number(l.id);
                          const isDefault = Number(l.is_default_library) === 1;
                          return (
                            <tr key={l.id} className={isEditingRow ? 'table-primary' : ''}>
                              <td>
                                <span className="fw-bold text-dark d-block">{l.library_code}</span>
                                {isDefault && (
                                  <span className="badge bg-success-transparent text-success mt-1">
                                    <i
                                      className="ti ti-star-filled me-1"
                                      style={{ fontSize: '10px' }}
                                    ></i>
                                    Default
                                  </span>
                                )}
                              </td>
                              <td>
                                <span className="fw-semibold text-dark d-block">
                                  {l.library_name}
                                </span>
                                {(l.location_details || l.building_floor) && (
                                  <small className="d-block text-muted">
                                    <i className="ti ti-map-pin me-1"></i>
                                    {l.location_details || l.building_floor}
                                  </small>
                                )}
                              </td>
                              <td className="small">{l.librarian_name?.trim() || '-'}</td>
                              <td className="text-center">
                                <span className="badge bg-light text-dark border">
                                  <i className="ti ti-armchair me-1 text-muted"></i>
                                  {l.seating_capacity ?? 0}
                                </span>
                              </td>
                              <td className="text-center">
                                <span className="badge bg-primary-transparent text-primary fw-semibold">
                                  {l.total_copies || 0}
                                </span>
                              </td>
                              <td className="text-end">
                                <div className="d-inline-flex gap-1">
                                  <button
                                    type="button"
                                    className={`btn btn-sm ${
                                      isEditingRow ? 'btn-primary' : 'btn-outline-secondary'
                                    }`}
                                    title="Edit Campus Library"
                                    onClick={() => handleEditLibraryClick(l)}
                                  >
                                    <i className="ti ti-edit"></i>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    title="View Library Details"
                                    onClick={() =>
                                      navigate(`/admin/library/details/library/${encodeParam(l.id)}`)
                                    }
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

                {renderPaginationFooter({
                  total: totalLibraries,
                  page: safeLibPage,
                  limit: libLimit,
                  onPageChange: setLibPage,
                  onLimitChange: setLibLimit,
                  label: 'libraries',
                })}
              </div>
            </div>

            {/* RIGHT COLUMN: RACKS & SHELVES */}
            <div className="col-lg-6">
              <div className="card border-0 shadow-sm mb-0">
                <div className="card-header bg-white border-bottom py-2 px-3 d-flex align-items-center justify-content-between">
                  <div className="d-flex align-items-center gap-2">
                    <span className="avatar avatar-sm bg-info-transparent text-info rounded">
                      <i className="ti ti-books fs-16"></i>
                    </span>
                    <div>
                      <h5 className="card-title mb-0 fw-bold">Add Rack &amp; Shelf</h5>
                      <small className="text-muted">
                        Organize physical storage racks and shelf capacities inside each library
                      </small>
                    </div>
                  </div>
                  <span className="badge bg-info-transparent text-info">
                    {totalRacks} {totalRacks === 1 ? 'Shelf' : 'Shelves'}
                  </span>
                </div>

                <div className="card-body py-2 px-3 border-bottom bg-light bg-opacity-50 flex-grow-0">
                  <form onSubmit={handleCreateRack}>
                    <div className="row g-2">
                      <div className="col-sm-6">
                        <label className="form-label small fw-semibold mb-1">
                          Campus Library <span className="text-danger">*</span>
                        </label>
                        <select
                          className="form-select form-select-sm"
                          required
                          value={rackForm.library_id}
                          onChange={(e) => setRackForm({ ...rackForm, library_id: e.target.value })}
                        >
                          <option value="">Select Library</option>
                          {libraries.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.library_name} ({l.library_code})
                              {Number(l.is_default_library) === 1 ? ' ★' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-sm-6">
                        <label className="form-label small fw-semibold mb-1">
                          Rack Code <span className="text-danger">*</span>
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="e.g. RACK-A1"
                          required
                          value={rackForm.rack_code}
                          onChange={(e) =>
                            setRackForm({ ...rackForm, rack_code: e.target.value.toUpperCase() })
                          }
                        />
                      </div>
                      <div className="col-sm-6">
                        <label className="form-label small fw-semibold mb-1">
                          Shelf Code <span className="text-danger">*</span>
                        </label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="e.g. SHELF-01"
                          required
                          value={rackForm.shelf_code}
                          onChange={(e) =>
                            setRackForm({ ...rackForm, shelf_code: e.target.value.toUpperCase() })
                          }
                        />
                      </div>
                      <div className="col-sm-6">
                        <label className="form-label small fw-semibold mb-1">Shelf Capacity</label>
                        <div className="input-group input-group-sm">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            className="form-control form-control-sm"
                            placeholder="e.g. 100"
                            value={rackForm.capacity}
                            onChange={(e) => setRackForm({ ...rackForm, capacity: e.target.value })}
                          />
                          <span className="input-group-text bg-white text-muted small">Books</span>
                        </div>
                      </div>
                      <div className="col-12 d-flex justify-content-end mt-2">
                        <button type="submit" className="btn btn-primary btn-sm px-3">
                          <i className="ti ti-plus me-1"></i>Add Rack &amp; Shelf
                        </button>
                      </div>
                    </div>
                  </form>
                </div>

                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Library</th>
                        <th>Rack / Shelf</th>
                        <th className="text-center">Copies Stored</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedRacks.length === 0 ? (
                        <tr>
                          <td colSpan="4" className="text-center py-4 text-muted">
                            No racks or shelves configured yet.
                          </td>
                        </tr>
                      ) : (
                        pagedRacks.map((r) => (
                          <tr key={r.id}>
                            <td>
                              <span className="fw-medium text-dark">{r.library_name}</span>
                              {r.library_code && (
                                <small className="d-block text-muted">{r.library_code}</small>
                              )}
                            </td>
                            <td className="fw-semibold text-dark">
                              Rack {r.rack_code} &bull; Shelf {r.shelf_code}
                            </td>
                            <td className="text-center">
                              <span className="badge bg-light text-dark border">
                                {r.copies_stored || 0} / {r.capacity || r.capacity_books || 100}
                              </span>
                            </td>
                            <td className="text-end">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                title="View Rack Details"
                                onClick={() =>
                                  navigate(`/admin/library/details/rack/${encodeParam(r.id)}`)
                                }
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

                {renderPaginationFooter({
                  total: totalRacks,
                  page: safeRackPage,
                  limit: rackLimit,
                  onPageChange: setRackPage,
                  onLimitChange: setRackLimit,
                  label: 'racks',
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 4: TAXONOMY (CATEGORIES, AUTHORS, PUBLISHERS) */}
      {activeTab === 'taxonomy' && (
        <div className="row g-3">
          {/* Categories */}
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Book Categories ({categories.length})</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateCategory} className="row g-2 mb-3 align-items-end">
                  <div className="col-4">
                    <label className="form-label small fw-semibold mb-1">
                      Code <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Code"
                      required
                      value={categoryForm.category_code}
                      onChange={(e) => setCategoryForm({ ...categoryForm, category_code: e.target.value })}
                    />
                  </div>
                  <div className="col-5">
                    <label className="form-label small fw-semibold mb-1">
                      Category Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Category Name"
                      required
                      value={categoryForm.category_name}
                      onChange={(e) => setCategoryForm({ ...categoryForm, category_name: e.target.value })}
                    />
                  </div>
                  <div className="col-3">
                    <button type="submit" className="btn btn-primary btn-sm w-100">
                      Add
                    </button>
                  </div>
                </form>
                <ul className="list-group list-group-flush">
                  {categories.map((c) => (
                    <li key={c.id} className="list-group-item d-flex justify-content-between align-items-center px-0">
                      <div>
                        <span className="fw-semibold">{c.category_name}</span>{' '}
                        <span className="badge bg-light text-dark border">{c.category_code}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary py-0 px-2"
                        title="View Details"
                        onClick={() => navigate(`/admin/library/details/category/${encodeParam(c.id)}`)}
                      >
                        <i className="ti ti-eye"></i>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Authors */}
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Authors ({authors.length})</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreateAuthor} className="row g-2 mb-3 align-items-end">
                  <div className="col-9">
                    <label className="form-label small fw-semibold mb-1">
                      Author Full Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Author Full Name"
                      required
                      value={authorForm.author_name}
                      onChange={(e) => setAuthorForm({ ...authorForm, author_name: e.target.value })}
                    />
                  </div>
                  <div className="col-3">
                    <button type="submit" className="btn btn-primary btn-sm w-100">
                      Add
                    </button>
                  </div>
                </form>
                <ul className="list-group list-group-flush">
                  {authors.map((a) => (
                    <li key={a.id} className="list-group-item d-flex justify-content-between align-items-center px-0">
                      <span>{a.author_name}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary py-0 px-2"
                        title="View Details"
                        onClick={() => navigate(`/admin/library/details/author/${encodeParam(a.id)}`)}
                      >
                        <i className="ti ti-eye"></i>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Publishers */}
          <div className="col-lg-4">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Publishers ({publishers.length})</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreatePublisher} className="row g-2 mb-3 align-items-end">
                  <div className="col-9">
                    <label className="form-label small fw-semibold mb-1">
                      Publisher Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Publisher Name"
                      required
                      value={publisherForm.publisher_name}
                      onChange={(e) => setPublisherForm({ ...publisherForm, publisher_name: e.target.value })}
                    />
                  </div>
                  <div className="col-3">
                    <button type="submit" className="btn btn-primary btn-sm w-100">
                      Add
                    </button>
                  </div>
                </form>
                <ul className="list-group list-group-flush">
                  {publishers.map((p) => (
                    <li key={p.id} className="list-group-item d-flex justify-content-between align-items-center px-0">
                      <span>{p.publisher_name}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary py-0 px-2"
                        title="View Details"
                        onClick={() => navigate(`/admin/library/details/publisher/${encodeParam(p.id)}`)}
                      >
                        <i className="ti ti-eye"></i>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: BORROWING POLICIES & TENANT GOVERNANCE */}
      {activeTab === 'policies' && (
        <div className="row g-3">
          <div className="col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Role-Based Borrowing &amp; Fine Policies</h5>
              </div>
              <div className="card-body">
                <form onSubmit={handleCreatePolicy} className="row g-2 mb-3">
                  <div className="col-md-4">
                    <label className="form-label small fw-semibold">
                      Policy Name <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      required
                      value={policyForm.policy_name}
                      onChange={(e) => setPolicyForm({ ...policyForm, policy_name: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">
                      Member Type <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select form-select-sm"
                      required
                      value={policyForm.member_type || schemaOptions.memberTypes[0] || ''}
                      onChange={(e) => setPolicyForm({ ...policyForm, member_type: e.target.value })}
                    >
                      {schemaOptions.memberTypes.map((mt) => (
                        <option key={mt} value={mt}>
                          {mt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-semibold">Max Books</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      value={policyForm.max_books_allowed}
                      onChange={(e) => setPolicyForm({ ...policyForm, max_books_allowed: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Max Loan Days</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      value={policyForm.max_loan_days}
                      onChange={(e) => setPolicyForm({ ...policyForm, max_loan_days: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Fine / Day (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control form-control-sm"
                      value={policyForm.fine_per_day}
                      onChange={(e) => setPolicyForm({ ...policyForm, fine_per_day: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Grace Days</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      value={policyForm.overdue_grace_days}
                      onChange={(e) => setPolicyForm({ ...policyForm, overdue_grace_days: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-semibold">Max Renewals</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      value={policyForm.max_renewals}
                      onChange={(e) => setPolicyForm({ ...policyForm, max_renewals: e.target.value })}
                    />
                  </div>
                  <div className="col-md-3 d-flex align-items-end">
                    <button type="submit" className="btn btn-primary btn-sm w-100">
                      Add Policy
                    </button>
                  </div>
                </form>

                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted text-uppercase">
                        <th>Policy</th>
                        <th>Role</th>
                        <th>Quota / Days</th>
                        <th>Renewals</th>
                        <th>Fine / Day</th>
                        <th className="text-end">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {policies.map((p) => (
                        <tr key={p.id}>
                          <td className="fw-bold">{p.policy_name}</td>
                          <td>
                            <span className="badge bg-info-transparent text-info">{p.member_type}</span>
                          </td>
                          <td>
                            {p.max_books_allowed} Books &bull; {p.max_loan_days} Days
                          </td>
                          <td>
                            {p.max_renewals}x ({p.renewal_days}d)
                          </td>
                          <td className="fw-semibold text-danger">₹{p.fine_per_day}/day</td>
                          <td className="text-end">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary"
                              title="View Details"
                              onClick={() => navigate(`/admin/library/details/policy/${encodeParam(p.id)}`)}
                            >
                              <i className="ti ti-eye"></i>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-5">
            {settings && (
              <div className="card border-0 shadow-sm">
                <div className="card-header bg-white border-bottom py-3">
                  <h5 className="card-title mb-0 fw-bold">Tenant Library Governance</h5>
                </div>
                <div className="card-body">
                  <form onSubmit={handleSaveSettings}>
                    <div className="row g-2 mb-2">
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Accession Prefix</label>
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          value={settings.accession_prefix ?? ''}
                          onChange={(e) => setSettings({ ...settings, accession_prefix: e.target.value })}
                        />
                      </div>
                      <div className="col-6">
                        <label className="form-label small fw-semibold">Hold Expiry (Hours)</label>
                        <input
                          type="number"
                          className="form-control form-control-sm"
                          value={settings.reservation_hold_hours ?? ''}
                          onChange={(e) => setSettings({ ...settings, reservation_hold_hours: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold">Library Fine Fee Component</label>
                      <select
                        className="form-select form-select-sm"
                        value={settings.library_fine_fee_component_id || ''}
                        onChange={(e) =>
                          setSettings({ ...settings, library_fine_fee_component_id: e.target.value || null })
                        }
                      >
                        <option value="">Default General Fee Ledger</option>
                        {feeComponents.map((fc) => (
                          <option key={fc.id} value={fc.id}>
                            {fc.name || fc.component_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {[
                      { key: 'exclude_holidays_in_fine', label: 'Exclude School Holidays when calculating Overdue Fines' },
                      { key: 'exclude_weekends_in_fine', label: 'Exclude Weekends when calculating Overdue Fines' },
                      { key: 'auto_create_student_fee_invoice', label: 'Auto-create 1:1 Fee Invoice for Student Library Fines' },
                      { key: 'enforce_no_dues_on_tc', label: 'Block Student Transfer Certificate (TC) if Library Dues Pending' },
                      { key: 'enforce_no_dues_on_staff_exit', label: 'Block Staff Relieving if Library Dues Pending' },
                    ].map((chk) => (
                      <div className="form-check mb-2" key={chk.key}>
                        <input
                          type="checkbox"
                          className="form-check-input"
                          id={chk.key}
                          checked={Boolean(settings[chk.key])}
                          onChange={(e) => setSettings({ ...settings, [chk.key]: e.target.checked ? 1 : 0 })}
                        />
                        <label className="form-check-label small" htmlFor={chk.key}>
                          {chk.label}
                        </label>
                      </div>
                    ))}
                    <button type="submit" className="btn btn-primary btn-sm w-100 mt-2">
                      Save Governance Settings
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LibraryCatalogAndCopies;
