import { getApiBaseUrl } from './url.util';

const AUTH_SYNC_CHANNEL_NAME = 'growvidya_auth_sync';
const MAX_TIMEOUT_MS = 2_147_483_647;

const VALID_PORTALS = ['admin', 'teacher', 'parent', 'student'];

const PORTAL_META = {
  admin: {
    tokenKey: 'admin_token',
    refreshEndpoint: '/admin/auth/refresh',
    portalHeader: null,
  },
  teacher: {
    tokenKey: 'teacher_token',
    refreshEndpoint: '/teacher/auth/refresh',
    portalHeader: 'TeacherPortal',
  },
  parent: {
    tokenKey: 'parent_token',
    refreshEndpoint: '/parent/auth/refresh',
    portalHeader: 'ParentPortal',
  },
  student: {
    tokenKey: 'student_token',
    refreshEndpoint: '/student/auth/refresh',
    portalHeader: 'StudentPortal',
  },
};

function normalizePortal(portal) {
  return VALID_PORTALS.includes(portal) ? portal : 'admin';
}

const inFlightRefresh = {
  admin: null,
  teacher: null,
  parent: null,
  student: null,
};

const refreshTimers = {
  admin: null,
  teacher: null,
  parent: null,
  student: null,
};

let authBroadcastChannel = null;

function getBroadcastChannel() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!authBroadcastChannel) {
    try {
      authBroadcastChannel = new BroadcastChannel(AUTH_SYNC_CHANNEL_NAME);
    } catch {
      authBroadcastChannel = null;
    }
  }
  return authBroadcastChannel;
}

export function getPortalTokenKey(portal) {
  return PORTAL_META[normalizePortal(portal)].tokenKey;
}

export function getPortalAccessToken(portal) {
  if (typeof window === 'undefined') return null;
  const key = normalizePortal(portal);
  if (key === 'admin') {
    return localStorage.getItem('admin_token') || localStorage.getItem('token');
  }
  return localStorage.getItem(PORTAL_META[key].tokenKey);
}

export function parseJwtExpiryMs(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = JSON.parse(atob(padded));
    const expSec = Number(decoded?.exp);
    return Number.isFinite(expSec) && expSec > 0 ? expSec * 1000 : null;
  } catch {
    return null;
  }
}

export function isTokenExpiringSoon(token, bufferMs = 120_000) {
  if (!token) return true;
  const expMs = parseJwtExpiryMs(token);
  if (!expMs) return false;
  return expMs - Date.now() <= bufferMs;
}

export function cancelProactiveRefresh(portal) {
  const key = normalizePortal(portal);
  if (refreshTimers[key]) {
    clearTimeout(refreshTimers[key]);
    refreshTimers[key] = null;
  }
}

export function scheduleProactiveRefresh(portal, token) {
  if (typeof window === 'undefined') return;
  const key = normalizePortal(portal);
  cancelProactiveRefresh(key);

  const activeToken = token || getPortalAccessToken(key);
  const expMs = parseJwtExpiryMs(activeToken);
  if (!expMs) return;

  const remainingMs = expMs - Date.now();
  // Refresh 2 minutes prior to expiry (or at 75% elapsed for short test TTLs)
  const leadMs = Math.min(120_000, Math.max(2_000, Math.floor(Math.max(remainingMs, 0) * 0.25)));
  const delayMs = Math.min(MAX_TIMEOUT_MS, Math.max(3_000, remainingMs - leadMs));

  refreshTimers[key] = setTimeout(() => {
    refreshTimers[key] = null;
    // Only proactively refresh if the portal still holds a stored token
    if (!getPortalAccessToken(key)) return;
    refreshPortalSession(key, { force: true }).then((res) => {
      if (!res.ok && res.terminal && typeof window !== 'undefined') {
        clearPortalAccessToken(key);
        window.dispatchEvent(
          new CustomEvent('auth_unauthorized', {
            detail: { url: '/auth/refresh', pathname: window.location.pathname || '', portal: key },
          })
        );
      }
    });
  }, delayMs);
}

