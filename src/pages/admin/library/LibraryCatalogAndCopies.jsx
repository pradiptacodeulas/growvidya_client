import { Fragment, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Pagination,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import Table from 'react-bootstrap/Table';
import { AsyncTypeahead, Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryOptionsApi,
  fetchLibrariesApi,
  fetchRacksShelvesApi,
  fetchLibraryCategoriesApi,
  fetchLibraryAuthorsApi,
  fetchLibraryPublishersApi,
  fetchLibraryBooksApi,
  createLibraryBookApi,
  updateLibraryBookApi,
  deleteLibraryBookApi,
  fetchBookCopiesApi,
  createBookCopyApi,
  updateBookCopyApi,
  deleteBookCopyApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi, fetchSubjectsApi } from '../../../api/adminAcademic.api';
import usePermission from '../../../hooks/usePermission';
import { encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const EMPTY_BOOK_FORM = {
  title: '',
  subtitle: '',
  selected_category: null,
  selected_authors: [],
  selected_publisher: null,
  selected_class: null,
  selected_subject: null,
  isbn_13: '',
  ddc_call_number: '',
  edition: '',
  publication_year: '',
  language: '',
  pages: '',
  price: '',
  // Initial physical stock fields (used when creating a new book)
  quantity: '1',
  selected_library: null,
  selected_rack: null,
  copy_condition: '',
  accession_no: '',
  barcode_code: '',
  is_reference_only: false,
};

const EMPTY_ADD_COPIES_FORM = {
  quantity: '1',
  selected_library: null,
  selected_rack: null,
  copy_condition: '',
  price: '',
  accession_no: '',
  barcode_code: '',
  is_reference_only: false,
};

const EMPTY_EDIT_COPY_FORM = {
  selected_library: null,
  selected_rack: null,
  copy_condition: '',
  availability_status: '',
  price: '',
  rfid_epc: '',
  is_reference_only: false,
};

const parsePaginatedResponse = (res, fallbackPage, fallbackLimit) => {
  const data = res?.data;
  if (data && Array.isArray(data.items)) {
    const pg = data.pagination || {};
    const total = Number(pg.total ?? data.items.length);
    const limit = Number(pg.limit ?? fallbackLimit);
    const page = Number(pg.page ?? fallbackPage);
    const totalPages = Number(pg.totalPages ?? Math.max(1, Math.ceil(total / limit)));
    return { items: data.items, pagination: { total, page, limit, totalPages } };
  }
  const items = Array.isArray(data) ? data : [];
  return {
    items,
    pagination: {
      total: items.length,
      page: 1,
      limit: fallbackLimit,
      totalPages: Math.max(1, Math.ceil(items.length / fallbackLimit)),
    },
  };
};

const extractArray = (res) => {
  if (res?.data && Array.isArray(res.data.items)) return res.data.items;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res)) return res;
  return [];
};

/**
 * Mirrors server-side Option A sequential code logic for live preview.
 */
const previewSequentialCodes = (rawStart, rawQty) => {
  const clean = String(rawStart || '').trim().toUpperCase();
  const qty = Math.max(1, Math.min(500, Number.parseInt(rawQty, 10) || 1));
  if (!clean) return '';
  if (qty === 1) return clean;

  const match = clean.match(/^(.*?)(\d+)$/);
  const makeCode = (idx) => {
    if (match) {
      const prefix = match[1];
      const numStr = match[2];
      const startNum = BigInt(numStr);
      return `${prefix}${(startNum + BigInt(idx)).toString().padStart(numStr.length, '0')}`;
    }
    return `${clean}-${idx + 1}`;
  };

  if (qty <= 4) {
    return Array.from({ length: qty }, (_, i) => makeCode(i)).join(', ');
  }
  return `${makeCode(0)}, ${makeCode(1)}, ${makeCode(2)} ... ${makeCode(qty - 1)} (${qty} copies)`;
};

const getAvailabilityBadgeBg = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'AVAILABLE':
      return 'success';
    case 'ISSUED':
      return 'primary';
    case 'RESERVED_HOLD':
      return 'info';
    case 'UNDER_REPAIR':
      return 'warning';
    case 'LOST':
    case 'WEEDED':
      return 'danger';
    default:
      return 'secondary';
  }
};

const formatLibraryOption = (lib) => ({
  id: String(lib.id),
  label: `${lib.library_name} (${lib.library_code})${
    lib.branch_name ? ` — ${lib.branch_name}` : ''
  }${Number(lib.is_default_library) === 1 ? ' ★' : ''}`,
  is_default_library: Number(lib.is_default_library) === 1,
});

const formatRackOption = (rack) => ({
  id: String(rack.id),
  label: `${rack.rack_code} / ${rack.shelf_code || rack.shelf_label}${
    rack.branch_name ? ` — ${rack.branch_name}` : ''
  }`,
});

const formatCategoryOption = (cat) => ({
  id: String(cat.id),
  label: `${cat.category_name} (${cat.category_code})${
    cat.branch_name ? ` — ${cat.branch_name}` : ''
  }`,
});

