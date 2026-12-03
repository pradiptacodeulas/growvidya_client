import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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
  fetchLibraryByIdApi,
  searchLibraryLibrarianCandidatesApi,
  updateLibraryApi,
  deleteLibraryApi,
  fetchRacksShelvesApi,
  fetchBookCopiesApi,
  fetchLibraryCirculationsApi,
  fetchLibraryOptionsApi,
} from '../../../api/adminLibrary.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const formatPersonLabel = (person) => {
  const fullName =
    `${person.first_name || ''} ${person.last_name || ''}`.trim() || person.name || '';
  const code =
    person.teacher_id ||
    person.employee_id ||
    person.teacher_code ||
    person.email_address ||
    person.email ||
    '';
  if (fullName && code) return `${fullName} (${code})`;
  return fullName || code || `ID #${person.id}`;
};

const formatDate = (val) => {
  if (!val) return '-';
  const str = String(val).trim();
  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(val);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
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

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
};

const LibraryDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEdit = can('library/catalog', 'edit');
  const canDelete = can('library/catalog', 'delete');
  const canViewCopies = can('library/copies', 'view') || can('library/catalog', 'view');
  const canViewCirculations = can('library/circulation', 'view');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  // Core library state
  const [library, setLibrary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Active tab ('racks' | 'copies' | 'circulations')
  const [activeTab, setActiveTab] = useState('racks');

  // Dynamic schema options
  const [roleTypes, setRoleTypes] = useState([]);
  const [availabilityStatuses, setAvailabilityStatuses] = useState([]);
  const [loanStatuses, setLoanStatuses] = useState([]);

  // Edit mode & form
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    library_code: '',
    library_name: '',
    location_details: '',
    member_role_type: '',
    selected_librarians: [],
    seating_capacity: '0',
    is_default_library: false,
  });
  const [librarianOptions, setLibrarianOptions] = useState([]);
  const [librarianSearching, setLibrarianSearching] = useState(false);

  // Delete modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Tab 1: Racks state
  const [racks, setRacks] = useState([]);
  const [rackPagination, setRackPagination] = useState(EMPTY_PAGINATION);
  const [rackLoading, setRackLoading] = useState(false);
  const [rackSearchInput, setRackSearchInput] = useState('');
  const [rackSearch, setRackSearch] = useState('');
  const [rackPage, setRackPage] = useState(1);
  const [rackLimit, setRackLimit] = useState(10);

  // Tab 2: Copies state
  const [copies, setCopies] = useState([]);
  const [copyPagination, setCopyPagination] = useState(EMPTY_PAGINATION);
  const [copyLoading, setCopyLoading] = useState(false);
  const [copySearchInput, setCopySearchInput] = useState('');
  const [copySearch, setCopySearch] = useState('');
  const [copyStatus, setCopyStatus] = useState(null);
  const [copyPage, setCopyPage] = useState(1);
  const [copyLimit, setCopyLimit] = useState(10);

  // Tab 3: Circulations state
  const [circulations, setCirculations] = useState([]);
  const [circPagination, setCircPagination] = useState(EMPTY_PAGINATION);
  const [circLoading, setCircLoading] = useState(false);
  const [circSearchInput, setCircSearchInput] = useState('');
  const [circSearch, setCircSearch] = useState('');
  const [circStatus, setCircStatus] = useState(null);
  const [circPage, setCircPage] = useState(1);
  const [circLimit, setCircLimit] = useState(10);

  const [branchVersion, setBranchVersion] = useState(0);

  // Sequence guards
  const libReqSeq = useRef(0);
  const rackReqSeq = useRef(0);
  const copyReqSeq = useRef(0);
  const circReqSeq = useRef(0);
  const librarianReqSeq = useRef(0);

  // Debounce mount guards, route-id tracker & pagination-clamp guards
  const prevDecodedIdRef = useRef(decodedId);
  const rackSearchMountedRef = useRef(false);
  const copySearchMountedRef = useRef(false);
  const circSearchMountedRef = useRef(false);
  const skipNextRackFetchRef = useRef(false);
  const skipNextCopyFetchRef = useRef(false);
  const skipNextCircFetchRef = useRef(false);

  // Reset all component state whenever route :id changes
  useEffect(() => {
    if (prevDecodedIdRef.current === decodedId) return;
    prevDecodedIdRef.current = decodedId;

    setLibrary(null);
    setLoadError('');
    setLoading(isValidId);
    setIsEditing(false);
    setShowDeleteModal(false);
    setActiveTab('racks');
    setLibrarianOptions([]);

    setRacks([]);
    setRackPagination(EMPTY_PAGINATION);
    setRackSearchInput('');
    setRackSearch('');
    setRackPage(1);

    setCopies([]);
    setCopyPagination(EMPTY_PAGINATION);
    setCopySearchInput('');
    setCopySearch('');
    setCopyStatus(null);
    setCopyPage(1);

    setCirculations([]);
    setCircPagination(EMPTY_PAGINATION);
    setCircSearchInput('');
    setCircSearch('');
    setCircStatus(null);
    setCircPage(1);

    skipNextRackFetchRef.current = false;
    skipNextCopyFetchRef.current = false;
    skipNextCircFetchRef.current = false;
  }, [decodedId, isValidId]);

  // Debounce search inputs (skip initial mount; only reset page if trimmed value changed)
  useEffect(() => {
    if (!rackSearchMountedRef.current) {
      rackSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = rackSearchInput.trim();
    const t = setTimeout(() => {
      setRackSearch((prev) => {
        if (prev !== trimmed) {
          setRackPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [rackSearchInput]);

  useEffect(() => {
    if (!copySearchMountedRef.current) {
      copySearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = copySearchInput.trim();
    const t = setTimeout(() => {
      setCopySearch((prev) => {
        if (prev !== trimmed) {
          setCopyPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [copySearchInput]);

  useEffect(() => {
    if (!circSearchMountedRef.current) {
      circSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = circSearchInput.trim();
    const t = setTimeout(() => {
      setCircSearch((prev) => {
        if (prev !== trimmed) {
          setCircPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [circSearchInput]);

  const populateEditFormFromLibrary = useCallback((lib) => {
    if (!lib) return;
    const selectedLibrarians =
      Array.isArray(lib.librarians) && lib.librarians.length > 0
        ? lib.librarians.map((item) => ({
            id: String(item.id),
            label: item.name || `ID #${item.id}`,
          }))
        : Array.isArray(lib.librarian_user_ids) && lib.librarian_user_ids.length > 0
        ? lib.librarian_user_ids.map((idVal) => ({
            id: String(idVal),
            label: `ID #${idVal}`,
          }))
        : [];
    const roleType =
      lib.librarian_role_type ||
      lib.member_role_type ||
      (selectedLibrarians.length > 0 ? 'STAFF' : '');

    setEditForm({
      library_code: lib.library_code || '',
      library_name: lib.library_name || '',
      location_details: lib.building_floor || lib.location_details || '',
      member_role_type: roleType,
      selected_librarians: selectedLibrarians,
      seating_capacity:
        lib.seating_capacity !== undefined && lib.seating_capacity !== null
          ? String(lib.seating_capacity)
          : '0',
      is_default_library:
        Number(lib.is_default_library) === 1 || lib.is_default_library === true,
    });
  }, []);

  // Load schema options
  const loadSchemaOptions = useCallback(async () => {
    try {
      const optRes = await fetchLibraryOptionsApi();
      const opts = optRes?.data || {};
      const norm = (arr) =>
        Array.isArray(arr) ? arr.map((x) => (typeof x === 'object' && x !== null ? x.code : x)) : [];
      setRoleTypes(norm(opts.memberTypes).filter((mt) => ['TEACHER', 'STAFF'].includes(mt)));
      setAvailabilityStatuses(norm(opts.availabilityStatuses));
      setLoanStatuses(norm(opts.loanStatuses));
    } catch (err) {
      setRoleTypes([]);
      setAvailabilityStatuses([]);
      setLoanStatuses([]);
      toast.error(err?.message || 'Failed to load library options.');
    }
  }, []);

  // Load single library
  const loadLibrary = useCallback(async () => {
    if (!isValidId) {
      setLibrary(null);
      setLoadError('Invalid library identifier.');
      setLoading(false);
      return;
    }
    const seq = ++libReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryByIdApi(decodedId);
      if (seq !== libReqSeq.current) return;
      const found = res?.data || null;
      setLibrary(found);
      if (found) populateEditFormFromLibrary(found);
    } catch (err) {
      if (seq !== libReqSeq.current) return;
      setLibrary(null);
      setLoadError(err?.message || 'Library not found.');
    } finally {
      if (seq === libReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId, populateEditFormFromLibrary]);

  // Load paginated racks for this library
  const loadRacks = useCallback(async () => {
    if (!isValidId) return;
    const seq = ++rackReqSeq.current;
    try {
      setRackLoading(true);
      const res = await fetchRacksShelvesApi({
        library_id: decodedId,
        page: rackPage,
        limit: rackLimit,
        search: rackSearch || undefined,
      });
      if (seq !== rackReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, rackPage, rackLimit);
      setRacks(items);
      setRackPagination(pagination);
      if (pagination.page !== rackPage) {
        skipNextRackFetchRef.current = true;
        setRackPage(pagination.page);
      }
    } catch (err) {
      if (seq !== rackReqSeq.current) return;
      toast.error(err?.message || 'Failed to load racks.');
    } finally {
      if (seq === rackReqSeq.current) setRackLoading(false);
    }
  }, [decodedId, isValidId, rackPage, rackLimit, rackSearch]);

  // Load paginated copies for this library
  const loadCopies = useCallback(async () => {
    if (!isValidId || !canViewCopies) return;
    const seq = ++copyReqSeq.current;
    try {
      setCopyLoading(true);
      const res = await fetchBookCopiesApi({
        library_id: decodedId,
        page: copyPage,
        limit: copyLimit,
        search: copySearch || undefined,
        availability_status: copyStatus?.id || undefined,
      });
      if (seq !== copyReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, copyPage, copyLimit);
      setCopies(items);
      setCopyPagination(pagination);
      if (pagination.page !== copyPage) {
        skipNextCopyFetchRef.current = true;
        setCopyPage(pagination.page);
      }
    } catch (err) {
      if (seq !== copyReqSeq.current) return;
      toast.error(err?.message || 'Failed to load physical copies.');
    } finally {
      if (seq === copyReqSeq.current) setCopyLoading(false);
    }
  }, [decodedId, isValidId, canViewCopies, copyPage, copyLimit, copySearch, copyStatus]);

  // Load paginated circulations for this library
  const loadCirculations = useCallback(async () => {
    if (!isValidId || !canViewCirculations) return;
    const seq = ++circReqSeq.current;
    try {
      setCircLoading(true);
      const res = await fetchLibraryCirculationsApi({
        library_id: decodedId,
        page: circPage,
        limit: circLimit,
        search: circSearch || undefined,
        loan_status: circStatus?.id || undefined,
      });
      if (seq !== circReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, circPage, circLimit);
      setCirculations(items);
      setCircPagination(pagination);
      if (pagination.page !== circPage) {
        skipNextCircFetchRef.current = true;
        setCircPage(pagination.page);
      }
    } catch (err) {
      if (seq !== circReqSeq.current) return;
      toast.error(err?.message || 'Failed to load borrowing history.');
    } finally {
      if (seq === circReqSeq.current) setCircLoading(false);
    }
  }, [decodedId, isValidId, canViewCirculations, circPage, circLimit, circSearch, circStatus]);

  // AsyncTypeahead search for Teachers / Staff
  const searchLibrarians = useCallback(
    async (query = '', explicitRoleType = null) => {
      const targetRole = explicitRoleType ?? editForm.member_role_type;
      if (!targetRole) {
        setLibrarianOptions([]);
        return;
      }
      const seq = ++librarianReqSeq.current;
      try {
        setLibrarianSearching(true);
        const res = await searchLibraryLibrarianCandidatesApi({
          role_type: targetRole,
          search: String(query || '').trim() || undefined,
          limit: 25,
        });
        if (seq !== librarianReqSeq.current) return;
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.items)
          ? res.data.items
          : [];
        setLibrarianOptions(
          list.map((p) => ({
            id: String(p.id),
            label: formatPersonLabel(p),
          }))
        );
      } catch (err) {
        if (seq === librarianReqSeq.current) {
          setLibrarianOptions([]);
          toast.error(err?.message || 'Failed to load librarian candidates.');
        }
      } finally {
        if (seq === librarianReqSeq.current) setLibrarianSearching(false);
      }
    },
    [editForm.member_role_type]
  );

  // Load schema options once on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      loadSchemaOptions();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSchemaOptions]);

  // Load library details on :id or branch change
  useEffect(() => {
    const timer = setTimeout(() => {
      loadLibrary();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLibrary, branchVersion]);

  const isLibraryReady = Boolean(library?.id && Number(library.id) === decodedId);

  // Decoupled per-tab data loaders (re-triggered only when isLibraryReady flips or own params change)
  useEffect(() => {
    if (!isLibraryReady || activeTab !== 'racks') return undefined;
    if (skipNextRackFetchRef.current) {
      skipNextRackFetchRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      loadRacks();
    }, 0);
    return () => clearTimeout(timer);
  }, [isLibraryReady, activeTab, loadRacks]);

  useEffect(() => {
    if (!isLibraryReady || activeTab !== 'copies') return undefined;
    if (skipNextCopyFetchRef.current) {
      skipNextCopyFetchRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      loadCopies();
    }, 0);
    return () => clearTimeout(timer);
  }, [isLibraryReady, activeTab, loadCopies]);

  useEffect(() => {
    if (!isLibraryReady || activeTab !== 'circulations') return undefined;
    if (skipNextCircFetchRef.current) {
      skipNextCircFetchRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      loadCirculations();
    }, 0);
    return () => clearTimeout(timer);
  }, [isLibraryReady, activeTab, loadCirculations]);

  // Listen to branch_changed (reset filters, librarian options & trigger clean reload)
  useEffect(() => {
    const onBranchChange = () => {
      setIsEditing(false);
      setShowDeleteModal(false);
      setLibrary(null);
      setLibrarianOptions([]);

      setRacks([]);
      setRackPagination(EMPTY_PAGINATION);
      setRackSearchInput('');
      setRackSearch('');
      setRackPage(1);

      setCopies([]);
      setCopyPagination(EMPTY_PAGINATION);
      setCopySearchInput('');
      setCopySearch('');
      setCopyStatus(null);
      setCopyPage(1);

      setCirculations([]);
      setCircPagination(EMPTY_PAGINATION);
      setCircSearchInput('');
      setCircSearch('');
      setCircStatus(null);
      setCircPage(1);

      skipNextRackFetchRef.current = false;
      skipNextCopyFetchRef.current = false;
      skipNextCircFetchRef.current = false;
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const handleRefresh = () => {
    loadLibrary();
    if (isLibraryReady) {
      if (activeTab === 'racks') loadRacks();
      else if (activeTab === 'copies') loadCopies();
      else if (activeTab === 'circulations') loadCirculations();
    }
  };

  const handleToggleEdit = () => {
    if (!isEditing && library) {
      populateEditFormFromLibrary(library);
      const roleType = library.librarian_role_type || library.member_role_type || '';
      if (roleType) searchLibrarians('', roleType);
      else setLibrarianOptions([]);
    }
    setIsEditing((prev) => !prev);
  };

  const handleUpdateLibrary = async (e) => {
    e.preventDefault();
    if (saving || !library) return;

    const code = editForm.library_code.trim().toUpperCase();
    const name = editForm.library_name.trim();
    if (!code || !name) {
      toast.error('Library Code and Library Name are required.');
      return;
    }

    try {
      setSaving(true);
      const selectedIds = Array.isArray(editForm.selected_librarians)
        ? editForm.selected_librarians.map((opt) => Number(opt.id)).filter(Boolean)
        : [];
      const hasLibrarians = Boolean(editForm.member_role_type && selectedIds.length > 0);
      await updateLibraryApi(library.id, {
        library_code: code,
        library_name: name,
        building_floor: editForm.location_details.trim() || null,
        location_details: editForm.location_details.trim() || null,
        librarian_role_type: hasLibrarians ? editForm.member_role_type : null,
        librarian_user_id: hasLibrarians ? selectedIds[0] : null,
        librarian_user_ids: hasLibrarians ? selectedIds : [],
        seating_capacity:
          editForm.seating_capacity !== ''
            ? Math.max(0, parseInt(editForm.seating_capacity, 10) || 0)
            : 0,
        is_default_library: editForm.is_default_library ? 1 : 0,
      });
      toast.success('Campus library updated successfully.');
      setIsEditing(false);
      await loadLibrary();
    } catch (err) {
      toast.error(err?.message || 'Failed to update campus library.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!library || deleting) return;
    try {
      setDeleting(true);
      await deleteLibraryApi(library.id);
      toast.success('Campus library deleted.');
      navigate('/admin/library/libraries', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete campus library.');
    } finally {
      setDeleting(false);
    }
  };

  // Typeahead options
  const roleTypeOptions = useMemo(
    () =>
      roleTypes.map((code) => ({
        id: code,
        label: code === 'TEACHER' ? 'Teacher' : code === 'STAFF' ? 'Staff' : code,
      })),
    [roleTypes]
  );

  const selectedRoleTypeOption = useMemo(() => {
    if (!editForm.member_role_type) return [];
    const found = roleTypeOptions.find((o) => o.id === editForm.member_role_type);
    return found ? [found] : [{ id: editForm.member_role_type, label: editForm.member_role_type }];
  }, [editForm.member_role_type, roleTypeOptions]);

  const copyStatusOptions = useMemo(
    () =>
      availabilityStatuses.map((s) => ({
        id: s,
        label: String(s).replace(/_/g, ' '),
      })),
    [availabilityStatuses]
  );

  const loanStatusOptions = useMemo(
    () =>
      loanStatuses.map((s) => ({
        id: s,
        label: String(s).replace(/_/g, ' '),
      })),
    [loanStatuses]
  );

  const renderPaginationFooter = ({
    pagination,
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
      <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
        <Stack direction="horizontal" gap={2} className="text-muted flex-wrap">
          <span>
            Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
            <strong>{total}</strong> {label}
          </span>
          <span className="text-muted">|</span>
          <span>Rows:</span>
          <Form.Select
            className="w-auto"
            value={limit}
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

  if (loading && !library) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading campus library details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!library) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Library Not Found:</strong> {loadError || 'This campus library does not exist or is outside your branch scope.'}
          </div>
          <Button
            variant="outline-secondary"
            onClick={() =>
              window.history.length > 1 ? navigate(-1) : navigate('/admin/library')
            }
          >
            Back
          </Button>
        </Alert>
      </div>
    );
  }

  const isDefault = Number(library.is_default_library) === 1;
  const isRefreshing = loading || rackLoading || copyLoading || circLoading;

  return (
    <div className="content">
      {/* Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <Stack direction="horizontal" gap={2} className="flex-wrap align-items-center">
            <Button
              variant="outline-secondary"
              onClick={() =>
                window.history.length > 1 ? navigate(-1) : navigate('/admin/library')
              }
            >
              Back
            </Button>
            <div>
              <h3 className="mb-0 fw-bold d-inline-flex align-items-center gap-2 flex-wrap">
                <span>{library.library_name}</span>
                <Badge bg="secondary">{library.library_code}</Badge>
                {isDefault && <Badge bg="success">Default</Badge>}
              </h3>
              <div className="text-muted">Campus Library Details</div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            {canEdit && (
              <Button
                variant={isEditing ? 'secondary' : 'outline-primary'}
                onClick={handleToggleEdit}
                disabled={saving || deleting}
              >
                {isEditing ? 'Cancel Edit' : 'Edit Library'}
              </Button>
            )}
            {canDelete && (
              <Button
                variant="outline-danger"
                onClick={() => setShowDeleteModal(true)}
                disabled={saving || deleting}
              >
                Delete
              </Button>
            )}
            <Button variant="outline-secondary" onClick={handleRefresh} disabled={isRefreshing}>
              {isRefreshing ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Inline Edit Card */}
      {isEditing && canEdit && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Edit Campus Library
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleUpdateLibrary}>
              <Row className="g-3">
                <Col md={3}>
                  <Form.Group controlId="editLibCode">
                    <Form.Label className="fw-semibold">
                      Library Code <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={50}
                      required
                      disabled={saving}
                      value={editForm.library_code}
                      onChange={(e) =>
                        setEditForm({ ...editForm, library_code: e.target.value.toUpperCase() })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editLibName">
                    <Form.Label className="fw-semibold">
                      Library Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={150}
                      required
                      disabled={saving}
                      value={editForm.library_name}
                      onChange={(e) => setEditForm({ ...editForm, library_name: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="editLibLocation">
                    <Form.Label className="fw-semibold">Building / Floor Location</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={150}
                      placeholder="e.g. Main Block - 1st Floor"
                      disabled={saving}
                      value={editForm.location_details}
                      onChange={(e) =>
                        setEditForm({ ...editForm, location_details: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editLibSeats">
                    <Form.Label className="fw-semibold">Seating Capacity</Form.Label>
                    <InputGroup>
                      <Form.Control
                        type="number"
                        min={0}
                        step={1}
                        disabled={saving}
                        value={editForm.seating_capacity}
                        onChange={(e) =>
                          setEditForm({ ...editForm, seating_capacity: e.target.value })
                        }
                      />
                      <InputGroup.Text>Seats</InputGroup.Text>
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="editLibRoleType">
                    <Form.Label className="fw-semibold">Librarian Role Type</Form.Label>
                    <Typeahead
                      id="details-lib-role-type"
                      clearButton
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      disabled={saving}
                      options={roleTypeOptions}
                      selected={selectedRoleTypeOption}
                      placeholder="Select Role Type (Optional)"
                      onChange={(selected) => {
                        const nextRole = selected[0]?.id || '';
                        setEditForm((prev) => ({
                          ...prev,
                          member_role_type: nextRole,
                          selected_librarians:
                            nextRole === prev.member_role_type ? prev.selected_librarians : [],
                        }));
                        if (nextRole) searchLibrarians('', nextRole);
                        else setLibrarianOptions([]);
                      }}
                    />
                  </Form.Group>
                </Col>

                {Boolean(editForm.member_role_type) && (
                  <Col md={5}>
                    <Form.Group controlId="editLibLibrarians">
                      <Form.Label className="fw-semibold">Librarian In-Charge</Form.Label>
                      <AsyncTypeahead
                        id="details-lib-librarians"
                        multiple
                        clearButton
                        useCache={false}
                        minLength={0}
                        delay={300}
                        positionFixed
                        flip
                        disabled={saving}
                        filterBy={(opt, props) =>
                          !props.selected.some((s) => String(s.id) === String(opt.id))
                        }
                        isLoading={librarianSearching}
                        options={librarianOptions}
                        selected={editForm.selected_librarians}
                        onSearch={(q) => searchLibrarians(q)}
                        onInputChange={(text) => {
                          if (!text.trim()) searchLibrarians('');
                        }}
                        onFocus={() => {
                          if (librarianOptions.length === 0) searchLibrarians('');
                        }}
                        placeholder={`Search & select ${
                          editForm.member_role_type === 'TEACHER' ? 'teacher(s)' : 'staff'
                        }...`}
                        onChange={(selected) =>
                          setEditForm((prev) => ({ ...prev, selected_librarians: selected }))
                        }
                      />
                    </Form.Group>
                  </Col>
                )}

                <Col md={4} className="d-flex align-items-end pb-1">
                  <Form.Check
                    type="switch"
                    id="editLibDefaultSwitch"
                    className="form-check-md"
                    label="Set as Default Campus Library"
                    disabled={saving}
                    checked={Boolean(editForm.is_default_library)}
                    onChange={(e) =>
                      setEditForm({ ...editForm, is_default_library: e.target.checked })
                    }
                  />
                </Col>

                <Col xs={12} className="d-flex justify-content-end gap-2">
                  <Button
                    variant="outline-secondary"
                    type="button"
                    onClick={() => setIsEditing(false)}
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                  <Button variant="primary" type="submit" disabled={saving}>
                    {saving && <Spinner animation="border" size="sm" className="me-2" />}
                    Save Changes
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        </Card>
      )}

      {/* Overview Summary Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Library Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={3}>
              <div className="text-muted small">Library Code</div>
              <div className="fw-bold">{library.library_code || '-'}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Campus Branch</div>
              <div className="fw-semibold">{library.branch_name || '-'}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Building / Floor Location</div>
              <div className="fw-semibold">
                {library.location_details || library.building_floor || '-'}
              </div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Librarian In-Charge</div>
              <div className="fw-semibold">
                {library.librarian_name?.trim() || '-'}
                {library.librarian_role_type && (
                  <Badge bg="light" text="dark" className="border ms-2">
                    {library.librarian_role_type}
                  </Badge>
                )}
              </div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Seating Capacity</div>
              <div className="fw-semibold">{library.seating_capacity ?? 0} Seats</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Default Library</div>
              <div>
                {isDefault ? (
                  <Badge bg="success">Yes (Default)</Badge>
                ) : (
                  <Badge bg="secondary">No</Badge>
                )}
              </div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Total Racks &amp; Shelves</div>
              <div className="fw-bold">{library.total_racks ?? 0}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Physical Book Copies</div>
              <Stack direction="horizontal" gap={1} className="flex-wrap">
                <Badge bg="primary">{library.total_copies ?? 0} Total</Badge>
                <Badge bg="success">{library.available_copies ?? 0} Available</Badge>
                <Badge bg="warning" text="dark">
                  {library.issued_copies ?? 0} Issued
                </Badge>
              </Stack>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Related Records Tabs */}
      <Tabs
        id="library-details-tabs"
        activeKey={activeTab}
        onSelect={(k) => k && setActiveTab(k)}
        className="mb-3"
      >
        {/* TAB 1: RACKS & SHELVES */}
        <Tab eventKey="racks" title="Racks & Shelves">
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Racks &amp; Shelves in {library.library_name}
                  </Card.Title>
                </Col>
                <Col sm={5} md={4}>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-search"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="text"
                      placeholder="Search rack, shelf, DDC..."
                      value={rackSearchInput}
                      onChange={(e) => setRackSearchInput(e.target.value)}
                    />
                  </InputGroup>
                </Col>
              </Row>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Rack Code</th>
                    <th>Shelf Code</th>
                    <th className="text-center">DDC Range</th>
                    <th className="text-center">Copies / Capacity</th>
                    <th className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rackLoading && racks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading racks...
                      </td>
                    </tr>
                  ) : racks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        {rackSearch
                          ? 'No racks match your search.'
                          : 'No racks or shelves configured in this library yet.'}
                      </td>
                    </tr>
                  ) : (
                    racks.map((r, idx) => {
                      const rowNum = (rackPagination.page - 1) * rackPagination.limit + idx + 1;
                      const cap = r.capacity_books ?? r.capacity ?? 0;
                      const ddc =
                        r.ddc_range_start || r.ddc_range_end
                          ? `${r.ddc_range_start || '?'} – ${r.ddc_range_end || '?'}`
                          : '-';
                      return (
                        <tr key={r.id}>
                          <td>{rowNum}</td>
                          <td className="fw-bold">{r.rack_code}</td>
                          <td>{r.shelf_code || r.shelf_label}</td>
                          <td className="text-center text-muted">{ddc}</td>
                          <td className="text-center">
                            <Badge bg="light" text="dark" className="border">
                              {r.copies_stored ?? 0} / {cap}
                            </Badge>
                          </td>
                          <td className="text-end">
                            <Button
                              variant="outline-primary"
                              title="View Rack Details"
                              onClick={() =>
                                navigate(`/admin/library/details/rack/${encodeParam(r.id)}`)
                              }
                            >
                              <i className="ti ti-eye"></i>
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>
            {renderPaginationFooter({
              pagination: rackPagination,
              onPageChange: setRackPage,
              onLimitChange: setRackLimit,
              label: 'racks',
              isLoading: rackLoading,
            })}
          </Card>
        </Tab>

        {/* TAB 2: PHYSICAL COPIES */}
        {canViewCopies && (
          <Tab eventKey="copies" title="Physical Copies">
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col xs="auto">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Physical Copies
                    </Card.Title>
                  </Col>
                  <Col md={7} lg={6}>
                    <Row className="g-2 justify-content-end">
                      <Col sm={5}>
                        <Typeahead
                          id="lib-details-copy-status"
                          clearButton
                          positionFixed
                          flip
                          filterBy={filterTypeaheadOptions}
                          options={copyStatusOptions}
                          selected={copyStatus ? [copyStatus] : []}
                          placeholder="Filter by status..."
                          onChange={(sel) => {
                            setCopyStatus(sel[0] || null);
                            setCopyPage(1);
                          }}
                        />
                      </Col>
                      <Col sm={7}>
                        <InputGroup>
                          <InputGroup.Text>
                            <i className="ti ti-search"></i>
                          </InputGroup.Text>
                          <Form.Control
                            type="text"
                            placeholder="Search accession, barcode, book, rack..."
                            value={copySearchInput}
                            onChange={(e) => setCopySearchInput(e.target.value)}
                          />
                        </InputGroup>
                      </Col>
                    </Row>
                  </Col>
                </Row>
              </Card.Header>
              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Accession / Barcode</th>
                      <th>Book Title</th>
                      <th>Rack / Shelf</th>
                      <th className="text-center">Condition</th>
                      <th className="text-center">Status</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {copyLoading && copies.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-4 text-muted">
                          <Spinner animation="border" size="sm" className="me-2" />
                          Loading physical copies...
                        </td>
                      </tr>
                    ) : copies.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-4 text-muted">
                          {copySearch || copyStatus
                            ? 'No physical copies match your filters.'
                            : 'No physical copies accessioned in this library yet.'}
                        </td>
                      </tr>
                    ) : (
                      copies.map((cp, idx) => {
                        const rowNum =
                          (copyPagination.page - 1) * copyPagination.limit + idx + 1;
                        return (
                          <tr key={cp.id}>
                            <td>{rowNum}</td>
                            <td>
                              <div className="fw-bold">{cp.accession_no}</div>
                              {cp.barcode_code && (
                                <small className="text-muted">BC: {cp.barcode_code}</small>
                              )}
                            </td>
                            <td className="fw-semibold">{cp.book_title || '-'}</td>
                            <td>
                              {cp.rack_code
                                ? `Rack ${cp.rack_code} • Shelf ${cp.shelf_code || '-'}`
                                : '-'}
                            </td>
                            <td className="text-center">
                              <Badge bg="light" text="dark" className="border">
                                {String(cp.copy_condition || '-').replace(/_/g, ' ')}
                              </Badge>
                            </td>
                            <td className="text-center">
                              <Badge
                                bg={
                                  cp.availability_status === 'AVAILABLE'
                                    ? 'success'
                                    : cp.availability_status === 'LOST'
                                    ? 'danger'
                                    : 'warning'
                                }
                                text={
                                  cp.availability_status === 'AVAILABLE' ||
                                  cp.availability_status === 'LOST'
                                    ? undefined
                                    : 'dark'
                                }
                              >
                                {String(cp.availability_status || '-').replace(/_/g, ' ')}
                              </Badge>
                            </td>
                            <td className="text-end">
                              <Button
                                variant="outline-primary"
                                title="View Copy Details"
                                onClick={() =>
                                  navigate(`/admin/library/details/copy/${encodeParam(cp.id)}`)
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              </Card.Body>
              {renderPaginationFooter({
                pagination: copyPagination,
                onPageChange: setCopyPage,
                onLimitChange: setCopyLimit,
                label: 'copies',
                isLoading: copyLoading,
              })}
            </Card>
          </Tab>
        )}

        {/* TAB 3: BORROWING HISTORY */}
        {canViewCirculations && (
          <Tab eventKey="circulations" title="Borrowing History">
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col xs="auto">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Borrowing &amp; Return History
                    </Card.Title>
                  </Col>
                  <Col md={7} lg={6}>
                    <Row className="g-2 justify-content-end">
                      <Col sm={5}>
                        <Typeahead
                          id="lib-details-loan-status"
                          clearButton
                          positionFixed
                          flip
                          filterBy={filterTypeaheadOptions}
                          options={loanStatusOptions}
                          selected={circStatus ? [circStatus] : []}
                          placeholder="Filter by status..."
                          onChange={(sel) => {
                            setCircStatus(sel[0] || null);
                            setCircPage(1);
                          }}
                        />
                      </Col>
                      <Col sm={7}>
                        <InputGroup>
                          <InputGroup.Text>
                            <i className="ti ti-search"></i>
                          </InputGroup.Text>
                          <Form.Control
                            type="text"
                            placeholder="Search loan, accession, book, member..."
                            value={circSearchInput}
                            onChange={(e) => setCircSearchInput(e.target.value)}
                          />
                        </InputGroup>
                      </Col>
                    </Row>
                  </Col>
                </Row>
              </Card.Header>
              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Loan / Copy</th>
                      <th>Book Title</th>
                      <th>Member</th>
                      <th>Issued / Due</th>
                      <th>Returned</th>
                      <th className="text-center">Status / Fine</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {circLoading && circulations.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-4 text-muted">
                          <Spinner animation="border" size="sm" className="me-2" />
                          Loading borrowing history...
                        </td>
                      </tr>
                    ) : circulations.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-4 text-muted">
                          {circSearch || circStatus
                            ? 'No borrowing records match your filters.'
                            : 'No borrowing history recorded for this library yet.'}
                        </td>
                      </tr>
                    ) : (
                      circulations.map((c, idx) => {
                        const rowNum =
                          (circPagination.page - 1) * circPagination.limit + idx + 1;
                        const effectiveStatus = c.effective_loan_status || c.loan_status;
                        return (
                          <tr key={c.id}>
                            <td>{rowNum}</td>
                            <td>
                              <div className="fw-bold">{c.circulation_no}</div>
                              <small className="text-muted">{c.accession_no}</small>
                            </td>
                            <td className="fw-semibold">{c.book_title || '-'}</td>
                            <td>
                              <div className="fw-semibold">{c.member_name?.trim() || '-'}</div>
                              <small className="text-muted">{c.library_card_no}</small>
                            </td>
                            <td>
                              <div>{formatDate(c.issue_date)}</div>
                              <small className="text-muted">Due: {formatDate(c.due_date)}</small>
                            </td>
                            <td>
                              {effectiveStatus === 'LOST_REPORTED' ? (
                                <Badge bg="danger">Lost</Badge>
                              ) : c.return_date ? (
                                formatDate(c.return_date)
                              ) : (
                                <Badge bg="warning" text="dark">
                                  Not Returned
                                </Badge>
                              )}
                            </td>
                            <td className="text-center">
                              <Badge
                                bg={
                                  effectiveStatus === 'RETURNED'
                                    ? 'success'
                                    : effectiveStatus === 'LOST_REPORTED' ||
                                      effectiveStatus === 'OVERDUE'
                                    ? 'danger'
                                    : effectiveStatus === 'DAMAGED_RETURN'
                                    ? 'warning'
                                    : 'info'
                                }
                                text={effectiveStatus === 'DAMAGED_RETURN' ? 'dark' : undefined}
                              >
                                {String(effectiveStatus || '-').replace(/_/g, ' ')}
                              </Badge>
                              {Number(c.fine_amount || 0) > 0 && (
                                <small className="d-block text-danger fw-bold mt-1">
                                  Fine: ₹{Number(c.fine_amount || 0).toFixed(2)}
                                </small>
                              )}
                            </td>
                            <td className="text-end">
                              <Button
                                variant="outline-primary"
                                title="View Circulation Details"
                                onClick={() =>
                                  navigate(
                                    `/admin/library/details/circulation/${encodeParam(c.id)}`
                                  )
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              </Card.Body>
              {renderPaginationFooter({
                pagination: circPagination,
                onPageChange: setCircPage,
                onLimitChange: setCircLimit,
                label: 'borrowing records',
                isLoading: circLoading,
              })}
            </Card>
          </Tab>
        )}
      </Tabs>

      {/* Delete Confirmation Modal */}
      <Modal
        show={showDeleteModal}
        onHide={() => !deleting && setShowDeleteModal(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Confirm Delete Campus Library</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete{' '}
          <strong>
            {library.library_name} ({library.library_code})
          </strong>
          ? This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setShowDeleteModal(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            Delete
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default LibraryDetails;
