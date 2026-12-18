import axios from 'axios';
import { getApiBaseUrl } from '../utils/url.util';
import { encodeParam } from '../utils/idHelper';
import { sortResponseDropdowns } from '../utils/dropdownSort.util';
import { extractUserFriendlyMessage } from '../utils/toast';
import {
  clearPortalAccessToken,
  refreshPortalSession,
  shouldSkipRefreshUrl,
} from '../utils/sessionManager';

/**
 * Axios API Client configured for Hybrid Cookie + Bearer Token Authentication
 * Supports localhost, LAN/WiFi multi-device access (192.168.x.x), and production domains.
 */
const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
    'X-Client-Type': 'web',
  },
  withCredentials: true,
});

const SUBSCRIPTION_LOCK_CODES = new Set([
  'SUBSCRIPTION_EXPIRED',
  'SUBSCRIPTION_SUSPENDED',
  'SUBSCRIPTION_PENDING_APPROVAL',
  'SUBSCRIPTION_PENDING',
  'SUBSCRIPTION_REJECTED',
  'SUBSCRIPTION_REQUIRED',
  'NO_ACTIVE_SUBSCRIPTION',
]);

// Dynamic baseURL interceptor & Bearer Token authentication header
apiClient.interceptors.request.use((config) => {
  // Always ensure request uses the resolved dynamic base URL
  if (!config.baseURL || config.baseURL.includes('localhost')) {
    config.baseURL = getApiBaseUrl();
  }

  // Resolve role-appropriate token
  let token = null;
  if (typeof window !== 'undefined') {
    const currentPath = window.location.pathname || '';
    const cleanUrl = String(config.url || '').replace(/^\/api/, '');

    // 1. Shared / multi-role routes (messages, attachments, options, academics lookups) resolve by current portal path
    if (
      cleanUrl.startsWith('/messages') ||
      cleanUrl.startsWith('/v1/messages') ||
      cleanUrl.startsWith('/upload') ||
      cleanUrl.startsWith('/v1/upload') ||
      cleanUrl.startsWith('/common') ||
      cleanUrl.startsWith('/v1/common') ||
      cleanUrl.startsWith('/admin/academics') ||
      cleanUrl.startsWith('/v1/admin/academics')
    ) {
      if (currentPath.startsWith('/parent')) {
        token = localStorage.getItem('parent_token');
      } else if (currentPath.startsWith('/student')) {
        token = localStorage.getItem('student_token');
      } else if (currentPath.startsWith('/teacher')) {
        token = localStorage.getItem('teacher_token') || localStorage.getItem('token');
      } else {
        token =
          localStorage.getItem('admin_token') ||
          localStorage.getItem('token') ||
          localStorage.getItem('teacher_token') ||
          localStorage.getItem('parent_token') ||
          localStorage.getItem('student_token');
      }
    }
    // 2. Portal-specific API routes (strictly prefix matched)
    else if (cleanUrl.startsWith('/admin') || cleanUrl.startsWith('/v1/admin')) {
      if (currentPath.startsWith('/teacher')) {
        token = localStorage.getItem('teacher_token') || localStorage.getItem('token');
      } else {
        token = localStorage.getItem('admin_token') || localStorage.getItem('token');
      }
    } else if (cleanUrl.startsWith('/teacher') || cleanUrl.startsWith('/v1/teacher') || cleanUrl.includes('/teacheraccount')) {
      token = localStorage.getItem('teacher_token');
    } else if (
      cleanUrl.startsWith('/parent') ||
      cleanUrl.startsWith('/v1/parent') ||
      cleanUrl.includes('/parentaccount') ||
      cleanUrl.includes('/parentchild')
    ) {
      token = localStorage.getItem('parent_token');
    } else if (cleanUrl.startsWith('/student') || cleanUrl.startsWith('/v1/student') || cleanUrl.includes('/studentaccount')) {
      token = localStorage.getItem('student_token');
    }
    // 3. Fallback to portal path
    else {
      if (currentPath.startsWith('/teacher')) {
        token = localStorage.getItem('teacher_token');
      } else if (currentPath.startsWith('/parent')) {
        token = localStorage.getItem('parent_token');
      } else if (currentPath.startsWith('/student')) {
        token = localStorage.getItem('student_token');
      } else {
        token = localStorage.getItem('admin_token') || localStorage.getItem('token');
      }
    }
  }

  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  const activeBranchId = typeof window !== 'undefined' ? (localStorage.getItem('active_branch_id') || 'all') : null;
  if (activeBranchId && !config.headers['X-Branch-Id']) {
    config.headers['X-Branch-Id'] = activeBranchId;
  }

  if (typeof window !== 'undefined' && !config.headers['X-Portal-Type']) {
    const p = window.location.pathname || '';
    if (p.startsWith('/teacher')) config.headers['X-Portal-Type'] = 'TeacherPortal';
    else if (p.startsWith('/parent')) config.headers['X-Portal-Type'] = 'ParentPortal';
    else if (p.startsWith('/student')) config.headers['X-Portal-Type'] = 'StudentPortal';
  }

  // 1. Encode URL path numeric ID parameters (skipping order/invoice reference routes and 401 retries)
  if (
    !config._skipParamEncode &&
    config.url &&
    !config.url.includes('/subscription/orders/') &&
    !config.url.includes('/saas/orders/')
  ) {
    config.url = config.url.replace(/\/(\d+)(?=(\/|\?|$))/g, (match, p1) => `/${encodeParam(p1)}`);
  }

  // 2. Encode Query parameter IDs (e.g. { exam_id: 6, class_id: 1 } -> { exam_id: "Ng==", class_id: "MQ==" })
  if (!config._skipParamEncode && config.params && typeof config.params === 'object') {
    const isIdKey = (key) => {
      if (!key || typeof key !== 'string') return false;
      const lower = key.toLowerCase().trim();
      if (lower === 'id' || lower === '_id' || lower === 'academic_year') return true;
      if (lower.endsWith('_id') || lower.endsWith('_ids') || key.endsWith('Id') || key.endsWith('Ids')) return true;
      return false;
    };

    const newParams = { ...config.params };
    for (const [key, val] of Object.entries(config.params)) {
      if (isIdKey(key) && (typeof val === 'number' || (typeof val === 'string' && /^\d+$/.test(val)))) {
        newParams[key] = encodeParam(val);
      }
    }
    config.params = newParams;
  }

  return config;
});

