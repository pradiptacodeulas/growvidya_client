import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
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
import Tab from 'react-bootstrap/Tab';
import Tabs from 'react-bootstrap/Tabs';
import Table from 'react-bootstrap/Table';
import { AsyncTypeahead, Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryOptionsApi,
  fetchLibrariesApi,
  searchLibraryLibrarianCandidatesApi,
  createLibraryApi,
  updateLibraryApi,
  deleteLibraryApi,
  fetchRacksShelvesApi,
  createRackShelfApi,
  updateRackShelfApi,
  deleteRackShelfApi,
} from '../../../api/adminLibrary.api';
import usePermission from '../../../hooks/usePermission';
import { encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];

const EMPTY_LIBRARY_FORM = {
  library_code: '',
  library_name: '',
  location_details: '',
  member_role_type: '',
  selected_librarians: [],
  seating_capacity: '',
  is_default_library: false,
};

const EMPTY_RACK_FORM = {
  selected_library: null,
  rack_code: '',
  shelf_code: '',
  capacity: '100',
  ddc_range_start: '',
  ddc_range_end: '',
};

const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const resolveTabFromLocation = (pathname, fallbackTab = 'libraries') => {
  if (pathname.includes('/library/racks')) return 'racks';
  if (pathname.includes('/library/libraries')) return 'libraries';
  return fallbackTab === 'racks' ? 'racks' : 'libraries';
};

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

const formatLibraryOption = (lib) => ({
  id: String(lib.id),
  label: `${lib.library_name} (${lib.library_code})${
    lib.branch_name ? ` — ${lib.branch_name}` : ''
  }${Number(lib.is_default_library) === 1 ? ' ★' : ''}`,
  is_default_library: Number(lib.is_default_library) === 1,
});