export function setPortalAccessToken(portal, token, { broadcast = false } = {}) {
  if (typeof window === 'undefined' || !token) return;
  const key = normalizePortal(portal);
  localStorage.setItem(getPortalTokenKey(key), token);

  window.dispatchEvent(
    new CustomEvent('auth_token_refreshed', {
      detail: { portal: key, token },
    })
  );

  scheduleProactiveRefresh(key, token);

  if (broadcast) {
    const channel = getBroadcastChannel();
    if (channel) {
      try {
        channel.postMessage({ type: 'token_refreshed', portal: key, token });
      } catch {
        // Ignore cross-tab channel posting errors
      }
    }
  }
}

export function clearPortalAccessToken(portal) {
  const key = normalizePortal(portal);
  cancelProactiveRefresh(key);
  if (typeof window === 'undefined') return;
  if (key === 'admin') {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('token');
    localStorage.removeItem('active_branch_id');
    localStorage.removeItem('active_branch_name');
  } else {
    localStorage.removeItem(PORTAL_META[key].tokenKey);
  }
}

export function broadcastPortalLogout(portal) {
  const key = normalizePortal(portal);
  const channel = getBroadcastChannel();
  if (channel) {
    try {
      channel.postMessage({ type: 'logout', portal: key });
    } catch {
      // Ignore cross-tab channel posting errors
    }
  }
}

export function shouldSkipRefreshUrl(rawUrl = '') {
  const url = String(rawUrl || '').toLowerCase();
  return (
    url.includes('/login') ||
    url.includes('/logout') ||
    url.includes('/refresh') ||
    url.includes('/verify-otp') ||
    url.includes('/verify-passcode') ||
    url.includes('/request-otp') ||
    url.includes('/request-passcode') ||
    url.includes('/set-initial-password') ||
    url.includes('/forgot-password') ||
    url.includes('/exchange-handover') ||
    url.includes('/auth/check') ||
    url.includes('/general-setting')
  );
}

async function runWithCrossTabLock(lockName, fn) {
  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    return navigator.locks.request(lockName, fn);
  }
  return fn();
}

