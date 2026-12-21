import axios from 'axios';
import { getCsvApiBaseUrl } from '../utils/url.util';
import { extractUserFriendlyMessage } from '../utils/toast';
import {
  clearPortalAccessToken,
  getPortalHeaderForPortal,
  refreshPortalSession,
  resolveRequestPortal,
} from '../utils/sessionManager';
import {
  shouldAttachAdminBranchHeader,
  getAdminBranchHeaderValue,
} from '../utils/branchHeader.util';

/**
 * Dedicated Axios client for the GrowVidya Bulk CSV/Excel Server (`growvidya_csv_server`, default port 5175).
 * Always targets `VITE_CSV_API_BASE_URL` (never silently falls back to the main API server on port 5172).
 */
const csvClient = axios.create({
  baseURL: getCsvApiBaseUrl(),
  headers: {
    'X-Client-Type': 'web',
  },
  withCredentials: true,
});

csvClient.interceptors.request.use((config) => {
  config.baseURL = getCsvApiBaseUrl();

  let token = null;
  if (typeof window !== 'undefined') {
    const currentPath = window.location.pathname || '';
    const cleanUrl = String(config.url || '').replace(/^\/api/, '');

    if (cleanUrl.startsWith('/teacher') || cleanUrl.startsWith('/v1/teacher') || currentPath.startsWith('/teacher')) {
      token = localStorage.getItem('teacher_token') || localStorage.getItem('token');
    } else {
      token = localStorage.getItem('admin_token') || localStorage.getItem('token');
    }
  }

  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (
    typeof window !== 'undefined' &&
    !config.headers['X-Branch-Id'] &&
    shouldAttachAdminBranchHeader(config.url)
  ) {
    const activeBranchId = getAdminBranchHeaderValue();
    if (activeBranchId) {
      config.headers['X-Branch-Id'] = activeBranchId;
    }
  }

  if (typeof window !== 'undefined' && !config.headers['X-Portal-Type']) {
    const requestPortal = resolveRequestPortal(config.url, window.location.pathname || '');
    const portalHeader = getPortalHeaderForPortal(requestPortal);
    if (portalHeader) {
      config.headers['X-Portal-Type'] = portalHeader;
    }
  }

  return config;
});

csvClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    // Transparently attempt a single silent access-token refresh on 401 before failing
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      const originalRequest = error.config;
      const reqUrl = originalRequest?.url || '';
      const pathname = window.location.pathname || '';
      const portal = resolveRequestPortal(reqUrl, pathname);

      if (originalRequest && !originalRequest._retry) {
        originalRequest._retry = true;
        const refreshRes = await refreshPortalSession(portal, { force: true });
        if (refreshRes.ok && refreshRes.token) {
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${refreshRes.token}`;
          return csvClient(originalRequest);
        }

        if (refreshRes.terminal) {
          clearPortalAccessToken(portal);
          window.dispatchEvent(
            new CustomEvent('auth_unauthorized', {
              detail: { url: reqUrl, pathname, portal },
            })
          );
        }
      }
    }

    // Parse JSON error body returned when responseType is 'blob'
    if (
      typeof Blob !== 'undefined' &&
      error.response?.data instanceof Blob &&
      (error.response.data.type?.includes('json') || error.response.data.type?.includes('text'))
    ) {
      try {
        const text = await error.response.data.text();
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === 'object') {
          error.response.data = parsed;
        }
      } catch {
        // Keep original blob error if parsing fails
      }
    }

    const friendlyMsg = extractUserFriendlyMessage(error);
    error.message = friendlyMsg;
    error.userFriendlyMessage = friendlyMsg;
    return Promise.reject(error);
  }
);

export default csvClient;