const isDdcRangeInvalid = (startStr, endStr) => {
  const s = String(startStr || '').trim();
  const e = String(endStr || '').trim();
  if (!s || !e) return false;
  const sNum = Number(s);
  const eNum = Number(e);
  if (Number.isFinite(sNum) && Number.isFinite(eNum)) {
    return sNum > eNum;
  }
  return s.localeCompare(e, undefined, { numeric: true, sensitivity: 'base' }) > 0;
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

const LibraryLocationsAndRacks = ({ defaultTab = 'libraries' }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth || {});
  const { can, isSuperAdmin } = usePermission();

  const canAdd = can('library/catalog', 'add');
  const canEdit = can('library/catalog', 'edit');
  const canDelete = can('library/catalog', 'delete');

  const isMultiBranch =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple';
  const [activeBranchId, setActiveBranchId] = useState(() =>
    typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all'
  );
  const [branchVersion, setBranchVersion] = useState(0);
  const isAllBranchesView =
    isMultiBranch && isSuperAdmin && (!activeBranchId || activeBranchId === 'all');

  const activeTab = resolveTabFromLocation(location.pathname, defaultTab);

  // Per-tab loading & errors
  const [libLoading, setLibLoading] = useState(false);
  const [rackLoading, setRackLoading] = useState(false);
  const [submittingLib, setSubmittingLib] = useState(false);
  const [submittingRack, setSubmittingRack] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Server-paginated table data
  const [libraries, setLibraries] = useState([]);
  const [libPagination, setLibPagination] = useState(EMPTY_PAGINATION);

  const [racks, setRacks] = useState([]);
  const [rackPagination, setRackPagination] = useState(EMPTY_PAGINATION);

  // Dynamic role options from /admin/library/options
  const [roleTypes, setRoleTypes] = useState([]);

  // AsyncTypeahead states for Librarians (Teachers / Staff)
  const [librarianOptions, setLibrarianOptions] = useState([]);
  const [librarianSearching, setLibrarianSearching] = useState(false);

  // Split AsyncTypeahead states for Add/Edit Rack form picker vs Racks table filter picker
  const [rackFormLibOptions, setRackFormLibOptions] = useState([]);
  const [rackFormLibLoading, setRackFormLibLoading] = useState(false);
  const [rackFilterLibOptions, setRackFilterLibOptions] = useState([]);
  const [rackFilterLibLoading, setRackFilterLibLoading] = useState(false);
  const [defaultLibraryOption, setDefaultLibraryOption] = useState(null);

  // Forms & edit states
  const [libraryForm, setLibraryForm] = useState(EMPTY_LIBRARY_FORM);
  const [editingLibraryId, setEditingLibraryId] = useState(null);

  const [rackForm, setRackForm] = useState(EMPTY_RACK_FORM);
  const [editingRackId, setEditingRackId] = useState(null);

  // Server-side search & filter inputs (with debounced query values)
  const [libSearchInput, setLibSearchInput] = useState('');
  const [libSearch, setLibSearch] = useState('');

  const [rackSearchInput, setRackSearchInput] = useState('');
  const [rackSearch, setRackSearch] = useState('');
  const [rackFilterLibrary, setRackFilterLibrary] = useState(null);

  // Server-side pagination controls
  const [libPage, setLibPage] = useState(1);
  const [libLimit, setLibLimit] = useState(10);
  const [rackPage, setRackPage] = useState(1);
  const [rackLimit, setRackLimit] = useState(10);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Request sequence guards (prevent stale out-of-order responses)
  const libReqSeq = useRef(0);
  const rackReqSeq = useRef(0);
  const librarianReqSeq = useRef(0);
  const rackFormLibReqSeq = useRef(0);
  const rackFilterLibReqSeq = useRef(0);

  // Debounce mount guards & pagination-clamp duplicate-fetch guards
  const libSearchMountedRef = useRef(false);
  const rackSearchMountedRef = useRef(false);
  const skipNextLibFetchRef = useRef(false);
  const skipNextRackFetchRef = useRef(false);

  // Debounce library search input (350ms, skip initial mount)
  useEffect(() => {
    if (!libSearchMountedRef.current) {
      libSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = libSearchInput.trim();
    const t = setTimeout(() => {
      setLibSearch((prev) => {
        if (prev !== trimmed) {
          setLibPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [libSearchInput]);

  // Debounce rack search input (350ms, skip initial mount)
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

  const resetLibraryForm = useCallback(() => {
    setEditingLibraryId(null);
    setLibraryForm(EMPTY_LIBRARY_FORM);
    setLibrarianOptions([]);
  }, []);

  const resetRackForm = useCallback((defaultOpt = null) => {
    setEditingRackId(null);
    setRackForm({
      ...EMPTY_RACK_FORM,
      selected_library: defaultOpt || null,
    });
  }, []);

  // Load dynamic schema options once on mount
  const loadSchemaOptions = useCallback(async () => {
    try {
      const optRes = await fetchLibraryOptionsApi();
      const rawTypes = optRes?.data?.memberTypes || [];
      const normalized = Array.isArray(rawTypes)
        ? rawTypes
            .map((x) => (typeof x === 'object' && x !== null ? x.code : x))
            .filter((mt) => ['TEACHER', 'STAFF'].includes(mt))
        : [];
      setRoleTypes(normalized);
    } catch (err) {
      setRoleTypes([]);
      toast.error(err?.message || 'Failed to load library role options.');
    }
  }, []);

  // Server-paginated Libraries fetch
  const loadLibraries = useCallback(async () => {
    const seq = ++libReqSeq.current;
    try {
      setLibLoading(true);
      setLoadError('');
      const res = await fetchLibrariesApi({
        page: libPage,
        limit: libLimit,
        search: libSearch || undefined,
      });
      if (seq !== libReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, libPage, libLimit);
      setLibraries(items);
      setLibPagination(pagination);
      if (pagination.page !== libPage) {
        skipNextLibFetchRef.current = true;
        setLibPage(pagination.page);
      }
    } catch (err) {
      if (seq !== libReqSeq.current) return;
      const msg = err?.message || 'Failed to load campus libraries.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === libReqSeq.current) setLibLoading(false);
    }
  }, [libPage, libLimit, libSearch]);

  // Server-paginated Racks fetch
  const loadRacks = useCallback(async () => {
    const seq = ++rackReqSeq.current;
    try {
      setRackLoading(true);
      setLoadError('');
      const res = await fetchRacksShelvesApi({
        page: rackPage,
        limit: rackLimit,
        search: rackSearch || undefined,
        library_id: rackFilterLibrary?.id || undefined,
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
      const msg = err?.message || 'Failed to load racks & shelves.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === rackReqSeq.current) setRackLoading(false);
    }
  }, [rackPage, rackLimit, rackSearch, rackFilterLibrary]);

  // AsyncTypeahead search for Add/Edit Rack Form Campus Library picker
  const searchRackFormLibraryOptions = useCallback(
    async (query = '', { syncDefault = false } = {}) => {
      const seq = ++rackFormLibReqSeq.current;
      try {
        setRackFormLibLoading(true);
        const res = await fetchLibrariesApi({
          page: 1,
          limit: 25,
          search: String(query || '').trim() || undefined,
        });
        if (seq !== rackFormLibReqSeq.current) return;
        const { items } = parsePaginatedResponse(res, 1, 25);
        const formatted = items.map(formatLibraryOption);
        setRackFormLibOptions(formatted);

        if (syncDefault) {
          const defOpt = formatted.find((opt) => opt.is_default_library) || null;
          setDefaultLibraryOption(defOpt);
          setRackForm((prev) => {
            if (prev.selected_library) return prev;
            return { ...prev, selected_library: defOpt };
          });
        }
      } catch (err) {
        if (seq === rackFormLibReqSeq.current) {
          setRackFormLibOptions([]);
          if (String(query || '').trim()) {
            toast.error(err?.message || 'Failed to search campus libraries.');
          }
        }
      } finally {
        if (seq === rackFormLibReqSeq.current) setRackFormLibLoading(false);
      }
    },
    []
  );

  // AsyncTypeahead search for Racks Table "Filter by library" picker
  const searchRackFilterLibraryOptions = useCallback(async (query = '') => {
    const seq = ++rackFilterLibReqSeq.current;
    try {
      setRackFilterLibLoading(true);
      const res = await fetchLibrariesApi({
        page: 1,
        limit: 25,
        search: String(query || '').trim() || undefined,
      });
      if (seq !== rackFilterLibReqSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 25);
      setRackFilterLibOptions(items.map(formatLibraryOption));
    } catch (err) {
      if (seq === rackFilterLibReqSeq.current) {
        setRackFilterLibOptions([]);
        if (String(query || '').trim()) {
          toast.error(err?.message || 'Failed to search campus libraries.');
        }
      }
    } finally {
      if (seq === rackFilterLibReqSeq.current) setRackFilterLibLoading(false);
    }
  }, []);

  // AsyncTypeahead search for Teachers or Staff (Librarian In-Charge)
  const searchLibrarians = useCallback(
    async (query = '', explicitRoleType = null) => {
      const targetRole = explicitRoleType ?? libraryForm.member_role_type;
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
    [libraryForm.member_role_type]
  );

  // Initial options load
  useEffect(() => {
    const timer = setTimeout(() => {
      loadSchemaOptions();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSchemaOptions]);

  // Decoupled Libraries tab data loader
  useEffect(() => {
    if (activeTab !== 'libraries') return undefined;
    if (skipNextLibFetchRef.current) {
      skipNextLibFetchRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      loadLibraries();
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, loadLibraries, branchVersion]);

  // Decoupled Racks tab data loader
  useEffect(() => {
    if (activeTab !== 'racks') return undefined;
    if (skipNextRackFetchRef.current) {
      skipNextRackFetchRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      loadRacks();
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, loadRacks, branchVersion]);

  // Preload initial 25 library picker options when switching to Racks tab or branch switches
  useEffect(() => {
    if (activeTab !== 'racks') return undefined;
    const timer = setTimeout(() => {
      searchRackFormLibraryOptions('', { syncDefault: true });
      searchRackFilterLibraryOptions('');
    }, 0);
    return () => clearTimeout(timer);
  }, [activeTab, searchRackFormLibraryOptions, searchRackFilterLibraryOptions, branchVersion]);

  // Reset forms, filters, pagination & trigger clean reload on campus branch switch
  useEffect(() => {
    const onBranchChange = () => {
      const nextBranch =
        typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all';
      setActiveBranchId(nextBranch);
      setEditingLibraryId(null);
      setLibraryForm(EMPTY_LIBRARY_FORM);
      setLibrarianOptions([]);
      setEditingRackId(null);
      setRackForm(EMPTY_RACK_FORM);
      setRackFilterLibrary(null);
      setDefaultLibraryOption(null);
      setRackFormLibOptions([]);
      setRackFilterLibOptions([]);
      setDeleteTarget(null);
      setLoadError('');
      setLibSearchInput('');
      setLibSearch('');
      setRackSearchInput('');
      setRackSearch('');
      setLibPage(1);
      setRackPage(1);
      skipNextLibFetchRef.current = false;
      skipNextRackFetchRef.current = false;
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const handleRefresh = () => {
    if (activeTab === 'libraries') {
      loadLibraries();
    } else {
      loadRacks();
      searchRackFormLibraryOptions('', { syncDefault: false });
      searchRackFilterLibraryOptions('');
    }
  };

  const handleTabSelect = (tabKey) => {
    if (tabKey === 'racks') {
      navigate('/admin/library/racks');
    } else {
      navigate('/admin/library/libraries');
    }
  };

  // Role type dropdown options (purely from /admin/library/options)
  const roleTypeOptions = useMemo(
    () =>
      roleTypes.map((code) => ({
        id: code,
        label: code === 'TEACHER' ? 'Teacher' : code === 'STAFF' ? 'Staff' : code,
      })),
    [roleTypes]
  );

  const selectedRoleTypeOption = useMemo(() => {
    if (!libraryForm.member_role_type) return [];
    const found = roleTypeOptions.find((opt) => opt.id === libraryForm.member_role_type);
    return found
      ? [found]
      : [{ id: libraryForm.member_role_type, label: libraryForm.member_role_type }];
  }, [libraryForm.member_role_type, roleTypeOptions]);

  // Library handlers
  const handleEditLibraryClick = (lib) => {
    const selectedLibrarians =
      Array.isArray(lib.librarians) && lib.librarians.length > 0
        ? lib.librarians.map((item) => ({
            id: String(item.id),
            label: item.name || `ID #${item.id}`,
          }))
        : Array.isArray(lib.librarian_user_ids) && lib.librarian_user_ids.length > 0
        ? lib.librarian_user_ids.map((id) => ({
            id: String(id),
            label: `ID #${id}`,
          }))
        : [];

    const roleType =
      lib.librarian_role_type ||
      lib.member_role_type ||
      (selectedLibrarians.length > 0 ? 'STAFF' : '');

    setEditingLibraryId(lib.id);
    setLibraryForm({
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

    if (roleType) {
      searchLibrarians('', roleType);
    } else {
      setLibrarianOptions([]);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitLibrary = async (e) => {
    e.preventDefault();
    if (submittingLib) return;
    if (isAllBranchesView && !editingLibraryId) {
      toast.warning('Please select a specific campus branch before creating a campus library.');
      return;
    }

    const code = libraryForm.library_code.trim().toUpperCase();
    const name = libraryForm.library_name.trim();
    if (!code || !name) {
      toast.error('Library Code and Library Name are required.');
      return;
    }

    try {
      setSubmittingLib(true);
      const selectedIds = Array.isArray(libraryForm.selected_librarians)
        ? libraryForm.selected_librarians.map((opt) => Number(opt.id)).filter(Boolean)
        : [];
      const hasLibrarians = Boolean(libraryForm.member_role_type && selectedIds.length > 0);

      const payload = {
        library_code: code,
        library_name: name,
        building_floor: libraryForm.location_details.trim() || null,
        location_details: libraryForm.location_details.trim() || null,
        librarian_role_type: hasLibrarians ? libraryForm.member_role_type : null,
        librarian_user_id: hasLibrarians ? selectedIds[0] : null,
        librarian_user_ids: hasLibrarians ? selectedIds : [],
        seating_capacity:
          libraryForm.seating_capacity !== ''
            ? Math.max(0, parseInt(libraryForm.seating_capacity, 10) || 0)
            : 0,
        is_default_library: libraryForm.is_default_library ? 1 : 0,
      };

      const targetId = editingLibraryId;
      if (targetId) {
        await updateLibraryApi(targetId, payload);
        toast.success('Campus library updated successfully.');
        setRackForm((prev) =>
          String(prev.selected_library?.id) === String(targetId)
            ? { ...prev, selected_library: null }
            : prev
        );
        setRackFilterLibrary((prev) =>
          String(prev?.id) === String(targetId) ? null : prev
        );
        setDefaultLibraryOption((prev) =>
          String(prev?.id) === String(targetId) || payload.is_default_library === 1 ? null : prev
        );
        setRackFormLibOptions([]);
        setRackFilterLibOptions([]);
      } else {
        await createLibraryApi(payload);
        toast.success('Campus library created successfully.');
        if (payload.is_default_library === 1) {
          setDefaultLibraryOption(null);
        }
        setRackFormLibOptions([]);
        setRackFilterLibOptions([]);
      }

      resetLibraryForm();
      await loadLibraries();
    } catch (err) {
      toast.error(
        err?.message || `Failed to ${editingLibraryId ? 'update' : 'create'} campus library.`
      );
    } finally {
      setSubmittingLib(false);
    }
  };

  // Rack handlers
  const handleEditRackClick = (rack) => {
    const libOption = rack.library_id
      ? {
          id: String(rack.library_id),
          label: `${rack.library_name || 'Library'}${
            rack.library_code ? ` (${rack.library_code})` : ''
          }${rack.branch_name ? ` — ${rack.branch_name}` : ''}`,
        }
      : null;

    setEditingRackId(rack.id);
    setRackForm({
      selected_library: libOption,
      rack_code: rack.rack_code || '',
      shelf_code: rack.shelf_code || rack.shelf_label || '',
      capacity:
        rack.capacity_books !== undefined && rack.capacity_books !== null
          ? String(rack.capacity_books)
          : rack.capacity !== undefined && rack.capacity !== null
          ? String(rack.capacity)
          : '0',
      ddc_range_start: rack.ddc_range_start || '',
      ddc_range_end: rack.ddc_range_end || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitRack = async (e) => {
    e.preventDefault();
    if (submittingRack) return;
    if (isAllBranchesView && !editingRackId) {
      toast.warning('Please select a specific campus branch before creating a rack & shelf.');
      return;
    }

    if (!rackForm.selected_library?.id) {
      toast.error('Please select a Campus Library.');
      return;
    }
    const rackCode = rackForm.rack_code.trim().toUpperCase();
    const shelfCode = rackForm.shelf_code.trim().toUpperCase();
    if (!rackCode || !shelfCode) {
      toast.error('Rack Code and Shelf Code are required.');
      return;
    }

    const ddcStart = rackForm.ddc_range_start.trim();
    const ddcEnd = rackForm.ddc_range_end.trim();
    if (isDdcRangeInvalid(ddcStart, ddcEnd)) {
      toast.error('DDC Start must be less than or equal to DDC End.');
      return;
    }

    try {
      setSubmittingRack(true);
      const parsedCap =
        rackForm.capacity !== '' ? Math.max(0, parseInt(rackForm.capacity, 10) || 0) : 0;

      const payload = {
        library_id: Number(rackForm.selected_library.id),
        rack_code: rackCode,
        shelf_label: shelfCode,
        shelf_code: shelfCode,
        capacity_books: parsedCap,
        capacity: parsedCap,
        ddc_range_start: ddcStart || null,
        ddc_range_end: ddcEnd || null,
      };

      if (editingRackId) {
        await updateRackShelfApi(editingRackId, payload);
        toast.success('Rack & shelf updated successfully.');
      } else {
        await createRackShelfApi(payload);
        toast.success('Rack & shelf created successfully.');
      }

      resetRackForm(defaultLibraryOption || rackForm.selected_library);
      await loadRacks();
    } catch (err) {
      toast.error(
        err?.message || `Failed to ${editingRackId ? 'update' : 'create'} rack & shelf.`
      );
    } finally {
      setSubmittingRack(false);
    }
  };

  // Delete handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    try {
      setDeleting(true);
      if (deleteTarget.type === 'library') {
        const deletedId = deleteTarget.id;
        await deleteLibraryApi(deletedId);
        toast.success('Campus library deleted.');
        if (Number(editingLibraryId) === Number(deletedId)) {
          resetLibraryForm();
        }
        setRackForm((prev) =>
          String(prev.selected_library?.id) === String(deletedId)
            ? { ...prev, selected_library: null }
            : prev
        );
        setRackFilterLibrary((prev) =>
          String(prev?.id) === String(deletedId) ? null : prev
        );
        setDefaultLibraryOption((prev) =>
          String(prev?.id) === String(deletedId) ? null : prev
        );
        setRackFormLibOptions((prev) =>
          prev.filter((opt) => String(opt.id) !== String(deletedId))
        );
        setRackFilterLibOptions((prev) =>
          prev.filter((opt) => String(opt.id) !== String(deletedId))
        );
        setDeleteTarget(null);
        await loadLibraries();
      } else {
        await deleteRackShelfApi(deleteTarget.id);
        toast.success('Rack & shelf deleted.');
        if (Number(editingRackId) === Number(deleteTarget.id)) {
          resetRackForm(defaultLibraryOption);
        }
        setDeleteTarget(null);
        await loadRacks();
      }
    } catch (err) {
      toast.error(err?.message || 'Delete operation failed.');
    } finally {
      setDeleting(false);
    }
  };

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

  const showLibForm = editingLibraryId ? canEdit : canAdd;
  const showRackForm = editingRackId ? canEdit : canAdd;
  const isRefreshing = activeTab === 'libraries' ? libLoading : rackLoading;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto" className="d-flex align-items-center gap-2 flex-wrap">
          <h3 className="mb-0 fw-bold">Libraries &amp; Racks</h3>
          {isAllBranchesView && (
            <Badge bg="info" text="dark">
              All Branches View
            </Badge>
          )}
        </Col>
        <Col xs="auto">
          <Button variant="outline-primary" onClick={handleRefresh} disabled={isRefreshing}>
            {isRefreshing ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      {loadError && (
        <Alert variant="danger" dismissible onClose={() => setLoadError('')}>
          <i className="ti ti-alert-circle me-2"></i>
          {loadError}
        </Alert>
      )}

      {/* Official React-Bootstrap Tabs */}
      <Tabs
        id="library-locations-racks-tabs"
        activeKey={activeTab}
        onSelect={handleTabSelect}
        className="mb-3"
      >
        {/* TAB 1: LIBRARIES */}
        <Tab eventKey="libraries" title="Libraries">
          {showLibForm && (
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  {editingLibraryId ? 'Edit Campus Library' : 'Add Campus Library'}
                </Card.Title>
                {editingLibraryId && (
                  <Badge bg="info" text="dark">
                    Editing
                  </Badge>
                )}
              </Card.Header>
              <Card.Body>
                {isAllBranchesView && !editingLibraryId && (
                  <Alert variant="warning" className="py-2 mb-3 d-flex align-items-start gap-2">
                    <i className="ti ti-alert-triangle"></i>
                    <div>
                      You are viewing <strong>All Branches</strong>. Select a specific campus branch
                      from the header if you want to create a library under a particular branch.
                    </div>
                  </Alert>
                )}
                <Form onSubmit={handleSubmitLibrary}>
                  <Row className="g-3">
                    <Col md={3}>
                      <Form.Group controlId="libCode">
                        <Form.Label className="fw-semibold">
                          Library Code <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="e.g. MAIN-LIB"
                          maxLength={50}
                          required
                          disabled={submittingLib}
                          value={libraryForm.library_code}
                          onChange={(e) =>
                            setLibraryForm({
                              ...libraryForm,
                              library_code: e.target.value.toUpperCase(),
                            })
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="libName">
                        <Form.Label className="fw-semibold">
                          Library Name <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="e.g. Central Academic Library"
                          maxLength={150}
                          required
                          disabled={submittingLib}
                          value={libraryForm.library_name}
                          onChange={(e) =>
                            setLibraryForm({
                              ...libraryForm,
                              library_name: e.target.value,
                            })
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={3}>
                      <Form.Group controlId="libLocation">
                        <Form.Label className="fw-semibold">
                          Building / Floor Location
                        </Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="e.g. Main Block - 1st Floor"
                          maxLength={150}
                          disabled={submittingLib}
                          value={libraryForm.location_details}
                          onChange={(e) =>
                            setLibraryForm({
                              ...libraryForm,
                              location_details: e.target.value,
                            })
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={2}>
                      <Form.Group controlId="libSeats">
                        <Form.Label className="fw-semibold">Seating Capacity</Form.Label>
                        <InputGroup>
                          <Form.Control
                            type="number"
                            min={0}
                            step={1}
                            placeholder="e.g. 60"
                            disabled={submittingLib}
                            value={libraryForm.seating_capacity}
                            onChange={(e) =>
                              setLibraryForm({
                                ...libraryForm,
                                seating_capacity: e.target.value,
                              })
                            }
                          />
                          <InputGroup.Text>Seats</InputGroup.Text>
                        </InputGroup>
                      </Form.Group>
                    </Col>

                    <Col md={3}>
                      <Form.Group controlId="libRoleType">
                        <Form.Label className="fw-semibold">Librarian Role Type</Form.Label>
                        <Typeahead
                          id="lib-role-type-select"
                          clearButton
                          positionFixed
                          flip
                          filterBy={filterTypeaheadOptions}
                          disabled={submittingLib}
                          options={roleTypeOptions}
                          selected={selectedRoleTypeOption}
                          placeholder="Select Role Type (Optional)"
                          onChange={(selected) => {
                            const nextRole = selected[0]?.id || '';
                            setLibraryForm((prev) => ({
                              ...prev,
                              member_role_type: nextRole,
                              selected_librarians:
                                nextRole === prev.member_role_type
                                  ? prev.selected_librarians
                                  : [],
                            }));
                            if (nextRole) {
                              searchLibrarians('', nextRole);
                            } else {
                              setLibrarianOptions([]);
                            }
                          }}
                        />
                      </Form.Group>
                    </Col>

                    {Boolean(libraryForm.member_role_type) && (
                      <Col md={5}>
                        <Form.Group controlId="libLibrarians">
                          <Form.Label className="fw-semibold">Librarian In-Charge</Form.Label>
                          <AsyncTypeahead
                            id="lib-librarians-select"
                            multiple
                            clearButton
                            useCache={false}
                            minLength={0}
                            delay={300}
                            positionFixed
                            flip
                            disabled={submittingLib}
                            filterBy={(opt, props) =>
                              !props.selected.some((s) => String(s.id) === String(opt.id))
                            }
                            isLoading={librarianSearching}
                            options={librarianOptions}
                            selected={libraryForm.selected_librarians}
                            onSearch={(query) => searchLibrarians(query)}
                            onInputChange={(text) => {
                              if (!text.trim()) searchLibrarians('');
                            }}
                            onFocus={() => {
                              if (librarianOptions.length === 0) {
                                searchLibrarians('');
                              }
                            }}
                            placeholder={`Search & select ${
                              libraryForm.member_role_type === 'TEACHER'
                                ? 'teacher(s)'
                                : 'staff'
                            }...`}
                            onChange={(selected) =>
                              setLibraryForm((prev) => ({
                                ...prev,
                                selected_librarians: selected,
                              }))
                            }
                          />
                        </Form.Group>
                      </Col>
                    )}

                    <Col md={4} className="d-flex align-items-end pb-1">
                      <Form.Check
                        type="switch"
                        id="libDefaultSwitch"
                        className="form-check-md"
                        label="Set as Default Campus Library"
                        disabled={submittingLib}
                        checked={Boolean(libraryForm.is_default_library)}
                        onChange={(e) =>
                          setLibraryForm({
                            ...libraryForm,
                            is_default_library: e.target.checked,
                          })
                        }
                      />
                    </Col>

                    <Col xs={12} className="d-flex justify-content-end gap-2">
                      {editingLibraryId && (
                        <Button
                          variant="outline-secondary"
                          type="button"
                          onClick={resetLibraryForm}
                          disabled={submittingLib}
                        >
                          Cancel
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        type="submit"
                        disabled={submittingLib || (isAllBranchesView && !editingLibraryId)}
                      >
                        {submittingLib && (
                          <Spinner animation="border" size="sm" className="me-2" />
                        )}
                        {editingLibraryId ? 'Update Campus Library' : 'Add Campus Library'}
                      </Button>
                    </Col>
                  </Row>
                </Form>
              </Card.Body>
            </Card>
          )}

          {/* Libraries Table Under Form */}
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Campus Libraries
                  </Card.Title>
                </Col>
                <Col sm={5} md={4}>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-search"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="text"
                      placeholder="Search libraries..."
                      value={libSearchInput}
                      onChange={(e) => setLibSearchInput(e.target.value)}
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
                    <th>Code</th>
                    <th>Library &amp; Location</th>
                    <th>Librarian</th>
                    <th className="text-center">Racks</th>
                    <th className="text-center">Seats</th>
                    <th className="text-center">Copies</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {libLoading && libraries.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading campus libraries...
                      </td>
                    </tr>
                  ) : libraries.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="text-center py-4 text-muted">
                        {libSearch
                          ? 'No libraries match your search.'
                          : 'No campus libraries configured yet.'}
                      </td>
                    </tr>
                  ) : (
                    libraries.map((lib, idx) => {
                      const rowNum =
                        (libPagination.page - 1) * libPagination.limit + idx + 1;
                      const isEditingRow = Number(editingLibraryId) === Number(lib.id);
                      const isDefault = Number(lib.is_default_library) === 1;
                      return (
                        <tr key={lib.id} className={isEditingRow ? 'table-primary' : ''}>
                          <td>{rowNum}</td>
                          <td>
                            <div className="fw-bold">{lib.library_code}</div>
                            {isDefault && (
                              <Badge bg="success" className="mt-1">
                                Default
                              </Badge>
                            )}
                          </td>
                          <td>
                            <div className="fw-semibold">{lib.library_name}</div>
                            {lib.branch_name && (
                              <small className="text-muted d-block">
                                <i className="ti ti-building me-1"></i>
                                {lib.branch_name}
                              </small>
                            )}
                            {(lib.location_details || lib.building_floor) && (
                              <small className="text-muted d-block">
                                <i className="ti ti-map-pin me-1"></i>
                                {lib.location_details || lib.building_floor}
                              </small>
                            )}
                          </td>
                          <td>{lib.librarian_name?.trim() || '-'}</td>
                          <td className="text-center">
                            <Badge bg="secondary">{lib.total_racks ?? 0}</Badge>
                          </td>
                          <td className="text-center">
                            <Badge bg="light" text="dark" className="border">
                              {lib.seating_capacity ?? 0}
                            </Badge>
                          </td>
                          <td className="text-center">
                            <Badge bg="primary">{lib.total_copies ?? 0}</Badge>
                          </td>
                          <td className="text-end">
                            <Stack
                              direction="horizontal"
                              gap={2}
                              className="justify-content-end"
                            >
                              {canEdit && (
                                <Button
                                  variant={isEditingRow ? 'primary' : 'outline-secondary'}
                                  title="Edit Campus Library"
                                  disabled={submittingLib || deleting}
                                  onClick={() => handleEditLibraryClick(lib)}
                                >
                                  <i className="ti ti-edit"></i>
                                </Button>
                              )}
                              <Button
                                variant="outline-primary"
                                title="View Library Details"
                                onClick={() =>
                                  navigate(
                                    `/admin/library/details/library/${encodeParam(lib.id)}`
                                  )
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                              {canDelete && (
                                <Button
                                  variant="outline-danger"
                                  title="Delete Campus Library"
                                  disabled={submittingLib || deleting}
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: 'library',
                                      id: lib.id,
                                      label: `${lib.library_name} (${lib.library_code})`,
                                    })
                                  }
                                >
                                  <i className="ti ti-trash"></i>
                                </Button>
                              )}
                            </Stack>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </Card.Body>

            {renderPaginationFooter({
              pagination: libPagination,
              onPageChange: setLibPage,
              onLimitChange: setLibLimit,
              label: 'libraries',
              isLoading: libLoading,
            })}
          </Card>
        </Tab>

        {/* TAB 2: RACKS & SHELVES */}
        <Tab eventKey="racks" title="Racks & Shelves">
          {showRackForm && (
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  {editingRackId ? 'Edit Rack & Shelf' : 'Add Rack & Shelf'}
                </Card.Title>
                {editingRackId && (
                  <Badge bg="info" text="dark">
                    Editing
                  </Badge>
                )}
              </Card.Header>
              <Card.Body>
                {isAllBranchesView && !editingRackId && (
                  <Alert variant="warning" className="py-2 mb-3 d-flex align-items-start gap-2">
                    <i className="ti ti-alert-triangle"></i>
                    <div>
                      You are viewing <strong>All Branches</strong>. Select a specific campus branch
                      from the header if you want to create a rack &amp; shelf under a particular
                      branch.
                    </div>
                  </Alert>
                )}
                <Form onSubmit={handleSubmitRack}>
                  <Row className="g-3">
                    <Col md={4}>
                      <Form.Group controlId="rackLibrary">
                        <Form.Label className="fw-semibold">
                          Campus Library <span className="text-danger">*</span>
                        </Form.Label>
                        <AsyncTypeahead
                          id="rack-library-select"
                          clearButton
                          useCache={false}
                          minLength={0}
                          delay={300}
                          positionFixed
                          flip
                          disabled={submittingRack}
                          filterBy={() => true}
                          isLoading={rackFormLibLoading}
                          options={rackFormLibOptions}
                          selected={rackForm.selected_library ? [rackForm.selected_library] : []}
                          onSearch={(query) => searchRackFormLibraryOptions(query)}
                          onInputChange={(text) => {
                            if (!text.trim()) searchRackFormLibraryOptions('');
                          }}
                          onFocus={() => {
                            if (rackFormLibOptions.length === 0) {
                              searchRackFormLibraryOptions('');
                            }
                          }}
                          placeholder="Search & select campus library..."
                          onChange={(selected) =>
                            setRackForm((prev) => ({
                              ...prev,
                              selected_library: selected[0] || null,
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={2}>
                      <Form.Group controlId="rackCode">
                        <Form.Label className="fw-semibold">
                          Rack Code <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="e.g. RACK-A1"
                          maxLength={50}
                          required
                          disabled={submittingRack}
                          value={rackForm.rack_code}
                          onChange={(e) =>
                            setRackForm({
                              ...rackForm,
                              rack_code: e.target.value.toUpperCase(),
                            })
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={2}>
                      <Form.Group controlId="shelfCode">
                        <Form.Label className="fw-semibold">
                          Shelf Code <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="e.g. SHELF-01"
                          maxLength={50}
                          required
                          disabled={submittingRack}
                          value={rackForm.shelf_code}
                          onChange={(e) =>
                            setRackForm({
                              ...rackForm,
                              shelf_code: e.target.value.toUpperCase(),
                            })
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="rackCapacity">
                        <Form.Label className="fw-semibold">Shelf Capacity</Form.Label>
                        <InputGroup>
                          <Form.Control
                            type="number"
                            min={0}
                            step={1}
                            placeholder="e.g. 100"
                            disabled={submittingRack}
                            value={rackForm.capacity}
                            onChange={(e) =>
                              setRackForm({
                                ...rackForm,
                                capacity: e.target.value,
                              })
                            }
                          />
                          <InputGroup.Text>Books</InputGroup.Text>
                        </InputGroup>
                      </Form.Group>
                    </Col>

                    <Col md={2}>
                      <Form.Group controlId="ddcStart">
                        <Form.Label className="fw-semibold">DDC Start</Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="500"
                          maxLength={30}
                          disabled={submittingRack}
                          value={rackForm.ddc_range_start}
                          onChange={(e) =>
                            setRackForm({
                              ...rackForm,
                              ddc_range_start: e.target.value,
                            })
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={2}>
                      <Form.Group controlId="ddcEnd">
                        <Form.Label className="fw-semibold">DDC End</Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="599"
                          maxLength={30}
                          disabled={submittingRack}
                          value={rackForm.ddc_range_end}
                          onChange={(e) =>
                            setRackForm({
                              ...rackForm,
                              ddc_range_end: e.target.value,
                            })
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={8} className="d-flex justify-content-end align-items-end gap-2">
                      {editingRackId && (
                        <Button
                          variant="outline-secondary"
                          type="button"
                          onClick={() => resetRackForm(defaultLibraryOption)}
                          disabled={submittingRack}
                        >
                          Cancel
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        type="submit"
                        disabled={submittingRack || (isAllBranchesView && !editingRackId)}
                      >
                        {submittingRack && (
                          <Spinner animation="border" size="sm" className="me-2" />
                        )}
                        {editingRackId ? 'Update Rack & Shelf' : 'Add Rack & Shelf'}
                      </Button>
                    </Col>
                  </Row>
                </Form>
              </Card.Body>
            </Card>
          )}

          {/* Racks Table Under Form */}
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Racks &amp; Shelves
                  </Card.Title>
                </Col>
                <Col md={7} lg={6}>
                  <Row className="g-2 justify-content-end">
                    <Col sm={6}>
                      <AsyncTypeahead
                        id="rack-filter-library"
                        clearButton
                        useCache={false}
                        minLength={0}
                        delay={300}
                        positionFixed
                        flip
                        filterBy={() => true}
                        isLoading={rackFilterLibLoading}
                        options={rackFilterLibOptions}
                        selected={rackFilterLibrary ? [rackFilterLibrary] : []}
                        onSearch={(query) => searchRackFilterLibraryOptions(query)}
                        onInputChange={(text) => {
                          if (!text.trim()) searchRackFilterLibraryOptions('');
                        }}
                        onFocus={() => {
                          if (rackFilterLibOptions.length === 0) {
                            searchRackFilterLibraryOptions('');
                          }
                        }}
                        placeholder="Filter by library..."
                        onChange={(selected) => {
                          setRackFilterLibrary(selected[0] || null);
                          setRackPage(1);
                        }}
                      />
                    </Col>
                    <Col sm={6}>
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
                </Col>
              </Row>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Library</th>
                    <th>Rack / Shelf</th>
                    <th className="text-center">DDC Range</th>
                    <th className="text-center">Copies / Capacity</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rackLoading && racks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading racks &amp; shelves...
                      </td>
                    </tr>
                  ) : racks.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-4 text-muted">
                        {rackSearch || rackFilterLibrary
                          ? 'No racks or shelves match your filters.'
                          : 'No racks or shelves configured yet.'}
                      </td>
                    </tr>
                  ) : (
                    racks.map((rack, idx) => {
                      const rowNum =
                        (rackPagination.page - 1) * rackPagination.limit + idx + 1;
                      const isEditingRow = Number(editingRackId) === Number(rack.id);
                      const capacityVal = rack.capacity_books ?? rack.capacity ?? 0;
                      const ddcRange =
                        rack.ddc_range_start || rack.ddc_range_end
                          ? `${rack.ddc_range_start || '?'} – ${rack.ddc_range_end || '?'}`
                          : '-';
                      return (
                        <tr key={rack.id} className={isEditingRow ? 'table-primary' : ''}>
                          <td>{rowNum}</td>
                          <td>
                            <div className="fw-semibold">{rack.library_name}</div>
                            {rack.library_code && (
                              <small className="text-muted d-block">{rack.library_code}</small>
                            )}
                            {rack.branch_name && (
                              <small className="text-muted d-block">
                                <i className="ti ti-building me-1"></i>
                                {rack.branch_name}
                              </small>
                            )}
                          </td>
                          <td className="fw-semibold">
                            Rack {rack.rack_code} &bull; Shelf{' '}
                            {rack.shelf_code || rack.shelf_label}
                          </td>
                          <td className="text-center text-muted">{ddcRange}</td>
                          <td className="text-center">
                            <Badge bg="light" text="dark" className="border">
                              {rack.copies_stored ?? 0} / {capacityVal}
                            </Badge>
                          </td>
                          <td className="text-end">
                            <Stack
                              direction="horizontal"
                              gap={2}
                              className="justify-content-end"
                            >
                              {canEdit && (
                                <Button
                                  variant={isEditingRow ? 'primary' : 'outline-secondary'}
                                  title="Edit Rack & Shelf"
                                  disabled={submittingRack || deleting}
                                  onClick={() => handleEditRackClick(rack)}
                                >
                                  <i className="ti ti-edit"></i>
                                </Button>
                              )}
                              <Button
                                variant="outline-primary"
                                title="View Rack Details"
                                onClick={() =>
                                  navigate(`/admin/library/details/rack/${encodeParam(rack.id)}`)
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                              {canDelete && (
                                <Button
                                  variant="outline-danger"
                                  title="Delete Rack & Shelf"
                                  disabled={submittingRack || deleting}
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: 'rack',
                                      id: rack.id,
                                      label: `Rack ${rack.rack_code} • Shelf ${
                                        rack.shelf_code || rack.shelf_label
                                      } (${rack.library_name})`,
                                    })
                                  }
                                >
                                  <i className="ti ti-trash"></i>
                                </Button>
                              )}
                            </Stack>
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
      </Tabs>

      {/* Delete Confirmation Modal */}
      <Modal
        show={Boolean(deleteTarget)}
        onHide={() => !deleting && setDeleteTarget(null)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">
            Confirm Delete {deleteTarget?.type === 'library' ? 'Campus Library' : 'Rack & Shelf'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{deleteTarget?.label}</strong>? This action
          cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteTarget(null)}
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

export default LibraryLocationsAndRacks;
