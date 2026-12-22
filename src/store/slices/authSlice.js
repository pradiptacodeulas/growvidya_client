import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { adminLoginApi, verifyAdminOtpApi, getAdminProfileApi, adminLogoutApi, exchangeHandoverTokenApi } from '../../api/adminAuth.api';
import { unsubscribeFromWebPush } from '../../services/webPush.service';
import { disconnectSocket } from '../../services/socket.service';
import { clearAllUnread } from './messageNotificationSlice';
import {
  broadcastPortalLogout,
  cancelProactiveRefresh,
  clearPortalAccessToken,
  scheduleProactiveRefresh,
  setPortalAccessToken,
} from '../../utils/sessionManager';

export const clearAdminSessionStorage = () => {
  clearPortalAccessToken('admin');
};

const syncAdminSessionStorage = (token, user, expiresIn = null) => {
  if (typeof window === 'undefined' || !token) return;
  setPortalAccessToken('admin', token, { broadcast: false, expiresIn });
  localStorage.removeItem('active_branch_name');

  const userSchoolId = user?.schoolId ?? user?.school_id;
  if (userSchoolId !== undefined && userSchoolId !== null && String(userSchoolId).trim() !== '') {
    localStorage.setItem('active_branch_school_id', String(userSchoolId));
  } else {
    localStorage.removeItem('active_branch_school_id');
  }

  const userBranchId = user?.branch_id || user?.branchId;
  const userBranchName = user?.branch_name || user?.branchName;

  if (userBranchId && Number(userBranchId) > 0) {
    localStorage.setItem('active_branch_id', String(userBranchId));
    if (userBranchName) {
      localStorage.setItem('active_branch_name', String(userBranchName));
    }
    window.dispatchEvent(
      new CustomEvent('branch_changed', {
        detail: { branchId: Number(userBranchId), branchName: userBranchName || null },
      })
    );
  } else {
    localStorage.removeItem('active_branch_id');
    localStorage.removeItem('active_branch_name');
    window.dispatchEvent(
      new CustomEvent('branch_changed', {
        detail: { branchId: null, branchName: null },
      })
    );
  }
};

// Async Thunks
export const loginWithHandoverToken = createAsyncThunk(
  'auth/loginWithHandoverToken',
  async (handoverToken, { rejectWithValue }) => {
    try {
      // Clear any previous school's admin token/branch before exchanging the handover token
      clearAdminSessionStorage();

      const response = await exchangeHandoverTokenApi(handoverToken);
      const resData = response.data || response || {};
      const token = resData.token;
      const user = resData.user;

      if (token) {
        syncAdminSessionStorage(token, user, resData.expiresIn ?? null);
      }
      return { user, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue('Network error: Unable to reach backend server.');
      }
      return rejectWithValue(error.response?.data?.message || 'Handover token exchange failed.');
    }
  }
);

export const loginAdmin = createAsyncThunk(
  'auth/loginAdmin',
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await adminLoginApi(credentials);
      const resData = response.data?.data || response.data || {};
      const token = resData.token;
      const user = resData.user;

      if (token) {
        syncAdminSessionStorage(token, user, resData.expiresIn ?? null);
      }
      return { user, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue('Network error: Unable to reach backend server. Please verify server connection.');
      }
      return rejectWithValue(error.response?.data?.message || 'Login failed. Please check credentials.');
    }
  }
);

export const loginAdminWithOtp = createAsyncThunk(
  'auth/loginAdminWithOtp',
  async ({ identifier, otp, rememberMe = false }, { rejectWithValue }) => {
    try {
      const response = await verifyAdminOtpApi(identifier, otp, rememberMe);
      const resData = response.data?.data || response.data || {};
      const token = resData.token;
      const user = resData.user;

      if (token) {
        syncAdminSessionStorage(token, user, resData.expiresIn ?? null);
      }
      return { user, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue('Network error: Unable to reach backend server. Please verify server connection.');
      }
      return rejectWithValue(error.response?.data?.message || 'Verification failed. Please check your 6-digit OTP.');
    }
  }
);

