import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import {
  studentLoginApi,
  verifyStudentPasscodeApi,
  getStudentProfileApi,
  studentLogoutApi,
} from '../../api/studentAuth.api';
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
export const loginStudent = createAsyncThunk(
  'studentAuth/loginStudent',
  async (credentials, { rejectWithValue }) => {
    try {
      const response = await studentLoginApi(credentials);
      const resData = response.data?.data || response.data || {};
      const token = resData.token;
      const student = resData.student;

      if (token) {
        setPortalAccessToken('student', token, { broadcast: false, expiresIn: resData.expiresIn ?? null });
      }
      return { student, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue({
          message: 'Network error: Unable to reach backend server. Please verify server connection.',
        });
      }
      const errBody = error.response?.data || {};
      const errDetails = errBody.errors || errBody.data || {};
      return rejectWithValue({
        message: errBody.message || 'Login failed. Please check your credentials.',
        code: errDetails.code || errBody.code || null,
        schools: Array.isArray(errDetails.schools) ? errDetails.schools : null,
      });
    }
  }
);

export const loginStudentWithPasscode = createAsyncThunk(
  'studentAuth/loginStudentWithPasscode',
  async ({ identifier, passcode, rememberMe = false, schoolId = null }, { rejectWithValue }) => {
    try {
      const response = await verifyStudentPasscodeApi(identifier, passcode, rememberMe, schoolId);
      const resData = response.data?.data || response.data || {};
      const token = resData.token;
      const student = resData.student;

      if (token) {
        setPortalAccessToken('student', token, { broadcast: false, expiresIn: resData.expiresIn ?? null });
      }
      return { student, token };
    } catch (error) {
      if (!error.response) {
        return rejectWithValue('Network error: Unable to reach backend server. Please verify server connection.');
      }
      return rejectWithValue(error.response?.data?.message || 'Verification failed. Please check your 6-digit OTP.');
    }
  }
);

export const checkStudentAuth = createAsyncThunk(
  'studentAuth/checkStudentAuth',
  async (_, { rejectWithValue }) => {
    const tokenAtStart = typeof window !== 'undefined' ? localStorage.getItem('student_token') : null;
    try {
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '';
      const isProtectedStudentPath =
        currentPath.startsWith('/student') &&
        !currentPath.startsWith('/studentaccount') &&
        !currentPath.startsWith('/student/login');

      if (!isProtectedStudentPath && !tokenAtStart) {
        return rejectWithValue({ terminal: true, message: 'No active student session' });
      }

      const response = await getStudentProfileApi();
      const resData = response.data?.data || response.data || {};
      scheduleProactiveRefresh('student');
      return resData.student || resData;
    } catch (error) {
      const status = error?.response?.status;
      const isTerminalAuthError = status === 401 || status === 403;
      if (isTerminalAuthError) {
        if (typeof window !== 'undefined') {
          const currentToken = localStorage.getItem('student_token');
          if (!currentToken || currentToken === tokenAtStart) {
            clearPortalAccessToken('student');
          }
        }
        return rejectWithValue({ terminal: true, message: 'Student session invalid or expired' });
      }
      return rejectWithValue({
        transient: true,
        message: 'Unable to reach the server right now. Retrying automatically...',
      });
    }
  }
);

export const logoutStudent = createAsyncThunk('studentAuth/logoutStudent', async (_, { dispatch }) => {
  cancelProactiveRefresh('student');
  const token = typeof window !== 'undefined' ? localStorage.getItem('student_token') : null;
  // Unregister web push & disconnect socket BEFORE clearing auth credentials
  await unsubscribeFromWebPush(token).catch(() => {});
  disconnectSocket();

  try {
    await studentLogoutApi();
  } catch {
    // Ignore network errors
  } finally {
    clearPortalAccessToken('student');
    dispatch(clearAllUnread());
    broadcastPortalLogout('student');
  }
});

const initialStudentPathname = typeof window !== 'undefined' ? window.location.pathname || '' : '';
const isInitialStudentRoute =
  initialStudentPathname.startsWith('/student') ||
  initialStudentPathname.startsWith('/studentaccount');
const isInitialProtectedStudentPath =
  initialStudentPathname.startsWith('/student') &&
  !initialStudentPathname.startsWith('/studentaccount') &&
  !initialStudentPathname.startsWith('/student/login');
const hasStudentToken = typeof window !== 'undefined' ? Boolean(localStorage.getItem('student_token')) : false;

const studentAuthSlice = createSlice({
  name: 'studentAuth',
  initialState: {
    student: null,
    isAuthenticated: false,
    loading: false,
    checkingAuth: (hasStudentToken && isInitialStudentRoute) || isInitialProtectedStudentPath,
    transientError: null,
    error: null,
  },
  reducers: {
    clearStudentAuthError: (state) => {
      state.error = null;
    },
    resetStudentAuthState: (state) => {
      cancelProactiveRefresh('student');
      state.student = null;
      state.isAuthenticated = false;
      state.loading = false;
      state.checkingAuth = false;
      state.transientError = null;
      state.error = null;
    },
    updateStudentState: (state, action) => {
      state.student = { ...state.student, ...action.payload };
    },
  },
  extraReducers: (builder) => {
    builder
      // loginStudent
      .addCase(loginStudent.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginStudent.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.checkingAuth = false;
        state.transientError = null;
        state.student = action.payload.student;
        state.error = null;
      })
      .addCase(loginStudent.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.student = null;
        state.error =
          typeof action.payload === 'string'
            ? action.payload
            : action.payload?.code === 'MULTIPLE_SCHOOLS_FOUND'
              ? null
              : action.payload?.message || 'Login failed.';
      })
      // loginStudentWithPasscode
      .addCase(loginStudentWithPasscode.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginStudentWithPasscode.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.checkingAuth = false;
        state.transientError = null;
        state.student = action.payload.student;
        state.error = null;
      })
      .addCase(loginStudentWithPasscode.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.checkingAuth = false;
        state.student = null;
        state.error = action.payload;
      })
      // checkStudentAuth
      .addCase(checkStudentAuth.pending, (state) => {
        state.checkingAuth = true;
        state.transientError = null;
      })
      .addCase(checkStudentAuth.fulfilled, (state, action) => {
        state.checkingAuth = false;
        state.transientError = null;
        state.isAuthenticated = true;
        state.student = action.payload;
        state.error = null;
      })
      .addCase(checkStudentAuth.rejected, (state, action) => {
        if (action.payload?.transient) {
          state.checkingAuth = false;
          state.transientError = action.payload.message || 'Connection interrupted.';
          return;
        }
        state.checkingAuth = false;
        state.transientError = null;
        state.isAuthenticated = false;
        state.student = null;
      })
      // logoutStudent
      .addCase(logoutStudent.fulfilled, (state) => {
        state.isAuthenticated = false;
        state.student = null;
        state.checkingAuth = false;
        state.transientError = null;
        state.error = null;
      });
  },
});

export const { clearStudentAuthError, resetStudentAuthState, updateStudentState } = studentAuthSlice.actions;
export default studentAuthSlice.reducer;
