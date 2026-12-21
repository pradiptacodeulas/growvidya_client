import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import {
  parentLoginApi,
  verifyParentPasscodeApi,
  setParentInitialPasswordApi,
  getParentProfileApi,
  switchActiveStudentApi,
  parentLogoutApi,
} from '../../api/parentAuth.api';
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

// Async Thunks
export const loginParent = createAsyncThunk(
  'parentAuth/loginParent',
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await parentLoginApi(credentials);
      const resData = response.data?.data || response.data || {};
      const token = resData.token;
      const parent = resData.parent;

      if (token) {
        setPortalAccessToken('parent', token, { broadcast: false, expiresIn: resData.expiresIn ?? null });
      }
      return { parent, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue({
          message: 'Network error: Unable to reach backend server. Please verify server connection.',
        });
      }
      const errBody = error.response?.data || {};
      const errCode = errBody.errors?.code || errBody.data?.code || errBody.code || null;
      return rejectWithValue({
        message: errBody.message || 'Login failed. Please check parent credentials.',
        code: errCode,
      });
    }
  }
);

export const loginParentWithPasscode = createAsyncThunk(
  'parentAuth/loginParentWithPasscode',
  async ({ identifier, passcode, rememberMe = false }, { rejectWithValue }) => {
    try {
      const response = await verifyParentPasscodeApi(identifier, passcode, rememberMe);
      const resData = response.data?.data || response.data || {};

      if (resData.requiresPasswordSetup && resData.setupToken) {
        return {
          requiresPasswordSetup: true,
          setupToken: resData.setupToken,
          email: resData.email || identifier,
        };
      }

      const token = resData.token;
      const parent = resData.parent;

      if (token) {
        setPortalAccessToken('parent', token, { broadcast: false, expiresIn: resData.expiresIn ?? null });
      }
      return { parent, token, requiresPasswordSetup: false };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue('Network error: Unable to reach backend server. Please verify server connection.');
      }
      return rejectWithValue(error.response?.data?.message || 'Verification failed. Please check your 6-digit OTP.');
    }
  }
);

export const completeParentInitialPassword = createAsyncThunk(
  'parentAuth/completeParentInitialPassword',
  async ({ setupToken, newPassword, confirmPassword, rememberMe = false }, { rejectWithValue }) => {
    try {
      const response = await setParentInitialPasswordApi({
        setupToken,
        newPassword,
        confirmPassword,
        rememberMe,
      });
      const resData = response.data?.data || response.data || {};
      const token = resData.token;
      const parent = resData.parent;

      if (token) {
        setPortalAccessToken('parent', token, { broadcast: false, expiresIn: resData.expiresIn ?? null });
      }
      return { parent, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue('Network error: Unable to reach backend server. Please verify server connection.');
      }
      return rejectWithValue(error.response?.data?.message || 'Failed to set initial password.');
    }
  }
);

export const checkParentAuth = createAsyncThunk(
  'parentAuth/checkParentAuth',
  async (studentId, { rejectWithValue }) => {
    const tokenAtStart = typeof window !== 'undefined' ? localStorage.getItem('parent_token') : null;
    try {
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      const isProtectedParentPath =
        currentPath.startsWith('/parent') &&
        !currentPath.startsWith('/parentaccount') &&
        !currentPath.startsWith('/parent/login');

      // If not on a protected parent path and no token exists, skip request
      if (!isProtectedParentPath && !tokenAtStart) {
        return rejectWithValue({ terminal: true, message: 'No active parent session' });
      }

      const response = await getParentProfileApi(studentId);
      const resData = response.data?.data || response.data || {};
      scheduleProactiveRefresh('parent');
      return resData.parent || resData;
    } catch (error) {
      const status = error?.response?.status;
      const isTerminalAuthError = status === 401 || status === 403;
      if (isTerminalAuthError) {
        if (typeof window !== 'undefined') {
          const currentToken = localStorage.getItem('parent_token');
          if (!currentToken || currentToken === tokenAtStart) {
            clearPortalAccessToken('parent');
          }
        }
        return rejectWithValue({ terminal: true, message: 'Parent session invalid or expired' });
      }
      return rejectWithValue({
        transient: true,
        message: 'Unable to reach the server right now. Retrying automatically...',
      });
    }
  }
);