const formatAuthorOption = (aut) => ({
  id: String(aut.id),
  label: `${aut.author_name || `Author #${aut.id}`}${
    aut.branch_name ? ` — ${aut.branch_name}` : ''
  }`,
});

const formatPublisherOption = (pub) => ({
  id: String(pub.id),
  label: `${pub.publisher_name || `Publisher #${pub.id}`}${
    pub.branch_name ? ` — ${pub.branch_name}` : ''
  }`,
});

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
};

const LibraryCatalogAndCopies = () => {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth || {});
  const { can, isSuperAdmin } = usePermission();

  const isMultiBranch =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple';
  const [activeBranchId, setActiveBranchId] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all'
  );
  const isAllBranchesView =
    isMultiBranch && isSuperAdmin && (!activeBranchId || activeBranchId === 'all');

  // Granular RBAC
  const canAddBook = can('library/catalog', 'add');
  const canEditBook = can('library/catalog', 'edit');
  const canDeleteBook = can('library/catalog', 'delete');
  const canAddCopy = can('library/copies', 'add') || canAddBook;
  const canEditCopy = can('library/copies', 'edit') || canEditBook;
  const canDeleteCopy = can('library/copies', 'delete') || canDeleteBook;

  // Main books table state
  const [books, setBooks] = useState([]);
  const [bookPagination, setBookPagination] = useState(EMPTY_PAGINATION);
  const [booksLoading, setBooksLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Server-side search & toolbar filters
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState(null);
  const [filterLibrary, setFilterLibrary] = useState(null);
  const [bookPage, setBookPage] = useState(1);
  const [bookLimit, setBookLimit] = useState(10);

  // Expanded book physical copies state (keyed by bookId)
  const [expandedBookIds, setExpandedBookIds] = useState([]);
  const [copiesByBook, setCopiesByBook] = useState({});
  const [branchVersion, setBranchVersion] = useState(0);

  // Dynamic ENUM schema options & school-level academic lists
  const [copyConditions, setCopyConditions] = useState([]);
  const [availabilityStatuses, setAvailabilityStatuses] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [defaultLibraryOpt, setDefaultLibraryOpt] = useState(null);

  // AsyncTypeahead search option caches (toolbar filters separated from modals)
  const [filterCategoryOptions, setFilterCategoryOptions] = useState([]);
  const [filterCategorySearching, setFilterCategorySearching] = useState(false);

  const [filterLibraryOptions, setFilterLibraryOptions] = useState([]);
  const [filterLibrarySearching, setFilterLibrarySearching] = useState(false);

  const [modalCategoryOptions, setModalCategoryOptions] = useState([]);
  const [modalCategorySearching, setModalCategorySearching] = useState(false);

  const [authorOptions, setAuthorOptions] = useState([]);
  const [authorSearching, setAuthorSearching] = useState(false);

  const [publisherOptions, setPublisherOptions] = useState([]);
  const [publisherSearching, setPublisherSearching] = useState(false);

  const [modalLibraryOptions, setModalLibraryOptions] = useState([]);
  const [modalLibrarySearching, setModalLibrarySearching] = useState(false);

  const [rackOptions, setRackOptions] = useState([]);
  const [rackSearching, setRackSearching] = useState(false);

  // Modal 1: Add / Edit Book
  const [showBookModal, setShowBookModal] = useState(false);
  const [editingBookId, setEditingBookId] = useState(null);
  const [bookForm, setBookForm] = useState(EMPTY_BOOK_FORM);
  const [savingBook, setSavingBook] = useState(false);

  // Modal 2: Add More Copies to an existing book
  const [addCopiesTarget, setAddCopiesTarget] = useState(null);
  const [addCopiesForm, setAddCopiesForm] = useState(EMPTY_ADD_COPIES_FORM);
  const [savingCopies, setSavingCopies] = useState(false);

  // Modal 3: Edit a single physical copy
  const [editCopyTarget, setEditCopyTarget] = useState(null);
  const [editCopyForm, setEditCopyForm] = useState(EMPTY_EDIT_COPY_FORM);
  const [savingCopyEdit, setSavingCopyEdit] = useState(false);

  // Modal 4: Shared Delete Confirmation (book or copy)
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Request sequence guards & double-submit refs
  const bookReqSeq = useRef(0);
  const staticLookupReqSeq = useRef(0);
  const copyGlobalSeqRef = useRef(0);
  const copyReqSeqByBookRef = useRef({});
  const filterCatReqSeq = useRef(0);
  const modalCatReqSeq = useRef(0);
  const autReqSeq = useRef(0);
  const pubReqSeq = useRef(0);
  const filterLibReqSeq = useRef(0);
  const modalLibReqSeq = useRef(0);
  const rackReqSeq = useRef(0);
  const clampedBookFetchKeyRef = useRef('');

  const savingBookRef = useRef(false);
  const savingCopiesRef = useRef(false);
  const savingCopyEditRef = useRef(false);
  const deletingRef = useRef(false);

  // Memoized Typeahead options
  const copyConditionOptions = useMemo(
    () => copyConditions.map((c) => ({ id: c, label: c.replace(/_/g, ' ') })),
    [copyConditions]
  );

  const editableAvailabilityOptions = useMemo(
    () =>
      availabilityStatuses
        .filter((s) => s !== 'ISSUED' && s !== 'RESERVED_HOLD')
        .map((s) => ({ id: s, label: s.replace(/_/g, ' ') })),
    [availabilityStatuses]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        id: String(cls.id),
        label: `${cls.class_name || `Class #${cls.id}`}${
          cls.branch_name ? ` — ${cls.branch_name}` : ''
        }`,
      })),
    [classes]
  );

  const filteredSubjectOptions = useMemo(() => {
    const selectedClassId = bookForm.selected_class?.id;
    if (!selectedClassId) return [];
    return subjects
      .filter(
        (sub) =>
          Number(sub.class_id ?? sub.classId ?? sub.class) === Number(selectedClassId)
      )
      .map((sub) => ({
        id: String(sub.id),
        label: `${sub.subject_name || `Subject #${sub.id}`}${
          sub.branch_name ? ` — ${sub.branch_name}` : ''
        }`,
      }));
  }, [subjects, bookForm.selected_class]);

  // Debounce main search input (350ms) without resetting page on mount or trailing whitespace edits
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search) return undefined;
    const t = setTimeout(() => {
      setSearch(trimmed);
      setBookPage(1);
      setExpandedBookIds([]);
      setCopiesByBook({});
      copyReqSeqByBookRef.current = {};
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput, search]);

  // Load schema options + classes/subjects + default branch library
  const loadStaticLookups = useCallback(async () => {
    const seq = ++staticLookupReqSeq.current;
    try {
      const [optResult, clsResult, subResult, libResult] = await Promise.allSettled([
        fetchLibraryOptionsApi(),
        fetchClassesApi({ activeOnly: true }),
        fetchSubjectsApi({ activeOnly: true }),
        fetchLibrariesApi({ page: 1, limit: 25 }),
      ]);
      if (seq !== staticLookupReqSeq.current) return;

      const norm = (arr) =>
        Array.isArray(arr)
          ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)).filter(Boolean)
          : [];

      if (optResult.status === 'fulfilled') {
        const opts = optResult.value?.data || {};
        setCopyConditions(norm(opts.copyConditions));
        setAvailabilityStatuses(norm(opts.availabilityStatuses));
      } else {
        setCopyConditions([]);
        setAvailabilityStatuses([]);
        toast.error(optResult.reason?.message || 'Failed to load library options.');
      }

      setClasses(clsResult.status === 'fulfilled' ? extractArray(clsResult.value) : []);
      setSubjects(subResult.status === 'fulfilled' ? extractArray(subResult.value) : []);

      const libs = libResult.status === 'fulfilled' ? extractArray(libResult.value) : [];
      const formattedLibs = libs.map(formatLibraryOption);
      setFilterLibraryOptions(formattedLibs);
      setModalLibraryOptions(formattedLibs);
      const def = formattedLibs.find((l) => l.is_default_library) || formattedLibs[0] || null;
      setDefaultLibraryOpt(def);
    } catch (err) {
      if (seq !== staticLookupReqSeq.current) return;
      toast.error(err?.message || 'Failed to load library lookups.');
    }
  }, []);

  // Load server-paginated Books
  const loadBooks = useCallback(async () => {
    const seq = ++bookReqSeq.current;
    try {
      setBooksLoading(true);
      setLoadError('');
      const res = await fetchLibraryBooksApi({
        page: bookPage,
        limit: bookLimit,
        search: search || undefined,
        category_id: filterCategory?.id || undefined,
        library_id: filterLibrary?.id || undefined,
      });
      if (seq !== bookReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, bookPage, bookLimit);
      setBooks(items);
      setBookPagination(pagination);
      if (pagination.page !== bookPage) {
        clampedBookFetchKeyRef.current = `${pagination.page}|${bookLimit}|${search}|${
          filterCategory?.id || ''
        }|${filterLibrary?.id || ''}|${branchVersion}`;
        setBookPage(pagination.page);
      }
    } catch (err) {
      if (seq !== bookReqSeq.current) return;
      const msg = err?.message || 'Failed to load books.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === bookReqSeq.current) setBooksLoading(false);
    }
  }, [bookPage, bookLimit, search, filterCategory, filterLibrary, branchVersion]);

  // Load server-paginated physical copies for a specific expanded book
  const loadCopiesForBook = useCallback(
    async (bookId, page = 1, limit = 10) => {
      const nextSeq = ++copyGlobalSeqRef.current;
      copyReqSeqByBookRef.current[bookId] = nextSeq;
      setCopiesByBook((prev) => ({
        ...prev,
        [bookId]: {
          items: prev[bookId]?.items || [],
          pagination: prev[bookId]?.pagination || { total: 0, page, limit, totalPages: 1 },
          loading: true,
          loaded: prev[bookId]?.loaded || false,
        },
      }));
      try {
        const res = await fetchBookCopiesApi({
          book_id: bookId,
          library_id: filterLibrary?.id || undefined,
          page,
          limit,
        });
        if (copyReqSeqByBookRef.current[bookId] !== nextSeq) return;
        const { items, pagination } = parsePaginatedResponse(res, page, limit);
        setCopiesByBook((prev) => ({
          ...prev,
          [bookId]: { items, pagination, loading: false, loaded: true },
        }));
      } catch (err) {
        if (copyReqSeqByBookRef.current[bookId] !== nextSeq) return;
        toast.error(err?.message || 'Failed to load physical copies.');
        setCopiesByBook((prev) => ({
          ...prev,
          [bookId]: {
            items: prev[bookId]?.items || [],
            pagination: prev[bookId]?.pagination || EMPTY_PAGINATION,
            loading: false,
            loaded: prev[bookId]?.loaded || false,
          },
        }));
      }
    },
    [filterLibrary]
  );

  // Initial lookup & books fetch (deferred to satisfy react-hooks/set-state-in-effect)
  useEffect(() => {
    const t = setTimeout(() => {
      loadStaticLookups();
    }, 0);
    return () => clearTimeout(t);
  }, [loadStaticLookups, branchVersion]);

  useEffect(() => {
    const currentKey = `${bookPage}|${bookLimit}|${search}|${filterCategory?.id || ''}|${
      filterLibrary?.id || ''
    }|${branchVersion}`;
    if (clampedBookFetchKeyRef.current && clampedBookFetchKeyRef.current === currentKey) {
      clampedBookFetchKeyRef.current = '';
      return undefined;
    }
    clampedBookFetchKeyRef.current = '';
    const t = setTimeout(() => {
      loadBooks();
    }, 0);
    return () => clearTimeout(t);
  }, [bookPage, bookLimit, search, filterCategory, filterLibrary, branchVersion, loadBooks]);

  // Branch switch handler (resets all caches/rows/filters and bumps branchVersion so React flushes before fetching)
  useEffect(() => {
    const onBranchChanged = () => {
      const nextBranch =
        typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all';
      setActiveBranchId(nextBranch);

      bookReqSeq.current += 1;
      staticLookupReqSeq.current += 1;
      filterCatReqSeq.current += 1;
      modalCatReqSeq.current += 1;
      autReqSeq.current += 1;
      pubReqSeq.current += 1;
      filterLibReqSeq.current += 1;
      modalLibReqSeq.current += 1;
      rackReqSeq.current += 1;
      copyReqSeqByBookRef.current = {};
      clampedBookFetchKeyRef.current = '';

      setShowBookModal(false);
      setEditingBookId(null);
      setBookForm(EMPTY_BOOK_FORM);
      setAddCopiesTarget(null);
      setAddCopiesForm(EMPTY_ADD_COPIES_FORM);
      setEditCopyTarget(null);
      setEditCopyForm(EMPTY_EDIT_COPY_FORM);
      setDeleteTarget(null);

      setBooks([]);
      setBookPagination(EMPTY_PAGINATION);
      setExpandedBookIds([]);
      setCopiesByBook({});

      setFilterCategoryOptions([]);
      setModalCategoryOptions([]);
      setAuthorOptions([]);
      setPublisherOptions([]);
      setFilterLibraryOptions([]);
      setModalLibraryOptions([]);
      setRackOptions([]);
      setRackSearching(false);
      setDefaultLibraryOpt(null);
      setClasses([]);
      setSubjects([]);

      setFilterCategory(null);
      setFilterLibrary(null);
      setSearchInput('');
      setSearch('');
      setBookPage(1);
      setLoadError('');

      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChanged);
    return () => window.removeEventListener('branch_changed', onBranchChanged);
  }, []);

  // AsyncTypeahead server search handlers (fast, 25 rows per lookup)
  const searchFilterCategories = useCallback(async (query = '') => {
    const seq = ++filterCatReqSeq.current;
    try {
      setFilterCategorySearching(true);
      const res = await fetchLibraryCategoriesApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== filterCatReqSeq.current) return;
      setFilterCategoryOptions(extractArray(res).map(formatCategoryOption));
    } catch {
      if (seq === filterCatReqSeq.current) setFilterCategoryOptions([]);
    } finally {
      if (seq === filterCatReqSeq.current) setFilterCategorySearching(false);
    }
  }, []);

  const searchModalCategories = useCallback(async (query = '') => {
    const seq = ++modalCatReqSeq.current;
    try {
      setModalCategorySearching(true);
      const res = await fetchLibraryCategoriesApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== modalCatReqSeq.current) return;
      setModalCategoryOptions(extractArray(res).map(formatCategoryOption));
    } catch {
      if (seq === modalCatReqSeq.current) setModalCategoryOptions([]);
    } finally {
      if (seq === modalCatReqSeq.current) setModalCategorySearching(false);
    }
  }, []);

  const searchAuthors = useCallback(async (query = '') => {
    const seq = ++autReqSeq.current;
    try {
      setAuthorSearching(true);
      const res = await fetchLibraryAuthorsApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== autReqSeq.current) return;
      setAuthorOptions(extractArray(res).map(formatAuthorOption));
    } catch {
      if (seq === autReqSeq.current) setAuthorOptions([]);
    } finally {
      if (seq === autReqSeq.current) setAuthorSearching(false);
    }
  }, []);

  const searchPublishers = useCallback(async (query = '') => {
    const seq = ++pubReqSeq.current;
    try {
      setPublisherSearching(true);
      const res = await fetchLibraryPublishersApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== pubReqSeq.current) return;
      setPublisherOptions(extractArray(res).map(formatPublisherOption));
    } catch {
      if (seq === pubReqSeq.current) setPublisherOptions([]);
    } finally {
      if (seq === pubReqSeq.current) setPublisherSearching(false);
    }
  }, []);

  const searchFilterLibraries = useCallback(async (query = '') => {
    const seq = ++filterLibReqSeq.current;
    try {
      setFilterLibrarySearching(true);
      const res = await fetchLibrariesApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== filterLibReqSeq.current) return;
      setFilterLibraryOptions(extractArray(res).map(formatLibraryOption));
    } catch {
      if (seq === filterLibReqSeq.current) setFilterLibraryOptions([]);
    } finally {
      if (seq === filterLibReqSeq.current) setFilterLibrarySearching(false);
    }
  }, []);

  const searchModalLibraries = useCallback(async (query = '') => {
    const seq = ++modalLibReqSeq.current;
    try {
      setModalLibrarySearching(true);
      const res = await fetchLibrariesApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== modalLibReqSeq.current) return;
      setModalLibraryOptions(extractArray(res).map(formatLibraryOption));
    } catch {
      if (seq === modalLibReqSeq.current) setModalLibraryOptions([]);
    } finally {
      if (seq === modalLibReqSeq.current) setModalLibrarySearching(false);
    }
  }, []);

  const searchRacks = useCallback(async (libraryId, query = '') => {
    const seq = ++rackReqSeq.current;
    if (!libraryId) {
      setRackOptions([]);
      setRackSearching(false);
      return;
    }
    try {
      setRackSearching(true);
      const res = await fetchRacksShelvesApi({
        library_id: libraryId,
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== rackReqSeq.current) return;
      setRackOptions(extractArray(res).map(formatRackOption));
    } catch {
      if (seq === rackReqSeq.current) setRackOptions([]);
    } finally {
      if (seq === rackReqSeq.current) setRackSearching(false);
    }
  }, []);

  const resetAndLoadRacks = useCallback(
    (libraryId) => {
      rackReqSeq.current += 1;
      setRackOptions([]);
      setRackSearching(false);
      if (libraryId) {
        searchRacks(libraryId, '');
      }
    },
    [searchRacks]
  );

  // Expand / collapse physical copies row
  const toggleExpandBook = (bookId) => {
    const isExpanded = expandedBookIds.includes(bookId);
    if (isExpanded) {
      setExpandedBookIds((prev) => prev.filter((id) => id !== bookId));
    } else {
      setExpandedBookIds((prev) => [...prev, bookId]);
      loadCopiesForBook(bookId, 1, 10);
    }
  };

  // =========================================================
  // MODAL 1: ADD / EDIT BOOK
  // =========================================================
  const openAddBookModal = () => {
    setEditingBookId(null);
    setBookForm({
      ...EMPTY_BOOK_FORM,
      selected_library: defaultLibraryOpt,
      copy_condition: copyConditions[0] || '',
    });
    setShowBookModal(true);
    resetAndLoadRacks(defaultLibraryOpt?.id);
  };

  const openEditBookModal = (bk) => {
    const selectedCategory = bk.category_id
      ? {
          id: String(bk.category_id),
          label: bk.category_code
            ? `${bk.category_name} (${bk.category_code})`
            : bk.category_name || `Category #${bk.category_id}`,
        }
      : null;

    const selectedAuthors = Array.isArray(bk.authors)
      ? bk.authors.map((a) => ({ id: String(a.id), label: a.name }))
      : [];

    const selectedPublisher = bk.publisher_id
      ? {
          id: String(bk.publisher_id),
          label: bk.publisher_name || `Publisher #${bk.publisher_id}`,
        }
      : null;

    const selectedClass = bk.class_id
      ? {
          id: String(bk.class_id),
          label: bk.class_name || `Class #${bk.class_id}`,
        }
      : null;

    const selectedSubject = bk.subject_id
      ? {
          id: String(bk.subject_id),
          label: bk.subject_name || `Subject #${bk.subject_id}`,
        }
      : null;

    setEditingBookId(bk.id);
    setBookForm({
      ...EMPTY_BOOK_FORM,
      title: bk.title || '',
      subtitle: bk.subtitle || '',
      selected_category: selectedCategory,
      selected_authors: selectedAuthors,
      selected_publisher: selectedPublisher,
      selected_class: selectedClass,
      selected_subject: selectedSubject,
      isbn_13: bk.isbn_13 || '',
      ddc_call_number: bk.ddc_call_number || bk.ddc_classification || '',
      edition: bk.edition || '',
      publication_year: bk.publication_year ? String(bk.publication_year) : '',
      language: bk.language || '',
      pages: bk.pages ? String(bk.pages) : '',
      price:
        bk.replacement_price !== null && bk.replacement_price !== undefined
          ? String(bk.replacement_price)
          : '',
    });
    setShowBookModal(true);
  };

  const closeBookModal = () => {
    if (savingBook) return;
    setShowBookModal(false);
    setEditingBookId(null);
    setBookForm(EMPTY_BOOK_FORM);
  };

  const handleSaveBook = async (e) => {
    e.preventDefault();
    if (savingBookRef.current) return;
    if (isAllBranchesView && !editingBookId) {
      toast.warning('Please select a specific campus branch before adding a book.');
      return;
    }
    const title = bookForm.title.trim();
    if (!title) {
      toast.warning('Book title is required.');
      return;
    }
    if (!bookForm.selected_category?.id) {
      toast.warning('Please select a Book Category.');
      return;
    }

    const commonPayload = {
      title,
      subtitle: bookForm.subtitle.trim() || null,
      category_id: Number(bookForm.selected_category.id),
      author_ids: bookForm.selected_authors.map((a) => Number(a.id)),
      publisher_id: bookForm.selected_publisher?.id ? Number(bookForm.selected_publisher.id) : null,
      class_id: bookForm.selected_class?.id ? Number(bookForm.selected_class.id) : null,
      subject_id: bookForm.selected_subject?.id ? Number(bookForm.selected_subject.id) : null,
      isbn_13: bookForm.isbn_13.trim() || null,
      ddc_call_number: bookForm.ddc_call_number.trim() || null,
      edition: bookForm.edition.trim() || null,
      publication_year: bookForm.publication_year ? Number(bookForm.publication_year) : null,
      language: bookForm.language.trim() || null,
      pages: bookForm.pages ? Number(bookForm.pages) : null,
      replacement_price: bookForm.price !== '' ? Number(bookForm.price) : 0,
    };

    if (!editingBookId) {
      const qty = Number.parseInt(bookForm.quantity, 10);
      if (!Number.isFinite(qty) || qty < 1 || qty > 500) {
        toast.warning('Quantity must be a whole number between 1 and 500.');
        return;
      }
      if (!bookForm.selected_library?.id) {
        toast.warning('Please select a Campus Library for the physical copies.');
        return;
      }
    }

    savingBookRef.current = true;
    try {
      setSavingBook(true);
      if (editingBookId) {
        await updateLibraryBookApi(editingBookId, commonPayload);
        toast.success('Book updated successfully.');
      } else {
        const qty = Number.parseInt(bookForm.quantity, 10);
        const res = await createLibraryBookApi({
          ...commonPayload,
          quantity: qty,
          library_id: Number(bookForm.selected_library.id),
          rack_shelf_id: bookForm.selected_rack?.id ? Number(bookForm.selected_rack.id) : null,
          copy_condition: bookForm.copy_condition || copyConditions[0] || undefined,
          accession_no: bookForm.accession_no.trim() || undefined,
          barcode_code: bookForm.barcode_code.trim() || undefined,
          is_reference_only: bookForm.is_reference_only ? 1 : 0,
        });
        toast.success(res?.message || `Book created with ${qty} physical copies.`);
      }

      setShowBookModal(false);
      setEditingBookId(null);
      setBookForm(EMPTY_BOOK_FORM);
      await loadBooks();
    } catch (err) {
      toast.error(err?.message || 'Failed to save book.');
    } finally {
      savingBookRef.current = false;
      setSavingBook(false);
    }
  };

  // =========================================================
  // MODAL 2: ADD MORE COPIES TO EXISTING BOOK
  // =========================================================
  const openAddCopiesModal = (bk) => {
    setAddCopiesTarget(bk);
    setAddCopiesForm({
      ...EMPTY_ADD_COPIES_FORM,
      selected_library: defaultLibraryOpt,
      copy_condition: copyConditions[0] || '',
      price:
        bk.replacement_price !== null && bk.replacement_price !== undefined
          ? String(bk.replacement_price)
          : '',
    });
    resetAndLoadRacks(defaultLibraryOpt?.id);
  };

  const closeAddCopiesModal = () => {
    if (savingCopies) return;
    setAddCopiesTarget(null);
    setAddCopiesForm(EMPTY_ADD_COPIES_FORM);
  };

  const handleAddCopiesSubmit = async (e) => {
    e.preventDefault();
    if (savingCopiesRef.current || !addCopiesTarget) return;
    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before adding physical copies.');
      return;
    }

    const qty = Number.parseInt(addCopiesForm.quantity, 10);
    if (!Number.isFinite(qty) || qty < 1 || qty > 500) {
      toast.warning('Quantity must be a whole number between 1 and 500.');
      return;
    }
    if (!addCopiesForm.selected_library?.id) {
      toast.warning('Please select a Campus Library.');
      return;
    }

    savingCopiesRef.current = true;
    try {
      setSavingCopies(true);
      const res = await createBookCopyApi({
        book_id: addCopiesTarget.id,
        quantity: qty,
        library_id: Number(addCopiesForm.selected_library.id),
        rack_shelf_id: addCopiesForm.selected_rack?.id
          ? Number(addCopiesForm.selected_rack.id)
          : null,
        copy_condition: addCopiesForm.copy_condition || copyConditions[0] || undefined,
        purchase_price: addCopiesForm.price !== '' ? Number(addCopiesForm.price) : undefined,
        accession_no: addCopiesForm.accession_no.trim() || undefined,
        barcode_code: addCopiesForm.barcode_code.trim() || undefined,
        is_reference_only: addCopiesForm.is_reference_only ? 1 : 0,
      });
      toast.success(res?.message || `${qty} physical copies added.`);

      const targetBookId = addCopiesTarget.id;
      setAddCopiesTarget(null);
      setAddCopiesForm(EMPTY_ADD_COPIES_FORM);
      await loadBooks();
      if (expandedBookIds.includes(targetBookId)) {
        await loadCopiesForBook(targetBookId, 1, 10);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to add physical copies.');
    } finally {
      savingCopiesRef.current = false;
      setSavingCopies(false);
    }
  };

  // =========================================================
  // MODAL 3: EDIT INDIVIDUAL PHYSICAL COPY
  // =========================================================
  const openEditCopyModal = (copy, bookId) => {
    const selectedLib = copy.library_id
      ? {
          id: String(copy.library_id),
          label: `${
            copy.library_code
              ? `${copy.library_name} (${copy.library_code})`
              : copy.library_name || `Library #${copy.library_id}`
          }${copy.branch_name ? ` — ${copy.branch_name}` : ''}`,
        }
      : null;

    const selectedRack = copy.rack_shelf_id
      ? {
          id: String(copy.rack_shelf_id),
          label: `${copy.rack_code || ''} / ${copy.shelf_code || copy.shelf_label || ''}`.trim(),
        }
      : null;

    setEditCopyTarget({ ...copy, book_id: bookId });
    setEditCopyForm({
      selected_library: selectedLib,
      selected_rack: selectedRack,
      copy_condition: copy.copy_condition || copyConditions[0] || '',
      availability_status: copy.availability_status || 'AVAILABLE',
      price:
        copy.purchase_price !== null && copy.purchase_price !== undefined
          ? String(copy.purchase_price)
          : '',
      rfid_epc: copy.rfid_epc || '',
      is_reference_only: Number(copy.is_reference_only ?? copy.is_reference_copy ?? 0) === 1,
    });
    resetAndLoadRacks(selectedLib?.id);
  };

  const closeEditCopyModal = () => {
    if (savingCopyEdit) return;
    setEditCopyTarget(null);
    setEditCopyForm(EMPTY_EDIT_COPY_FORM);
  };

  const isEditCopyLocked = ['ISSUED', 'RESERVED_HOLD'].includes(
    editCopyTarget?.availability_status
  );

  const handleSaveCopyEdit = async (e) => {
    e.preventDefault();
    if (savingCopyEditRef.current || !editCopyTarget) return;
    const locked = ['ISSUED', 'RESERVED_HOLD'].includes(editCopyTarget.availability_status);
    if (!locked && !editCopyForm.selected_library?.id) {
      toast.warning('Please select a Campus Library.');
      return;
    }

    savingCopyEditRef.current = true;
    try {
      setSavingCopyEdit(true);
      const res = await updateBookCopyApi(editCopyTarget.id, {
        library_id: locked
          ? Number(editCopyTarget.library_id)
          : Number(editCopyForm.selected_library.id),
        rack_shelf_id: editCopyForm.selected_rack?.id
          ? Number(editCopyForm.selected_rack.id)
          : null,
        copy_condition: editCopyForm.copy_condition || undefined,
        availability_status: locked
          ? editCopyTarget.availability_status
          : editCopyForm.availability_status || undefined,
        purchase_price: editCopyForm.price !== '' ? Number(editCopyForm.price) : 0,
        rfid_epc: editCopyForm.rfid_epc.trim() || null,
        is_reference_only: locked
          ? Number(editCopyTarget.is_reference_only ?? editCopyTarget.is_reference_copy ?? 0) === 1
            ? 1
            : 0
          : editCopyForm.is_reference_only
            ? 1
            : 0,
      });
      toast.success(res?.message || 'Physical copy updated.');

      const targetBookId = editCopyTarget.book_id;
      const curPage = copiesByBook[targetBookId]?.pagination?.page || 1;
      setEditCopyTarget(null);
      setEditCopyForm(EMPTY_EDIT_COPY_FORM);
      await Promise.all([loadBooks(), loadCopiesForBook(targetBookId, curPage, 10)]);
    } catch (err) {
      toast.error(err?.message || 'Failed to update physical copy.');
    } finally {
      savingCopyEditRef.current = false;
      setSavingCopyEdit(false);
    }
  };

  // =========================================================
  // MODAL 4: DELETE CONFIRMATION (BOOK OR COPY)
  // =========================================================
  const handleConfirmDelete = async () => {
    if (deletingRef.current || !deleteTarget) return;
    deletingRef.current = true;
    try {
      setDeleting(true);
      if (deleteTarget.type === 'book') {
        await deleteLibraryBookApi(deleteTarget.id);
        toast.success('Book deleted successfully.');
        const removedId = deleteTarget.id;
        setDeleteTarget(null);
        setExpandedBookIds((prev) => prev.filter((id) => id !== removedId));
        setCopiesByBook((prev) => {
          const next = { ...prev };
          delete next[removedId];
          return next;
        });
        delete copyReqSeqByBookRef.current[removedId];
        await loadBooks();
      } else if (deleteTarget.type === 'copy') {
        await deleteBookCopyApi(deleteTarget.id);
        toast.success('Physical copy deleted.');
        const targetBookId = deleteTarget.bookId;
        const curPage = copiesByBook[targetBookId]?.pagination?.page || 1;
        setDeleteTarget(null);
        await Promise.all([loadBooks(), loadCopiesForBook(targetBookId, curPage, 10)]);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to delete record.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const handleRefresh = () => {
    loadBooks();
    expandedBookIds.forEach((bookId) => {
      const curPage = copiesByBook[bookId]?.pagination?.page || 1;
      loadCopiesForBook(bookId, curPage, 10);
    });
  };

  // Main pagination numbers
  const { total, page, limit, totalPages } = bookPagination;
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);
  const pageNumbers = getPaginationRange(page, totalPages);

  // Option A live previews
  const bookAccPreview = previewSequentialCodes(bookForm.accession_no, bookForm.quantity);
  const bookBcPreview = previewSequentialCodes(bookForm.barcode_code, bookForm.quantity);
  const addAccPreview = previewSequentialCodes(
    addCopiesForm.accession_no,
    addCopiesForm.quantity
  );
  const addBcPreview = previewSequentialCodes(
    addCopiesForm.barcode_code,
    addCopiesForm.quantity
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-0 fw-bold">Books &amp; Copies</h3>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2}>
            <Button variant="outline-primary" onClick={handleRefresh} disabled={booksLoading}>
              {booksLoading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
            {canAddBook && (
              <Button variant="primary" onClick={openAddBookModal} disabled={isAllBranchesView}>
                Add Book
              </Button>
            )}
          </Stack>
        </Col>
      </Row>

      {loadError && (
        <Alert variant="danger" dismissible onClose={() => setLoadError('')}>
          <i className="ti ti-alert-circle me-2"></i>
          {loadError}
        </Alert>
      )}

      {isAllBranchesView && (
        <Alert variant="warning" className="mb-3 d-flex align-items-start gap-2">
          <i className="ti ti-alert-triangle"></i>
          <div>
            <strong>All Branches View:</strong> You are viewing consolidated catalog records across
            all branches. Select a specific campus branch from the header selector to add new books
            or physical copies.
          </div>
        </Alert>
      )}

      {/* Unified Books & Copies Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white">
          <Row className="align-items-center g-2">
            <Col lg={4} md={12}>
              <InputGroup>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  placeholder="Search title, ISBN-13, author, DDC, accession/barcode..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
                {searchInput && (
                  <Button
                    variant="outline-secondary"
                    title="Clear search"
                    onClick={() => setSearchInput('')}
                  >
                    <i className="ti ti-x"></i>
                  </Button>
                )}
              </InputGroup>
            </Col>
            <Col lg={4} md={6}>
              <AsyncTypeahead
                id="books-filter-category"
                clearButton
                useCache={false}
                minLength={0}
                delay={300}
                positionFixed
                flip
                filterBy={() => true}
                isLoading={filterCategorySearching}
                options={filterCategoryOptions}
                selected={filterCategory ? [filterCategory] : []}
                onSearch={(q) => searchFilterCategories(q)}
                onInputChange={(text) => {
                  if (!text.trim()) searchFilterCategories('');
                }}
                onFocus={() => {
                  if (filterCategoryOptions.length === 0) searchFilterCategories('');
                }}
                placeholder="Filter by Category..."
                onChange={(selected) => {
                  setFilterCategory(selected[0] || null);
                  setBookPage(1);
                  setExpandedBookIds([]);
                  setCopiesByBook({});
                  copyReqSeqByBookRef.current = {};
                }}
              />
            </Col>
            <Col lg={4} md={6}>
              <AsyncTypeahead
                id="books-filter-library"
                clearButton
                useCache={false}
                minLength={0}
                delay={300}
                positionFixed
                flip
                filterBy={() => true}
                isLoading={filterLibrarySearching}
                options={filterLibraryOptions}
                selected={filterLibrary ? [filterLibrary] : []}
                onSearch={(q) => searchFilterLibraries(q)}
                onInputChange={(text) => {
                  if (!text.trim()) searchFilterLibraries('');
                }}
                onFocus={() => {
                  if (filterLibraryOptions.length === 0) searchFilterLibraries('');
                }}
                placeholder="Filter by Campus Library..."
                onChange={(selected) => {
                  setFilterLibrary(selected[0] || null);
                  setBookPage(1);
                  setExpandedBookIds([]);
                  setCopiesByBook({});
                  copyReqSeqByBookRef.current = {};
                }}
              />
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="mb-0 align-middle">
            <thead className="table-light">
              <tr>
                <th className="text-center">Copies</th>
                <th>#</th>
                <th>Book Title &amp; Authors</th>
                <th>Category &amp; Class</th>
                <th>ISBN-13 / DDC</th>
                <th className="text-end">Price</th>
                <th className="text-center">Stock (Avail / Total)</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {booksLoading && books.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-5">
                    <Spinner animation="border" variant="primary" />
                  </td>
                </tr>
              ) : books.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-5 text-muted">
                    {search || filterCategory || filterLibrary
                      ? 'No books match your search or filter criteria.'
                      : 'No books found for this branch yet. Click "Add Book" to add your first book and physical copies.'}
                  </td>
                </tr>
              ) : (
                books.map((bk, idx) => {
                  const isExpanded = expandedBookIds.includes(bk.id);
                  const copyState = copiesByBook[bk.id];
                  const copyItems = copyState?.items || [];
                  const copyPg = copyState?.pagination || EMPTY_PAGINATION;
                  const copyPages = getPaginationRange(copyPg.page, copyPg.totalPages);

                  return (
                    <Fragment key={bk.id}>
                      <tr>
                        <td className="text-center">
                          <Button
                            variant={isExpanded ? 'primary' : 'outline-secondary'}
                            title={isExpanded ? 'Hide physical copies' : 'View physical copies'}
                            onClick={() => toggleExpandBook(bk.id)}
                          >
                            <i
                              className={`ti ${
                                isExpanded ? 'ti-chevron-down' : 'ti-chevron-right'
                              }`}
                            ></i>
                          </Button>
                        </td>
                        <td>{(bookPagination.page - 1) * bookPagination.limit + idx + 1}</td>
                        <td>
                          <div className="fw-semibold">{bk.title}</div>
                          {bk.subtitle && (
                            <small className="text-muted d-block">{bk.subtitle}</small>
                          )}
                          <small className="text-muted d-block">
                            {bk.authors_list || 'No author linked'}
                            {bk.publisher_name ? ` • ${bk.publisher_name}` : ''}
                            {bk.edition ? ` • ${bk.edition}` : ''}
                          </small>
                          {bk.branch_name && (
                            <small className="text-muted d-block">{bk.branch_name}</small>
                          )}
                        </td>
                        <td>
                          <Badge bg="primary" text="white">
                            {bk.category_name}
                          </Badge>
                          {(bk.class_name || bk.subject_name) && (
                            <small className="text-muted d-block mt-1">
                              {bk.class_name ? `Class ${bk.class_name}` : ''}
                              {bk.class_name && bk.subject_name ? ' • ' : ''}
                              {bk.subject_name || ''}
                            </small>
                          )}
                        </td>
                        <td>
                          <div>{bk.isbn_13 || '-'}</div>
                          {bk.ddc_call_number && (
                            <small className="text-muted d-block">
                              DDC: {bk.ddc_call_number}
                            </small>
                          )}
                        </td>
                        <td className="text-end fw-semibold">
                          ₹{Number(bk.replacement_price ?? 0).toFixed(2)}
                        </td>
                        <td className="text-center">
                          <Button
                            variant="link"
                            className="p-0 text-decoration-none"
                            title="Borrowable available / Total copies — click to inspect physical copies"
                            onClick={() => toggleExpandBook(bk.id)}
                          >
                            <Badge
                              bg={Number(bk.available_copies) > 0 ? 'success' : 'secondary'}
                              text="white"
                            >
                              {bk.available_copies ?? 0} / {bk.total_copies ?? 0}
                            </Badge>
                          </Button>
                          {Number(bk.reference_copies) > 0 && (
                            <div className="mt-1">
                              <Badge bg="dark" text="white">
                                {bk.reference_copies} Ref Only
                              </Badge>
                            </div>
                          )}
                          {Number(bk.issued_copies) > 0 && (
                            <small className="text-muted d-block">
                              {bk.issued_copies} issued
                            </small>
                          )}
                          {Number(bk.reserved_copies) > 0 && (
                            <small className="text-info d-block">
                              {bk.reserved_copies} on hold
                            </small>
                          )}
                        </td>
                        <td className="text-end">
                          <Stack
                            direction="horizontal"
                            gap={2}
                            className="justify-content-end"
                          >
                            {canAddCopy && (
                              <Button
                                variant="outline-success"
                                title="Add Physical Copies"
                                disabled={isAllBranchesView}
                                onClick={() => openAddCopiesModal(bk)}
                              >
                                <i className="ti ti-copy-plus"></i>
                              </Button>
                            )}
                            {canEditBook && (
                              <Button
                                variant="outline-secondary"
                                title="Edit Book Details"
                                onClick={() => openEditBookModal(bk)}
                              >
                                <i className="ti ti-edit"></i>
                              </Button>
                            )}
                            <Button
                              variant="outline-primary"
                              title="View Book Details"
                              onClick={() =>
                                navigate(`/admin/library/details/book/${encodeParam(bk.id)}`)
                              }
                            >
                              <i className="ti ti-eye"></i>
                            </Button>
                            {canDeleteBook && (
                              <Button
                                variant="outline-danger"
                                title="Delete Book"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'book',
                                    id: bk.id,
                                    label: bk.title,
                                  })
                                }
                              >
                                <i className="ti ti-trash"></i>
                              </Button>
                            )}
                          </Stack>
                        </td>
                      </tr>

                      {/* EXPANDED PHYSICAL COPIES SUB-TABLE */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="bg-light p-3">
                            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                              <div className="fw-semibold">
                                <i className="ti ti-barcode me-1 text-primary"></i>
                                Physical Copies of <strong>{bk.title}</strong> (
                                {copyState?.loaded ? copyPg.total : bk.total_copies ?? 0})
                              </div>
                              {canAddCopy && (
                                <Button
                                  variant="outline-primary"
                                  disabled={isAllBranchesView}
                                  onClick={() => openAddCopiesModal(bk)}
                                >
                                  Add More Copies
                                </Button>
                              )}
                            </div>

                            <Table striped bordered hover responsive className="mb-0 bg-white align-middle">
                              <thead className="table-light">
                                <tr>
                                  <th>Accession No.</th>
                                  <th>Barcode</th>
                                  <th>Campus Library</th>
                                  <th>Rack / Shelf</th>
                                  <th>Condition</th>
                                  <th>Availability</th>
                                  <th className="text-end">Cost</th>
                                  <th className="text-end">Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {copyState?.loading && copyItems.length === 0 ? (
                                  <tr>
                                    <td colSpan={8} className="text-center py-4">
                                      <Spinner animation="border" variant="primary" />
                                    </td>
                                  </tr>
                                ) : copyItems.length === 0 ? (
                                  <tr>
                                    <td colSpan={8} className="text-center py-4 text-muted">
                                      No physical copies recorded for this book yet.
                                    </td>
                                  </tr>
                                ) : (
                                  copyItems.map((cp) => (
                                    <tr key={cp.id}>
                                      <td className="fw-semibold">
                                        {cp.accession_no}
                                        {Number(cp.is_reference_only) === 1 && (
                                          <Badge bg="dark" text="white" className="ms-2">
                                            Ref Only
                                          </Badge>
                                        )}
                                      </td>
                                      <td>{cp.barcode_code}</td>
                                      <td>
                                        {cp.library_name}
                                        {cp.library_code ? ` (${cp.library_code})` : ''}
                                      </td>
                                      <td>
                                        {cp.rack_code
                                          ? `${cp.rack_code} / ${cp.shelf_code || cp.shelf_label || '-'}`
                                          : '-'}
                                      </td>
                                      <td>
                                        <Badge bg="secondary" text="white">
                                          {cp.copy_condition}
                                        </Badge>
                                      </td>
                                      <td>
                                        <Badge
                                          bg={getAvailabilityBadgeBg(cp.availability_status)}
                                          text="white"
                                        >
                                          {String(cp.availability_status || '').replace(/_/g, ' ')}
                                        </Badge>
                                      </td>
                                      <td className="text-end">
                                        ₹{Number(cp.purchase_price ?? 0).toFixed(2)}
                                      </td>
                                      <td className="text-end">
                                        <Stack
                                          direction="horizontal"
                                          gap={2}
                                          className="justify-content-end"
                                        >
                                          {canEditCopy && (
                                            <Button
                                              variant="outline-secondary"
                                              title="Edit Copy"
                                              onClick={() => openEditCopyModal(cp, bk.id)}
                                            >
                                              <i className="ti ti-edit"></i>
                                            </Button>
                                          )}
                                          {canDeleteCopy && (
                                            <Button
                                              variant="outline-danger"
                                              title="Delete Copy"
                                              disabled={['ISSUED', 'RESERVED_HOLD'].includes(
                                                cp.availability_status
                                              )}
                                              onClick={() =>
                                                setDeleteTarget({
                                                  type: 'copy',
                                                  id: cp.id,
                                                  bookId: bk.id,
                                                  label: `Copy ${cp.accession_no} (${bk.title})`,
                                                })
                                              }
                                            >
                                              <i className="ti ti-trash"></i>
                                            </Button>
                                          )}
                                        </Stack>
                                      </td>
                                    </tr>
                                  ))
                                )}
                              </tbody>
                            </Table>

                            {copyPg.totalPages > 1 && (
                              <div className="d-flex align-items-center justify-content-between mt-2 flex-wrap gap-2">
                                <span className="text-muted">
                                  Page <strong>{copyPg.page}</strong> of{' '}
                                  <strong>{copyPg.totalPages}</strong> ({copyPg.total} copies)
                                </span>
                                <Pagination className="mb-0">
                                  <Pagination.Prev
                                    disabled={copyState?.loading || copyPg.page <= 1}
                                    onClick={() =>
                                      loadCopiesForBook(bk.id, Math.max(1, copyPg.page - 1), 10)
                                    }
                                  />
                                  {copyPages.map((p, i) =>
                                    p === '...' ? (
                                      <Pagination.Ellipsis key={`cp-ell-${i}`} disabled />
                                    ) : (
                                      <Pagination.Item
                                        key={p}
                                        active={p === copyPg.page}
                                        disabled={copyState?.loading}
                                        onClick={() => loadCopiesForBook(bk.id, p, 10)}
                                      >
                                        {p}
                                      </Pagination.Item>
                                    )
                                  )}
                                  <Pagination.Next
                                    disabled={
                                      copyState?.loading || copyPg.page >= copyPg.totalPages
                                    }
                                    onClick={() =>
                                      loadCopiesForBook(
                                        bk.id,
                                        Math.min(copyPg.totalPages, copyPg.page + 1),
                                        10
                                      )
                                    }
                                  />
                                </Pagination>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>

        {/* Server-Side Pagination Footer */}
        <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
          <Stack direction="horizontal" gap={2} className="align-items-center flex-wrap">
            <span className="text-muted">
              Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
              <strong>{total}</strong> books
            </span>
            <span className="text-muted">|</span>
            <span>Rows:</span>
            <Form.Select
              className="w-auto"
              value={bookLimit}
              disabled={booksLoading}
              aria-label="Rows per page for books"
              onChange={(e) => {
                setBookLimit(Number(e.target.value));
                setBookPage(1);
              }}
            >
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </Form.Select>
          </Stack>

          <Pagination className="mb-0">
            <Pagination.Prev
              disabled={booksLoading || page <= 1}
              onClick={() => setBookPage(Math.max(1, page - 1))}
            />
            {pageNumbers.map((p, idx) =>
              p === '...' ? (
                <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
              ) : (
                <Pagination.Item
                  key={p}
                  active={p === page}
                  disabled={booksLoading}
                  onClick={() => setBookPage(p)}
                >
                  {p}
                </Pagination.Item>
              )
            )}
            <Pagination.Next
              disabled={booksLoading || page >= totalPages}
              onClick={() => setBookPage(Math.min(totalPages, page + 1))}
            />
          </Pagination>
        </Card.Footer>
      </Card>

      {/* DEFAULT BOOTSTRAP MODAL 1: ADD / EDIT BOOK (+ INITIAL QUANTITY STOCK ON ADD) */}
      <Modal show={showBookModal} onHide={closeBookModal} size="lg" centered backdrop="static">
        <Form onSubmit={handleSaveBook}>
          <Modal.Header closeButton={!savingBook}>
            <Modal.Title>{editingBookId ? 'Edit Book Details' : 'Add Book'}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <h6 className="fw-bold text-muted mb-3">Book Details</h6>
            <Row className="g-3 mb-4">
              <Col md={8}>
                <Form.Group controlId="bookTitle">
                  <Form.Label>
                    Book Title <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={255}
                    placeholder="e.g. Modern World History"
                    value={bookForm.title}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, title: e.target.value }))}
                    required
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="bookCategory">
                  <Form.Label>
                    Category <span className="text-danger">*</span>
                  </Form.Label>
                  <AsyncTypeahead
                    id="book-category-typeahead"
                    clearButton
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={modalCategorySearching}
                    options={modalCategoryOptions}
                    selected={bookForm.selected_category ? [bookForm.selected_category] : []}
                    onSearch={(q) => searchModalCategories(q)}
                    onInputChange={(text) => {
                      if (!text.trim()) searchModalCategories('');
                    }}
                    onFocus={() => {
                      if (modalCategoryOptions.length === 0) searchModalCategories('');
                    }}
                    placeholder="Search category..."
                    disabled={savingBook}
                    onChange={(selected) =>
                      setBookForm((prev) => ({
                        ...prev,
                        selected_category: selected[0] || null,
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="bookSubtitle">
                  <Form.Label>Subtitle (Optional)</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={255}
                    placeholder="Subtitle or volume info"
                    value={bookForm.subtitle}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, subtitle: e.target.value }))
                    }
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="bookAuthors">
                  <Form.Label>Authors (Optional)</Form.Label>
                  <AsyncTypeahead
                    id="book-authors-typeahead"
                    multiple
                    clearButton
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={(opt, props) =>
                      !props.selected.some((s) => String(s.id) === String(opt.id))
                    }
                    isLoading={authorSearching}
                    options={authorOptions}
                    selected={bookForm.selected_authors}
                    onSearch={(q) => searchAuthors(q)}
                    onInputChange={(text) => {
                      if (!text.trim()) searchAuthors('');
                    }}
                    onFocus={() => {
                      if (authorOptions.length === 0) searchAuthors('');
                    }}
                    placeholder="Search & select author(s)..."
                    disabled={savingBook}
                    onChange={(selected) =>
                      setBookForm((prev) => ({ ...prev, selected_authors: selected }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="bookPublisher">
                  <Form.Label>Publisher (Optional)</Form.Label>
                  <AsyncTypeahead
                    id="book-publisher-typeahead"
                    clearButton
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={publisherSearching}
                    options={publisherOptions}
                    selected={bookForm.selected_publisher ? [bookForm.selected_publisher] : []}
                    onSearch={(q) => searchPublishers(q)}
                    onInputChange={(text) => {
                      if (!text.trim()) searchPublishers('');
                    }}
                    onFocus={() => {
                      if (publisherOptions.length === 0) searchPublishers('');
                    }}
                    placeholder="Search publisher..."
                    disabled={savingBook}
                    onChange={(selected) =>
                      setBookForm((prev) => ({
                        ...prev,
                        selected_publisher: selected[0] || null,
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="bookClass">
                  <Form.Label>Class (Optional)</Form.Label>
                  <Typeahead
                    id="book-class-typeahead"
                    clearButton
                    minLength={0}
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={classOptions}
                    selected={bookForm.selected_class ? [bookForm.selected_class] : []}
                    placeholder="All Classes"
                    disabled={savingBook}
                    onChange={(selected) =>
                      setBookForm((prev) => ({
                        ...prev,
                        selected_class: selected[0] || null,
                        selected_subject: null,
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="bookSubject">
                  <Form.Label>Subject (Optional)</Form.Label>
                  <Typeahead
                    id="book-subject-typeahead"
                    clearButton
                    minLength={0}
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={filteredSubjectOptions}
                    selected={bookForm.selected_subject ? [bookForm.selected_subject] : []}
                    placeholder={
                      bookForm.selected_class
                        ? 'Select subject...'
                        : bookForm.selected_subject
                          ? 'Clear subject or select a class first'
                          : 'Select class first'
                    }
                    disabled={savingBook || (!bookForm.selected_class && !bookForm.selected_subject)}
                    onChange={(selected) =>
                      setBookForm((prev) => ({
                        ...prev,
                        selected_subject: selected[0] || null,
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="bookIsbn13">
                  <Form.Label>ISBN-13</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={30}
                    placeholder="e.g. 978-0-13-110362-7"
                    value={bookForm.isbn_13}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, isbn_13: e.target.value }))}
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="bookDdc">
                  <Form.Label>DDC / Call No.</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={60}
                    placeholder="e.g. 909.82"
                    value={bookForm.ddc_call_number}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, ddc_call_number: e.target.value }))
                    }
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="bookPrice">
                  <Form.Label>Cost / Price (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder="0.00"
                    value={bookForm.price}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, price: e.target.value }))}
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="bookEdition">
                  <Form.Label>Edition</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={60}
                    placeholder="e.g. 3rd"
                    value={bookForm.edition}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, edition: e.target.value }))}
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="bookYear">
                  <Form.Label>Publication Year</Form.Label>
                  <Form.Control
                    type="number"
                    min={1400}
                    max={2100}
                    placeholder="e.g. 2024"
                    value={bookForm.publication_year}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, publication_year: e.target.value }))
                    }
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="bookLanguage">
                  <Form.Label>Language</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={50}
                    placeholder="e.g. English"
                    value={bookForm.language}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, language: e.target.value }))
                    }
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="bookPages">
                  <Form.Label>Pages</Form.Label>
                  <Form.Control
                    type="number"
                    min={1}
                    max={50000}
                    placeholder="e.g. 320"
                    value={bookForm.pages}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, pages: e.target.value }))}
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>
            </Row>

            {/* PHYSICAL STOCK & QUANTITY SECTION (ONLY WHEN ADDING A NEW BOOK) */}
            {!editingBookId && (
              <>
                <hr />
                <h6 className="fw-bold text-muted mb-3">Physical Stock &amp; Shelf Location</h6>
                <Row className="g-3">
                  <Col md={3}>
                    <Form.Group controlId="bookQuantity">
                      <Form.Label>
                        Quantity <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="number"
                        min={1}
                        max={500}
                        value={bookForm.quantity}
                        onChange={(e) =>
                          setBookForm((prev) => ({ ...prev, quantity: e.target.value }))
                        }
                        required
                        disabled={savingBook}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={5}>
                    <Form.Group controlId="bookLibrary">
                      <Form.Label>
                        Campus Library <span className="text-danger">*</span>
                      </Form.Label>
                      <AsyncTypeahead
                        id="book-library-typeahead"
                        clearButton
                        useCache={false}
                        minLength={0}
                        delay={300}
                        positionFixed
                        flip
                        filterBy={() => true}
                        isLoading={modalLibrarySearching}
                        options={modalLibraryOptions}
                        selected={bookForm.selected_library ? [bookForm.selected_library] : []}
                        onSearch={(q) => searchModalLibraries(q)}
                        onInputChange={(text) => {
                          if (!text.trim()) searchModalLibraries('');
                        }}
                        onFocus={() => {
                          if (modalLibraryOptions.length === 0) searchModalLibraries('');
                        }}
                        placeholder="Search campus library..."
                        disabled={savingBook}
                        onChange={(selected) => {
                          const nextLib = selected[0] || null;
                          setBookForm((prev) => ({
                            ...prev,
                            selected_library: nextLib,
                            selected_rack: null,
                          }));
                          resetAndLoadRacks(nextLib?.id);
                        }}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="bookRack">
                      <Form.Label>Rack / Shelf (Optional)</Form.Label>
                      <AsyncTypeahead
                        id="book-rack-typeahead"
                        clearButton
                        useCache={false}
                        minLength={0}
                        delay={300}
                        positionFixed
                        flip
                        filterBy={() => true}
                        isLoading={rackSearching}
                        options={rackOptions}
                        selected={bookForm.selected_rack ? [bookForm.selected_rack] : []}
                        onSearch={(q) => searchRacks(bookForm.selected_library?.id, q)}
                        onInputChange={(text) => {
                          if (!text.trim() && bookForm.selected_library?.id) {
                            searchRacks(bookForm.selected_library.id, '');
                          }
                        }}
                        onFocus={() => {
                          if (bookForm.selected_library?.id && rackOptions.length === 0) {
                            searchRacks(bookForm.selected_library.id, '');
                          }
                        }}
                        placeholder={
                          bookForm.selected_library
                            ? 'Search rack/shelf...'
                            : 'Select library first'
                        }
                        disabled={savingBook || !bookForm.selected_library}
                        onChange={(selected) =>
                          setBookForm((prev) => ({
                            ...prev,
                            selected_rack: selected[0] || null,
                          }))
                        }
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="bookCondition">
                      <Form.Label>Copy Condition</Form.Label>
                      <Typeahead
                        id="book-condition-typeahead"
                        minLength={0}
                        positionFixed
                        flip
                        filterBy={filterTypeaheadOptions}
                        options={copyConditionOptions}
                        selected={
                          bookForm.copy_condition
                            ? copyConditionOptions.filter((o) => o.id === bookForm.copy_condition)
                            : []
                        }
                        placeholder="Select condition..."
                        disabled={savingBook}
                        onChange={(selected) =>
                          setBookForm((prev) => ({
                            ...prev,
                            copy_condition: selected[0]?.id || '',
                          }))
                        }
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="bookAccessionStart">
                      <Form.Label>Starting Accession No. (Optional)</Form.Label>
                      <Form.Control
                        type="text"
                        maxLength={60}
                        placeholder="Leave blank to auto-generate"
                        value={bookForm.accession_no}
                        onChange={(e) =>
                          setBookForm((prev) => ({
                            ...prev,
                            accession_no: e.target.value.toUpperCase(),
                          }))
                        }
                        disabled={savingBook}
                      />
                      <Form.Text className="text-muted">
                        {bookAccPreview
                          ? `Will create: ${bookAccPreview}`
                          : 'Auto-generated using branch accession prefix.'}
                      </Form.Text>
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="bookBarcodeStart">
                      <Form.Label>Starting Barcode (Optional)</Form.Label>
                      <Form.Control
                        type="text"
                        maxLength={80}
                        placeholder="Leave blank to auto-generate"
                        value={bookForm.barcode_code}
                        onChange={(e) =>
                          setBookForm((prev) => ({
                            ...prev,
                            barcode_code: e.target.value.toUpperCase(),
                          }))
                        }
                        disabled={savingBook}
                      />
                      <Form.Text className="text-muted">
                        {bookBcPreview
                          ? `Will create: ${bookBcPreview}`
                          : 'Defaults to BC-<Accession No.> for each copy.'}
                      </Form.Text>
                    </Form.Group>
                  </Col>

                  <Col xs={12}>
                    <Form.Check
                      type="switch"
                      id="bookRefOnlySwitch"
                      className="form-check-md"
                      label="Reference Only (Copies stay inside the library and cannot be issued)"
                      checked={bookForm.is_reference_only}
                      disabled={savingBook}
                      onChange={(e) =>
                        setBookForm((prev) => ({
                          ...prev,
                          is_reference_only: e.target.checked,
                        }))
                      }
                    />
                  </Col>
                </Row>
              </>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={closeBookModal} disabled={savingBook}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingBook}>
              {savingBook && <Spinner animation="border" size="sm" className="me-2" />}
              {editingBookId ? 'Update Book' : 'Save Book & Copies'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* DEFAULT BOOTSTRAP MODAL 2: ADD MORE PHYSICAL COPIES TO EXISTING BOOK */}
      <Modal
        show={Boolean(addCopiesTarget)}
        onHide={closeAddCopiesModal}
        size="lg"
        centered
        backdrop="static"
      >
        <Form onSubmit={handleAddCopiesSubmit}>
          <Modal.Header closeButton={!savingCopies}>
            <Modal.Title>Add Physical Copies — {addCopiesTarget?.title}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={3}>
                <Form.Group controlId="addCopiesQty">
                  <Form.Label>
                    Quantity <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min={1}
                    max={500}
                    value={addCopiesForm.quantity}
                    onChange={(e) =>
                      setAddCopiesForm((prev) => ({ ...prev, quantity: e.target.value }))
                    }
                    required
                    disabled={savingCopies}
                  />
                </Form.Group>
              </Col>

              <Col md={5}>
                <Form.Group controlId="addCopiesLibrary">
                  <Form.Label>
                    Campus Library <span className="text-danger">*</span>
                  </Form.Label>
                  <AsyncTypeahead
                    id="add-copies-library-typeahead"
                    clearButton
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={modalLibrarySearching}
                    options={modalLibraryOptions}
                    selected={
                      addCopiesForm.selected_library ? [addCopiesForm.selected_library] : []
                    }
                    onSearch={(q) => searchModalLibraries(q)}
                    onInputChange={(text) => {
                      if (!text.trim()) searchModalLibraries('');
                    }}
                    onFocus={() => {
                      if (modalLibraryOptions.length === 0) searchModalLibraries('');
                    }}
                    placeholder="Search campus library..."
                    disabled={savingCopies}
                    onChange={(selected) => {
                      const nextLib = selected[0] || null;
                      setAddCopiesForm((prev) => ({
                        ...prev,
                        selected_library: nextLib,
                        selected_rack: null,
                      }));
                      resetAndLoadRacks(nextLib?.id);
                    }}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="addCopiesRack">
                  <Form.Label>Rack / Shelf (Optional)</Form.Label>
                  <AsyncTypeahead
                    id="add-copies-rack-typeahead"
                    clearButton
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={rackSearching}
                    options={rackOptions}
                    selected={addCopiesForm.selected_rack ? [addCopiesForm.selected_rack] : []}
                    onSearch={(q) => searchRacks(addCopiesForm.selected_library?.id, q)}
                    onInputChange={(text) => {
                      if (!text.trim() && addCopiesForm.selected_library?.id) {
                        searchRacks(addCopiesForm.selected_library.id, '');
                      }
                    }}
                    onFocus={() => {
                      if (addCopiesForm.selected_library?.id && rackOptions.length === 0) {
                        searchRacks(addCopiesForm.selected_library.id, '');
                      }
                    }}
                    placeholder={
                      addCopiesForm.selected_library
                        ? 'Search rack/shelf...'
                        : 'Select library first'
                    }
                    disabled={savingCopies || !addCopiesForm.selected_library}
                    onChange={(selected) =>
                      setAddCopiesForm((prev) => ({
                        ...prev,
                        selected_rack: selected[0] || null,
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="addCopiesCondition">
                  <Form.Label>Copy Condition</Form.Label>
                  <Typeahead
                    id="add-copies-condition-typeahead"
                    minLength={0}
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={copyConditionOptions}
                    selected={
                      addCopiesForm.copy_condition
                        ? copyConditionOptions.filter((o) => o.id === addCopiesForm.copy_condition)
                        : []
                    }
                    placeholder="Select condition..."
                    disabled={savingCopies}
                    onChange={(selected) =>
                      setAddCopiesForm((prev) => ({
                        ...prev,
                        copy_condition: selected[0]?.id || '',
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="addCopiesPrice">
                  <Form.Label>Cost / Price (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder="0.00"
                    value={addCopiesForm.price}
                    onChange={(e) =>
                      setAddCopiesForm((prev) => ({ ...prev, price: e.target.value }))
                    }
                    disabled={savingCopies}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="addCopiesAcc">
                  <Form.Label>Starting Accession No. (Optional)</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={60}
                    placeholder="Leave blank to auto-generate"
                    value={addCopiesForm.accession_no}
                    onChange={(e) =>
                      setAddCopiesForm((prev) => ({
                        ...prev,
                        accession_no: e.target.value.toUpperCase(),
                      }))
                    }
                    disabled={savingCopies}
                  />
                  <Form.Text className="text-muted">
                    {addAccPreview
                      ? `Will create: ${addAccPreview}`
                      : 'Auto-generated from branch prefix.'}
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="addCopiesBc">
                  <Form.Label>Starting Barcode (Optional)</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={80}
                    placeholder="Leave blank to auto-generate"
                    value={addCopiesForm.barcode_code}
                    onChange={(e) =>
                      setAddCopiesForm((prev) => ({
                        ...prev,
                        barcode_code: e.target.value.toUpperCase(),
                      }))
                    }
                    disabled={savingCopies}
                  />
                  <Form.Text className="text-muted">
                    {addBcPreview
                      ? `Will create: ${addBcPreview}`
                      : 'Defaults to BC-<Accession No.>.'}
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={6} className="d-flex align-items-center">
                <Form.Check
                  type="switch"
                  id="addCopiesRefOnly"
                  className="form-check-md mt-3"
                  label="Reference Only (Cannot be issued)"
                  checked={addCopiesForm.is_reference_only}
                  disabled={savingCopies}
                  onChange={(e) =>
                    setAddCopiesForm((prev) => ({
                      ...prev,
                      is_reference_only: e.target.checked,
                    }))
                  }
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={closeAddCopiesModal} disabled={savingCopies}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingCopies}>
              {savingCopies && <Spinner animation="border" size="sm" className="me-2" />}
              Add Copies
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* DEFAULT BOOTSTRAP MODAL 3: EDIT PHYSICAL COPY */}
      <Modal
        show={Boolean(editCopyTarget)}
        onHide={closeEditCopyModal}
        centered
        backdrop="static"
      >
        <Form onSubmit={handleSaveCopyEdit}>
          <Modal.Header closeButton={!savingCopyEdit}>
            <Modal.Title>Edit Copy — {editCopyTarget?.accession_no}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {isEditCopyLocked && (
              <Alert variant="warning" className="py-2 mb-3 small d-flex align-items-start gap-2">
                <i className="ti ti-alert-triangle"></i>
                <div>
                  {editCopyTarget?.availability_status === 'ISSUED'
                    ? 'This copy is currently on an active loan. Availability status, Campus Library, and Reference-Only setting cannot be changed until it is returned via Circulation.'
                    : 'This copy is currently on pickup hold for a reservation. Availability status, Campus Library, and Reference-Only setting cannot be changed until the reservation is fulfilled or cancelled.'}
                </div>
              </Alert>
            )}
            <Row className="g-3">
              <Col xs={12}>
                <Form.Group controlId="editCopyLibrary">
                  <Form.Label>
                    Campus Library <span className="text-danger">*</span>
                  </Form.Label>
                  <AsyncTypeahead
                    id="edit-copy-library-typeahead"
                    clearButton={!isEditCopyLocked}
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={modalLibrarySearching}
                    options={modalLibraryOptions}
                    selected={
                      editCopyForm.selected_library ? [editCopyForm.selected_library] : []
                    }
                    onSearch={(q) => searchModalLibraries(q)}
                    onInputChange={(text) => {
                      if (!text.trim()) searchModalLibraries('');
                    }}
                    onFocus={() => {
                      if (modalLibraryOptions.length === 0) searchModalLibraries('');
                    }}
                    placeholder="Search campus library..."
                    disabled={savingCopyEdit || isEditCopyLocked}
                    onChange={(selected) => {
                      const nextLib = selected[0] || null;
                      setEditCopyForm((prev) => ({
                        ...prev,
                        selected_library: nextLib,
                        selected_rack: null,
                      }));
                      resetAndLoadRacks(nextLib?.id);
                    }}
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="editCopyRack">
                  <Form.Label>Rack / Shelf (Optional)</Form.Label>
                  <AsyncTypeahead
                    id="edit-copy-rack-typeahead"
                    clearButton
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={rackSearching}
                    options={rackOptions}
                    selected={editCopyForm.selected_rack ? [editCopyForm.selected_rack] : []}
                    onSearch={(q) => searchRacks(editCopyForm.selected_library?.id, q)}
                    onInputChange={(text) => {
                      if (!text.trim() && editCopyForm.selected_library?.id) {
                        searchRacks(editCopyForm.selected_library.id, '');
                      }
                    }}
                    onFocus={() => {
                      if (editCopyForm.selected_library?.id && rackOptions.length === 0) {
                        searchRacks(editCopyForm.selected_library.id, '');
                      }
                    }}
                    placeholder={
                      editCopyForm.selected_library
                        ? 'Search rack/shelf...'
                        : 'Select library first'
                    }
                    disabled={savingCopyEdit || !editCopyForm.selected_library}
                    onChange={(selected) =>
                      setEditCopyForm((prev) => ({
                        ...prev,
                        selected_rack: selected[0] || null,
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="editCopyCondition">
                  <Form.Label>Copy Condition</Form.Label>
                  <Typeahead
                    id="edit-copy-condition-typeahead"
                    minLength={0}
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={copyConditionOptions}
                    selected={
                      editCopyForm.copy_condition
                        ? copyConditionOptions.filter((o) => o.id === editCopyForm.copy_condition)
                        : []
                    }
                    placeholder="Select condition..."
                    disabled={savingCopyEdit}
                    onChange={(selected) =>
                      setEditCopyForm((prev) => ({
                        ...prev,
                        copy_condition: selected[0]?.id || '',
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="editCopyStatus">
                  <Form.Label>Availability Status</Form.Label>
                  {isEditCopyLocked ? (
                    <Form.Control
                      type="text"
                      value={
                        editCopyTarget?.availability_status === 'ISSUED'
                          ? 'ISSUED (Return via Circulation)'
                          : 'RESERVED HOLD (Manage via Reservations)'
                      }
                      disabled
                    />
                  ) : (
                    <Typeahead
                      id="edit-copy-status-typeahead"
                      minLength={0}
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={editableAvailabilityOptions}
                      selected={
                        editCopyForm.availability_status
                          ? editableAvailabilityOptions.filter(
                              (o) => o.id === editCopyForm.availability_status
                            )
                          : []
                      }
                      placeholder="Select status..."
                      disabled={savingCopyEdit}
                      onChange={(selected) =>
                        setEditCopyForm((prev) => ({
                          ...prev,
                          availability_status: selected[0]?.id || '',
                        }))
                      }
                    />
                  )}
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="editCopyPrice">
                  <Form.Label>Cost / Price (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    min={0}
                    value={editCopyForm.price}
                    onChange={(e) =>
                      setEditCopyForm((prev) => ({ ...prev, price: e.target.value }))
                    }
                    disabled={savingCopyEdit}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="editCopyRfidEpc">
                  <Form.Label>RFID EPC (Optional)</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={100}
                    placeholder="Optional RFID tag EPC"
                    value={editCopyForm.rfid_epc}
                    onChange={(e) =>
                      setEditCopyForm((prev) => ({ ...prev, rfid_epc: e.target.value }))
                    }
                    disabled={savingCopyEdit}
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Check
                  type="switch"
                  id="editCopyRefOnly"
                  className="form-check-md"
                  label="Reference Only (Cannot be issued)"
                  checked={editCopyForm.is_reference_only}
                  disabled={savingCopyEdit || isEditCopyLocked}
                  onChange={(e) =>
                    setEditCopyForm((prev) => ({
                      ...prev,
                      is_reference_only: e.target.checked,
                    }))
                  }
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={closeEditCopyModal} disabled={savingCopyEdit}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingCopyEdit}>
              {savingCopyEdit && <Spinner animation="border" size="sm" className="me-2" />}
              Update Copy
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* DEFAULT BOOTSTRAP MODAL 4: DELETE CONFIRMATION */}
      <Modal
        show={Boolean(deleteTarget)}
        onHide={() => !deleting && setDeleteTarget(null)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title>Confirm Delete</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{deleteTarget?.label}</strong>?
          {deleteTarget?.type === 'book' &&
            ' Deletion is only allowed when no copies are currently issued or on pickup hold and no active reservations exist. All remaining physical copies of this book will also be removed.'}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" disabled={deleting} onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={deleting} onClick={handleConfirmDelete}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            Delete
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default LibraryCatalogAndCopies;