export const checkAdminAuth = createAsyncThunk(
  'auth/checkAdminAuth',
  async (_, { rejectWithValue, getState }) => {
    const tokenAtStart = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
    try {
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      if (
        currentPath.startsWith('/auth/callback') ||
        currentPath.startsWith('/register') ||
        currentPath.startsWith('/configure') ||
        currentPath.startsWith('/pricing')
      ) {
        return rejectWithValue({ ignore: true, message: 'Skipping checkAdminAuth on onboarding route' });
      }

      const isProtectedAdminPath =
        currentPath.startsWith('/admin') &&
        !currentPath.startsWith('/admin/login') &&
        currentPath !== '/account/login/adminlogin';

      if (!isProtectedAdminPath && !tokenAtStart) {
        return rejectWithValue('No active admin session');
      }

      const response = await getAdminProfileApi();
      const currentToken = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
      if (tokenAtStart && currentToken && currentToken !== tokenAtStart) {
        // A newer login or handover token exchange completed while this check was in flight; keep the newer user in state
        const existingUser = getState()?.auth?.user;
        if (existingUser) return existingUser;
      }

      const resData = response.data?.data || response.data || {};
      const user = resData.user || resData;
      if (typeof window !== 'undefined' && user) {
        scheduleProactiveRefresh('admin');
        const userSchoolId = user.schoolId ?? user.school_id;
        const userSchoolIdStr =
          userSchoolId !== undefined && userSchoolId !== null && String(userSchoolId).trim() !== ''
            ? String(userSchoolId)
            : '';
        const storedSchoolId = localStorage.getItem('active_branch_school_id');
        const isSchoolMismatch = Boolean(
          userSchoolIdStr && (!storedSchoolId || storedSchoolId !== userSchoolIdStr)
        );
        const registrationType = String(
          user.registrationType || user.registration_type || ''
        ).toLowerCase();
        const isMultiBranch = registrationType === 'multiple';
        const userBranchId = user.branch_id || user.branchId;
        const userBranchName = user.branch_name || user.branchName;
        const isSuperAdmin =
          Boolean(user.isSuperAdmin) ||
          Number(user.admin_type ?? user.adminType) === 1 ||
          String(user.roleName || user.role_name || '').toLowerCase() === 'super admin';
        const existingBranch = localStorage.getItem('active_branch_id');

        const parsedExistingBranch =
          existingBranch && existingBranch !== 'all' && Number(existingBranch) > 0
            ? String(Number(existingBranch))
            : '';

        if (!isSuperAdmin && userBranchId) {
          localStorage.setItem('active_branch_id', String(userBranchId));
          if (userBranchName) {
            localStorage.setItem('active_branch_name', String(userBranchName));
          } else {
            localStorage.removeItem('active_branch_name');
          }
        } else if (
          !isMultiBranch ||
          (!isSuperAdmin && !userBranchId) ||
          isSchoolMismatch ||
          !parsedExistingBranch
        ) {
          if (userBranchId && Number(userBranchId) > 0) {
            localStorage.setItem('active_branch_id', String(userBranchId));
            if (userBranchName) {
              localStorage.setItem('active_branch_name', String(userBranchName));
            } else {
              localStorage.removeItem('active_branch_name');
            }
          } else {
            localStorage.removeItem('active_branch_id');
            localStorage.removeItem('active_branch_name');
          }
        }

        if (userSchoolIdStr) {
          localStorage.setItem('active_branch_school_id', userSchoolIdStr);
        } else {
          localStorage.removeItem('active_branch_school_id');
        }
      }
      return user;
    } catch (error) {
      const status = error?.response?.status;
      const isTerminalAuthError = status === 401 || status === 403;
      if (isTerminalAuthError) {
        if (typeof window !== 'undefined') {
          const currentToken = localStorage.getItem('admin_token');
          if (!currentToken || currentToken === tokenAtStart) {
            clearAdminSessionStorage();
          }
        }
        return rejectWithValue({ terminal: true, message: 'Session invalid or expired' });
      }
      return rejectWithValue({
        transient: true,
        message: 'Unable to reach the server right now. Retrying automatically...',
      });
    }
  }
);

export const logoutAdmin = createAsyncThunk('auth/logoutAdmin', async (_, { dispatch }) => {
  cancelProactiveRefresh('admin');
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') || localStorage.getItem('token') : null;
  // Unregister web push & disconnect real-time socket BEFORE clearing auth tokens/cookies
  await unsubscribeFromWebPush(token).catch(() => {});
  disconnectSocket();

  try {
    await adminLogoutApi();
  } catch (e) {
    // Ignore network errors during logout
  } finally {
    clearAdminSessionStorage();
    dispatch(clearAllUnread());
    broadcastPortalLogout('admin');
  }
});

