import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import { useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchBranchesApi } from '../api/branch.api';
import { useSubscription } from './SubscriptionContext';
import {
  parsePositiveBranchId,
  getBranchSwitchRedirectPath,
} from '../utils/branchHeader.util';

const BranchContext = createContext(null);

const pickDefaultBranch = (list = [], preferredBranchId = null) => {
  if (!Array.isArray(list) || list.length === 0) return null;
  const parsedPreferred = parsePositiveBranchId(preferredBranchId);
  if (parsedPreferred) {
    const matched = list.find((b) => String(b.id) === String(parsedPreferred));
    if (matched) return matched;
  }
  return list.find((b) => Number(b.is_main_branch) === 1) || list[0];
};

// eslint-disable-next-line react-refresh/only-export-components
export const useBranch = () => {
  const context = useContext(BranchContext);
  if (!context) {
    return {
      branches: [],
      activeBranchId: '',
      activeBranchName: '',
      isMultiBranch: false,
      isSuperAdmin: false,
      isReady: true,
      selectBranch: () => {},
      refreshBranches: async () => [],
    };
  }
  return context;
};

export const BranchProvider = ({ children }) => {
  const { user } = useSelector((state) => state.auth || {});
  const { isExpired } = useSubscription();
  const location = useLocation();
  const navigate = useNavigate();

  const hasUser = Boolean(user);
  const userId = user?.id ?? user?.userId ?? '';
  const isSuperAdmin = Boolean(
    user?.isSuperAdmin ||
      Number(user?.admin_type) === 1 ||
      Number(user?.adminType) === 1 ||
      String(user?.roleName || user?.role_name || '').toLowerCase() === 'super admin'
  );
  const isMultiBranch =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple';
  const userBranchId = parsePositiveBranchId(user?.branch_id ?? user?.branchId);
  const userBranchName = String(user?.branchName || user?.branch_name || '').trim();
  const userSchoolId =
    user?.schoolId !== undefined && user?.schoolId !== null && String(user.schoolId).trim() !== ''
      ? String(user.schoolId)
      : user?.school_id !== undefined &&
          user?.school_id !== null &&
          String(user.school_id).trim() !== ''
        ? String(user.school_id)
        : '';

  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchId] = useState('');
  const [activeBranchName, setActiveBranchName] = useState('');
  const [isReady, setIsReady] = useState(false);

  const branchesRef = useRef(branches);
  const activeBranchIdRef = useRef(activeBranchId);
  const activeBranchNameRef = useRef(activeBranchName);
  const locationRef = useRef(location);
  const initializedScopeRef = useRef('');

  useEffect(() => {
    branchesRef.current = branches;
  }, [branches]);

  useEffect(() => {
    activeBranchIdRef.current = activeBranchId;
  }, [activeBranchId]);

  useEffect(() => {
    activeBranchNameRef.current = activeBranchName;
  }, [activeBranchName]);

  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  const persistBranchSelection = useCallback(
    (branchIdValue, branchNameValue) => {
      if (typeof window === 'undefined') return;
      const parsed = parsePositiveBranchId(branchIdValue);
      if (parsed) {
        localStorage.setItem('active_branch_id', String(parsed));
        if (branchNameValue) {
          localStorage.setItem('active_branch_name', String(branchNameValue));
        } else {
          localStorage.removeItem('active_branch_name');
        }
      } else {
        localStorage.removeItem('active_branch_id');
        localStorage.removeItem('active_branch_name');
      }
      if (userSchoolId) {
        localStorage.setItem('active_branch_school_id', userSchoolId);
      } else {
        localStorage.removeItem('active_branch_school_id');
      }
    },
    [userSchoolId]
  );

  const dispatchBranchChangedEvent = useCallback((branchIdValue, branchNameValue) => {
    if (typeof window === 'undefined') return;
    const parsed = parsePositiveBranchId(branchIdValue);
    window.dispatchEvent(
      new CustomEvent('branch_changed', {
        detail: {
          branchId: parsed,
          branchName: parsed ? branchNameValue || null : null,
        },
      })
    );
  }, []);

  const redirectIfOnDetailRoute = useCallback(() => {
    const redirectPath = getBranchSwitchRedirectPath(locationRef.current?.pathname);
    if (redirectPath && redirectPath !== locationRef.current?.pathname) {
      navigate(redirectPath, { replace: true });
    }
  }, [navigate]);

  // Initial / account-change validation: validates ONCE before setting isReady = true
  // and does NOT dispatch `branch_changed` on initial mount (eliminates double-fetching).
  useEffect(() => {
    let active = true;

    const validateAndInit = async () => {
      const currentScope = `${userId}:${userSchoolId}:${isSuperAdmin ? 1 : 0}:${isMultiBranch ? 1 : 0}`;

      if (!hasUser) {
        initializedScopeRef.current = '';
        if (active) {
          setBranches([]);
          setActiveBranchId('');
          setActiveBranchName('');
          setIsReady(false);
        }
        return;
      }

      // 1. Non-SuperAdmin pinned to a specific branch
      if (!isSuperAdmin && userBranchId) {
        const pinnedId = String(userBranchId);
        persistBranchSelection(pinnedId, userBranchName);
        if (active) {
          initializedScopeRef.current = currentScope;
          setBranches([]);
          setActiveBranchId(pinnedId);
          setActiveBranchName(userBranchName);
          setIsReady(true);
        }
        return;
      }

      // 2. Single-branch school or branch-less non-SuperAdmin -> use assigned branch if present, never 'all'
      if (!isMultiBranch || !isSuperAdmin) {
        const fallbackId = userBranchId ? String(userBranchId) : '';
        const fallbackName = fallbackId ? userBranchName : '';
        persistBranchSelection(fallbackId, fallbackName);
        if (active) {
          initializedScopeRef.current = currentScope;
          setBranches([]);
          setActiveBranchId(fallbackId);
          setActiveBranchName(fallbackName);
          setIsReady(true);
        }
        return;
      }

      // 3. Multi-branch Super Admin (expired subscription skips branches API)
      if (isExpired) {
        const fallbackId = userBranchId ? String(userBranchId) : '';
        const fallbackName = fallbackId ? userBranchName : '';
        persistBranchSelection(fallbackId, fallbackName);
        if (active) {
          initializedScopeRef.current = currentScope;
          setBranches([]);
          setActiveBranchId(fallbackId);
          setActiveBranchName(fallbackName);
          setIsReady(true);
        }
        return;
      }

      // Only gate Outlet rendering with isReady=false when entering a new user/school scope
      if (active && initializedScopeRef.current !== currentScope) {
        setIsReady(false);
      }

      try {
        const res = await fetchBranchesApi({ status: 1 });
        if (!active) return;

        const list = Array.isArray(res?.data) ? res.data : [];
        const storedSchoolId =
          typeof window !== 'undefined' ? localStorage.getItem('active_branch_school_id') : null;
        const storedBranchId =
          typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
        const parsedStoredId = parsePositiveBranchId(storedBranchId);
        const isSchoolScopedMatch = !userSchoolId || storedSchoolId === userSchoolId;

        // Always select a concrete active branch:
        // 1. Stored valid branch for this school -> 2. Main Campus (is_main_branch === 1) -> 3. First active branch
        const chosen = pickDefaultBranch(
          list,
          isSchoolScopedMatch ? parsedStoredId : null
        );

        setBranches(list);

        if (chosen) {
          const validId = String(chosen.id);
          const validName = chosen.branch_name || '';
          persistBranchSelection(validId, validName);
          setActiveBranchId(validId);
          setActiveBranchName(validName);
        } else {
          const fallbackId = userBranchId ? String(userBranchId) : '';
          const fallbackName = fallbackId ? userBranchName : '';
          persistBranchSelection(fallbackId, fallbackName);
          setActiveBranchId(fallbackId);
          setActiveBranchName(fallbackName);
        }
      } catch (err) {
        console.error('Failed to validate active branch in BranchContext:', err);
        if (!active) return;
        const fallbackId = userBranchId ? String(userBranchId) : '';
        const fallbackName = fallbackId ? userBranchName : '';
        persistBranchSelection(fallbackId, fallbackName);
        setBranches([]);
        setActiveBranchId(fallbackId);
        setActiveBranchName(fallbackName);
      } finally {
        if (active) {
          initializedScopeRef.current = currentScope;
          setIsReady(true);
        }
      }
    };

    validateAndInit();

    return () => {
      active = false;
    };
  }, [
    hasUser,
    userId,
    userSchoolId,
    isSuperAdmin,
    isMultiBranch,
    userBranchId,
    userBranchName,
    isExpired,
    persistBranchSelection,
  ]);

  // Refresh branches list (e.g. when BranchManagement creates/edits/deletes a branch)
  const refreshBranches = useCallback(async () => {
    if (!hasUser || !isSuperAdmin || !isMultiBranch || isExpired) {
      return [];
    }
    try {
      const res = await fetchBranchesApi({ status: 1 });
      const list = Array.isArray(res?.data) ? res.data : [];
      setBranches(list);

      const currentId = parsePositiveBranchId(activeBranchIdRef.current);
      const matched = currentId ? list.find((b) => String(b.id) === String(currentId)) : null;

      if (!matched) {
        const fallback = pickDefaultBranch(list);
        const nextId = fallback ? String(fallback.id) : '';
        const nextName = fallback?.branch_name || '';
        persistBranchSelection(nextId, nextName);
        redirectIfOnDetailRoute();
        setActiveBranchId(nextId);
        setActiveBranchName(nextName);
        dispatchBranchChangedEvent(nextId, nextName);
      } else {
        const nextName = matched.branch_name || '';
        if (nextName !== activeBranchNameRef.current) {
          persistBranchSelection(String(matched.id), nextName);
          setActiveBranchName(nextName);
        }
      }
      return list;
    } catch (err) {
      console.error('Failed to refresh branches:', err);
      return branchesRef.current;
    }
  }, [
    hasUser,
    isSuperAdmin,
    isMultiBranch,
    isExpired,
    persistBranchSelection,
    redirectIfOnDetailRoute,
    dispatchBranchChangedEvent,
  ]);

  // User-triggered branch selection (no window.location.reload(); concrete branch only)
  const selectBranch = useCallback(
    (branchId) => {
      if (!isSuperAdmin || !isMultiBranch) return;

      const parsed = parsePositiveBranchId(branchId);
      if (!parsed) return;

      const matched = branchesRef.current.find((b) => String(b.id) === String(parsed));
      if (!matched) return;

      const nextId = String(matched.id);
      const nextName = matched.branch_name || '';

      if (String(nextId) === String(activeBranchIdRef.current)) {
        return;
      }

      persistBranchSelection(nextId, nextName);
      redirectIfOnDetailRoute();
      setActiveBranchId(nextId);
      setActiveBranchName(nextName);
      dispatchBranchChangedEvent(nextId, nextName);
    },
    [
      isSuperAdmin,
      isMultiBranch,
      persistBranchSelection,
      redirectIfOnDetailRoute,
      dispatchBranchChangedEvent,
    ]
  );

  // Listen for BranchManagement updates and cross-tab `active_branch_id` storage changes
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleBranchListUpdated = () => {
      refreshBranches();
    };

    const handleStorageSync = (event) => {
      if (event.key !== 'active_branch_id') return;
      if (!isSuperAdmin || !isMultiBranch) return;

      const storedSchoolId = localStorage.getItem('active_branch_school_id');
      if (userSchoolId && storedSchoolId && storedSchoolId !== userSchoolId) {
        return;
      }

      const parsed = parsePositiveBranchId(event.newValue);
      if (!parsed) return;

      const matched = branchesRef.current.find((b) => String(b.id) === String(parsed));
      if (!matched) return;

      const nextId = String(matched.id);
      const nextName = matched.branch_name || '';

      if (String(nextId) === String(activeBranchIdRef.current)) {
        return;
      }

      redirectIfOnDetailRoute();
      setActiveBranchId(nextId);
      setActiveBranchName(nextName);
      dispatchBranchChangedEvent(nextId, nextName);
    };

    window.addEventListener('branch_list_updated', handleBranchListUpdated);
    window.addEventListener('storage', handleStorageSync);
    return () => {
      window.removeEventListener('branch_list_updated', handleBranchListUpdated);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [
    isSuperAdmin,
    isMultiBranch,
    userSchoolId,
    refreshBranches,
    redirectIfOnDetailRoute,
    dispatchBranchChangedEvent,
  ]);

  const value = useMemo(
    () => ({
      branches,
      activeBranchId,
      activeBranchName,
      isMultiBranch,
      isSuperAdmin,
      isReady,
      selectBranch,
      refreshBranches,
    }),
    [
      branches,
      activeBranchId,
      activeBranchName,
      isMultiBranch,
      isSuperAdmin,
      isReady,
      selectBranch,
      refreshBranches,
    ]
  );

  return <BranchContext.Provider value={value}>{children}</BranchContext.Provider>;
};

export default BranchContext;