async function executeRefreshNetworkCall(portal, tokenAtStart, force) {
  const key = normalizePortal(portal);
  return runWithCrossTabLock(`growvidya_refresh_${key}`, async () => {
    // If a sibling tab rotated the token while we waited for the lock, adopt it immediately
    const latestStored = getPortalAccessToken(key);
    if (
      !force &&
      latestStored &&
      latestStored !== tokenAtStart &&
      !isTokenExpiringSoon(latestStored, 30_000)
    ) {
      scheduleProactiveRefresh(key, latestStored);
      return { ok: true, token: latestStored, adopted: true };
    }
    if (
      force &&
      tokenAtStart &&
      latestStored &&
      latestStored !== tokenAtStart &&
      !isTokenExpiringSoon(latestStored, 30_000)
    ) {
      scheduleProactiveRefresh(key, latestStored);
      return { ok: true, token: latestStored, adopted: true };
    }

    const { refreshEndpoint, portalHeader } = PORTAL_META[key];
    const headers = {
      'Content-Type': 'application/json',
      'X-Client-Type': 'web',
      ...(portalHeader ? { 'X-Portal-Type': portalHeader } : {}),
    };

    try {
      const response = await fetch(`${getApiBaseUrl()}${refreshEndpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers,
      });

      const payload = await response.json().catch(() => ({}));
      const newToken = payload?.data?.token || payload?.token || null;

      if (response.ok && newToken) {
        setPortalAccessToken(key, newToken, { broadcast: true });
        return {
          ok: true,
          token: newToken,
          data: payload?.data || payload,
        };
      }

      const errCode = payload?.errors?.code || payload?.code || null;
      if (response.status === 401 && errCode === 'REFRESH_CONCURRENT') {
        await new Promise((resolve) => setTimeout(resolve, 180));
        const syncedToken = getPortalAccessToken(key);
        if (syncedToken && syncedToken !== tokenAtStart && !isTokenExpiringSoon(syncedToken, 15_000)) {
          scheduleProactiveRefresh(key, syncedToken);
          return { ok: true, token: syncedToken, adopted: true };
        }
      }

      const isTerminal = response.status === 401 || response.status === 403;
      return {
        ok: false,
        status: response.status,
        terminal: isTerminal,
        code: errCode,
        message: payload?.message || 'Session expired. Please sign in again.',
      };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        terminal: false,
        message: error?.message || 'Unable to reach server to refresh session.',
      };
    }
  });
}

/**
 * Silently rotate the HttpOnly refresh cookie and obtain a fresh short-lived access JWT.
 * Deduplicated per portal within the current tab and serialized across tabs via Web Locks.
 */
export function refreshPortalSession(portal, { force = false } = {}) {
  const key = normalizePortal(portal);
  if (inFlightRefresh[key]) {
    return inFlightRefresh[key];
  }

  const tokenAtStart = getPortalAccessToken(key);
  const promise = executeRefreshNetworkCall(key, tokenAtStart, force).finally(() => {
    if (inFlightRefresh[key] === promise) {
      inFlightRefresh[key] = null;
    }
  });

  inFlightRefresh[key] = promise;
  return promise;
}

/**
 * Subscribe to cross-tab auth synchronization events (token rotations & explicit logouts).
 */
export function subscribeAuthSync({ onTokenRefreshed, onLogout } = {}) {
  const channel = getBroadcastChannel();
  if (!channel) return () => {};

  const handler = (event) => {
    const msg = event?.data;
    if (!msg || typeof msg !== 'object') return;
    const portal = normalizePortal(msg.portal);

    if (msg.type === 'token_refreshed' && msg.token) {
      scheduleProactiveRefresh(portal, msg.token);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('auth_token_refreshed', {
            detail: { portal, token: msg.token },
          })
        );
      }
      if (typeof onTokenRefreshed === 'function') {
        onTokenRefreshed(portal, msg.token);
      }
    } else if (msg.type === 'logout') {
      cancelProactiveRefresh(portal);
      if (typeof onLogout === 'function') {
        onLogout(portal);
      }
    }
  };

  channel.addEventListener('message', handler);
  return () => {
    channel.removeEventListener('message', handler);
  };
}

/**
 * Refresh an expiring/expired access token immediately when the user returns to a background tab.
 */
export function setupVisibilityRefresh() {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return () => {};
  }

  const handleVisibility = () => {
    if (document.visibilityState !== 'visible') return;
    const pathname = window.location.pathname || '';
    const portalsToCheck = [];

    if (pathname.startsWith('/teacher')) {
      portalsToCheck.push('teacher');
    } else if (pathname.startsWith('/parent')) {
      portalsToCheck.push('parent');
    } else if (pathname.startsWith('/student')) {
      portalsToCheck.push('student');
    } else if (pathname.startsWith('/admin')) {
      portalsToCheck.push('admin');
    } else {
      for (const p of VALID_PORTALS) {
        if (getPortalAccessToken(p)) portalsToCheck.push(p);
      }
    }

    for (const portal of portalsToCheck) {
      const token = getPortalAccessToken(portal);
      if (token && isTokenExpiringSoon(token, 120_000)) {
        refreshPortalSession(portal, { force: true }).then((res) => {
          if (!res.ok && res.terminal) {
            clearPortalAccessToken(portal);
            window.dispatchEvent(
              new CustomEvent('auth_unauthorized', {
                detail: { url: '/auth/refresh', pathname, portal },
              })
            );
          }
        });
      }
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);
  return () => {
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}
