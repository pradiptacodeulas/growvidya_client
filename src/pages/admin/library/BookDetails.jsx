import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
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
import Tab from 'react-bootstrap/Tab';
import Tabs from 'react-bootstrap/Tabs';
import Table from 'react-bootstrap/Table';
import { AsyncTypeahead, Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryBookByIdApi,
  updateLibraryBookApi,
  deleteLibraryBookApi,
  fetchBookCopiesApi,
  createBookCopyApi,
  updateBookCopyApi,
  deleteBookCopyApi,
  fetchLibraryCirculationsApi,
  fetchLibraryOptionsApi,
  fetchLibraryCategoriesApi,
  fetchLibraryAuthorsApi,
  fetchLibraryPublishersApi,
  fetchLibrariesApi,
  fetchRacksShelvesApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi, fetchSubjectsApi } from '../../../api/adminAcademic.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const EMPTY_BOOK_EDIT_FORM = {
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

const formatDate = (val) => {
  if (!val) return '-';
  if (typeof val === 'string') {
    const dateOnlyMatch = val.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      const [, y, m, d] = dateOnlyMatch;
      const localDate = new Date(Number(y), Number(m) - 1, Number(d));
      return Number.isNaN(localDate.getTime()) ? '-' : localDate.toLocaleDateString('en-GB');
    }
  }
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleDateString('en-GB');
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

