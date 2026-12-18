import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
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
import AppSelect from '../../../components/common/AppSelect';
import { MEMBER_TYPE_OPTIONS, findOptionById } from '../../../constants/libraryEnums';
import {
  fetchLibraryLookupApi,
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
  fetchLibraryPoliciesApi,
  createLibraryPolicyApi,
  updateLibraryPolicyApi,
  deleteLibraryPolicyApi,
  fetchLibrarySettingsApi,
  updateLibrarySettingsApi,
  fetchLibraryFeeComponentsApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi } from '../../../api/adminAcademic.api';
import usePermission from '../../../hooks/usePermission';
import { encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const EMPTY_CATEGORY_FORM = {
  category_code: '',
  category_name: '',
  ddc_prefix: '',
};

const EMPTY_AUTHOR_FORM = {
  author_name: '',
  selected_country: null,
};

const EMPTY_PUBLISHER_FORM = {
  publisher_name: '',
  selected_country: null,
  selected_state: null,
  selected_city: null,
  contact_email: '',
  website: '',
};

const EMPTY_POLICY_FORM = {
  policy_name: '',
  member_type: '',
  class_id: '',
  class_name: '',
  max_books_allowed: '2',
  loan_duration_days: '14',
  max_renewals: '1',
  renewal_extension_days: '7',
  max_active_reservations: '2',
  fine_per_day: '0',
  grace_period_days: '0',
  max_fine_cap: '',
  allow_self_renewal: true,
};

const GOVERNANCE_PREFIX_FIELDS = [
  { key: 'accession_prefix', label: 'Accession Prefix', placeholder: 'e.g. ACC' },
  { key: 'loan_prefix', label: 'Loan Prefix', placeholder: 'e.g. LOAN' },
  { key: 'acq_prefix', label: 'Acquisition Prefix', placeholder: 'e.g. ACQ' },
  { key: 'fine_prefix', label: 'Fine Prefix', placeholder: 'e.g. FINE' },
  { key: 'res_prefix', label: 'Reservation Prefix', placeholder: 'e.g. RES' },
  { key: 'audit_prefix', label: 'Audit Prefix', placeholder: 'e.g. LAUD' },
];

const GOVERNANCE_SWITCH_FIELDS = [
  {
    key: 'exclude_holidays_in_fine',
    label: 'Exclude School Holidays when calculating Overdue Fines',
  },
  {
    key: 'exclude_weekends_in_fine',
    label: 'Exclude Weekends when calculating Overdue Fines',
  },
  {
    key: 'auto_create_student_fee_invoice',
    label: 'Auto-create 1:1 Fee Invoice for Student Library Fines',
  },
  {
    key: 'block_tc_on_unreturned_books',
    label: 'Block Student Transfer Certificate (TC) if Library Dues Pending',
  },
  {
    key: 'block_staff_exit_on_unreturned_books',
    label: 'Block Staff Relieving if Library Dues Pending',
  },
];

const resolveTabFromLocation = (pathname, fallbackTab = 'categories') => {
  if (pathname.includes('/library/authors')) return 'authors';
  if (pathname.includes('/library/publishers')) return 'publishers';
  if (pathname.includes('/library/policies') || pathname.includes('/library/settings')) {
    return 'policies';
  }
  if (pathname.includes('/library/categories')) return 'categories';
  if (['categories', 'authors', 'publishers', 'policies'].includes(fallbackTab)) {
    return fallbackTab;
  }
  return 'categories';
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

const formatCountryOption = (country) => ({
  id: String(country.id),
  label: country.name || country.country_name || `Country #${country.id}`,
  code: country.country_code || country.shortname || '',
});

const formatStateOption = (state) => ({
  id: String(state.id),
  label: state.name || state.state_name || `State #${state.id}`,
});

const formatCityOption = (city) => {
  const cityName = city.name || city.city_name || `City #${city.id}`;
  return {
    id: String(city.id),
    label: cityName,
  };
};

const LibraryBookStructure = ({ defaultTab = 'categories' }) => {
  const location = useLocation();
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

  // Granular RBAC permissions
  const canViewCatalog = can('library/catalog', 'view');
  const canAddCatalog = can('library/catalog', 'add');
  const canEditCatalog = can('library/catalog', 'edit');
  const canDeleteCatalog = can('library/catalog', 'delete');

  const canViewPolicies = can('library/policies', 'view');
  const canAddPolicy = can('library/policies', 'add');
  const canEditPolicy = can('library/policies', 'edit');
  const canDeletePolicy = can('library/policies', 'delete');

  const canViewSettings = can('library/settings', 'view');
  const canEditSettings = can('library/settings', 'edit');
  const canViewGovernanceTab = canViewPolicies || canViewSettings;

  const requestedTab = resolveTabFromLocation(location.pathname, defaultTab);
  const activeTab =
    requestedTab === 'policies'
      ? canViewGovernanceTab
        ? 'policies'
        : 'categories'
      : canViewCatalog
      ? requestedTab
      : canViewGovernanceTab
      ? 'policies'
      : requestedTab;

  // Keep URL aligned with activeTab when user lacks permission for requested tab
  useEffect(() => {
    if (requestedTab === 'policies' && !canViewGovernanceTab && canViewCatalog) {
      navigate('/admin/library/categories', { replace: true });
    } else if (requestedTab !== 'policies' && !canViewCatalog && canViewGovernanceTab) {
      navigate('/admin/library/policies', { replace: true });
    }
  }, [requestedTab, canViewGovernanceTab, canViewCatalog, navigate]);

  const [branchVersion, setBranchVersion] = useState(0);

  // Per-tab loading & error states
  const [catLoading, setCatLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [pubLoading, setPubLoading] = useState(false);
  const [polLoading, setPolLoading] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Server-paginated table datasets
  const [categories, setCategories] = useState([]);
  const [catPagination, setCatPagination] = useState(EMPTY_PAGINATION);

  const [authors, setAuthors] = useState([]);
  const [authPagination, setAuthPagination] = useState(EMPTY_PAGINATION);

  const [publishers, setPublishers] = useState([]);
  const [pubPagination, setPubPagination] = useState(EMPTY_PAGINATION);

  const [policies, setPolicies] = useState([]);
  const [polPagination, setPolPagination] = useState(EMPTY_PAGINATION);

  // Governance Settings & lookup datasets
  const [settings, setSettings] = useState(null);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [feeComponents, setFeeComponents] = useState([]);
  const [classes, setClasses] = useState([]);

  const classOptions = useMemo(
    () =>
      classes.map((cls) => {
        const base = cls.class_name || `Class #${cls.id}`;
        const branchSuffix = isMultiBranch && cls.branch_name ? ` — ${cls.branch_name}` : '';
        return { id: String(cls.id), label: `${base}${branchSuffix}` };
      }),
    [classes, isMultiBranch]
  );

  const feeComponentOptions = useMemo(
    () =>
      feeComponents.map((fc) => {
        const base = fc.code ? `${fc.name} (${fc.code})` : fc.name;
        const branchSuffix = isMultiBranch && fc.branch_name ? ` — ${fc.branch_name}` : '';
        return { id: String(fc.id), label: `${base}${branchSuffix}` };
      }),
    [feeComponents, isMultiBranch]
  );

  // Server-side search inputs & debounced query values
  const [catSearchInput, setCatSearchInput] = useState('');
  const [catSearch, setCatSearch] = useState('');
  const [catPage, setCatPage] = useState(1);
  const [catLimit, setCatLimit] = useState(10);

  const [authSearchInput, setAuthSearchInput] = useState('');
  const [authSearch, setAuthSearch] = useState('');
  const [authPage, setAuthPage] = useState(1);
  const [authLimit, setAuthLimit] = useState(10);

  const [pubSearchInput, setPubSearchInput] = useState('');
  const [pubSearch, setPubSearch] = useState('');
  const [pubPage, setPubPage] = useState(1);
  const [pubLimit, setPubLimit] = useState(10);

  const [polSearchInput, setPolSearchInput] = useState('');
  const [polSearch, setPolSearch] = useState('');
  const [polPage, setPolPage] = useState(1);
  const [polLimit, setPolLimit] = useState(10);

  // Category Add/Edit Modal state
  const [showCatModal, setShowCatModal] = useState(false);
  const [editingCatId, setEditingCatId] = useState(null);
  const [catForm, setCatForm] = useState(EMPTY_CATEGORY_FORM);
  const [savingCat, setSavingCat] = useState(false);

  // Author Add/Edit Modal state
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [editingAuthId, setEditingAuthId] = useState(null);
  const [authForm, setAuthForm] = useState(EMPTY_AUTHOR_FORM);
  const [savingAuth, setSavingAuth] = useState(false);
  const [countryOptions, setCountryOptions] = useState([]);
  const [countryLoading, setCountryLoading] = useState(false);

  // Publisher Add/Edit Modal state (Country -> State -> City cascading sync selects)
  const [showPubModal, setShowPubModal] = useState(false);
  const [editingPubId, setEditingPubId] = useState(null);
  const [pubForm, setPubForm] = useState(EMPTY_PUBLISHER_FORM);
  const [savingPub, setSavingPub] = useState(false);
  const [stateOptions, setStateOptions] = useState([]);
  const [stateLoading, setStateLoading] = useState(false);
  const [cityOptions, setCityOptions] = useState([]);
  const [cityLoading, setCityLoading] = useState(false);

  // Policy Add/Edit Modal state
  const [showPolModal, setShowPolModal] = useState(false);
  const [editingPolId, setEditingPolId] = useState(null);
  const [polForm, setPolForm] = useState(EMPTY_POLICY_FORM);
  const [savingPol, setSavingPol] = useState(false);

  // Shared Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Selected option memos with fallback for inactive/unloaded assigned records
  const selectedPolicyMemberType = useMemo(
    () => findOptionById(MEMBER_TYPE_OPTIONS, polForm.member_type),
    [polForm.member_type]
  );

  const selectedClassOption = useMemo(() => {
    if (!polForm.class_id) return null;
    const idStr = String(polForm.class_id);
    const found = classOptions.find((opt) => opt.id === idStr);
    if (found) return found;
    return {
      id: idStr,
      label: polForm.class_name || `Class #${idStr}`,
    };
  }, [polForm.class_id, polForm.class_name, classOptions]);

  const selectedFeeComponentOption = useMemo(() => {
    if (!settings?.default_fine_fee_component_id) return null;
    const idStr = String(settings.default_fine_fee_component_id);
    const found = feeComponentOptions.find((opt) => opt.id === idStr);
    if (found) return found;
    const fallbackLabel =
      settings.default_fine_fee_component_name ||
      settings.fee_component_name ||
      `Fee Component #${idStr}`;
    return { id: idStr, label: fallbackLabel };
  }, [settings, feeComponentOptions]);

  // Request sequence guards
  const catReqSeq = useRef(0);
  const authReqSeq = useRef(0);
  const pubReqSeq = useRef(0);
  const polReqSeq = useRef(0);
  const settingsReqSeq = useRef(0);
  const countryReqSeq = useRef(0);
  const stateReqSeq = useRef(0);
  const cityReqSeq = useRef(0);

  // Mutation double-submit ref locks
  const savingCatRef = useRef(false);
  const savingAuthRef = useRef(false);
  const savingPubRef = useRef(false);
  const savingPolRef = useRef(false);
  const savingSettingsRef = useRef(false);
  const deletingRef = useRef(false);

  // Debounce mount guards & pagination-clamp duplicate-fetch guards
  const catSearchMountedRef = useRef(false);
  const authSearchMountedRef = useRef(false);
  const pubSearchMountedRef = useRef(false);
  const polSearchMountedRef = useRef(false);
  const skipNextCatFetchRef = useRef(false);
  const skipNextAuthFetchRef = useRef(false);
  const skipNextPubFetchRef = useRef(false);
  const skipNextPolFetchRef = useRef(false);

  // Debounce search inputs (350ms, skip initial mount, only reset page if trimmed value changed)
  useEffect(() => {
    if (!catSearchMountedRef.current) {
      catSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = catSearchInput.trim();
    const t = setTimeout(() => {
      setCatSearch((prev) => {
        if (prev !== trimmed) {
          setCatPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [catSearchInput]);

  useEffect(() => {
    if (!authSearchMountedRef.current) {
      authSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = authSearchInput.trim();
    const t = setTimeout(() => {
      setAuthSearch((prev) => {
        if (prev !== trimmed) {
          setAuthPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [authSearchInput]);

  useEffect(() => {
    if (!pubSearchMountedRef.current) {
      pubSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = pubSearchInput.trim();
    const t = setTimeout(() => {
      setPubSearch((prev) => {
        if (prev !== trimmed) {
          setPubPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [pubSearchInput]);

  useEffect(() => {
    if (!polSearchMountedRef.current) {
      polSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = polSearchInput.trim();
    const t = setTimeout(() => {
      setPolSearch((prev) => {
        if (prev !== trimmed) {
          setPolPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [polSearchInput]);

  // Server-paginated loaders
  const loadCategories = useCallback(async () => {
    if (!canViewCatalog) return;
    const seq = ++catReqSeq.current;
    try {
      setCatLoading(true);
      setLoadError('');
      const res = await fetchLibraryCategoriesApi({
        page: catPage,
        limit: catLimit,
        search: catSearch || undefined,
      });
      if (seq !== catReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, catPage, catLimit);
      setCategories(items);
      setCatPagination(pagination);
      if (pagination.page !== catPage) {
        skipNextCatFetchRef.current = true;
        setCatPage(pagination.page);
      }
    } catch (err) {
      if (seq !== catReqSeq.current) return;
      const msg = err?.message || 'Failed to load book categories.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === catReqSeq.current) setCatLoading(false);
    }
  }, [canViewCatalog, catPage, catLimit, catSearch]);

  const loadAuthors = useCallback(async () => {
    if (!canViewCatalog) return;
    const seq = ++authReqSeq.current;
    try {
      setAuthLoading(true);
      setLoadError('');
      const res = await fetchLibraryAuthorsApi({
        page: authPage,
        limit: authLimit,
        search: authSearch || undefined,
      });
      if (seq !== authReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, authPage, authLimit);
      setAuthors(items);
      setAuthPagination(pagination);
      if (pagination.page !== authPage) {
        skipNextAuthFetchRef.current = true;
        setAuthPage(pagination.page);
      }
    } catch (err) {
      if (seq !== authReqSeq.current) return;
      const msg = err?.message || 'Failed to load authors.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === authReqSeq.current) setAuthLoading(false);
    }
  }, [canViewCatalog, authPage, authLimit, authSearch]);

  const loadPublishers = useCallback(async () => {
    if (!canViewCatalog) return;
    const seq = ++pubReqSeq.current;
    try {
      setPubLoading(true);
      setLoadError('');
      const res = await fetchLibraryPublishersApi({
        page: pubPage,
        limit: pubLimit,
        search: pubSearch || undefined,
      });
      if (seq !== pubReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, pubPage, pubLimit);
      setPublishers(items);
      setPubPagination(pagination);
      if (pagination.page !== pubPage) {
        skipNextPubFetchRef.current = true;
        setPubPage(pagination.page);
      }
    } catch (err) {
      if (seq !== pubReqSeq.current) return;
      const msg = err?.message || 'Failed to load publishers.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === pubReqSeq.current) setPubLoading(false);
    }
  }, [canViewCatalog, pubPage, pubLimit, pubSearch]);

  const loadPolicies = useCallback(async () => {
    if (!canViewPolicies) return;
    const seq = ++polReqSeq.current;
    try {
      setPolLoading(true);
      setLoadError('');
      const res = await fetchLibraryPoliciesApi({
        page: polPage,
        limit: polLimit,
        search: polSearch || undefined,
      });
      if (seq !== polReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, polPage, polLimit);
      setPolicies(items);
      setPolPagination(pagination);
      if (pagination.page !== polPage) {
        skipNextPolFetchRef.current = true;
        setPolPage(pagination.page);
      }
    } catch (err) {
      if (seq !== polReqSeq.current) return;
      const msg = err?.message || 'Failed to load borrowing policies.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === polReqSeq.current) setPolLoading(false);
    }
  }, [canViewPolicies, polPage, polLimit, polSearch]);

  const loadPolicyAndGovernanceLookups = useCallback(async () => {
    const seq = ++settingsReqSeq.current;
    try {
      setSettingsLoading(true);
      setSettingsError('');
      const [setRes, feeRes, clsRes] = await Promise.all([
        canViewSettings
          ? fetchLibrarySettingsApi().catch((e) => ({ __error: e }))
          : Promise.resolve(null),
        canViewSettings
          ? fetchLibraryFeeComponentsApi().catch((e) => ({ __error: e }))
          : Promise.resolve(null),
        canViewPolicies
          ? fetchClassesApi({ activeOnly: true }).catch((e) => ({ __error: e }))
          : Promise.resolve(null),
      ]);
      if (seq !== settingsReqSeq.current) return;

      if (canViewSettings) {
        if (setRes?.__error) {
          const msg = setRes.__error?.message || 'Failed to load governance settings.';
          setSettings(null);
          setSettingsMessage('');
          setSettingsError(msg);
          toast.error(msg);
        } else {
          setSettingsError('');
          setSettings(setRes?.data || null);
          setSettingsMessage(setRes?.data ? '' : setRes?.message || '');
        }

        if (feeRes?.__error) {
          setFeeComponents([]);
          toast.error(feeRes.__error?.message || 'Failed to load fee components.');
        } else {
          setFeeComponents(Array.isArray(feeRes?.data) ? feeRes.data : []);
        }
      }

      if (canViewPolicies) {
        if (clsRes?.__error) {
          setClasses([]);
          toast.error(clsRes.__error?.message || 'Failed to load classes.');
        } else {
          const clsList = Array.isArray(clsRes?.data)
            ? clsRes.data
            : Array.isArray(clsRes?.data?.classes)
            ? clsRes.data.classes
            : Array.isArray(clsRes)
            ? clsRes
            : [];
          setClasses(clsList);
        }
      }
    } finally {
      if (seq === settingsReqSeq.current) setSettingsLoading(false);
    }
  }, [canViewPolicies, canViewSettings]);

  // Trigger active tab fetch on tab / page / limit / search / branch changes
  useEffect(() => {
    if (activeTab !== 'categories') return undefined;
    if (skipNextCatFetchRef.current) {
      skipNextCatFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadCategories();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadCategories, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'authors') return undefined;
    if (skipNextAuthFetchRef.current) {
      skipNextAuthFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadAuthors();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadAuthors, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'publishers') return undefined;
    if (skipNextPubFetchRef.current) {
      skipNextPubFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadPublishers();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadPublishers, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'policies') return undefined;
    if (skipNextPolFetchRef.current) {
      skipNextPolFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadPolicies();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadPolicies, branchVersion]);

  useEffect(() => {
    if (activeTab !== 'policies') return undefined;
    const t = setTimeout(() => {
      loadPolicyAndGovernanceLookups();
    }, 0);
    return () => clearTimeout(t);
  }, [activeTab, loadPolicyAndGovernanceLookups, branchVersion]);

  // Listen for branch switch from header selector (use branchVersion to avoid stale closures)
  useEffect(() => {
    const onBranchChanged = () => {
      const nextBranch =
        typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all';
      setActiveBranchId(nextBranch);

      setShowCatModal(false);
      setEditingCatId(null);
      setCatForm(EMPTY_CATEGORY_FORM);

      setShowAuthModal(false);
      setEditingAuthId(null);
      setAuthForm(EMPTY_AUTHOR_FORM);
      setCountryOptions([]);

      setShowPubModal(false);
      setEditingPubId(null);
      setPubForm(EMPTY_PUBLISHER_FORM);
      setStateOptions([]);
      setCityOptions([]);

      setShowPolModal(false);
      setEditingPolId(null);
      setPolForm(EMPTY_POLICY_FORM);

      setDeleteTarget(null);
      setLoadError('');

      setSettings(null);
      setSettingsMessage('');
      setSettingsError('');
      setClasses([]);
      setFeeComponents([]);

      setCatSearchInput('');
      setCatSearch('');
      setCatPage(1);

      setAuthSearchInput('');
      setAuthSearch('');
      setAuthPage(1);

      setPubSearchInput('');
      setPubSearch('');
      setPubPage(1);

      setPolSearchInput('');
      setPolSearch('');
      setPolPage(1);

      skipNextCatFetchRef.current = false;
      skipNextAuthFetchRef.current = false;
      skipNextPubFetchRef.current = false;
      skipNextPolFetchRef.current = false;

      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChanged);
    return () => window.removeEventListener('branch_changed', onBranchChanged);
  }, []);

  // Fresh synchronous location lookups (Country -> State -> City, zero cache)
  const loadCountries = useCallback(async () => {
    const seq = ++countryReqSeq.current;
    try {
      setCountryLoading(true);
      const res = await fetchLibraryLookupApi('countries');
      if (seq !== countryReqSeq.current) return;
      const rows = Array.isArray(res?.data) ? res.data : [];
      setCountryOptions(rows.map(formatCountryOption));
    } catch (err) {
      if (seq === countryReqSeq.current) {
        setCountryOptions([]);
        toast.error(err?.message || 'Failed to load countries.');
      }
    } finally {
      if (seq === countryReqSeq.current) setCountryLoading(false);
    }
  }, []);

  const loadStatesForCountry = useCallback(async (countryId) => {
    const seq = ++stateReqSeq.current;
    if (!countryId) {
      setStateOptions([]);
      setStateLoading(false);
      return;
    }
    try {
      setStateLoading(true);
      const res = await fetchLibraryLookupApi('states', { country_id: countryId });
      if (seq !== stateReqSeq.current) return;
      const rows = Array.isArray(res?.data) ? res.data : [];
      setStateOptions(rows.map(formatStateOption));
    } catch (err) {
      if (seq === stateReqSeq.current) {
        setStateOptions([]);
        toast.error(err?.message || 'Failed to load states.');
      }
    } finally {
      if (seq === stateReqSeq.current) setStateLoading(false);
    }
  }, []);

  const loadCitiesForState = useCallback(async (stateId) => {
    const seq = ++cityReqSeq.current;
    if (!stateId) {
      setCityOptions([]);
      setCityLoading(false);
      return;
    }
    try {
      setCityLoading(true);
      const res = await fetchLibraryLookupApi('cities', { state_id: stateId });
      if (seq !== cityReqSeq.current) return;
      const rows = Array.isArray(res?.data) ? res.data : [];
      setCityOptions(rows.map(formatCityOption));
    } catch (err) {
      if (seq === cityReqSeq.current) {
        setCityOptions([]);
        toast.error(err?.message || 'Failed to load cities.');
      }
    } finally {
      if (seq === cityReqSeq.current) setCityLoading(false);
    }
  }, []);

  // Tab switch
  const handleTabSelect = (key) => {
    if (!key) return;
    setLoadError('');
    if (key === 'authors') {
      navigate('/admin/library/authors');
    } else if (key === 'publishers') {
      navigate('/admin/library/publishers');
    } else if (key === 'policies') {
      navigate('/admin/library/policies');
    } else {
      navigate('/admin/library/categories');
    }
  };

  // Refresh active tab
  const handleRefresh = () => {
    if (activeTab === 'categories') loadCategories();
    else if (activeTab === 'authors') loadAuthors();
    else if (activeTab === 'publishers') loadPublishers();
    else if (activeTab === 'policies') {
      loadPolicies();
      loadPolicyAndGovernanceLookups();
    }
  };

  // =========================================================
  // CATEGORY MODAL HANDLERS
  // =========================================================
  const openAddCategoryModal = () => {
    setEditingCatId(null);
    setCatForm(EMPTY_CATEGORY_FORM);
    setShowCatModal(true);
  };

  const openEditCategoryModal = (cat) => {
    setEditingCatId(cat.id);
    setCatForm({
      category_code: cat.category_code || '',
      category_name: cat.category_name || '',
      ddc_prefix: cat.ddc_prefix || cat.ddc_code || '',
    });
    setShowCatModal(true);
  };

  const closeCatModal = () => {
    if (savingCat || savingCatRef.current) return;
    setShowCatModal(false);
    setEditingCatId(null);
    setCatForm(EMPTY_CATEGORY_FORM);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (savingCat || savingCatRef.current) return;
    if (isAllBranchesView && !editingCatId) {
      toast.warning('Please select a specific campus branch before adding a book category.');
      return;
    }

    const categoryCode = catForm.category_code.trim().toUpperCase();
    const categoryName = catForm.category_name.trim();
    if (!categoryCode || !categoryName) {
      toast.warning('Category code and category name are required.');
      return;
    }

    const payload = {
      category_code: categoryCode,
      category_name: categoryName,
      ddc_prefix: catForm.ddc_prefix.trim() || null,
    };

    try {
      savingCatRef.current = true;
      setSavingCat(true);
      if (editingCatId) {
        await updateLibraryCategoryApi(editingCatId, payload);
        toast.success('Book category updated successfully.');
      } else {
        await createLibraryCategoryApi(payload);
        toast.success('Book category added successfully.');
      }
      setShowCatModal(false);
      setEditingCatId(null);
      setCatForm(EMPTY_CATEGORY_FORM);
      await loadCategories();
    } catch (err) {
      toast.error(err?.message || 'Failed to save book category.');
    } finally {
      savingCatRef.current = false;
      setSavingCat(false);
    }
  };

  // =========================================================
  // AUTHOR MODAL HANDLERS
  // =========================================================
  const openAddAuthorModal = () => {
    setEditingAuthId(null);
    setAuthForm(EMPTY_AUTHOR_FORM);
    setShowAuthModal(true);
    loadCountries();
  };

  const openEditAuthorModal = (author) => {
    const rawId = author.country_id ?? author.nationality;
    const label = author.country_name || (rawId ? String(rawId) : '');
    const selectedCountry =
      rawId !== undefined && rawId !== null && String(rawId).trim() !== ''
        ? { id: String(rawId), label }
        : null;

    setEditingAuthId(author.id);
    setAuthForm({
      author_name: author.author_name || '',
      selected_country: selectedCountry,
    });
    setShowAuthModal(true);
    loadCountries();
  };

  const closeAuthModal = () => {
    if (savingAuth || savingAuthRef.current) return;
    setShowAuthModal(false);
    setEditingAuthId(null);
    setAuthForm(EMPTY_AUTHOR_FORM);
    setCountryOptions([]);
  };

  const handleSaveAuthor = async (e) => {
    e.preventDefault();
    if (savingAuth || savingAuthRef.current) return;
    if (isAllBranchesView && !editingAuthId) {
      toast.warning('Please select a specific campus branch before adding an author.');
      return;
    }

    const authorName = authForm.author_name.trim();
    if (!authorName) {
      toast.warning('Author name is required.');
      return;
    }

    const countryId = authForm.selected_country?.id || null;
    const payload = {
      author_name: authorName,
      country_id: countryId,
      nationality: countryId,
    };

    try {
      savingAuthRef.current = true;
      setSavingAuth(true);
      if (editingAuthId) {
        await updateLibraryAuthorApi(editingAuthId, payload);
        toast.success('Author updated successfully.');
      } else {
        await createLibraryAuthorApi(payload);
        toast.success('Author added successfully.');
      }
      setShowAuthModal(false);
      setEditingAuthId(null);
      setAuthForm(EMPTY_AUTHOR_FORM);
      setCountryOptions([]);
      await loadAuthors();
    } catch (err) {
      toast.error(err?.message || 'Failed to save author.');
    } finally {
      savingAuthRef.current = false;
      setSavingAuth(false);
    }
  };

  // =========================================================
  // PUBLISHER MODAL HANDLERS
  // =========================================================
  const openAddPublisherModal = () => {
    setEditingPubId(null);
    setPubForm(EMPTY_PUBLISHER_FORM);
    setStateOptions([]);
    setCityOptions([]);
    setShowPubModal(true);
    loadCountries();
  };

  const openEditPublisherModal = (pub) => {
    const rawId = pub.city_id ?? pub.city;
    const cityLabel = pub.city_name
      ? `${pub.city_name}${pub.country_name ? `, ${pub.country_name}` : ''}`
      : rawId
      ? String(rawId)
      : '';
    const selectedCity =
      rawId !== undefined && rawId !== null && String(rawId).trim() !== ''
        ? { id: String(rawId), label: cityLabel }
        : null;

    setEditingPubId(pub.id);
    setPubForm({
      publisher_name: pub.publisher_name || '',
      selected_country: null,
      selected_state: null,
      selected_city: selectedCity,
      contact_email: pub.contact_email || '',
      website: pub.website || '',
    });
    setStateOptions([]);
    setCityOptions([]);
    setShowPubModal(true);
    loadCountries();
  };

  const closePubModal = () => {
    if (savingPub || savingPubRef.current) return;
    setShowPubModal(false);
    setEditingPubId(null);
    setPubForm(EMPTY_PUBLISHER_FORM);
    setStateOptions([]);
    setCityOptions([]);
  };

  const handleSavePublisher = async (e) => {
    e.preventDefault();
    if (savingPub || savingPubRef.current) return;
    if (isAllBranchesView && !editingPubId) {
      toast.warning('Please select a specific campus branch before adding a publisher.');
      return;
    }

    const publisherName = pubForm.publisher_name.trim();
    if (!publisherName) {
      toast.warning('Publisher name is required.');
      return;
    }

    const selCity = pubForm.selected_city;
    const cityVal = selCity
      ? selCity.customOption
        ? String(selCity.label || '').trim() || null
        : selCity.id || null
      : null;
    const payload = {
      publisher_name: publisherName,
      city_id: cityVal,
      city: cityVal,
      contact_email: pubForm.contact_email.trim() || null,
      website: pubForm.website.trim() || null,
    };

    try {
      savingPubRef.current = true;
      setSavingPub(true);
      if (editingPubId) {
        await updateLibraryPublisherApi(editingPubId, payload);
        toast.success('Publisher updated successfully.');
      } else {
        await createLibraryPublisherApi(payload);
        toast.success('Publisher added successfully.');
      }
      setShowPubModal(false);
      setEditingPubId(null);
      setPubForm(EMPTY_PUBLISHER_FORM);
      setStateOptions([]);
      setCityOptions([]);
      await loadPublishers();
    } catch (err) {
      toast.error(err?.message || 'Failed to save publisher.');
    } finally {
      savingPubRef.current = false;
      setSavingPub(false);
    }
  };

  // =========================================================
  // POLICY MODAL & GOVERNANCE SETTINGS HANDLERS
  // =========================================================
  const openAddPolicyModal = () => {
    setEditingPolId(null);
    setPolForm({
      ...EMPTY_POLICY_FORM,
      member_type: MEMBER_TYPE_OPTIONS[0].id,
    });
    setShowPolModal(true);
  };

  const openEditPolicyModal = (pol) => {
    setEditingPolId(pol.id);
    setPolForm({
      policy_name: pol.policy_name || '',
      member_type: pol.member_type || MEMBER_TYPE_OPTIONS[0].id,
      class_id: pol.class_id ? String(pol.class_id) : '',
      class_name: pol.class_name || '',
      max_books_allowed: String(pol.max_books_allowed ?? 2),
      loan_duration_days: String(pol.loan_duration_days ?? pol.max_loan_days ?? 14),
      max_renewals: String(pol.max_renewals ?? 0),
      renewal_extension_days: String(pol.renewal_extension_days ?? pol.renewal_days ?? 7),
      max_active_reservations: String(pol.max_active_reservations ?? pol.max_reservations ?? 0),
      fine_per_day: String(pol.fine_per_day ?? 0),
      grace_period_days: String(pol.grace_period_days ?? pol.overdue_grace_days ?? 0),
      max_fine_cap:
        pol.max_fine_cap !== null && pol.max_fine_cap !== undefined
          ? String(pol.max_fine_cap)
          : pol.max_fine_per_book !== null && pol.max_fine_per_book !== undefined
          ? String(pol.max_fine_per_book)
          : '',
      allow_self_renewal: Number(pol.allow_self_renewal ?? 1) === 1,
    });
    setShowPolModal(true);
  };

  const closePolModal = () => {
    if (savingPol || savingPolRef.current) return;
    setShowPolModal(false);
    setEditingPolId(null);
    setPolForm(EMPTY_POLICY_FORM);
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    if (savingPol || savingPolRef.current) return;
    if (isAllBranchesView && !editingPolId) {
      toast.warning('Please select a specific campus branch before adding a borrowing policy.');
      return;
    }

    const policyName = polForm.policy_name.trim();
    const memberType = polForm.member_type || '';
    if (!policyName) {
      toast.warning('Policy name is required.');
      return;
    }
    if (!memberType) {
      toast.warning('Please select a member type.');
      return;
    }

    const payload = {
      policy_name: policyName,
      member_type: memberType,
      class_id: memberType === 'STUDENT' && polForm.class_id ? Number(polForm.class_id) : null,
      max_books_allowed: Number(polForm.max_books_allowed),
      loan_duration_days: Number(polForm.loan_duration_days),
      max_renewals: Number(polForm.max_renewals),
      renewal_extension_days: Number(polForm.renewal_extension_days),
      max_active_reservations: Number(polForm.max_active_reservations),
      fine_per_day: Number(polForm.fine_per_day),
      grace_period_days: Number(polForm.grace_period_days),
      max_fine_cap: polForm.max_fine_cap === '' ? null : Number(polForm.max_fine_cap),
      allow_self_renewal: polForm.allow_self_renewal ? 1 : 0,
    };

    try {
      savingPolRef.current = true;
      setSavingPol(true);
      if (editingPolId) {
        await updateLibraryPolicyApi(editingPolId, payload);
        toast.success('Borrowing policy updated successfully.');
      } else {
        await createLibraryPolicyApi(payload);
        toast.success('Borrowing policy added successfully.');
      }
      setShowPolModal(false);
      setEditingPolId(null);
      setPolForm(EMPTY_POLICY_FORM);
      await loadPolicies();
    } catch (err) {
      toast.error(err?.message || 'Failed to save borrowing policy.');
    } finally {
      savingPolRef.current = false;
      setSavingPol(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!settings || savingSettings || savingSettingsRef.current) return;

    for (const field of GOVERNANCE_PREFIX_FIELDS) {
      if (!String(settings[field.key] || '').trim()) {
        toast.warning(`${field.label} cannot be empty or whitespace only.`);
        return;
      }
    }

    const payload = {
      accession_prefix: String(settings.accession_prefix || '').trim().toUpperCase(),
      loan_prefix: String(settings.loan_prefix || '').trim().toUpperCase(),
      acq_prefix: String(settings.acq_prefix || '').trim().toUpperCase(),
      fine_prefix: String(settings.fine_prefix || '').trim().toUpperCase(),
      res_prefix: String(settings.res_prefix || '').trim().toUpperCase(),
      audit_prefix: String(settings.audit_prefix || '').trim().toUpperCase(),
      reservation_hold_hours: Number(settings.reservation_hold_hours),
      due_reminder_days_before: Number(settings.due_reminder_days_before),
      default_fine_fee_component_id: settings.default_fine_fee_component_id
        ? Number(settings.default_fine_fee_component_id)
        : null,
      exclude_holidays_in_fine: Number(settings.exclude_holidays_in_fine) ? 1 : 0,
      exclude_weekends_in_fine: Number(settings.exclude_weekends_in_fine) ? 1 : 0,
      auto_create_student_fee_invoice: Number(settings.auto_create_student_fee_invoice) ? 1 : 0,
      block_tc_on_unreturned_books: Number(settings.block_tc_on_unreturned_books) ? 1 : 0,
      block_staff_exit_on_unreturned_books: Number(settings.block_staff_exit_on_unreturned_books)
        ? 1
        : 0,
    };

    try {
      savingSettingsRef.current = true;
      setSavingSettings(true);
      const res = await updateLibrarySettingsApi(payload);
      if (res?.data) {
        setSettings(res.data);
      }
      toast.success('Library governance settings saved successfully.');
    } catch (err) {
      toast.error(err?.message || 'Failed to save library governance settings.');
    } finally {
      savingSettingsRef.current = false;
      setSavingSettings(false);
    }
  };

  // =========================================================
  // DELETE HANDLER
  // =========================================================
  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting || deletingRef.current) return;
    try {
      deletingRef.current = true;
      setDeleting(true);
      if (deleteTarget.type === 'category') {
        await deleteLibraryCategoryApi(deleteTarget.id);
        toast.success('Book category deleted.');
        setDeleteTarget(null);
        await loadCategories();
      } else if (deleteTarget.type === 'author') {
        await deleteLibraryAuthorApi(deleteTarget.id);
        toast.success('Author deleted.');
        setDeleteTarget(null);
        await loadAuthors();
      } else if (deleteTarget.type === 'publisher') {
        await deleteLibraryPublisherApi(deleteTarget.id);
        toast.success('Publisher deleted.');
        setDeleteTarget(null);
        await loadPublishers();
      } else if (deleteTarget.type === 'policy') {
        await deleteLibraryPolicyApi(deleteTarget.id);
        toast.success('Borrowing policy deleted.');
        setDeleteTarget(null);
        await loadPolicies();
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to delete record.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  // =========================================================
  // SHARED PAGINATION FOOTER
  // =========================================================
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

  const isRefreshing =
    activeTab === 'categories'
      ? catLoading
      : activeTab === 'authors'
      ? authLoading
      : activeTab === 'publishers'
      ? pubLoading
      : polLoading || settingsLoading;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-0 fw-bold">Library Structure</h3>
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

      {isAllBranchesView && (
        <Alert variant="warning" className="mb-3 d-flex align-items-start gap-2">
          <i className="ti ti-alert-triangle"></i>
          <div>
            <strong>All Branches View:</strong> You are viewing consolidated records across all
            branches. Select a specific campus branch from the header selector to add new
            categories, authors, publishers, or borrowing policies.
          </div>
        </Alert>
      )}

      {/* Official React-Bootstrap Tabs */}
      <Tabs
        id="library-book-structure-tabs"
        activeKey={activeTab}
        onSelect={handleTabSelect}
        className="mb-3"
      >
        {/* TAB 1: BOOK CATEGORIES */}
        {canViewCatalog && (
          <Tab eventKey="categories" title="Book Categories">
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col md={4}>
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Book Categories
                    </Card.Title>
                  </Col>
                  <Col md={8}>
                    <Stack
                      direction="horizontal"
                      gap={2}
                      className="justify-content-md-end flex-wrap"
                    >
                      <InputGroup className="w-auto flex-grow-1 flex-md-grow-0">
                        <InputGroup.Text>
                          <i className="ti ti-search"></i>
                        </InputGroup.Text>
                        <Form.Control
                          type="text"
                          placeholder="Search code, category, DDC..."
                          value={catSearchInput}
                          onChange={(e) => setCatSearchInput(e.target.value)}
                        />
                        {catSearchInput && (
                          <Button
                            variant="outline-secondary"
                            title="Clear search"
                            onClick={() => setCatSearchInput('')}
                          >
                            <i className="ti ti-x"></i>
                          </Button>
                        )}
                      </InputGroup>
                      {canAddCatalog && (
                        <Button
                          variant="primary"
                          onClick={openAddCategoryModal}
                          disabled={isAllBranchesView}
                        >
                          <i className="ti ti-plus me-1"></i>
                          Add
                        </Button>
                      )}
                    </Stack>
                  </Col>
                </Row>
              </Card.Header>

              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="mb-0 align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>#</th>
                      <th>Code</th>
                      <th>Category Name</th>
                      <th>DDC Prefix</th>
                      <th className="text-center">Books</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catLoading && categories.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-5">
                          <Spinner animation="border" variant="primary" />
                        </td>
                      </tr>
                    ) : categories.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-5 text-muted">
                          {catSearch
                            ? 'No book categories match your search.'
                            : 'No book categories found for this branch yet.'}
                        </td>
                      </tr>
                    ) : (
                      categories.map((cat, idx) => (
                        <tr key={cat.id}>
                          <td>{(catPagination.page - 1) * catPagination.limit + idx + 1}</td>
                          <td>
                            <Badge bg="light" text="dark" className="border fw-semibold">
                              {cat.category_code}
                            </Badge>
                          </td>
                          <td>
                            <div className="fw-semibold">{cat.category_name}</div>
                            {cat.branch_name && (
                              <small className="text-muted d-block">{cat.branch_name}</small>
                            )}
                          </td>
                          <td>{cat.ddc_prefix || cat.ddc_code || '-'}</td>
                          <td className="text-center">
                            <Badge bg="primary">{cat.total_books ?? 0}</Badge>
                          </td>
                          <td className="text-end">
                            <Stack
                              direction="horizontal"
                              gap={2}
                              className="justify-content-end"
                            >
                              {canEditCatalog && (
                                <Button
                                  variant="outline-secondary"
                                  title="Edit Category"
                                  onClick={() => openEditCategoryModal(cat)}
                                >
                                  <i className="ti ti-edit"></i>
                                </Button>
                              )}
                              <Button
                                variant="outline-primary"
                                title="View Category Details"
                                onClick={() =>
                                  navigate(
                                    `/admin/library/details/category/${encodeParam(cat.id)}`
                                  )
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                              {canDeleteCatalog && (
                                <Button
                                  variant="outline-danger"
                                  title="Delete Category"
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: 'category',
                                      id: cat.id,
                                      label: `${cat.category_name} (${cat.category_code})`,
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
                pagination: catPagination,
                onPageChange: setCatPage,
                onLimitChange: setCatLimit,
                label: 'categories',
                isLoading: catLoading,
              })}
            </Card>
          </Tab>
        )}

        {/* TAB 2: AUTHORS */}
        {canViewCatalog && (
          <Tab eventKey="authors" title="Authors">
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col md={4}>
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Authors
                    </Card.Title>
                  </Col>
                  <Col md={8}>
                    <Stack
                      direction="horizontal"
                      gap={2}
                      className="justify-content-md-end flex-wrap"
                    >
                      <InputGroup className="w-auto flex-grow-1 flex-md-grow-0">
                        <InputGroup.Text>
                          <i className="ti ti-search"></i>
                        </InputGroup.Text>
                        <Form.Control
                          type="text"
                          placeholder="Search author or country..."
                          value={authSearchInput}
                          onChange={(e) => setAuthSearchInput(e.target.value)}
                        />
                        {authSearchInput && (
                          <Button
                            variant="outline-secondary"
                            title="Clear search"
                            onClick={() => setAuthSearchInput('')}
                          >
                            <i className="ti ti-x"></i>
                          </Button>
                        )}
                      </InputGroup>
                      {canAddCatalog && (
                        <Button
                          variant="primary"
                          onClick={openAddAuthorModal}
                          disabled={isAllBranchesView}
                        >
                          <i className="ti ti-plus me-1"></i>
                          Add
                        </Button>
                      )}
                    </Stack>
                  </Col>
                </Row>
              </Card.Header>

              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="mb-0 align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>#</th>
                      <th>Author Name</th>
                      <th>Country / Nationality</th>
                      <th className="text-center">Books</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {authLoading && authors.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-5">
                          <Spinner animation="border" variant="primary" />
                        </td>
                      </tr>
                    ) : authors.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-5 text-muted">
                          {authSearch
                            ? 'No authors match your search.'
                            : 'No authors found for this branch yet.'}
                        </td>
                      </tr>
                    ) : (
                      authors.map((author, idx) => (
                        <tr key={author.id}>
                          <td>{(authPagination.page - 1) * authPagination.limit + idx + 1}</td>
                          <td>
                            <div className="fw-semibold">{author.author_name}</div>
                            {author.branch_name && (
                              <small className="text-muted d-block">{author.branch_name}</small>
                            )}
                          </td>
                          <td>{author.country_name || '-'}</td>
                          <td className="text-center">
                            <Badge bg="primary">{author.books_count ?? 0}</Badge>
                          </td>
                          <td className="text-end">
                            <Stack
                              direction="horizontal"
                              gap={2}
                              className="justify-content-end"
                            >
                              {canEditCatalog && (
                                <Button
                                  variant="outline-secondary"
                                  title="Edit Author"
                                  onClick={() => openEditAuthorModal(author)}
                                >
                                  <i className="ti ti-edit"></i>
                                </Button>
                              )}
                              <Button
                                variant="outline-primary"
                                title="View Author Details"
                                onClick={() =>
                                  navigate(
                                    `/admin/library/details/author/${encodeParam(author.id)}`
                                  )
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                              {canDeleteCatalog && (
                                <Button
                                  variant="outline-danger"
                                  title="Delete Author"
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: 'author',
                                      id: author.id,
                                      label: author.author_name,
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
                pagination: authPagination,
                onPageChange: setAuthPage,
                onLimitChange: setAuthLimit,
                label: 'authors',
                isLoading: authLoading,
              })}
            </Card>
          </Tab>
        )}

        {/* TAB 3: PUBLISHERS */}
        {canViewCatalog && (
          <Tab eventKey="publishers" title="Publishers">
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col md={4}>
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Publishers
                    </Card.Title>
                  </Col>
                  <Col md={8}>
                    <Stack
                      direction="horizontal"
                      gap={2}
                      className="justify-content-md-end flex-wrap"
                    >
                      <InputGroup className="w-auto flex-grow-1 flex-md-grow-0">
                        <InputGroup.Text>
                          <i className="ti ti-search"></i>
                        </InputGroup.Text>
                        <Form.Control
                          type="text"
                          placeholder="Search publisher, city, email..."
                          value={pubSearchInput}
                          onChange={(e) => setPubSearchInput(e.target.value)}
                        />
                        {pubSearchInput && (
                          <Button
                            variant="outline-secondary"
                            title="Clear search"
                            onClick={() => setPubSearchInput('')}
                          >
                            <i className="ti ti-x"></i>
                          </Button>
                        )}
                      </InputGroup>
                      {canAddCatalog && (
                        <Button
                          variant="primary"
                          onClick={openAddPublisherModal}
                          disabled={isAllBranchesView}
                        >
                          <i className="ti ti-plus me-1"></i>
                          Add
                        </Button>
                      )}
                    </Stack>
                  </Col>
                </Row>
              </Card.Header>

              <Card.Body className="p-0">
                <Table striped bordered hover responsive className="mb-0 align-middle">
                  <thead className="table-light">
                    <tr>
                      <th>#</th>
                      <th>Publisher Name</th>
                      <th>City</th>
                      <th>Contact</th>
                      <th className="text-center">Books</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pubLoading && publishers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-5">
                          <Spinner animation="border" variant="primary" />
                        </td>
                      </tr>
                    ) : publishers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-5 text-muted">
                          {pubSearch
                            ? 'No publishers match your search.'
                            : 'No publishers found for this branch yet.'}
                        </td>
                      </tr>
                    ) : (
                      publishers.map((pub, idx) => (
                        <tr key={pub.id}>
                          <td>{(pubPagination.page - 1) * pubPagination.limit + idx + 1}</td>
                          <td>
                            <div className="fw-semibold">{pub.publisher_name}</div>
                            {pub.branch_name && (
                              <small className="text-muted d-block">{pub.branch_name}</small>
                            )}
                          </td>
                          <td>
                            {pub.city_name ? (
                              <>
                                <div>{pub.city_name}</div>
                                {pub.country_name && (
                                  <small className="text-muted d-block">
                                    {pub.country_name}
                                  </small>
                                )}
                              </>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td>
                            {pub.contact_email || pub.website ? (
                              <>
                                {pub.contact_email && <div>{pub.contact_email}</div>}
                                {pub.website && (
                                  <small className="text-muted d-block">{pub.website}</small>
                                )}
                              </>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="text-center">
                            <Badge bg="primary">{pub.books_count ?? 0}</Badge>
                          </td>
                          <td className="text-end">
                            <Stack
                              direction="horizontal"
                              gap={2}
                              className="justify-content-end"
                            >
                              {canEditCatalog && (
                                <Button
                                  variant="outline-secondary"
                                  title="Edit Publisher"
                                  onClick={() => openEditPublisherModal(pub)}
                                >
                                  <i className="ti ti-edit"></i>
                                </Button>
                              )}
                              <Button
                                variant="outline-primary"
                                title="View Publisher Details"
                                onClick={() =>
                                  navigate(
                                    `/admin/library/details/publisher/${encodeParam(pub.id)}`
                                  )
                                }
                              >
                                <i className="ti ti-eye"></i>
                              </Button>
                              {canDeleteCatalog && (
                                <Button
                                  variant="outline-danger"
                                  title="Delete Publisher"
                                  onClick={() =>
                                    setDeleteTarget({
                                      type: 'publisher',
                                      id: pub.id,
                                      label: pub.publisher_name,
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
                pagination: pubPagination,
                onPageChange: setPubPage,
                onLimitChange: setPubLimit,
                label: 'publishers',
                isLoading: pubLoading,
              })}
            </Card>
          </Tab>
        )}

        {/* TAB 4: POLICIES & GOVERNANCE */}
        {canViewGovernanceTab && (
          <Tab eventKey="policies" title="Policies & Governance">
            {/* CARD 1: BORROWING & FINE POLICIES */}
            {canViewPolicies && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Row className="align-items-center justify-content-between g-2">
                    <Col md={5}>
                      <Card.Title as="h5" className="mb-0 fw-bold">
                        Role-Based Borrowing &amp; Fine Policies
                      </Card.Title>
                    </Col>
                    <Col md={7}>
                      <Stack
                        direction="horizontal"
                        gap={2}
                        className="justify-content-md-end flex-wrap"
                      >
                        <InputGroup className="w-auto flex-grow-1 flex-md-grow-0">
                          <InputGroup.Text>
                            <i className="ti ti-search"></i>
                          </InputGroup.Text>
                          <Form.Control
                            type="text"
                            placeholder="Search policy, member type, class..."
                            value={polSearchInput}
                            onChange={(e) => setPolSearchInput(e.target.value)}
                          />
                          {polSearchInput && (
                            <Button
                              variant="outline-secondary"
                              title="Clear search"
                              onClick={() => setPolSearchInput('')}
                            >
                              <i className="ti ti-x"></i>
                            </Button>
                          )}
                        </InputGroup>
                        {canAddPolicy && (
                          <Button
                            variant="primary"
                            onClick={openAddPolicyModal}
                            disabled={isAllBranchesView}
                          >
                            <i className="ti ti-plus me-1"></i>
                            Add
                          </Button>
                        )}
                      </Stack>
                    </Col>
                  </Row>
                </Card.Header>

                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="mb-0 align-middle">
                    <thead className="table-light">
                      <tr>
                        <th>#</th>
                        <th>Policy Name</th>
                        <th>Member Type</th>
                        <th>Quota &amp; Loan</th>
                        <th>Renewals &amp; Holds</th>
                        <th>Fine / Grace / Cap</th>
                        <th className="text-center">Self-Renewal</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {polLoading && policies.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                          </td>
                        </tr>
                      ) : policies.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-5 text-muted">
                            {polSearch
                              ? 'No borrowing policies match your search.'
                              : 'No borrowing policies found for this branch yet.'}
                          </td>
                        </tr>
                      ) : (
                        policies.map((pol, idx) => {
                          const loanDays = pol.loan_duration_days ?? pol.max_loan_days ?? 0;
                          const renDays = pol.renewal_extension_days ?? pol.renewal_days ?? 0;
                          const graceDays = pol.grace_period_days ?? pol.overdue_grace_days ?? 0;
                          const maxCap = pol.max_fine_cap ?? pol.max_fine_per_book;
                          const maxRes = pol.max_active_reservations ?? pol.max_reservations ?? 0;
                          const selfRenew = Number(pol.allow_self_renewal ?? 1) === 1;

                          return (
                            <tr key={pol.id}>
                              <td>{(polPagination.page - 1) * polPagination.limit + idx + 1}</td>
                              <td>
                                <div className="fw-semibold">{pol.policy_name}</div>
                                <div className="d-flex flex-wrap gap-1 mt-1">
                                  {pol.class_name && (
                                    <Badge bg="light" text="dark" className="border">
                                      Class: {pol.class_name}
                                    </Badge>
                                  )}
                                  {pol.branch_name && (
                                    <small className="text-muted">{pol.branch_name}</small>
                                  )}
                                </div>
                              </td>
                              <td>
                                <Badge bg="info" text="white">
                                  {pol.member_type}
                                </Badge>
                              </td>
                              <td>
                                <div>
                                  <strong>{pol.max_books_allowed}</strong> books
                                </div>
                                <small className="text-muted">{loanDays} days loan</small>
                              </td>
                              <td>
                                <div>
                                  {pol.max_renewals}x renewal ({renDays}d)
                                </div>
                                <small className="text-muted">Max {maxRes} holds</small>
                              </td>
                              <td>
                                <div className="fw-semibold text-danger">
                                  ₹{Number(pol.fine_per_day ?? 0).toFixed(2)}/day
                                </div>
                                <small className="text-muted d-block">
                                  Grace: {graceDays}d
                                  {maxCap !== null && maxCap !== undefined
                                    ? ` • Cap: ₹${Number(maxCap).toFixed(2)}`
                                    : ''}
                                </small>
                              </td>
                              <td className="text-center">
                                <Badge bg={selfRenew ? 'success' : 'secondary'}>
                                  {selfRenew ? 'Allowed' : 'Disabled'}
                                </Badge>
                              </td>
                              <td className="text-end">
                                <Stack
                                  direction="horizontal"
                                  gap={2}
                                  className="justify-content-end"
                                >
                                  {canEditPolicy && (
                                    <Button
                                      variant="outline-secondary"
                                      title="Edit Policy"
                                      onClick={() => openEditPolicyModal(pol)}
                                    >
                                      <i className="ti ti-edit"></i>
                                    </Button>
                                  )}
                                  <Button
                                    variant="outline-primary"
                                    title="View Policy Details"
                                    onClick={() =>
                                      navigate(
                                        `/admin/library/details/policy/${encodeParam(pol.id)}`
                                      )
                                    }
                                  >
                                    <i className="ti ti-eye"></i>
                                  </Button>
                                  {canDeletePolicy && (
                                    <Button
                                      variant="outline-danger"
                                      title="Delete Policy"
                                      onClick={() =>
                                        setDeleteTarget({
                                          type: 'policy',
                                          id: pol.id,
                                          label: `${pol.policy_name} (${pol.member_type})`,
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
                  pagination: polPagination,
                  onPageChange: setPolPage,
                  onLimitChange: setPolLimit,
                  label: 'policies',
                  isLoading: polLoading,
                })}
              </Card>
            )}

            {/* CARD 2: BRANCH LIBRARY GOVERNANCE SETTINGS */}
            {canViewSettings && (
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
                  <div>
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Branch Library Governance Settings
                    </Card.Title>
                    {settings?.branch_name && (
                      <small className="text-muted">Branch: {settings.branch_name}</small>
                    )}
                  </div>
                </Card.Header>
                <Card.Body>
                  {settingsLoading && !settings ? (
                    <div className="text-center py-4">
                      <Spinner animation="border" variant="primary" />
                    </div>
                  ) : settingsError ? (
                    <Alert
                      variant="danger"
                      className="mb-0 d-flex align-items-center justify-content-between flex-wrap gap-2"
                    >
                      <div>
                        <i className="ti ti-alert-circle me-2"></i>
                        <strong>Failed to load governance settings:</strong> {settingsError}
                      </div>
                      <Button
                        variant="outline-danger"
                        size="sm"
                        onClick={loadPolicyAndGovernanceLookups}
                        disabled={settingsLoading}
                      >
                        Retry
                      </Button>
                    </Alert>
                  ) : !settings ? (
                    <Alert variant="warning" className="mb-0 d-flex align-items-start gap-2">
                      <i className="ti ti-alert-triangle"></i>
                      <div>
                        {settingsMessage ||
                          'Please select a specific campus branch from the header to view or configure branch governance settings.'}
                      </div>
                    </Alert>
                  ) : (
                    <Form onSubmit={handleSaveSettings}>
                      <h6 className="fw-bold text-muted mb-3">Voucher &amp; Accession Prefixes</h6>
                      <Row className="g-3 mb-4">
                        {GOVERNANCE_PREFIX_FIELDS.map((field) => (
                          <Col md={4} sm={6} key={field.key}>
                            <Form.Group controlId={`gov-${field.key}`}>
                              <Form.Label>{field.label}</Form.Label>
                              <Form.Control
                                type="text"
                                maxLength={20}
                                placeholder={field.placeholder}
                                value={settings[field.key] ?? ''}
                                disabled={!canEditSettings || savingSettings}
                                required
                                onChange={(e) =>
                                  setSettings((prev) => ({
                                    ...prev,
                                    [field.key]: e.target.value.toUpperCase(),
                                  }))
                                }
                              />
                            </Form.Group>
                          </Col>
                        ))}
                      </Row>

                      <h6 className="fw-bold text-muted mb-3">Timing &amp; Fee Integration</h6>
                      <Row className="g-3 mb-4">
                        <Col md={4}>
                          <Form.Group controlId="gov-hold-hours">
                            <Form.Label>Reservation Hold Expiry (Hours)</Form.Label>
                            <Form.Control
                              type="number"
                              min={1}
                              value={settings.reservation_hold_hours ?? ''}
                              disabled={!canEditSettings || savingSettings}
                              required
                              onChange={(e) =>
                                setSettings((prev) => ({
                                  ...prev,
                                  reservation_hold_hours: e.target.value,
                                }))
                              }
                            />
                          </Form.Group>
                        </Col>
                        <Col md={4}>
                          <Form.Group controlId="gov-reminder-days">
                            <Form.Label>Due Reminder (Days Before)</Form.Label>
                            <Form.Control
                              type="number"
                              min={0}
                              value={settings.due_reminder_days_before ?? ''}
                              disabled={!canEditSettings || savingSettings}
                              required
                              onChange={(e) =>
                                setSettings((prev) => ({
                                  ...prev,
                                  due_reminder_days_before: e.target.value,
                                }))
                              }
                            />
                          </Form.Group>
                        </Col>
                        <Col md={4}>
                          <Form.Group controlId="gov-fine-fee-component">
                            <Form.Label>Library Fine Fee Component</Form.Label>
                            <AppSelect
                              id="gov-fine-fee-component-typeahead"
                              options={feeComponentOptions}
                              value={selectedFeeComponentOption}
                              placeholder="Default General Fee Ledger"
                              isDisabled={!canEditSettings || savingSettings}
                              onChange={(opt) =>
                                setSettings((prev) => ({
                                  ...prev,
                                  default_fine_fee_component_id: opt?.id || null,
                                  default_fine_fee_component_name: opt?.label || null,
                                }))
                              }
                            />
                          </Form.Group>
                        </Col>
                      </Row>

                      <h6 className="fw-bold text-muted mb-3">Fine &amp; Clearance Rules</h6>
                      <Row className="g-3 mb-4">
                        {GOVERNANCE_SWITCH_FIELDS.map((sw) => (
                          <Col md={6} key={sw.key}>
                            <Form.Check
                              type="switch"
                              id={`gov-${sw.key}`}
                              label={sw.label}
                              checked={Number(settings[sw.key]) === 1}
                              disabled={!canEditSettings || savingSettings}
                              onChange={(e) =>
                                setSettings((prev) => ({
                                  ...prev,
                                  [sw.key]: e.target.checked ? 1 : 0,
                                }))
                              }
                            />
                          </Col>
                        ))}
                      </Row>

                      {canEditSettings && (
                        <div className="d-flex justify-content-end">
                          <Button variant="primary" type="submit" disabled={savingSettings}>
                            {savingSettings && (
                              <Spinner animation="border" size="sm" className="me-2" />
                            )}
                            Save Governance Settings
                          </Button>
                        </div>
                      )}
                    </Form>
                  )}
                </Card.Body>
              </Card>
            )}
          </Tab>
        )}
      </Tabs>

      {/* DEFAULT BOOTSTRAP MODAL: ADD / EDIT BOOK CATEGORY */}
      <Modal show={showCatModal} onHide={closeCatModal} centered backdrop="static">
        <Form onSubmit={handleSaveCategory}>
          <Modal.Header closeButton={!savingCat}>
            <Modal.Title>
              {editingCatId ? 'Edit Book Category' : 'Add Book Category'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="catCode">
              <Form.Label>
                Category Code <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                maxLength={50}
                placeholder="e.g. SCI, FIC, MATH"
                value={catForm.category_code}
                onChange={(e) =>
                  setCatForm((prev) => ({
                    ...prev,
                    category_code: e.target.value.toUpperCase(),
                  }))
                }
                required
                disabled={savingCat}
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="catName">
              <Form.Label>
                Category Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                maxLength={150}
                placeholder="e.g. Science & Technology"
                value={catForm.category_name}
                onChange={(e) =>
                  setCatForm((prev) => ({
                    ...prev,
                    category_name: e.target.value,
                  }))
                }
                required
                disabled={savingCat}
              />
            </Form.Group>

            <Form.Group controlId="catDdc">
              <Form.Label>DDC Prefix (Optional)</Form.Label>
              <Form.Control
                type="text"
                maxLength={30}
                placeholder="e.g. 500"
                value={catForm.ddc_prefix}
                onChange={(e) =>
                  setCatForm((prev) => ({
                    ...prev,
                    ddc_prefix: e.target.value,
                  }))
                }
                disabled={savingCat}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={closeCatModal} disabled={savingCat}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingCat}>
              {savingCat && <Spinner animation="border" size="sm" className="me-2" />}
              {editingCatId ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* DEFAULT BOOTSTRAP MODAL: ADD / EDIT AUTHOR */}
      <Modal show={showAuthModal} onHide={closeAuthModal} centered backdrop="static">
        <Form onSubmit={handleSaveAuthor}>
          <Modal.Header closeButton={!savingAuth}>
            <Modal.Title>
              {editingAuthId ? 'Edit Author' : 'Add Author'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="authorName">
              <Form.Label>
                Author Full Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                maxLength={150}
                placeholder="e.g. Dr. A.P.J. Abdul Kalam"
                value={authForm.author_name}
                onChange={(e) =>
                  setAuthForm((prev) => ({
                    ...prev,
                    author_name: e.target.value,
                  }))
                }
                required
                disabled={savingAuth}
              />
            </Form.Group>

            <Form.Group controlId="authorCountry">
              <Form.Label>Country / Nationality</Form.Label>
              <AppSelect
                id="author-country-typeahead"
                isLoading={countryLoading}
                options={countryOptions}
                value={authForm.selected_country || null}
                placeholder="Select country..."
                isDisabled={savingAuth}
                onChange={(opt) =>
                  setAuthForm((prev) => ({
                    ...prev,
                    selected_country: opt || null,
                  }))
                }
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={closeAuthModal} disabled={savingAuth}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingAuth}>
              {savingAuth && <Spinner animation="border" size="sm" className="me-2" />}
              {editingAuthId ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* DEFAULT BOOTSTRAP MODAL: ADD / EDIT PUBLISHER */}
      <Modal show={showPubModal} onHide={closePubModal} centered backdrop="static">
        <Form onSubmit={handleSavePublisher}>
          <Modal.Header closeButton={!savingPub}>
            <Modal.Title>
              {editingPubId ? 'Edit Publisher' : 'Add Publisher'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="publisherName">
              <Form.Label>
                Publisher Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                maxLength={150}
                placeholder="e.g. Oxford University Press"
                value={pubForm.publisher_name}
                onChange={(e) =>
                  setPubForm((prev) => ({
                    ...prev,
                    publisher_name: e.target.value,
                  }))
                }
                required
                disabled={savingPub}
              />
            </Form.Group>

            <Row className="g-2 mb-3">
              <Col sm={6}>
                <Form.Group controlId="publisherCountry">
                  <Form.Label>Country (Optional)</Form.Label>
                  <AppSelect
                    id="publisher-country-typeahead"
                    isLoading={countryLoading}
                    options={countryOptions}
                    value={pubForm.selected_country || null}
                    placeholder="Select country..."
                    isDisabled={savingPub}
                    onChange={(opt) => {
                      const nextCountry = opt || null;
                      setPubForm((prev) => ({
                        ...prev,
                        selected_country: nextCountry,
                        selected_state: null,
                        selected_city: nextCountry ? null : prev.selected_city,
                      }));
                      setCityOptions([]);
                      loadStatesForCountry(nextCountry?.id);
                    }}
                  />
                </Form.Group>
              </Col>
              <Col sm={6}>
                <Form.Group controlId="publisherState">
                  <Form.Label>State (Optional)</Form.Label>
                  <AppSelect
                    id="publisher-state-typeahead"
                    isLoading={stateLoading}
                    options={stateOptions}
                    value={pubForm.selected_state || null}
                    placeholder={
                      pubForm.selected_country ? 'Select state...' : 'Select country first'
                    }
                    isDisabled={savingPub || !pubForm.selected_country}
                    onChange={(opt) => {
                      const nextState = opt || null;
                      setPubForm((prev) => ({
                        ...prev,
                        selected_state: nextState,
                        selected_city: null,
                      }));
                      loadCitiesForState(nextState?.id);
                    }}
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3" controlId="publisherCity">
              <Form.Label>City</Form.Label>
              <AppSelect
                id="publisher-city-typeahead"
                isCreatable
                formatCreateLabel={(inputVal) => `Use city: ${inputVal}`}
                isLoading={cityLoading}
                options={cityOptions}
                value={pubForm.selected_city || null}
                placeholder={
                  pubForm.selected_state
                    ? 'Select or type city...'
                    : 'Pick Country & State or type city...'
                }
                isDisabled={savingPub}
                onChange={(opt) =>
                  setPubForm((prev) => ({
                    ...prev,
                    selected_city: opt
                      ? opt.__isNew__
                        ? { id: opt.value, label: opt.label, customOption: true }
                        : opt
                      : null,
                  }))
                }
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="publisherEmail">
              <Form.Label>Contact Email (Optional)</Form.Label>
              <Form.Control
                type="email"
                maxLength={150}
                placeholder="contact@publisher.com"
                value={pubForm.contact_email}
                onChange={(e) =>
                  setPubForm((prev) => ({
                    ...prev,
                    contact_email: e.target.value,
                  }))
                }
                disabled={savingPub}
              />
            </Form.Group>

            <Form.Group controlId="publisherWebsite">
              <Form.Label>Website (Optional)</Form.Label>
              <Form.Control
                type="text"
                maxLength={255}
                placeholder="https://example.com"
                value={pubForm.website}
                onChange={(e) =>
                  setPubForm((prev) => ({
                    ...prev,
                    website: e.target.value,
                  }))
                }
                disabled={savingPub}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={closePubModal} disabled={savingPub}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingPub}>
              {savingPub && <Spinner animation="border" size="sm" className="me-2" />}
              {editingPubId ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* DEFAULT BOOTSTRAP MODAL: ADD / EDIT BORROWING POLICY */}
      <Modal show={showPolModal} onHide={closePolModal} size="lg" centered backdrop="static">
        <Form onSubmit={handleSavePolicy}>
          <Modal.Header closeButton={!savingPol}>
            <Modal.Title>
              {editingPolId ? 'Edit Borrowing Policy' : 'Add Borrowing Policy'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="polName">
                  <Form.Label>
                    Policy Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    maxLength={150}
                    placeholder="e.g. Standard Student Borrowing"
                    value={polForm.policy_name}
                    onChange={(e) =>
                      setPolForm((prev) => ({ ...prev, policy_name: e.target.value }))
                    }
                    required
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="polMemberType">
                  <Form.Label>
                    Member Type <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="pol-member-type-typeahead"
                    isClearable={false}
                    options={MEMBER_TYPE_OPTIONS}
                    value={selectedPolicyMemberType}
                    placeholder="Select member type..."
                    isDisabled={savingPol}
                    onChange={(opt) => {
                      const nextType = opt?.id || '';
                      setPolForm((prev) => ({
                        ...prev,
                        member_type: nextType,
                        class_id: nextType === 'STUDENT' ? prev.class_id : '',
                        class_name: nextType === 'STUDENT' ? prev.class_name : '',
                      }));
                    }}
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="polClass">
                  <Form.Label>Class (Optional)</Form.Label>
                  <AppSelect
                    id="pol-class-typeahead"
                    options={classOptions}
                    value={selectedClassOption}
                    placeholder="All Classes"
                    isDisabled={savingPol || polForm.member_type !== 'STUDENT'}
                    onChange={(opt) =>
                      setPolForm((prev) => ({
                        ...prev,
                        class_id: opt?.id || '',
                        class_name: opt?.label || '',
                      }))
                    }
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="polMaxBooks">
                  <Form.Label>
                    Max Books Allowed <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min={1}
                    value={polForm.max_books_allowed}
                    onChange={(e) =>
                      setPolForm((prev) => ({ ...prev, max_books_allowed: e.target.value }))
                    }
                    required
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="polLoanDays">
                  <Form.Label>
                    Max Loan Days <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min={1}
                    value={polForm.loan_duration_days}
                    onChange={(e) =>
                      setPolForm((prev) => ({ ...prev, loan_duration_days: e.target.value }))
                    }
                    required
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="polMaxRes">
                  <Form.Label>Max Active Reservations</Form.Label>
                  <Form.Control
                    type="number"
                    min={0}
                    value={polForm.max_active_reservations}
                    onChange={(e) =>
                      setPolForm((prev) => ({
                        ...prev,
                        max_active_reservations: e.target.value,
                      }))
                    }
                    required
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="polMaxRenewals">
                  <Form.Label>Max Renewals</Form.Label>
                  <Form.Control
                    type="number"
                    min={0}
                    value={polForm.max_renewals}
                    onChange={(e) =>
                      setPolForm((prev) => ({ ...prev, max_renewals: e.target.value }))
                    }
                    required
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="polRenewalDays">
                  <Form.Label>Renewal Extension Days</Form.Label>
                  <Form.Control
                    type="number"
                    min={Number(polForm.max_renewals) > 0 ? 1 : 0}
                    value={polForm.renewal_extension_days}
                    onChange={(e) =>
                      setPolForm((prev) => ({
                        ...prev,
                        renewal_extension_days: e.target.value,
                      }))
                    }
                    required
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="polGraceDays">
                  <Form.Label>Grace Period (Days)</Form.Label>
                  <Form.Control
                    type="number"
                    min={0}
                    value={polForm.grace_period_days}
                    onChange={(e) =>
                      setPolForm((prev) => ({ ...prev, grace_period_days: e.target.value }))
                    }
                    required
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="polFinePerDay">
                  <Form.Label>Fine Per Day (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    min={0}
                    value={polForm.fine_per_day}
                    onChange={(e) =>
                      setPolForm((prev) => ({ ...prev, fine_per_day: e.target.value }))
                    }
                    required
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="polMaxFineCap">
                  <Form.Label>Max Fine Cap (₹, Optional)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder="No cap if left blank"
                    value={polForm.max_fine_cap}
                    onChange={(e) =>
                      setPolForm((prev) => ({ ...prev, max_fine_cap: e.target.value }))
                    }
                    disabled={savingPol}
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Check
                  type="switch"
                  id="polAllowSelfRenewal"
                  label="Allow members to self-renew active loans from their portal"
                  checked={polForm.allow_self_renewal}
                  disabled={savingPol}
                  onChange={(e) =>
                    setPolForm((prev) => ({ ...prev, allow_self_renewal: e.target.checked }))
                  }
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="outline-secondary" onClick={closePolModal} disabled={savingPol}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={savingPol}>
              {savingPol && <Spinner animation="border" size="sm" className="me-2" />}
              {editingPolId ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* DEFAULT BOOTSTRAP MODAL: DELETE CONFIRMATION */}
      <Modal
        show={Boolean(deleteTarget)}
        onHide={() => !deleting && setDeleteTarget(null)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title>Confirm Delete</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete{' '}
          <strong>{deleteTarget?.label}</strong>? This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            disabled={deleting}
            onClick={() => setDeleteTarget(null)}
          >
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

export default LibraryBookStructure;