// Automatic descending sorting for dropdown and options responses, Subscription 402 lock & 401 session expiry handling
apiClient.interceptors.response.use(
  (response) => {
    if (response && response.data) {
      sortResponseDropdowns(response.config?.url, response.data);
    }
    return response;
  },
  async (error) => {
    const currentPath = typeof window !== 'undefined' ? (window.location.pathname || '') : '';
    const isNonAdminPortal =
      currentPath.startsWith('/teacher') ||
      currentPath.startsWith('/student') ||
      currentPath.startsWith('/parent');

    // Transparently attempt a single silent token refresh on 401 before propagating/logging out
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      const originalRequest = error.config;
      const reqUrl = originalRequest?.url || '';

      if (originalRequest && !shouldSkipRefreshUrl(reqUrl)) {
        const pathname = window.location.pathname || '';
        let portal = 'admin';
        if (pathname.startsWith('/teacher')) {
          portal = 'teacher';
        } else if (pathname.startsWith('/parent')) {
          portal = 'parent';
        } else if (pathname.startsWith('/student')) {
          portal = 'student';
        } else if (pathname.startsWith('/admin')) {
          portal = 'admin';
        } else if (reqUrl.includes('/v1/teacher') || reqUrl.includes('/teacher/')) {
          portal = 'teacher';
        } else if (reqUrl.includes('/v1/parent') || reqUrl.includes('/parent/')) {
          portal = 'parent';
        } else if (reqUrl.includes('/v1/student') || reqUrl.includes('/student/')) {
          portal = 'student';
        }

        if (!originalRequest._retry) {
          originalRequest._retry = true;
          originalRequest._skipParamEncode = true;

          const refreshRes = await refreshPortalSession(portal, { force: true });
          if (refreshRes.ok && refreshRes.token) {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${refreshRes.token}`;
            return apiClient(originalRequest);
          }

          if (refreshRes.terminal) {
            clearPortalAccessToken(portal);
            window.dispatchEvent(
              new CustomEvent('auth_unauthorized', {
                detail: { url: reqUrl, pathname, portal },
              })
            );
          }
        } else {
          clearPortalAccessToken(portal);
          window.dispatchEvent(
            new CustomEvent('auth_unauthorized', {
              detail: { url: reqUrl, pathname, portal },
            })
          );
        }
      }
    }

    const errCode = error.response?.data?.errors?.code || error.response?.data?.code || null;

    const isSubscriptionLocked =
      error.response?.status === 402 ||
      (errCode && SUBSCRIPTION_LOCK_CODES.has(String(errCode)));

    const isFeatureNotInPlan =
      errCode === 'FEATURE_NOT_IN_PLAN' ||
      errCode === 'FEATURE_NOT_INCLUDED' ||
      (typeof error.response?.data?.message === 'string' &&
        (error.response.data.message.includes('not included in your') ||
          error.response.data.message.includes('upgrade your current plan') ||
          error.response.data.message.includes('upgrade your subscription plan')));

    let friendlyMsg;
    if (isSubscriptionLocked && isNonAdminPortal) {
      friendlyMsg = 'School portal services are temporarily paused. Please contact your School Administration.';
    } else if (isFeatureNotInPlan && isNonAdminPortal) {
      friendlyMsg = 'This module is currently unavailable for your school. Please contact your School Administration.';
    } else if (errCode === 'STORAGE_QUOTA_EXCEEDED' && isNonAdminPortal) {
      friendlyMsg = 'School cloud storage capacity has been reached. Please contact your School Administration.';
    } else if (isFeatureNotInPlan) {
      friendlyMsg =
        error.response?.data?.message ||
        'This module is not included in your current subscription plan. Please upgrade your plan to unlock it.';
    } else {
      friendlyMsg = extractUserFriendlyMessage(error);
    }

    error.message = friendlyMsg;
    error.userFriendlyMessage = friendlyMsg;
    error.isFeatureNotInPlan = isFeatureNotInPlan;
    error.isFeatureWarning = isFeatureNotInPlan;
    if (error.response && error.response.data && typeof error.response.data === 'object') {
      error.response.data.message = friendlyMsg;
    }

    if (isSubscriptionLocked && !isNonAdminPortal) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('subscription_expired', {
            detail: {
              ...(error.response?.data?.data || error.response?.data || {}),
              code: errCode || 'SUBSCRIPTION_EXPIRED',
            },
          })
        );
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