const getLoanBadgeBg = (status) => {
  switch (String(status || '').toUpperCase()) {
    case 'ISSUED':
      return 'primary';
    case 'OVERDUE':
      return 'danger';
    case 'RETURNED':
      return 'success';
    case 'DAMAGED_RETURN':
      return 'warning';
    case 'LOST':
    case 'LOST_REPORTED':
      return 'dark';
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

const BookDetails = () => {
  const { id: encodedId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const bookId = Number(decodeParam(encodedId));

  // Granular RBAC
  const canEditBook = can('library/catalog', 'edit');
  const canDeleteBook = can('library/catalog', 'delete');
  const canAddCopy = can('library/copies', 'add') || can('library/catalog', 'add');
  const canEditCopy = can('library/copies', 'edit') || canEditBook;
  const canDeleteCopy = can('library/copies', 'delete') || canDeleteBook;

  // Main book record state
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState('copies');
  const [branchVersion, setBranchVersion] = useState(0);

  // Copies tab state (server-paginated)
  const [copies, setCopies] = useState([]);
  const [copyPagination, setCopyPagination] = useState(EMPTY_PAGINATION);
  const [copiesLoading, setCopiesLoading] = useState(false);
  const [copySearchInput, setCopySearchInput] = useState('');
  const [copySearch, setCopySearch] = useState('');
  const [copyStatusFilter, setCopyStatusFilter] = useState(null);
  const [copyPage, setCopyPage] = useState(1);
  const [copyLimit, setCopyLimit] = useState(10);

  // Borrowing History tab state (server-paginated)
  const [loans, setLoans] = useState([]);
  const [loanPagination, setLoanPagination] = useState(EMPTY_PAGINATION);
  const [loansLoading, setLoansLoading] = useState(false);
  const [loanSearchInput, setLoanSearchInput] = useState('');
  const [loanSearch, setLoanSearch] = useState('');
  const [loanPage, setLoanPage] = useState(1);
  const [loanLimit, setLoanLimit] = useState(10);

  // Schema options & lookup lists
  const [copyConditions, setCopyConditions] = useState([]);
  const [availabilityStatuses, setAvailabilityStatuses] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [defaultLibraryOpt, setDefaultLibraryOpt] = useState(null);

  // AsyncTypeahead search option caches
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [categorySearching, setCategorySearching] = useState(false);
  const [authorOptions, setAuthorOptions] = useState([]);
  const [authorSearching, setAuthorSearching] = useState(false);
  const [publisherOptions, setPublisherOptions] = useState([]);
  const [publisherSearching, setPublisherSearching] = useState(false);
  const [libraryOptions, setLibraryOptions] = useState([]);
  const [librarySearching, setLibrarySearching] = useState(false);
  const [rackOptions, setRackOptions] = useState([]);
  const [rackSearching, setRackSearching] = useState(false);

  // Modals
  const [showEditBookModal, setShowEditBookModal] = useState(false);
  const [bookForm, setBookForm] = useState(EMPTY_BOOK_EDIT_FORM);
  const [savingBook, setSavingBook] = useState(false);

  const [showAddCopiesModal, setShowAddCopiesModal] = useState(false);
  const [addCopiesForm, setAddCopiesForm] = useState(EMPTY_ADD_COPIES_FORM);
  const [savingCopies, setSavingCopies] = useState(false);

  const [editCopyTarget, setEditCopyTarget] = useState(null);
  const [editCopyForm, setEditCopyForm] = useState(EMPTY_EDIT_COPY_FORM);
  const [savingCopyEdit, setSavingCopyEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Sequence guards & double-submit refs
  const prevBookIdRef = useRef(bookId);
  const bookReqSeq = useRef(0);
  const staticLookupReqSeq = useRef(0);
  const copyReqSeq = useRef(0);
  const loanReqSeq = useRef(0);
  const catReqSeq = useRef(0);
  const autReqSeq = useRef(0);
  const pubReqSeq = useRef(0);
  const libReqSeq = useRef(0);
  const rackReqSeq = useRef(0);
  const clampedCopyFetchKeyRef = useRef('');
  const clampedLoanFetchKeyRef = useRef('');

  const savingBookRef = useRef(false);
  const savingCopiesRef = useRef(false);
  const savingCopyEditRef = useRef(false);
  const deletingRef = useRef(false);

  // Only allow copies/loans fetching once the matching book record has loaded
  const loadedBookId = book && Number(book.id) === bookId ? Number(book.id) : null;

  // Memoized Typeahead options
  const copyConditionOptions = useMemo(
    () => copyConditions.map((c) => ({ id: c, label: c.replace(/_/g, ' ') })),
    [copyConditions]
  );

  const availabilityFilterOptions = useMemo(
    () => availabilityStatuses.map((s) => ({ id: s, label: s.replace(/_/g, ' ') })),
    [availabilityStatuses]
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

  // Debounce tab searches without resetting page on mount or trailing-whitespace edits
  useEffect(() => {
    const trimmed = copySearchInput.trim();
    if (trimmed === copySearch) return undefined;
    const t = setTimeout(() => {
      setCopySearch(trimmed);
      setCopyPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [copySearchInput, copySearch]);

  useEffect(() => {
    const trimmed = loanSearchInput.trim();
    if (trimmed === loanSearch) return undefined;
    const t = setTimeout(() => {
      setLoanSearch(trimmed);
      setLoanPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [loanSearchInput, loanSearch]);

  // Load main book record
  const loadBook = useCallback(async () => {
    if (!Number.isInteger(bookId) || bookId <= 0) {
      setBook(null);
      setLoadError('Invalid book ID.');
      setLoading(false);
      return;
    }
    const seq = ++bookReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryBookByIdApi(bookId);
      if (seq !== bookReqSeq.current) return;
      setBook(res?.data || null);
    } catch (err) {
      if (seq !== bookReqSeq.current) return;
      const msg = err?.message || 'Failed to load book details.';
      setLoadError(msg);
      setBook(null);
    } finally {
      if (seq === bookReqSeq.current) setLoading(false);
    }
  }, [bookId]);

  // Load static lookups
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

      const formattedLibs = (
        libResult.status === 'fulfilled' ? extractArray(libResult.value) : []
      ).map(formatLibraryOption);
      setLibraryOptions(formattedLibs);
      const def = formattedLibs.find((l) => l.is_default_library) || formattedLibs[0] || null;
      setDefaultLibraryOpt(def);
    } catch (err) {
      if (seq !== staticLookupReqSeq.current) return;
      toast.error(err?.message || 'Failed to load library lookups.');
    }
  }, []);

  // Load server-paginated copies
  const loadCopies = useCallback(async () => {
    if (!Number.isInteger(bookId) || bookId <= 0) return;
    const seq = ++copyReqSeq.current;
    try {
      setCopiesLoading(true);
      const res = await fetchBookCopiesApi({
        book_id: bookId,
        page: copyPage,
        limit: copyLimit,
        search: copySearch || undefined,
        availability_status: copyStatusFilter?.id || undefined,
      });
      if (seq !== copyReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, copyPage, copyLimit);
      setCopies(items);
      setCopyPagination(pagination);
      if (pagination.page !== copyPage) {
        clampedCopyFetchKeyRef.current = `${bookId}|${pagination.page}|${copyLimit}|${copySearch}|${
          copyStatusFilter?.id || ''
        }|${branchVersion}`;
        setCopyPage(pagination.page);
      }
    } catch (err) {
      if (seq !== copyReqSeq.current) return;
      toast.error(err?.message || 'Failed to load physical copies.');
    } finally {
      if (seq === copyReqSeq.current) setCopiesLoading(false);
    }
  }, [bookId, copyPage, copyLimit, copySearch, copyStatusFilter, branchVersion]);

  // Load server-paginated borrowing history
  const loadLoans = useCallback(async () => {
    if (!Number.isInteger(bookId) || bookId <= 0) return;
    const seq = ++loanReqSeq.current;
    try {
      setLoansLoading(true);
      const res = await fetchLibraryCirculationsApi({
        book_id: bookId,
        page: loanPage,
        limit: loanLimit,
        search: loanSearch || undefined,
      });
      if (seq !== loanReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, loanPage, loanLimit);
      setLoans(items);
      setLoanPagination(pagination);
      if (pagination.page !== loanPage) {
        clampedLoanFetchKeyRef.current = `${bookId}|${pagination.page}|${loanLimit}|${loanSearch}|${branchVersion}`;
        setLoanPage(pagination.page);
      }
    } catch (err) {
      if (seq !== loanReqSeq.current) return;
      toast.error(err?.message || 'Failed to load borrowing history.');
    } finally {
      if (seq === loanReqSeq.current) setLoansLoading(false);
    }
  }, [bookId, loanPage, loanLimit, loanSearch, branchVersion]);

  // Load static lookups on mount & branch switch
  useEffect(() => {
    const t = setTimeout(() => {
      loadStaticLookups();
    }, 0);
    return () => clearTimeout(t);
  }, [loadStaticLookups, branchVersion]);

  // Reset tab/filter/copy/loan state when route :id changes, then load book
  useEffect(() => {
    const t = setTimeout(() => {
      if (prevBookIdRef.current !== bookId) {
        prevBookIdRef.current = bookId;
        copyReqSeq.current += 1;
        loanReqSeq.current += 1;
        clampedCopyFetchKeyRef.current = '';
        clampedLoanFetchKeyRef.current = '';

        setShowEditBookModal(false);
        setBookForm(EMPTY_BOOK_EDIT_FORM);
        setShowAddCopiesModal(false);
        setAddCopiesForm(EMPTY_ADD_COPIES_FORM);
        setEditCopyTarget(null);
        setEditCopyForm(EMPTY_EDIT_COPY_FORM);
        setDeleteTarget(null);

        setBook(null);
        setLoading(true);
        setLoadError('');
        setActiveTab('copies');

        setCopies([]);
        setCopyPagination(EMPTY_PAGINATION);
        setCopySearchInput('');
        setCopySearch('');
        setCopyStatusFilter(null);
        setCopyPage(1);

        setLoans([]);
        setLoanPagination(EMPTY_PAGINATION);
        setLoanSearchInput('');
        setLoanSearch('');
        setLoanPage(1);
      }
      loadBook();
    }, 0);
    return () => clearTimeout(t);
  }, [bookId, loadBook, branchVersion]);

  // Wait until matching book has loaded before fetching copies
  useEffect(() => {
    if (activeTab !== 'copies' || !loadedBookId) return undefined;
    const currentKey = `${bookId}|${copyPage}|${copyLimit}|${copySearch}|${
      copyStatusFilter?.id || ''
    }|${branchVersion}`;
    if (clampedCopyFetchKeyRef.current && clampedCopyFetchKeyRef.current === currentKey) {
      clampedCopyFetchKeyRef.current = '';
      return undefined;
    }
    clampedCopyFetchKeyRef.current = '';
    const t = setTimeout(() => {
      loadCopies();
    }, 0);
    return () => clearTimeout(t);
  }, [
    activeTab,
    loadedBookId,
    bookId,
    copyPage,
    copyLimit,
    copySearch,
    copyStatusFilter,
    branchVersion,
    loadCopies,
  ]);

  // Wait until matching book has loaded before fetching borrowing history
  useEffect(() => {
    if (activeTab !== 'loans' || !loadedBookId) return undefined;
    const currentKey = `${bookId}|${loanPage}|${loanLimit}|${loanSearch}|${branchVersion}`;
    if (clampedLoanFetchKeyRef.current && clampedLoanFetchKeyRef.current === currentKey) {
      clampedLoanFetchKeyRef.current = '';
      return undefined;
    }
    clampedLoanFetchKeyRef.current = '';
    const t = setTimeout(() => {
      loadLoans();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadedBookId, bookId, loanPage, loanLimit, loanSearch, branchVersion, loadLoans]);

  // Branch change listener (resets caches/rows/filters and bumps branchVersion so React flushes before fetching)
  useEffect(() => {
    const onBranchChanged = () => {
      bookReqSeq.current += 1;
      staticLookupReqSeq.current += 1;
      copyReqSeq.current += 1;
      loanReqSeq.current += 1;
      catReqSeq.current += 1;
      autReqSeq.current += 1;
      pubReqSeq.current += 1;
      libReqSeq.current += 1;
      rackReqSeq.current += 1;
      clampedCopyFetchKeyRef.current = '';
      clampedLoanFetchKeyRef.current = '';

      setShowEditBookModal(false);
      setBookForm(EMPTY_BOOK_EDIT_FORM);
      setShowAddCopiesModal(false);
      setAddCopiesForm(EMPTY_ADD_COPIES_FORM);
      setEditCopyTarget(null);
      setEditCopyForm(EMPTY_EDIT_COPY_FORM);
      setDeleteTarget(null);

      setBook(null);
      setLoading(true);
      setLoadError('');

      setCopies([]);
      setCopyPagination(EMPTY_PAGINATION);
      setCopySearchInput('');
      setCopySearch('');
      setCopyStatusFilter(null);
      setCopyPage(1);

      setLoans([]);
      setLoanPagination(EMPTY_PAGINATION);
      setLoanSearchInput('');
      setLoanSearch('');
      setLoanPage(1);

      setCategoryOptions([]);
      setAuthorOptions([]);
      setPublisherOptions([]);
      setLibraryOptions([]);
      setRackOptions([]);
      setRackSearching(false);
      setDefaultLibraryOpt(null);
      setClasses([]);
      setSubjects([]);

      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChanged);
    return () => window.removeEventListener('branch_changed', onBranchChanged);
  }, []);

  // AsyncTypeahead server searches
  const searchCategories = useCallback(async (query = '') => {
    const seq = ++catReqSeq.current;
    try {
      setCategorySearching(true);
      const res = await fetchLibraryCategoriesApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== catReqSeq.current) return;
      setCategoryOptions(extractArray(res).map(formatCategoryOption));
    } catch {
      if (seq === catReqSeq.current) setCategoryOptions([]);
    } finally {
      if (seq === catReqSeq.current) setCategorySearching(false);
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

  const searchLibraries = useCallback(async (query = '') => {
    const seq = ++libReqSeq.current;
    try {
      setLibrarySearching(true);
      const res = await fetchLibrariesApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== libReqSeq.current) return;
      setLibraryOptions(extractArray(res).map(formatLibraryOption));
    } catch {
      if (seq === libReqSeq.current) setLibraryOptions([]);
    } finally {
      if (seq === libReqSeq.current) setLibrarySearching(false);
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

  // =========================================================
  // EDIT BOOK MODAL
  // =========================================================
  const openEditBookModal = () => {
    if (!book) return;
    setBookForm({
      title: book.title || '',
      subtitle: book.subtitle || '',
      selected_category: book.category_id
        ? {
            id: String(book.category_id),
            label: book.category_code
              ? `${book.category_name} (${book.category_code})`
              : book.category_name || `Category #${book.category_id}`,
          }
        : null,
      selected_authors: Array.isArray(book.authors)
        ? book.authors.map((a) => ({ id: String(a.id), label: a.name }))
        : [],
      selected_publisher: book.publisher_id
        ? {
            id: String(book.publisher_id),
            label: book.publisher_name || `Publisher #${book.publisher_id}`,
          }
        : null,
      selected_class: book.class_id
        ? {
            id: String(book.class_id),
            label: book.class_name || `Class #${book.class_id}`,
          }
        : null,
      selected_subject: book.subject_id
        ? {
            id: String(book.subject_id),
            label: book.subject_name || `Subject #${book.subject_id}`,
          }
        : null,
      isbn_13: book.isbn_13 || '',
      ddc_call_number: book.ddc_call_number || book.ddc_classification || '',
      edition: book.edition || '',
      publication_year: book.publication_year ? String(book.publication_year) : '',
      language: book.language || '',
      pages: book.pages ? String(book.pages) : '',
      price:
        book.replacement_price !== null && book.replacement_price !== undefined
          ? String(book.replacement_price)
          : '',
    });
    setShowEditBookModal(true);
  };

  const handleSaveBookEdit = async (e) => {
    e.preventDefault();
    if (savingBookRef.current) return;
    const title = bookForm.title.trim();
    if (!title || !bookForm.selected_category?.id) {
      toast.warning('Book title and category are required.');
      return;
    }
    savingBookRef.current = true;
    try {
      setSavingBook(true);
      await updateLibraryBookApi(bookId, {
        title,
        subtitle: bookForm.subtitle.trim() || null,
        category_id: Number(bookForm.selected_category.id),
        author_ids: bookForm.selected_authors.map((a) => Number(a.id)),
        publisher_id: bookForm.selected_publisher?.id
          ? Number(bookForm.selected_publisher.id)
          : null,
        class_id: bookForm.selected_class?.id ? Number(bookForm.selected_class.id) : null,
        subject_id: bookForm.selected_subject?.id ? Number(bookForm.selected_subject.id) : null,
        isbn_13: bookForm.isbn_13.trim() || null,
        ddc_call_number: bookForm.ddc_call_number.trim() || null,
        edition: bookForm.edition.trim() || null,
        publication_year: bookForm.publication_year ? Number(bookForm.publication_year) : null,
        language: bookForm.language.trim() || null,
        pages: bookForm.pages ? Number(bookForm.pages) : null,
        replacement_price: bookForm.price !== '' ? Number(bookForm.price) : 0,
      });
      toast.success('Book updated successfully.');
      setShowEditBookModal(false);
      await loadBook();
    } catch (err) {
      toast.error(err?.message || 'Failed to update book.');
    } finally {
      savingBookRef.current = false;
      setSavingBook(false);
    }
  };

  // =========================================================
  // ADD COPIES MODAL
  // =========================================================
  const openAddCopiesModal = () => {
    if (!book) return;
    setAddCopiesForm({
      ...EMPTY_ADD_COPIES_FORM,
      selected_library: defaultLibraryOpt,
      copy_condition: copyConditions[0] || '',
      price:
        book.replacement_price !== null && book.replacement_price !== undefined
          ? String(book.replacement_price)
          : '',
    });
    setShowAddCopiesModal(true);
    resetAndLoadRacks(defaultLibraryOpt?.id);
  };

  const handleAddCopiesSubmit = async (e) => {
    e.preventDefault();
    if (savingCopiesRef.current) return;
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
        book_id: bookId,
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
      setShowAddCopiesModal(false);
      setAddCopiesForm(EMPTY_ADD_COPIES_FORM);
      if (copyPage !== 1) {
        setCopyPage(1);
        await loadBook();
      } else {
        await Promise.all([loadBook(), ...(activeTab === 'copies' ? [loadCopies()] : [])]);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to add physical copies.');
    } finally {
      savingCopiesRef.current = false;
      setSavingCopies(false);
    }
  };

  // =========================================================
  // EDIT COPY MODAL
  // =========================================================
  const openEditCopyModal = (copy) => {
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

    setEditCopyTarget(copy);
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
      setEditCopyTarget(null);
      setEditCopyForm(EMPTY_EDIT_COPY_FORM);
      await Promise.all([loadBook(), loadCopies()]);
    } catch (err) {
      toast.error(err?.message || 'Failed to update physical copy.');
    } finally {
      savingCopyEditRef.current = false;
      setSavingCopyEdit(false);
    }
  };

  // =========================================================
  // DELETE HANDLER
  // =========================================================
  const handleConfirmDelete = async () => {
    if (deletingRef.current || !deleteTarget) return;
    deletingRef.current = true;
    try {
      setDeleting(true);
      if (deleteTarget.type === 'book') {
        await deleteLibraryBookApi(deleteTarget.id);
        toast.success('Book deleted.');
        setDeleteTarget(null);
        navigate('/admin/library/catalog');
      } else if (deleteTarget.type === 'copy') {
        await deleteBookCopyApi(deleteTarget.id);
        toast.success('Physical copy deleted.');
        setDeleteTarget(null);
        await Promise.all([loadBook(), loadCopies()]);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to delete record.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const handleRefresh = () => {
    loadBook();
    if (!loadedBookId) return;
    if (activeTab === 'copies') loadCopies();
    else loadLoans();
  };

  // Shared Pagination Footer
  const renderPaginationFooter = ({
    pagination,
    currentLimit,
    onPageChange,
    onLimitChange,
    label,
    isLoading,
  }) => {
    const { total, page, limit, totalPages } = pagination;
    const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
    const endItem = Math.min(page * limit, total);
    const pages = getPaginationRange(page, totalPages);

    return (
      <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
        <Stack direction="horizontal" gap={2} className="align-items-center flex-wrap">
          <span className="text-muted">
            Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
            <strong>{total}</strong> {label}
          </span>
          <span className="text-muted">|</span>
          <span>Rows:</span>
          <Form.Select
            className="w-auto"
            value={currentLimit}
            disabled={isLoading}
            aria-label={`Rows per page for ${label}`}
            onChange={(e) => {
              onLimitChange(Number(e.target.value));
              onPageChange(1);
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
            disabled={isLoading || page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
          />
          {pages.map((p, idx) =>
            p === '...' ? (
              <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
            ) : (
              <Pagination.Item
                key={p}
                active={p === page}
                disabled={isLoading}
                onClick={() => onPageChange(p)}
              >
                {p}
              </Pagination.Item>
            )
          )}
          <Pagination.Next
            disabled={isLoading || page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          />
        </Pagination>
      </Card.Footer>
    );
  };

  if ((loading && !book) || (book && Number(book.id) !== bookId)) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" variant="primary" className="mb-2" />
            <div>Loading book details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Book Not Found:</strong>{' '}
            {loadError || 'This book does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={() => navigate('/admin/library/catalog')}>
            Back to Books
          </Button>
        </Alert>
      </div>
    );
  }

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
      {/* Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={() => navigate('/admin/library/catalog')}
            >
              Back
            </Button>
            <h3 className="mb-0 fw-bold">{book.title}</h3>
            {book.category_name && (
              <Badge bg="primary" text="white">
                {book.category_name}
              </Badge>
            )}
          </div>
          {book.subtitle && <div className="text-muted mt-1">{book.subtitle}</div>}
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              onClick={handleRefresh}
              disabled={loading || copiesLoading || loansLoading}
            >
              {loading || copiesLoading || loansLoading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
            {canAddCopy && (
              <Button variant="success" onClick={openAddCopiesModal}>
                Add Copies
              </Button>
            )}
            {canEditBook && (
              <Button variant="outline-secondary" onClick={openEditBookModal}>
                Edit Book
              </Button>
            )}
            {canDeleteBook && (
              <Button
                variant="outline-danger"
                onClick={() =>
                  setDeleteTarget({
                    type: 'book',
                    id: book.id,
                    label: book.title,
                  })
                }
              >
                Delete
              </Button>
            )}
          </Stack>
        </Col>
      </Row>

      {/* Book Overview Summary Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Book Overview
          </Card.Title>
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Badge bg="secondary" text="white">
              Total: {book.total_copies ?? 0}
            </Badge>
            <Badge bg="success" text="white">
              Available: {book.available_copies ?? 0}
            </Badge>
            <Badge bg="primary" text="white">
              Issued: {book.issued_copies ?? 0}
            </Badge>
            {Number(book.reserved_copies) > 0 && (
              <Badge bg="info" text="white">
                Reserved: {book.reserved_copies}
              </Badge>
            )}
            {Number(book.reference_copies) > 0 && (
              <Badge bg="dark" text="white">
                Ref Only: {book.reference_copies}
              </Badge>
            )}
          </Stack>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col md={4} sm={6}>
              <div className="text-muted small">Authors</div>
              <div className="fw-semibold">{book.authors_list || '-'}</div>
            </Col>
            <Col md={4} sm={6}>
              <div className="text-muted small">Publisher</div>
              <div className="fw-semibold">{book.publisher_name || '-'}</div>
            </Col>
            <Col md={4} sm={6}>
              <div className="text-muted small">Category</div>
              <div className="fw-semibold">
                {book.category_name}
                {book.category_code ? ` (${book.category_code})` : ''}
              </div>
            </Col>
            <Col md={3} sm={6}>
              <div className="text-muted small">ISBN-13</div>
              <div className="fw-semibold">{book.isbn_13 || '-'}</div>
            </Col>
            <Col md={3} sm={6}>
              <div className="text-muted small">DDC / Call No.</div>
              <div className="fw-semibold">{book.ddc_call_number || '-'}</div>
            </Col>
            <Col md={3} sm={6}>
              <div className="text-muted small">Cost / Price</div>
              <div className="fw-semibold">
                ₹{Number(book.replacement_price ?? 0).toFixed(2)}
              </div>
            </Col>
            <Col md={3} sm={6}>
              <div className="text-muted small">Edition / Year</div>
              <div className="fw-semibold">
                {book.edition || '-'}
                {book.publication_year ? ` (${book.publication_year})` : ''}
              </div>
            </Col>
            <Col md={3} sm={6}>
              <div className="text-muted small">Class / Subject</div>
              <div className="fw-semibold">
                {book.class_name || book.subject_name
                  ? `${book.class_name ? `Class ${book.class_name}` : ''}${
                      book.class_name && book.subject_name ? ' • ' : ''
                    }${book.subject_name || ''}`
                  : '-'}
              </div>
            </Col>
            <Col md={3} sm={6}>
              <div className="text-muted small">Language</div>
              <div className="fw-semibold">{book.language || '-'}</div>
            </Col>
            <Col md={3} sm={6}>
              <div className="text-muted small">Pages</div>
              <div className="fw-semibold">{book.pages || '-'}</div>
            </Col>
            <Col md={3} sm={6}>
              <div className="text-muted small">Branch</div>
              <div className="fw-semibold">{book.branch_name || '-'}</div>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Official React-Bootstrap Tabs */}
      <Tabs
        id="book-details-tabs"
        activeKey={activeTab}
        onSelect={(k) => k && setActiveTab(k)}
        className="mb-3"
      >
        {/* TAB 1: PHYSICAL COPIES */}
        <Tab eventKey="copies" title="Physical Copies">
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Row className="align-items-center g-2">
                <Col md={5}>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-search"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="text"
                      placeholder="Search accession no, barcode, rack..."
                      value={copySearchInput}
                      onChange={(e) => setCopySearchInput(e.target.value)}
                    />
                    {copySearchInput && (
                      <Button
                        variant="outline-secondary"
                        title="Clear search"
                        onClick={() => setCopySearchInput('')}
                      >
                        <i className="ti ti-x"></i>
                      </Button>
                    )}
                  </InputGroup>
                </Col>
                <Col md={4}>
                  <Typeahead
                    id="book-copies-status-filter"
                    clearButton
                    minLength={0}
                    positionFixed
                    flip
                    filterBy={filterTypeaheadOptions}
                    options={availabilityFilterOptions}
                    selected={copyStatusFilter ? [copyStatusFilter] : []}
                    placeholder="Filter by Availability..."
                    onChange={(selected) => {
                      setCopyStatusFilter(selected[0] || null);
                      setCopyPage(1);
                    }}
                  />
                </Col>
                <Col md={3} className="text-md-end">
                  {canAddCopy && (
                    <Button variant="primary" onClick={openAddCopiesModal}>
                      Add Copies
                    </Button>
                  )}
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th>#</th>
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
                  {copiesLoading && copies.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-5">
                        <Spinner animation="border" variant="primary" />
                      </td>
                    </tr>
                  ) : copies.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-5 text-muted">
                        {copySearch || copyStatusFilter
                          ? 'No physical copies match your filter.'
                          : 'No physical copies added for this book yet.'}
                      </td>
                    </tr>
                  ) : (
                    copies.map((cp, idx) => (
                      <tr key={cp.id}>
                        <td>{(copyPagination.page - 1) * copyPagination.limit + idx + 1}</td>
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
                          {cp.library_id ? (
                            <Button
                              variant="link"
                              className="p-0 text-decoration-none"
                              onClick={() =>
                                navigate(
                                  `/admin/library/details/library/${encodeParam(cp.library_id)}`
                                )
                              }
                            >
                              {cp.library_name}
                              {cp.library_code ? ` (${cp.library_code})` : ''}
                            </Button>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td>
                          {cp.rack_shelf_id ? (
                            <Button
                              variant="link"
                              className="p-0 text-decoration-none"
                              onClick={() =>
                                navigate(
                                  `/admin/library/details/rack/${encodeParam(cp.rack_shelf_id)}`
                                )
                              }
                            >
                              {cp.rack_code} / {cp.shelf_code || cp.shelf_label}
                            </Button>
                          ) : (
                            '-'
                          )}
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
                                onClick={() => openEditCopyModal(cp)}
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
                                    label: `Copy ${cp.accession_no}`,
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
            </Card.Body>

            {renderPaginationFooter({
              pagination: copyPagination,
              currentLimit: copyLimit,
              onPageChange: setCopyPage,
              onLimitChange: setCopyLimit,
              label: 'copies',
              isLoading: copiesLoading,
            })}
          </Card>
        </Tab>

        {/* TAB 2: BORROWING HISTORY */}
        <Tab eventKey="loans" title="Borrowing History">
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Row className="align-items-center justify-content-between g-2">
                <Col md={6}>
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Borrowing History
                  </Card.Title>
                </Col>
                <Col md={6}>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-search"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="text"
                      placeholder="Search loan no, accession no, member..."
                      value={loanSearchInput}
                      onChange={(e) => setLoanSearchInput(e.target.value)}
                    />
                    {loanSearchInput && (
                      <Button
                        variant="outline-secondary"
                        title="Clear search"
                        onClick={() => setLoanSearchInput('')}
                      >
                        <i className="ti ti-x"></i>
                      </Button>
                    )}
                  </InputGroup>
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="mb-0 align-middle">
                <thead className="table-light">
                  <tr>
                    <th>#</th>
                    <th>Loan No.</th>
                    <th>Accession No.</th>
                    <th>Member</th>
                    <th>Issued</th>
                    <th>Due Date</th>
                    <th>Returned</th>
                    <th>Status</th>
                    <th className="text-end">Fine</th>
                  </tr>
                </thead>
                <tbody>
                  {loansLoading && loans.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-5">
                        <Spinner animation="border" variant="primary" />
                      </td>
                    </tr>
                  ) : loans.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="text-center py-5 text-muted">
                        {loanSearch
                          ? 'No borrowing records match your search.'
                          : 'No borrowing history recorded for this book yet.'}
                      </td>
                    </tr>
                  ) : (
                    loans.map((loan, idx) => {
                      const displayLoanStatus = loan.effective_loan_status || loan.loan_status;
                      return (
                        <tr key={loan.id}>
                          <td>{(loanPagination.page - 1) * loanPagination.limit + idx + 1}</td>
                          <td className="fw-semibold">{loan.loan_no || loan.circulation_no}</td>
                          <td>{loan.accession_no || '-'}</td>
                          <td>
                            <div className="fw-semibold">{loan.member_name || '-'}</div>
                            {loan.library_card_no && (
                              <small className="text-muted d-block">{loan.library_card_no}</small>
                            )}
                          </td>
                          <td>{formatDate(loan.issued_at || loan.issue_date)}</td>
                          <td>{formatDate(loan.due_date)}</td>
                          <td>{formatDate(loan.returned_at || loan.return_date)}</td>
                          <td>
                            <Badge bg={getLoanBadgeBg(displayLoanStatus)} text="white">
                              {String(displayLoanStatus || '').replace(/_/g, ' ')}
                            </Badge>
                          </td>
                          <td className="text-end">
                            {Number(loan.fine_amount || 0) > 0
                              ? `₹${Number(loan.fine_amount).toFixed(2)}`
                              : '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            {renderPaginationFooter({
              pagination: loanPagination,
              currentLimit: loanLimit,
              onPageChange: setLoanPage,
              onLimitChange: setLoanLimit,
              label: 'loans',
              isLoading: loansLoading,
            })}
          </Card>
        </Tab>
      </Tabs>

      {/* EDIT BOOK MODAL */}
      <Modal
        show={showEditBookModal}
        onHide={() => !savingBook && setShowEditBookModal(false)}
        size="lg"
        centered
        backdrop="static"
      >
        <Form onSubmit={handleSaveBookEdit}>
          <Modal.Header closeButton={!savingBook}>
            <Modal.Title>Edit Book Details</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={8}>
                <Form.Group controlId="editBookTitle">
                  <Form.Label>
                    Book Title <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={255}
                    value={bookForm.title}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, title: e.target.value }))}
                    required
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="editBookCategory">
                  <Form.Label>
                    Category <span className="text-danger">*</span>
                  </Form.Label>
                  <AsyncTypeahead
                    id="edit-book-category-typeahead"
                    clearButton
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={categorySearching}
                    options={categoryOptions}
                    selected={bookForm.selected_category ? [bookForm.selected_category] : []}
                    onSearch={(q) => searchCategories(q)}
                    onInputChange={(text) => {
                      if (!text.trim()) searchCategories('');
                    }}
                    onFocus={() => {
                      if (categoryOptions.length === 0) searchCategories('');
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
                <Form.Group controlId="editBookSubtitle">
                  <Form.Label>Subtitle (Optional)</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={255}
                    value={bookForm.subtitle}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, subtitle: e.target.value }))
                    }
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="editBookAuthors">
                  <Form.Label>Authors (Optional)</Form.Label>
                  <AsyncTypeahead
                    id="edit-book-authors-typeahead"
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
                    placeholder="Search author(s)..."
                    disabled={savingBook}
                    onChange={(selected) =>
                      setBookForm((prev) => ({ ...prev, selected_authors: selected }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="editBookPublisher">
                  <Form.Label>Publisher (Optional)</Form.Label>
                  <AsyncTypeahead
                    id="edit-book-publisher-typeahead"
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
                <Form.Group controlId="editBookClass">
                  <Form.Label>Class (Optional)</Form.Label>
                  <Typeahead
                    id="edit-book-class-typeahead"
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
                <Form.Group controlId="editBookSubject">
                  <Form.Label>Subject (Optional)</Form.Label>
                  <Typeahead
                    id="edit-book-subject-typeahead"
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
                <Form.Group controlId="editBookIsbn13">
                  <Form.Label>ISBN-13</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={30}
                    value={bookForm.isbn_13}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, isbn_13: e.target.value }))}
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="editBookDdc">
                  <Form.Label>DDC / Call No.</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={60}
                    value={bookForm.ddc_call_number}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, ddc_call_number: e.target.value }))
                    }
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="editBookPrice">
                  <Form.Label>Cost / Price (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    min={0}
                    value={bookForm.price}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, price: e.target.value }))}
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="editBookEdition">
                  <Form.Label>Edition</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={60}
                    value={bookForm.edition}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, edition: e.target.value }))}
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="editBookYear">
                  <Form.Label>Publication Year</Form.Label>
                  <Form.Control
                    type="number"
                    min={1400}
                    max={2100}
                    value={bookForm.publication_year}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, publication_year: e.target.value }))
                    }
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="editBookLanguage">
                  <Form.Label>Language</Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={50}
                    value={bookForm.language}
                    onChange={(e) =>
                      setBookForm((prev) => ({ ...prev, language: e.target.value }))
                    }
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="editBookPages">
                  <Form.Label>Pages</Form.Label>
                  <Form.Control
                    type="number"
                    min={1}
                    max={50000}
                    value={bookForm.pages}
                    onChange={(e) => setBookForm((prev) => ({ ...prev, pages: e.target.value }))}
                    disabled={savingBook}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              onClick={() => setShowEditBookModal(false)}
              disabled={savingBook}
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingBook}>
              {savingBook && <Spinner animation="border" size="sm" className="me-2" />}
              Update Book
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ADD COPIES MODAL */}
      <Modal
        show={showAddCopiesModal}
        onHide={() => !savingCopies && setShowAddCopiesModal(false)}
        size="lg"
        centered
        backdrop="static"
      >
        <Form onSubmit={handleAddCopiesSubmit}>
          <Modal.Header closeButton={!savingCopies}>
            <Modal.Title>Add Physical Copies — {book.title}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={3}>
                <Form.Group controlId="detAddQty">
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
                <Form.Group controlId="detAddLib">
                  <Form.Label>
                    Campus Library <span className="text-danger">*</span>
                  </Form.Label>
                  <AsyncTypeahead
                    id="det-add-copies-lib"
                    clearButton
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={librarySearching}
                    options={libraryOptions}
                    selected={
                      addCopiesForm.selected_library ? [addCopiesForm.selected_library] : []
                    }
                    onSearch={(q) => searchLibraries(q)}
                    onInputChange={(text) => {
                      if (!text.trim()) searchLibraries('');
                    }}
                    onFocus={() => {
                      if (libraryOptions.length === 0) searchLibraries('');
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
                <Form.Group controlId="detAddRack">
                  <Form.Label>Rack / Shelf (Optional)</Form.Label>
                  <AsyncTypeahead
                    id="det-add-copies-rack"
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
                <Form.Group controlId="detAddCondition">
                  <Form.Label>Copy Condition</Form.Label>
                  <Typeahead
                    id="det-add-copies-cond"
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
                <Form.Group controlId="detAddPrice">
                  <Form.Label>Cost / Price (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    min={0}
                    value={addCopiesForm.price}
                    onChange={(e) =>
                      setAddCopiesForm((prev) => ({ ...prev, price: e.target.value }))
                    }
                    disabled={savingCopies}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="detAddAcc">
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
                <Form.Group controlId="detAddBc">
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
                  id="detAddRefOnly"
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
            <Button
              variant="secondary"
              onClick={() => setShowAddCopiesModal(false)}
              disabled={savingCopies}
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingCopies}>
              {savingCopies && <Spinner animation="border" size="sm" className="me-2" />}
              Add Copies
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* EDIT COPY MODAL */}
      <Modal
        show={Boolean(editCopyTarget)}
        onHide={() => !savingCopyEdit && setEditCopyTarget(null)}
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
                <Form.Group controlId="detEditCopyLib">
                  <Form.Label>
                    Campus Library <span className="text-danger">*</span>
                  </Form.Label>
                  <AsyncTypeahead
                    id="det-edit-copy-lib"
                    clearButton={!isEditCopyLocked}
                    useCache={false}
                    minLength={0}
                    delay={300}
                    positionFixed
                    flip
                    filterBy={() => true}
                    isLoading={librarySearching}
                    options={libraryOptions}
                    selected={
                      editCopyForm.selected_library ? [editCopyForm.selected_library] : []
                    }
                    onSearch={(q) => searchLibraries(q)}
                    onInputChange={(text) => {
                      if (!text.trim()) searchLibraries('');
                    }}
                    onFocus={() => {
                      if (libraryOptions.length === 0) searchLibraries('');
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
                <Form.Group controlId="detEditCopyRack">
                  <Form.Label>Rack / Shelf (Optional)</Form.Label>
                  <AsyncTypeahead
                    id="det-edit-copy-rack"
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
                <Form.Group controlId="detEditCopyCond">
                  <Form.Label>Copy Condition</Form.Label>
                  <Typeahead
                    id="det-edit-copy-cond"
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
                <Form.Group controlId="detEditCopyStatus">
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
                      id="det-edit-copy-status"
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
                <Form.Group controlId="detEditCopyPrice">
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
                <Form.Group controlId="detEditCopyRfidEpc">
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
                  id="detEditCopyRefOnly"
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
            <Button
              variant="secondary"
              onClick={() => setEditCopyTarget(null)}
              disabled={savingCopyEdit}
            >
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingCopyEdit}>
              {savingCopyEdit && <Spinner animation="border" size="sm" className="me-2" />}
              Update Copy
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* DELETE CONFIRMATION MODAL */}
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

export default BookDetails;
