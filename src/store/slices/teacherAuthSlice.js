import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { teacherLoginApi, verifyTeacherPasscodeApi, getTeacherProfileApi, teacherLogoutApi } from '../../api/teacherAuth.api';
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
export const loginTeacher = createAsyncThunk(
  'teacherAuth/loginTeacher',
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await teacherLoginApi(credentials);
      const resData = response.data?.data || response.data || {};
      const token = resData.token;
      const teacher = resData.teacher;

      if (token) {
        setPortalAccessToken('teacher', token, { broadcast: false, expiresIn: resData.expiresIn ?? null });
      }
      return { teacher, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue('Network error: Unable to reach backend server. Please verify server connection.');
      }
      return rejectWithValue(error.response?.data?.message || 'Login failed. Please check teacher credentials.');
    }
  }
);

export const loginTeacherWithPasscode = createAsyncThunk(
  'teacherAuth/loginTeacherWithPasscode',
  async ({ identifier, passcode, rememberMe = false }, { rejectWithValue }) => {
    try {
      const response = await verifyTeacherPasscodeApi(identifier, passcode, rememberMe);
      const resData = response.data?.data || response.data || {};
      const token = resData.token;
      const teacher = resData.teacher;

      if (token) {
        setPortalAccessToken('teacher', token, { broadcast: false, expiresIn: resData.expiresIn ?? null });
      }
      return { teacher, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue('Network error: Unable to reach backend server. Please verify server connection.');
      }
      return rejectWithValue(error.response?.data?.message || 'Verification failed. Please check your 6-digit OTP.');
    }
  }
);

export const checkTeacherAuth = createAsyncThunk(
  'teacherAuth/checkTeacherAuth',
  async (_, { rejectWithValue }) => {
    const tokenAtStart = typeof window !== 'undefined' ? localStorage.getItem('teacher_token') : null;
    try {
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      const isProtectedTeacherPath = currentPath.startsWith('/teacher') && !currentPath.startsWith('/teacheraccount') && !currentPath.startsWith('/teacher/login');

      if (!isProtectedTeacherPath && !tokenAtStart) {
        return rejectWithValue({ terminal: true, message: 'No active teacher session' });
      }

      const response = await getTeacherProfileApi();
      const resData = response.data?.data || response.data || {};
      scheduleProactiveRefresh('teacher');
      return resData.teacher || resData;
    } catch (error) {
      const status = error?.response?.status;
      const isTerminalAuthError = status === 401 || status === 403;
      if (isTerminalAuthError) {
        if (typeof window !== 'undefined') {
          const currentToken = localStorage.getItem('teacher_token');
          if (!currentToken || currentToken === tokenAtStart) {
            clearPortalAccessToken('teacher');
          }
        }
        return rejectWithValue({ terminal: true, message: 'Teacher session invalid or expired' });
      }
      return rejectWithValue({
        transient: true,
        message: 'Unable to reach the server right now. Retrying automatically...',
      });
    }
  }
);

export const logoutTeacher = createAsyncThunk('teacherAuth/logoutTeacher', async (_, { dispatch }) => {
  cancelProactiveRefresh('teacher');
  const token = typeof window !== 'undefined' ? localStorage.getItem('teacher_token') : null;
  // Unregister web push & disconnect socket BEFORE clearing auth credentials
  await unsubscribeFromWebPush(token).catch(() => {});
  disconnectSocket();

  try {
    await teacherLogoutApi();
  } catch (e) {
    // Ignore network errors during logout
  } finally {
    clearPortalAccessToken('teacher');
    dispatch(clearAllUnread());
    broadcastPortalLogout('teacher');
  }
});

const initialTeacherPathname = typeof window !== 'undefined' ? window.location.pathname || '' : '';
const isInitialTeacherRoute =
  initialTeacherPathname.startsWith('/teacher') ||
  initialTeacherPathname.startsWith('/teacheraccount');
const isInitialProtectedTeacherPath =
  initialTeacherPathname.startsWith('/teacher') &&
  !initialTeacherPathname.startsWith('/teacheraccount') &&
  !initialTeacherPathname.startsWith('/teacher/login');
const hasTeacherToken = typeof window !== 'undefined' ? Boolean(localStorage.getItem('teacher_token')) : false;

const teacherAuthSlice = createSlice({
  name: 'teacherAuth',
  initialState: {
    teacher: null,
    isAuthenticated: false,
    loading: false,
    checkingAuth: (hasTeacherToken && isInitialTeacherRoute) || isInitialProtectedTeacherPath,
    transientError: null,
    error: null,
  },
  reducers: {
    clearTeacherAuthError: (state) => {
      state.error = null;
    },
    resetTeacherAuthState: (state) => {
      cancelProactiveRefresh('teacher');
      state.teacher = null;
      state.isAuthenticated = false;
      state.loading = false;
      state.checkingAuth = false;
      state.transientError = null;
      state.error = null;
    },
    updateTeacherState: (state, action) => {
      state.teacher = { ...state.teacher, ...action.payload };
    },
  },
  extraReducers: (builder) => {
    builder
      // Login Action
      .addCase(loginTeacher.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginTeacher.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.checkingAuth = false;
        state.transientError = null;
        state.teacher = action.payload.teacher;
        state.error = null;
      })
      .addCase(loginTeacher.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.error = action.payload;
      })
      // Login with Passcode
      .addCase(loginTeacherWithPasscode.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginTeacherWithPasscode.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.checkingAuth = false;
        state.transientError = null;
        state.teacher = action.payload.teacher;
        state.error = null;
      })
      .addCase(loginTeacherWithPasscode.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.error = action.payload;
      })
      // Check Auth Session
      .addCase(checkTeacherAuth.pending, (state) => {
        state.checkingAuth = true;
        state.transientError = null;
      })
      .addCase(checkTeacherAuth.fulfilled, (state, action) => {
        state.checkingAuth = false;
        state.transientError = null;
        state.isAuthenticated = true;
        state.teacher = action.payload;
      })
      .addCase(checkTeacherAuth.rejected, (state, action) => {
        if (action.payload?.transient) {
          state.checkingAuth = false;
          state.transientError = action.payload.message || 'Connection interrupted.';
          return;
        }
        state.checkingAuth = false;
        state.transientError = null;
        state.isAuthenticated = false;
        state.teacher = null;
      })
      // Logout Action
      .addCase(logoutTeacher.fulfilled, (state) => {
        state.teacher = null;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.transientError = null;
        state.error = null;
      });
  },
});

export const { clearTeacherAuthError, resetTeacherAuthState, updateTeacherState } = teacherAuthSlice.actions;
export default teacherAuthSlice.reducer;