export const switchStudent = createAsyncThunk(
  'parentAuth/switchStudent',
  async (studentId, { rejectWithValue }) => {
    try {
      const response = await switchActiveStudentApi(studentId);
      const resData = response.data?.data || response.data || {};
      if (resData.token) {
        setPortalAccessToken('parent', resData.token, { broadcast: true });
      }
      return {
        activeChild: resData.activeChild || null,
        activeSchool: resData.activeSchool || null,
        activeProfile: resData.activeProfile || null,
        schools: Array.isArray(resData.schools) ? resData.schools : null,
        children: Array.isArray(resData.children) ? resData.children : null,
        switchedSchool: Boolean(resData.switchedSchool),
      };
    } catch (error) {
      return rejectWithValue(error.response?.data?.message || 'Failed to switch child profile.');
    }
  }
);

export const logoutParent = createAsyncThunk('parentAuth/logoutParent', async (_, { dispatch }) => {
  cancelProactiveRefresh('parent');
  const token = typeof window !== 'undefined' ? localStorage.getItem('parent_token') : null;
  // Unregister web push & disconnect socket BEFORE clearing auth credentials
  await unsubscribeFromWebPush(token).catch(() => {});
  disconnectSocket();

  try {
    await parentLogoutApi();
  } catch {
    // Ignore network errors during logout
  } finally {
    clearPortalAccessToken('parent');
    dispatch(clearAllUnread());
    broadcastPortalLogout('parent');
  }
});

const initialParentPathname = typeof window !== 'undefined' ? window.location.pathname || '' : '';
const isInitialParentRoute =
  initialParentPathname.startsWith('/parent') ||
  initialParentPathname.startsWith('/parentaccount');
const isInitialProtectedParentPath =
  initialParentPathname.startsWith('/parent') &&
  !initialParentPathname.startsWith('/parentaccount') &&
  !initialParentPathname.startsWith('/parent/login');
const hasParentToken = typeof window !== 'undefined' ? Boolean(localStorage.getItem('parent_token')) : false;

const applyAuthenticatedParent = (state, parent) => {
  state.loading = false;
  state.isAuthenticated = true;
  state.checkingAuth = false;
  state.transientError = null;
  state.parent = parent;
  state.schools = Array.isArray(parent?.schools) ? parent.schools : [];
  state.activeSchool = parent?.activeSchool || (state.schools.length > 0 ? state.schools[0] : null);
  state.children = Array.isArray(parent?.children) ? parent.children : [];
  state.activeChild = parent?.activeChild || (state.children.length > 0 ? state.children[0] : null);
  state.error = null;
};