const initialPathname = typeof window !== 'undefined' ? window.location.pathname || '' : '';
const isInitialAdminRoute =
  initialPathname.startsWith('/admin') ||
  initialPathname.startsWith('/account/login/adminlogin') ||
  initialPathname.startsWith('/account/login/stafflogin') ||
  initialPathname.startsWith('/records/') ||
  initialPathname.startsWith('/dev/records/');
const isInitialProtectedAdminPath =
  initialPathname.startsWith('/admin') &&
  !initialPathname.startsWith('/admin/login');
const hasAdminToken = typeof window !== 'undefined' ? Boolean(localStorage.getItem('admin_token')) : false;

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    isAuthenticated: false,
    loading: false,
    checkingAuth: (hasAdminToken && isInitialAdminRoute) || isInitialProtectedAdminPath,
    transientError: null,
    error: null,
  },
  reducers: {
    clearAuthError: (state) => {
      state.error = null;
    },
    resetAdminAuthState: (state) => {
      cancelProactiveRefresh('admin');
      if (typeof window !== 'undefined') {
        localStorage.removeItem('active_branch_id');
        localStorage.removeItem('active_branch_name');
        localStorage.removeItem('active_branch_school_id');
      }
      state.user = null;
      state.isAuthenticated = false;
      state.loading = false;
      state.checkingAuth = false;
      state.transientError = null;
      state.error = null;
    },
    updateUserState: (state, action) => {
      const payload = action.payload;
      if (!payload || typeof payload !== 'object') return;
      if (!state.user) {
        state.user = { ...payload };
        return;
      }
      const hasChanges = Object.keys(payload).some((key) => state.user[key] !== payload[key]);
      if (!hasChanges) return;
      Object.assign(state.user, payload);
    },
    updateUserSchoolInfo: (state, action) => {
      if (state.user && action.payload) {
        if (
          action.payload.schoolName !== undefined &&
          state.user.schoolName !== action.payload.schoolName
        ) {
          state.user.schoolName = action.payload.schoolName;
        }
        if (
          action.payload.schoolLogo !== undefined &&
          state.user.schoolLogo !== action.payload.schoolLogo
        ) {
          state.user.schoolLogo = action.payload.schoolLogo;
        }
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // Handover Login
      .addCase(loginWithHandoverToken.pending, (state) => {
        state.loading = true;
        state.checkingAuth = true;
        state.error = null;
      })
      .addCase(loginWithHandoverToken.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.checkingAuth = false;
        state.transientError = null;
        state.user = action.payload.user;
        state.error = null;
      })
      .addCase(loginWithHandoverToken.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.error = action.payload;
      })
      // Login
      .addCase(loginAdminWithOtp.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginAdminWithOtp.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.checkingAuth = false;
        state.transientError = null;
        state.user = action.payload.user;
        state.error = null;
      })
      .addCase(loginAdminWithOtp.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.error = action.payload;
      })
      .addCase(loginAdmin.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginAdmin.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.checkingAuth = false;
        state.transientError = null;
        state.user = action.payload.user;
        state.error = null;
      })
      .addCase(loginAdmin.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.error = action.payload;
      })
      // Check Auth
      .addCase(checkAdminAuth.pending, (state) => {
        state.checkingAuth = true;
        state.transientError = null;
      })
      .addCase(checkAdminAuth.fulfilled, (state, action) => {
        state.checkingAuth = false;
        state.transientError = null;
        state.isAuthenticated = true;
        state.user = action.payload;
      })
      .addCase(checkAdminAuth.rejected, (state, action) => {
        if (action.payload?.ignore) {
          state.checkingAuth = false;
          return;
        }
        if (action.payload?.transient) {
          state.checkingAuth = false;
          state.transientError = action.payload.message || 'Connection interrupted.';
          return;
        }
        state.checkingAuth = false;
        state.transientError = null;
        state.isAuthenticated = false;
        state.user = null;
      })
      // Logout
      .addCase(logoutAdmin.fulfilled, (state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.transientError = null;
        state.error = null;
      });
  },
});

export const { clearAuthError, resetAdminAuthState, updateUserState, updateUserSchoolInfo } = authSlice.actions;
export default authSlice.reducer;
