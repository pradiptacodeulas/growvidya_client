import React, { useEffect, useState, useCallback, useRef } from 'react';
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
  updateLibraryCategoryApi,
  deleteLibraryCategoryApi,
  fetchLibraryAuthorsApi,
  createLibraryAuthorApi,
  updateLibraryAuthorApi,
  deleteLibraryAuthorApi,
  fetchLibraryPublishersApi,
  createLibraryPublisherApi,
  updateLibraryPublisherApi,
  deleteLibraryPublisherApi,
  fetchLibraryBooksApi,
  createLibraryBookApi,
  deleteLibraryBookApi,
  fetchBookCopiesApi,
  createBookCopyApi,
  deleteBookCopyApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi, fetchSubjectsApi } from '../../../api/adminAcademic.api';
import { fetchTeachersApi } from '../../../api/adminTeacher.api';
import { fetchStaffApi } from '../../../api/adminStaff.api';
import adminFeesApi from '../../../api/adminFees.api';
import { encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const VALID_CATALOG_TABS = ['libraries', 'taxonomy', 'books', 'copies', 'policies'];

const resolveCatalogTabFromLocation = (pathname, search, fallbackTab = 'libraries') => {
  if (pathname.includes('/library/copies')) return 'copies';
  if (pathname.includes('/library/policies') || pathname.includes('/library/settings')) return 'policies';
  const params = new URLSearchParams(search || '');
  const queryTab = params.get('tab');
  if (queryTab && VALID_CATALOG_TABS.includes(queryTab)) return queryTab;
  return VALID_CATALOG_TABS.includes(fallbackTab) ? fallbackTab : 'libraries';
};

const LibraryCatalogAndCopies = ({ defaultTab = 'libraries' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = resolveCatalogTabFromLocation(location.pathname, location.search, defaultTab);
  const [loading, setLoading] = useState(false);

  const handleTabSelect = (tabKey) => {
    if (tabKey === 'copies') {
      navigate('/admin/library/copies');
    } else if (tabKey === 'policies') {
      navigate('/admin/library/policies');
    } else if (tabKey === 'libraries') {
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
    countries: [],
    cities: [],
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
  const [teacherList, setTeacherList] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [feeComponents, setFeeComponents] = useState([]);

  // Search filter
  const [searchQuery, setSearchQuery] = useState('');

  // Pagination state for Catalog tables & lists
  const [libPage, setLibPage] = useState(1);
  const [libLimit, setLibLimit] = useState(5);
  const [rackPage, setRackPage] = useState(1);
  const [rackLimit, setRackLimit] = useState(5);
  const [catPage, setCatPage] = useState(1);
  const [catLimit, setCatLimit] = useState(5);
  const [autPage, setAutPage] = useState(1);
  const [autLimit, setAutLimit] = useState(5);
  const [pubPage, setPubPage] = useState(1);
  const [pubLimit, setPubLimit] = useState(5);
  const [bookPage, setBookPage] = useState(1);
  const [bookLimit, setBookLimit] = useState(10);
  const [copyPage, setCopyPage] = useState(1);
  const [copyLimit, setCopyLimit] = useState(10);
  const [polPage, setPolPage] = useState(1);
  const [polLimit, setPolLimit] = useState(5);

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
    member_role_type: '',
    librarian_user_id: '',
    librarian_user_ids: [],
    seating_capacity: '',
    is_default_library: false,
  });
  const [editingLibraryId, setEditingLibraryId] = useState(null);
  const [librarianDropdownOpen, setLibrarianDropdownOpen] = useState(false);
  const [librarianSearch, setLibrarianSearch] = useState('');
  const librarianDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (librarianDropdownRef.current && !librarianDropdownRef.current.contains(e.target)) {
        setLibrarianDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
    ddc_prefix: '',
  });
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);

  const [authorForm, setAuthorForm] = useState({
    author_name: '',
    nationality: '',
  });
  const [editingAuthorId, setEditingAuthorId] = useState(null);
  const [authorModalOpen, setAuthorModalOpen] = useState(false);

  const [publisherForm, setPublisherForm] = useState({
    publisher_name: '',
    city: '',
    website: '',
    contact_email: '',
  });
  const [editingPublisherId, setEditingPublisherId] = useState(null);
  const [publisherModalOpen, setPublisherModalOpen] = useState(false);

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
        tchRes,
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
        fetchTeachersApi({ limit: 500 }).catch(() => ({ data: [] })),
        fetchStaffApi({ limit: 500 }).catch(() => ({ data: [] })),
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
        countries: Array.isArray(opts.countries) ? opts.countries : [],
        cities: Array.isArray(opts.cities) ? opts.cities : [],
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
      setTeacherList(
        Array.isArray(tchRes?.data?.teachers)
          ? tchRes.data.teachers
          : Array.isArray(tchRes?.data)
          ? tchRes.data
          : []
      );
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
      const res = await createBookCopyApi({
        ...copyForm,
        copy_condition: copyForm.copy_condition || schemaOptions.copyConditions[0] || undefined,
      });
      toast.success(res?.message || 'Physical book copy accessioned.');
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
    setLibrarianDropdownOpen(false);
    setLibrarianSearch('');
    setLibraryForm({
      library_code: '',
      library_name: '',
      location_details: '',
      member_role_type: '',
      librarian_user_id: '',
      librarian_user_ids: [],
      seating_capacity: '',
      is_default_library: false,
    });
  };

  const handleEditLibraryClick = (lib) => {
    setEditingLibraryId(lib.id);
    setLibrarianDropdownOpen(false);
    setLibrarianSearch('');
    const existingIds = Array.isArray(lib.librarian_user_ids) && lib.librarian_user_ids.length > 0
      ? lib.librarian_user_ids.map(String)
      : lib.librarian_user_ids_csv
      ? String(lib.librarian_user_ids_csv)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : lib.librarian_user_id
      ? [String(lib.librarian_user_id)]
      : [];
    setLibraryForm({
      library_code: lib.library_code || '',
      library_name: lib.library_name || '',
      location_details: lib.building_floor || lib.location_details || '',
      member_role_type:
        lib.librarian_role_type ||
        lib.member_role_type ||
        (existingIds.length > 0 ? 'STAFF' : ''),
      librarian_user_id: existingIds[0] || '',
      librarian_user_ids: existingIds,
      seating_capacity:
        lib.seating_capacity !== undefined && lib.seating_capacity !== null
          ? String(lib.seating_capacity)
          : '0',
      is_default_library: Number(lib.is_default_library) === 1 || lib.is_default_library === true,
    });
  };

  const handleToggleLibrarianId = (idVal) => {
    const idStr = String(idVal);
    setLibraryForm((prev) => {
      const current = Array.isArray(prev.librarian_user_ids) ? prev.librarian_user_ids : [];
      const exists = current.includes(idStr);
      const nextIds = exists ? current.filter((x) => x !== idStr) : [...current, idStr];
      return {
        ...prev,
        librarian_user_ids: nextIds,
        librarian_user_id: nextIds[0] || '',
      };
    });
  };

  const handleCreateLibrary = async (e) => {
    e.preventDefault();
    try {
      const selectedIds = Array.isArray(libraryForm.librarian_user_ids)
        ? libraryForm.librarian_user_ids.map(Number).filter(Boolean)
        : [];
      const payload = {
        ...libraryForm,
        building_floor: libraryForm.location_details,
        librarian_role_type: libraryForm.member_role_type || null,
        librarian_user_id:
          libraryForm.member_role_type && selectedIds.length > 0 ? selectedIds[0] : null,
        librarian_user_ids:
          libraryForm.member_role_type && selectedIds.length > 0 ? selectedIds : [],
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

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCategoryForm({ category_code: '', category_name: '', parent_id: '', ddc_prefix: '' });
  };

  const handleOpenAddCategoryModal = () => {
    resetCategoryForm();
    setCategoryModalOpen(true);
  };

  const handleCloseCategoryModal = () => {
    setCategoryModalOpen(false);
    resetCategoryForm();
  };

  const handleEditCategoryClick = (cat) => {
    setEditingCategoryId(cat.id);
    setCategoryForm({
      category_code: cat.category_code || '',
      category_name: cat.category_name || '',
      parent_id: cat.parent_id ? String(cat.parent_id) : '',
      ddc_prefix: cat.ddc_prefix || cat.ddc_code || '',
    });
    setCategoryModalOpen(true);
  };

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...categoryForm,
        ddc_code: categoryForm.ddc_prefix,
      };
      if (editingCategoryId) {
        await updateLibraryCategoryApi(editingCategoryId, payload);
        toast.success('Library category updated.');
      } else {
        await createLibraryCategoryApi(payload);
        toast.success('Library category created.');
      }
      handleCloseCategoryModal();
      loadData();
    } catch (err) {
      toast.error(err?.message || `Failed to ${editingCategoryId ? 'update' : 'create'} category.`);
    }
  };

  const resolveCountryId = (val) => {
    if (val === undefined || val === null || val === '') return '';
    const byId = schemaOptions.countries.find((c) => String(c.id) === String(val));
    if (byId) return String(byId.id);
    const byName = schemaOptions.countries.find(
      (c) => String(c.name || c.country_name || '').toLowerCase() === String(val).trim().toLowerCase()
    );
    return byName ? String(byName.id) : String(val);
  };

  const resolveCountryName = (aut) => {
    if (!aut) return '';
    if (aut.country_name && isNaN(Number(aut.country_name))) return aut.country_name;
    const raw = aut.country_id ?? aut.nationality;
    if (!raw) return '';
    const match = schemaOptions.countries.find((c) => String(c.id) === String(raw));
    return match ? match.name || match.country_name : String(raw);
  };

  const resetAuthorForm = () => {
    setEditingAuthorId(null);
    setAuthorForm({ author_name: '', nationality: '' });
  };

  const handleOpenAddAuthorModal = () => {
    resetAuthorForm();
    setAuthorModalOpen(true);
  };

  const handleCloseAuthorModal = () => {
    setAuthorModalOpen(false);
    resetAuthorForm();
  };

  const handleEditAuthorClick = (aut) => {
    setEditingAuthorId(aut.id);
    setAuthorForm({
      author_name: aut.author_name || '',
      nationality: resolveCountryId(aut.country_id ?? aut.nationality),
    });
    setAuthorModalOpen(true);
  };

  const handleCreateAuthor = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        author_name: authorForm.author_name,
        nationality: authorForm.nationality ? Number(authorForm.nationality) || authorForm.nationality : null,
      };
      if (editingAuthorId) {
        await updateLibraryAuthorApi(editingAuthorId, payload);
        toast.success('Author updated.');
      } else {
        await createLibraryAuthorApi(payload);
        toast.success('Author added.');
      }
      handleCloseAuthorModal();
      loadData();
    } catch (err) {
      toast.error(err?.message || `Failed to ${editingAuthorId ? 'update' : 'create'} author.`);
    }
  };

  const resolveCityId = (val) => {
    if (val === undefined || val === null || val === '') return '';
    const byId = schemaOptions.cities.find((ct) => String(ct.id) === String(val));
    if (byId) return String(byId.id);
    const byName = schemaOptions.cities.find(
      (ct) => String(ct.name || ct.city_name || '').toLowerCase() === String(val).trim().toLowerCase()
    );
    return byName ? String(byName.id) : String(val);
  };

  const resolveCityName = (pub) => {
    if (!pub) return '';
    if (pub.city_name && isNaN(Number(pub.city_name))) return pub.city_name;
    const raw = pub.city_id ?? pub.city;
    if (!raw) return '';
    const match = schemaOptions.cities.find((ct) => String(ct.id) === String(raw));
    return match ? match.name || match.city_name : String(raw);
  };

  const resetPublisherForm = () => {
    setEditingPublisherId(null);
    setPublisherForm({
      publisher_name: '',
      city: '',
      website: '',
      contact_email: '',
    });
  };

  const handleOpenAddPublisherModal = () => {
    resetPublisherForm();
    setPublisherModalOpen(true);
  };

  const handleClosePublisherModal = () => {
    setPublisherModalOpen(false);
    resetPublisherForm();
  };

  const handleEditPublisherClick = (pub) => {
    setEditingPublisherId(pub.id);
    setPublisherForm({
      publisher_name: pub.publisher_name || '',
      city: resolveCityId(pub.city_id ?? pub.city),
      website: pub.website || '',
      contact_email: pub.contact_email || '',
    });
    setPublisherModalOpen(true);
  };

  const handleCreatePublisher = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...publisherForm,
        city: publisherForm.city ? Number(publisherForm.city) || publisherForm.city : null,
      };
      if (editingPublisherId) {
        await updateLibraryPublisherApi(editingPublisherId, payload);
        toast.success('Publisher updated.');
      } else {
        await createLibraryPublisherApi(payload);
        toast.success('Publisher added.');
      }
      handleClosePublisherModal();
      loadData();
    } catch (err) {
      toast.error(err?.message || `Failed to ${editingPublisherId ? 'update' : 'create'} publisher.`);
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

  const renderPaginationFooter = ({
    total,
    page,
    limit,
    onPageChange,
    onLimitChange,
    label = 'records',
    compact = false,
  }) => {
    const safeTotal = Number(total) || 0;
    const totalPages = Math.max(1, Math.ceil(safeTotal / limit));
    const currentPage = Math.min(Math.max(1, page), totalPages);
    const startRecord = safeTotal === 0 ? 0 : (currentPage - 1) * limit + 1;
    const endRecord = Math.min(safeTotal, currentPage * limit);
    const pageRange = getPaginationRange(currentPage, totalPages);

    return (
      <div
        className="gv-pagination-footer"
        style={compact ? { padding: '8px 12px', gap: '8px' } : undefined}
      >
        <div
          className="gv-pagination-info"
          style={compact ? { gap: '8px', fontSize: '12px' } : undefined}
        >
          <span>
            {safeTotal === 0 ? (
              compact ? (
                `0 ${label}`
              ) : (
                `Showing 0 of 0 ${label}`
              )
            ) : compact ? (
              <>
                <strong className="text-dark">{startRecord}</strong>–
                <strong className="text-dark">{endRecord}</strong> of{' '}
                <strong className="text-dark">{safeTotal}</strong>
              </>
            ) : (
              <>
                Showing <strong className="text-dark">{startRecord}</strong>–
                <strong className="text-dark">{endRecord}</strong> of{' '}
                <strong className="text-dark">{safeTotal}</strong> {label}
              </>
            )}
          </span>
          <div
            className="gv-pagination-size-box"
            style={compact ? { padding: '2px 6px', gap: '4px' } : undefined}
          >
            {!compact && <span>Rows:</span>}
            <select
              className="form-select form-select-sm gv-pagination-size-select"
              title="Rows per page"
              style={
                compact
                  ? {
                      minWidth: '52px',
                      height: '24px',
                      minHeight: '24px',
                      fontSize: '11.5px',
                      padding: '1px 22px 1px 6px',
                    }
                  : undefined
              }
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
          <ul className="gv-pagination-list" style={compact ? { gap: '4px' } : undefined}>
            <li>
              <button
                type="button"
                className="gv-pagination-btn"
                style={compact ? { minWidth: '28px', height: '28px', padding: '0 6px' } : undefined}
                disabled={currentPage <= 1}
                title="Previous Page"
                onClick={() => onPageChange(currentPage - 1)}
              >
                <i className={`ti ti-chevron-left${compact ? '' : ' me-1'}`}></i>
                {!compact && 'Prev'}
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
                    style={
                      compact
                        ? { minWidth: '28px', height: '28px', padding: '0 8px', fontSize: '12px' }
                        : undefined
                    }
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
                style={compact ? { minWidth: '28px', height: '28px', padding: '0 6px' } : undefined}
                disabled={currentPage >= totalPages}
                title="Next Page"
                onClick={() => onPageChange(currentPage + 1)}
              >
                {!compact && 'Next'}
                <i className={`ti ti-chevron-right${compact ? '' : ' ms-1'}`}></i>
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
      <ul className="nav nav-tabs nav-tabs gv-module-tabs mb-3" role="tablist">
        {[
          {
            key: 'libraries',
            label: 'Libraries & Racks',
            count: libraries.length,
            icon: 'ti-building-bank',
          },
          {
            key: 'taxonomy',
            label: 'Categories, Authors & Publishers',
            count: categories.length + authors.length + publishers.length,
            icon: 'ti-category',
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
            {(() => {
              const totalBooks = books.length;
              const bookTotalPages = Math.max(1, Math.ceil(totalBooks / bookLimit));
              const safeBookPage = Math.min(Math.max(1, bookPage), bookTotalPages);
              const pagedBooks = books.slice(
                (safeBookPage - 1) * bookLimit,
                safeBookPage * bookLimit
              );

              return (
                <div className="card border-0 shadow-sm">
                  <div className="card-header bg-white border-bottom py-3">
                    <h5 className="card-title mb-0 fw-bold">Bibliographic Titles ({totalBooks})</h5>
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
                          {pagedBooks.length === 0 ? (
                            <tr>
                              <td colSpan="5" className="text-center py-4 text-muted">
                                No books found in catalog. Add a category and book title on the left.
                              </td>
                            </tr>
                          ) : (
                            pagedBooks.map((bk) => (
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
                  {renderPaginationFooter({
                    total: totalBooks,
                    page: safeBookPage,
                    limit: bookLimit,
                    onPageChange: setBookPage,
                    onLimitChange: setBookLimit,
                    label: 'titles',
                  })}
                </div>
              );
            })()}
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
            {(() => {
              const totalCopies = copies.length;
              const copyTotalPages = Math.max(1, Math.ceil(totalCopies / copyLimit));
              const safeCopyPage = Math.min(Math.max(1, copyPage), copyTotalPages);
              const pagedCopies = copies.slice(
                (safeCopyPage - 1) * copyLimit,
                safeCopyPage * copyLimit
              );

              return (
                <div className="card border-0 shadow-sm">
                  <div className="card-header bg-white border-bottom py-3">
                    <h5 className="card-title mb-0 fw-bold">Accession Register ({totalCopies} Copies)</h5>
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
                          {pagedCopies.length === 0 ? (
                            <tr>
                              <td colSpan="6" className="text-center py-4 text-muted">
                                No physical copies accessioned yet.
                              </td>
                            </tr>
                          ) : (
                            pagedCopies.map((cp) => (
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
                  {renderPaginationFooter({
                    total: totalCopies,
                    page: safeCopyPage,
                    limit: copyLimit,
                    onPageChange: setCopyPage,
                    onLimitChange: setCopyLimit,
                    label: 'copies',
                  })}
                </div>
              );
            })()}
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
                      {editingLibraryId && (
                        <small className="text-muted">
                          Updating {libraryForm.library_name || libraryForm.library_code}
                        </small>
                      )}
                    </div>
                  </div>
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

                      <div className={libraryForm.member_role_type ? 'col-sm-4' : 'col-sm-6'}>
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
                      <div className={libraryForm.member_role_type ? 'col-sm-4' : 'col-sm-6'}>
                        <label className="form-label small fw-semibold mb-1">
                          Member Role Type
                        </label>
                        <select
                          className="form-select form-select-sm"
                          value={libraryForm.member_role_type}
                          onChange={(e) => {
                            setLibrarianDropdownOpen(false);
                            setLibrarianSearch('');
                            setLibraryForm({
                              ...libraryForm,
                              member_role_type: e.target.value,
                              librarian_user_id: '',
                              librarian_user_ids: [],
                            });
                          }}
                        >
                          <option value="">Select Role Type</option>
                          {(schemaOptions.memberTypes.filter((mt) =>
                            ['TEACHER', 'STAFF'].includes(mt)
                          ).length > 0
                            ? schemaOptions.memberTypes.filter((mt) =>
                                ['TEACHER', 'STAFF'].includes(mt)
                              )
                            : ['TEACHER', 'STAFF']
                          ).map((roleType) => (
                            <option key={roleType} value={roleType}>
                              {roleType}
                            </option>
                          ))}
                        </select>
                      </div>
                      {Boolean(libraryForm.member_role_type) && (() => {
                        const candidates =
                          libraryForm.member_role_type === 'TEACHER' ? teacherList : staffList;
                        const selectedIds = Array.isArray(libraryForm.librarian_user_ids)
                          ? libraryForm.librarian_user_ids.map(String)
                          : [];
                        const selectedNames = candidates
                          .filter((c) => selectedIds.includes(String(c.id)))
                          .map((c) => `${c.first_name || ''} ${c.last_name || ''}`.trim())
                          .filter(Boolean);
                        const filteredCandidates = candidates.filter((c) => {
                          if (!librarianSearch.trim()) return true;
                          const fullName = `${c.first_name || ''} ${c.last_name || ''}`
                            .toLowerCase();
                          return fullName.includes(librarianSearch.trim().toLowerCase());
                        });

                        return (
                          <div className="col-sm-4 position-relative" ref={librarianDropdownRef}>
                            <label className="form-label small fw-semibold mb-1">
                              Librarian In-Charge
                            </label>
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
                                      libraryForm.member_role_type === 'TEACHER'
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
                                      libraryForm.member_role_type === 'TEACHER'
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
                                        setLibraryForm((prev) => ({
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
                                      const checked = selectedIds.includes(String(item.id));
                                      const fullName = `${item.first_name || ''} ${
                                        item.last_name || ''
                                      }`.trim();
                                      return (
                                        <div
                                          key={item.id}
                                          onClick={() => handleToggleLibrarianId(item.id)}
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
                    </div>
                  </div>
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
      {activeTab === 'taxonomy' && (() => {
        const totalCats = categories.length;
        const catTotalPages = Math.max(1, Math.ceil(totalCats / catLimit));
        const safeCatPage = Math.min(Math.max(1, catPage), catTotalPages);
        const pagedCategories = categories.slice(
          (safeCatPage - 1) * catLimit,
          safeCatPage * catLimit
        );

        const totalAuts = authors.length;
        const autTotalPages = Math.max(1, Math.ceil(totalAuts / autLimit));
        const safeAutPage = Math.min(Math.max(1, autPage), autTotalPages);
        const pagedAuthors = authors.slice(
          (safeAutPage - 1) * autLimit,
          safeAutPage * autLimit
        );

        const totalPubs = publishers.length;
        const pubTotalPages = Math.max(1, Math.ceil(totalPubs / pubLimit));
        const safePubPage = Math.min(Math.max(1, pubPage), pubTotalPages);
        const pagedPublishers = publishers.slice(
          (safePubPage - 1) * pubLimit,
          safePubPage * pubLimit
        );

        return (
          <>
            <div className="row g-3">
              {/* 1. BOOK CATEGORIES TABLE */}
              <div className="col-12">
                <div className="card border-0 shadow-sm mb-0">
                  <div className="card-header bg-white border-bottom py-3 px-3 d-flex align-items-center justify-content-between">
                    <div className="d-flex align-items-center gap-2">
                      <span className="avatar avatar-sm bg-primary-transparent text-primary rounded">
                        <i className="ti ti-category fs-16"></i>
                      </span>
                      <h5 className="card-title mb-0 fw-bold">
                        Book Categories ({totalCats})
                      </h5>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary d-inline-flex align-items-center"
                      onClick={handleOpenAddCategoryModal}
                    >
                      <i className="ti ti-plus me-1"></i>Add Category
                    </button>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr className="small text-muted text-uppercase">
                          <th>Category Code</th>
                          <th>Category Name</th>
                          <th className="text-center">DDC Prefix</th>
                          <th className="text-center">Linked Books</th>
                          <th className="text-end">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedCategories.length === 0 ? (
                          <tr>
                            <td colSpan="5" className="text-center py-4 text-muted">
                              No categories configured yet.
                            </td>
                          </tr>
                        ) : (
                          pagedCategories.map((c) => {
                            const ddcVal = c.ddc_prefix || c.ddc_code;
                            return (
                              <tr key={c.id}>
                                <td>
                                  <span className="badge bg-light text-dark border">
                                    {c.category_code}
                                  </span>
                                </td>
                                <td className="fw-semibold text-dark">{c.category_name}</td>
                                <td className="text-center">
                                  {ddcVal ? (
                                    <span className="badge bg-info-transparent text-info">
                                      {ddcVal}
                                    </span>
                                  ) : (
                                    <span className="text-muted small">-</span>
                                  )}
                                </td>
                                <td className="text-center">
                                  <span className="badge bg-light text-dark border">
                                    {c.total_books ?? 0}
                                  </span>
                                </td>
                                <td className="text-end">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    title="Edit Category"
                                    onClick={() => handleEditCategoryClick(c)}
                                  >
                                    <i className="ti ti-edit"></i>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderPaginationFooter({
                    total: totalCats,
                    page: safeCatPage,
                    limit: catLimit,
                    onPageChange: setCatPage,
                    onLimitChange: setCatLimit,
                    label: 'categories',
                  })}
                </div>
              </div>

              {/* 2. AUTHORS TABLE */}
              <div className="col-12">
                <div className="card border-0 shadow-sm mb-0">
                  <div className="card-header bg-white border-bottom py-3 px-3 d-flex align-items-center justify-content-between">
                    <div className="d-flex align-items-center gap-2">
                      <span className="avatar avatar-sm bg-info-transparent text-info rounded">
                        <i className="ti ti-user-edit fs-16"></i>
                      </span>
                      <h5 className="card-title mb-0 fw-bold">Authors ({totalAuts})</h5>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary d-inline-flex align-items-center"
                      onClick={handleOpenAddAuthorModal}
                    >
                      <i className="ti ti-plus me-1"></i>Add Author
                    </button>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr className="small text-muted text-uppercase">
                          <th>Author Name</th>
                          <th>Country / Nationality</th>
                          <th className="text-center">Linked Books</th>
                          <th className="text-end">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedAuthors.length === 0 ? (
                          <tr>
                            <td colSpan="4" className="text-center py-4 text-muted">
                              No authors added yet.
                            </td>
                          </tr>
                        ) : (
                          pagedAuthors.map((a) => {
                            const countryLabel = resolveCountryName(a);
                            return (
                              <tr key={a.id}>
                                <td className="fw-semibold text-dark">{a.author_name}</td>
                                <td>
                                  {countryLabel ? (
                                    <span className="badge bg-light text-dark border">
                                      <i className="ti ti-world me-1 text-muted"></i>
                                      {countryLabel}
                                    </span>
                                  ) : (
                                    <span className="text-muted small">-</span>
                                  )}
                                </td>
                                <td className="text-center">
                                  <span className="badge bg-light text-dark border">
                                    {a.books_count ?? 0}
                                  </span>
                                </td>
                                <td className="text-end">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    title="Edit Author"
                                    onClick={() => handleEditAuthorClick(a)}
                                  >
                                    <i className="ti ti-edit"></i>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderPaginationFooter({
                    total: totalAuts,
                    page: safeAutPage,
                    limit: autLimit,
                    onPageChange: setAutPage,
                    onLimitChange: setAutLimit,
                    label: 'authors',
                  })}
                </div>
              </div>

              {/* 3. PUBLISHERS TABLE */}
              <div className="col-12">
                <div className="card border-0 shadow-sm mb-0">
                  <div className="card-header bg-white border-bottom py-3 px-3 d-flex align-items-center justify-content-between">
                    <div className="d-flex align-items-center gap-2">
                      <span className="avatar avatar-sm bg-success-transparent text-success rounded">
                        <i className="ti ti-building fs-16"></i>
                      </span>
                      <h5 className="card-title mb-0 fw-bold">Publishers ({totalPubs})</h5>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary d-inline-flex align-items-center"
                      onClick={handleOpenAddPublisherModal}
                    >
                      <i className="ti ti-plus me-1"></i>Add Publisher
                    </button>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr className="small text-muted text-uppercase">
                          <th>Publisher Name</th>
                          <th>City</th>
                          <th>Contact Email</th>
                          <th>Website</th>
                          <th className="text-center">Linked Books</th>
                          <th className="text-end">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedPublishers.length === 0 ? (
                          <tr>
                            <td colSpan="6" className="text-center py-4 text-muted">
                              No publishers added yet.
                            </td>
                          </tr>
                        ) : (
                          pagedPublishers.map((p) => {
                            const cityLabel = resolveCityName(p);
                            return (
                              <tr key={p.id}>
                                <td className="fw-semibold text-dark">{p.publisher_name}</td>
                                <td>
                                  {cityLabel ? (
                                    <span className="badge bg-light text-dark border">
                                      <i className="ti ti-map-pin me-1 text-muted"></i>
                                      {cityLabel}
                                    </span>
                                  ) : (
                                    <span className="text-muted small">-</span>
                                  )}
                                </td>
                                <td className="small">
                                  {p.contact_email ? (
                                    <span className="text-dark">{p.contact_email}</span>
                                  ) : (
                                    <span className="text-muted">-</span>
                                  )}
                                </td>
                                <td className="small">
                                  {p.website ? (
                                    <span className="text-muted">{p.website}</span>
                                  ) : (
                                    <span className="text-muted">-</span>
                                  )}
                                </td>
                                <td className="text-center">
                                  <span className="badge bg-light text-dark border">
                                    {p.books_count ?? 0}
                                  </span>
                                </td>
                                <td className="text-end">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    title="Edit Publisher"
                                    onClick={() => handleEditPublisherClick(p)}
                                  >
                                    <i className="ti ti-edit"></i>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderPaginationFooter({
                    total: totalPubs,
                    page: safePubPage,
                    limit: pubLimit,
                    onPageChange: setPubPage,
                    onLimitChange: setPubLimit,
                    label: 'publishers',
                  })}
                </div>
              </div>
            </div>

            {/* MODAL 1: ADD / EDIT BOOK CATEGORY */}
            {categoryModalOpen && (
              <div
                className="modal fade show d-block"
                tabIndex="-1"
                role="dialog"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', zIndex: 1055 }}
                onClick={handleCloseCategoryModal}
              >
                <div
                  className="modal-dialog modal-dialog-centered"
                  role="document"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
                    <div className="modal-header bg-white border-bottom py-3 px-4">
                      <div className="d-flex align-items-center gap-2">
                        <span className="avatar avatar-sm bg-primary-transparent text-primary rounded">
                          <i className={`ti ${editingCategoryId ? 'ti-edit' : 'ti-category'} fs-16`}></i>
                        </span>
                        <h5 className="modal-title fw-bold text-dark mb-0">
                          {editingCategoryId ? 'Edit Book Category' : 'Add Book Category'}
                        </h5>
                      </div>
                      <button
                        type="button"
                        className="btn-close"
                        aria-label="Close"
                        onClick={handleCloseCategoryModal}
                      ></button>
                    </div>
                    <form onSubmit={handleCreateCategory}>
                      <div className="modal-body p-4">
                        <div className="row g-3">
                          <div className="col-sm-5">
                            <label className="form-label small fw-semibold mb-1">
                              Category Code <span className="text-danger">*</span>
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="e.g. SCI"
                              required
                              value={categoryForm.category_code}
                              onChange={(e) =>
                                setCategoryForm({
                                  ...categoryForm,
                                  category_code: e.target.value.toUpperCase(),
                                })
                              }
                            />
                          </div>
                          <div className="col-sm-7">
                            <label className="form-label small fw-semibold mb-1">DDC Prefix</label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="e.g. 500 or 820"
                              value={categoryForm.ddc_prefix}
                              onChange={(e) =>
                                setCategoryForm({ ...categoryForm, ddc_prefix: e.target.value })
                              }
                            />
                          </div>
                          <div className="col-12">
                            <label className="form-label small fw-semibold mb-1">
                              Category Name <span className="text-danger">*</span>
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Category Name"
                              required
                              value={categoryForm.category_name}
                              onChange={(e) =>
                                setCategoryForm({ ...categoryForm, category_name: e.target.value })
                              }
                            />
                          </div>
                        </div>
                      </div>
                      <div className="modal-footer bg-light border-top py-2 px-4 d-flex justify-content-end gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={handleCloseCategoryModal}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="btn btn-sm btn-primary px-3">
                          <i className={`ti ${editingCategoryId ? 'ti-device-floppy' : 'ti-plus'} me-1`}></i>
                          {editingCategoryId ? 'Update Category' : 'Add Category'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* MODAL 2: ADD / EDIT AUTHOR */}
            {authorModalOpen && (
              <div
                className="modal fade show d-block"
                tabIndex="-1"
                role="dialog"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', zIndex: 1055 }}
                onClick={handleCloseAuthorModal}
              >
                <div
                  className="modal-dialog modal-dialog-centered"
                  role="document"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
                    <div className="modal-header bg-white border-bottom py-3 px-4">
                      <div className="d-flex align-items-center gap-2">
                        <span className="avatar avatar-sm bg-info-transparent text-info rounded">
                          <i className={`ti ${editingAuthorId ? 'ti-edit' : 'ti-user-edit'} fs-16`}></i>
                        </span>
                        <h5 className="modal-title fw-bold text-dark mb-0">
                          {editingAuthorId ? 'Edit Author' : 'Add Author'}
                        </h5>
                      </div>
                      <button
                        type="button"
                        className="btn-close"
                        aria-label="Close"
                        onClick={handleCloseAuthorModal}
                      ></button>
                    </div>
                    <form onSubmit={handleCreateAuthor}>
                      <div className="modal-body p-4">
                        <div className="row g-3">
                          <div className="col-12">
                            <label className="form-label small fw-semibold mb-1">
                              Author Full Name <span className="text-danger">*</span>
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Author Full Name"
                              required
                              value={authorForm.author_name}
                              onChange={(e) =>
                                setAuthorForm({ ...authorForm, author_name: e.target.value })
                              }
                            />
                          </div>
                          <div className="col-12">
                            <label className="form-label small fw-semibold mb-1">
                              Country / Nationality
                            </label>
                            <select
                              className="form-select form-select-sm"
                              value={authorForm.nationality}
                              onChange={(e) =>
                                setAuthorForm({ ...authorForm, nationality: e.target.value })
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
                        </div>
                      </div>
                      <div className="modal-footer bg-light border-top py-2 px-4 d-flex justify-content-end gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={handleCloseAuthorModal}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="btn btn-sm btn-primary px-3">
                          <i className={`ti ${editingAuthorId ? 'ti-device-floppy' : 'ti-plus'} me-1`}></i>
                          {editingAuthorId ? 'Update Author' : 'Add Author'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* MODAL 3: ADD / EDIT PUBLISHER */}
            {publisherModalOpen && (
              <div
                className="modal fade show d-block"
                tabIndex="-1"
                role="dialog"
                style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', zIndex: 1055 }}
                onClick={handleClosePublisherModal}
              >
                <div
                  className="modal-dialog modal-dialog-centered"
                  role="document"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '14px' }}>
                    <div className="modal-header bg-white border-bottom py-3 px-4">
                      <div className="d-flex align-items-center gap-2">
                        <span className="avatar avatar-sm bg-success-transparent text-success rounded">
                          <i className={`ti ${editingPublisherId ? 'ti-edit' : 'ti-building'} fs-16`}></i>
                        </span>
                        <h5 className="modal-title fw-bold text-dark mb-0">
                          {editingPublisherId ? 'Edit Publisher' : 'Add Publisher'}
                        </h5>
                      </div>
                      <button
                        type="button"
                        className="btn-close"
                        aria-label="Close"
                        onClick={handleClosePublisherModal}
                      ></button>
                    </div>
                    <form onSubmit={handleCreatePublisher}>
                      <div className="modal-body p-4">
                        <div className="row g-3">
                          <div className="col-sm-7">
                            <label className="form-label small fw-semibold mb-1">
                              Publisher Name <span className="text-danger">*</span>
                            </label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Publisher Name"
                              required
                              value={publisherForm.publisher_name}
                              onChange={(e) =>
                                setPublisherForm({
                                  ...publisherForm,
                                  publisher_name: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="col-sm-5">
                            <label className="form-label small fw-semibold mb-1">City</label>
                            <select
                              className="form-select form-select-sm"
                              value={publisherForm.city}
                              onChange={(e) =>
                                setPublisherForm({ ...publisherForm, city: e.target.value })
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
                          <div className="col-sm-6">
                            <label className="form-label small fw-semibold mb-1">
                              Contact Email
                            </label>
                            <input
                              type="email"
                              className="form-control form-control-sm"
                              placeholder="Contact Email"
                              value={publisherForm.contact_email}
                              onChange={(e) =>
                                setPublisherForm({
                                  ...publisherForm,
                                  contact_email: e.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="col-sm-6">
                            <label className="form-label small fw-semibold mb-1">Website</label>
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Website URL"
                              value={publisherForm.website}
                              onChange={(e) =>
                                setPublisherForm({ ...publisherForm, website: e.target.value })
                              }
                            />
                          </div>
                        </div>
                      </div>
                      <div className="modal-footer bg-light border-top py-2 px-4 d-flex justify-content-end gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={handleClosePublisherModal}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="btn btn-sm btn-primary px-3">
                          <i className={`ti ${editingPublisherId ? 'ti-device-floppy' : 'ti-plus'} me-1`}></i>
                          {editingPublisherId ? 'Update Publisher' : 'Add Publisher'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            )}
          </>
        );
      })()}

      {/* TAB 5: BORROWING POLICIES & TENANT GOVERNANCE */}
      {activeTab === 'policies' && (
        <div className="row g-3">
          <div className="col-lg-7">
            <div className="card border-0 shadow-sm">
              <div className="card-header bg-white border-bottom py-3">
                <h5 className="card-title mb-0 fw-bold">Role-Based Borrowing &amp; Fine Policies</h5>
              </div>
              <div className="card-body border-bottom bg-light bg-opacity-50 flex-grow-0">
                <form onSubmit={handleCreatePolicy} className="row g-2">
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
              </div>

              {(() => {
                const totalPolicies = policies.length;
                const polTotalPages = Math.max(1, Math.ceil(totalPolicies / polLimit));
                const safePolPage = Math.min(Math.max(1, polPage), polTotalPages);
                const pagedPolicies = policies.slice(
                  (safePolPage - 1) * polLimit,
                  safePolPage * polLimit
                );

                return (
                  <>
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
                          {pagedPolicies.map((p) => (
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
                    {renderPaginationFooter({
                      total: totalPolicies,
                      page: safePolPage,
                      limit: polLimit,
                      onPageChange: setPolPage,
                      onLimitChange: setPolLimit,
                      label: 'policies',
                    })}
                  </>
                );
              })()}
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