const parentAuthSlice = createSlice({
  name: 'parentAuth',
  initialState: {
    parent: null,
    schools: [],
    activeSchool: null,
    activeChild: null,
    children: [],
    isAuthenticated: false,
    loading: false,
    checkingAuth: (hasParentToken && isInitialParentRoute) || isInitialProtectedParentPath,
    transientError: null,
    error: null,
  },
  reducers: {
    clearParentAuthError: (state) => {
      state.error = null;
    },
    resetParentAuthState: (state) => {
      cancelProactiveRefresh('parent');
      state.parent = null;
      state.schools = [];
      state.activeSchool = null;
      state.children = [];
      state.activeChild = null;
      state.isAuthenticated = false;
      state.loading = false;
      state.checkingAuth = false;
      state.transientError = null;
      state.error = null;
    },
    updateParentState: (state, action) => {
      state.parent = { ...state.parent, ...action.payload };
      if (Array.isArray(action.payload?.schools)) {
        state.schools = action.payload.schools;
      }
      if (action.payload?.activeSchool) {
        state.activeSchool = action.payload.activeSchool;
      }
      if (Array.isArray(action.payload?.children)) {
        state.children = action.payload.children;
      }
    },
    setActiveChild: (state, action) => {
      state.activeChild = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      // Login
      .addCase(loginParent.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginParent.fulfilled, (state, action) => {
        applyAuthenticatedParent(state, action.payload.parent);
      })
      .addCase(loginParent.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.error =
          typeof action.payload === 'string'
            ? action.payload
            : action.payload?.code === 'PASSWORD_NOT_SET'
              ? null
              : action.payload?.message || 'Login failed.';
      })
      // Login with Passcode
      .addCase(loginParentWithPasscode.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginParentWithPasscode.fulfilled, (state, action) => {
        if (action.payload?.requiresPasswordSetup) {
          state.loading = false;
          state.error = null;
          return;
        }
        applyAuthenticatedParent(state, action.payload.parent);
      })
      .addCase(loginParentWithPasscode.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.error = action.payload;
      })
      // Complete First-Time Password Setup
      .addCase(completeParentInitialPassword.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(completeParentInitialPassword.fulfilled, (state, action) => {
        applyAuthenticatedParent(state, action.payload.parent);
      })
      .addCase(completeParentInitialPassword.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.error = action.payload;
      })
      // Check Auth
      .addCase(checkParentAuth.pending, (state) => {
        state.checkingAuth = true;
        state.transientError = null;
      })
      .addCase(checkParentAuth.fulfilled, (state, action) => {
        applyAuthenticatedParent(state, action.payload);
      })
      .addCase(checkParentAuth.rejected, (state, action) => {
        if (action.payload?.transient) {
          state.checkingAuth = false;
          state.transientError = action.payload.message || 'Connection interrupted.';
          return;
        }
        state.checkingAuth = false;
        state.transientError = null;
        state.isAuthenticated = false;
        state.parent = null;
        state.schools = [];
        state.activeSchool = null;
        state.children = [];
        state.activeChild = null;
      })
      // Switch Child (updates active child/school/branch context only; preserves parent identity)
      .addCase(switchStudent.fulfilled, (state, action) => {
        const { activeChild, activeSchool, activeProfile, schools, children } = action.payload || {};
        if (activeChild) state.activeChild = activeChild;
        if (activeSchool) state.activeSchool = activeSchool;
        if (schools) state.schools = schools;
        if (children) state.children = children;
        if (state.parent) {
          const contextPatch = {};
          if (activeProfile?.schoolId !== undefined) contextPatch.schoolId = activeProfile.schoolId;
          else if (activeSchool?.schoolId !== undefined) contextPatch.schoolId = activeSchool.schoolId;
          if (activeProfile?.schoolName !== undefined) contextPatch.schoolName = activeProfile.schoolName;
          else if (activeSchool?.schoolName !== undefined) contextPatch.schoolName = activeSchool.schoolName;
          if (activeProfile?.schoolCode !== undefined) contextPatch.schoolCode = activeProfile.schoolCode;
          else if (activeSchool?.schoolCode !== undefined) contextPatch.schoolCode = activeSchool.schoolCode;
          if (activeProfile?.schoolLogo !== undefined) contextPatch.schoolLogo = activeProfile.schoolLogo;
          else if (activeSchool?.schoolLogo !== undefined) contextPatch.schoolLogo = activeSchool.schoolLogo;
          if (activeProfile?.branchId !== undefined) contextPatch.branchId = activeProfile.branchId;
          else if (activeChild?.branch_id !== undefined) contextPatch.branchId = activeChild.branch_id;
          if (activeProfile?.branchName !== undefined) contextPatch.branchName = activeProfile.branchName;
          else if (activeChild?.branch_name !== undefined) contextPatch.branchName = activeChild.branch_name;
          if (activeProfile?.schoolProfileId !== undefined) {
            contextPatch.schoolProfileId = activeProfile.schoolProfileId;
          }

          state.parent = {
            ...state.parent,
            ...contextPatch,
            ...(activeSchool ? { activeSchool } : {}),
            ...(schools ? { schools } : {}),
            ...(children ? { children } : {}),
            ...(activeChild ? { activeChild } : {}),
          };
        }
      })
      // Logout
      .addCase(logoutParent.fulfilled, (state) => {
        state.parent = null;
        state.schools = [];
        state.activeSchool = null;
        state.children = [];
        state.activeChild = null;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.transientError = null;
        state.error = null;
      });
  },
});

export const { clearParentAuthError, resetParentAuthState, updateParentState, setActiveChild } =
  parentAuthSlice.actions;
export default parentAuthSlice.reducer;
