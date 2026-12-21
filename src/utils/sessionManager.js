import { getApiBaseUrl } from './url.util';

const AUTH_SYNC_CHANNEL_NAME = 'growvidya_auth_sync';
const MAX_TIMEOUT_MS = 2_147_483_647;
const LOCK_LEASE_MS = 8_000;
const LOCK_WAIT_TIMEOUT_MS = 5_000;
const CONCURRENT_SYNC_POLL_MS = 100;
const CONCURRENT_SYNC_MAX_WAIT_MS = 2_500;

const VALID_PORTALS = ['admin', 'teacher', 'parent', 'student'];

const TAB_LOCK_OWNER = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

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

const transientRetryCounts = {
  admin: 0,
  teacher: 0,
  parent: 0,
  student: 0,
};

// Estimated (clientNow - serverNow) skew in ms when device clock differs from server clock by > 60s
let estimatedClockSkewMs = 0;

function getAdjustedNowMs() {
  return Date.now() - estimatedClockSkewMs;
}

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

export function getPortalHeaderForPortal(portal) {
  return PORTAL_META[normalizePortal(portal)].portalHeader;
}

/**
 * Resolve which portal owns a given API request URL.
 * Portal-specific API prefixes ALWAYS take precedence over `window.location.pathname`
 * so an expired token from another portal can never refresh or wipe the active portal's session.
 * Shared multi-portal endpoints (/messages, /notifications, /upload, /common, /admin/academics)
 * resolve from the active browser pathname.
 */
export function resolveRequestPortal(reqUrl = '', pathname) {
  const cleanUrl = String(reqUrl || '')
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/api/i, '')
    .toLowerCase();
  const path = String(
    pathname !== undefined
      ? pathname
      : typeof window !== 'undefined'
        ? window.location.pathname || ''
        : ''
  ).toLowerCase();

  const portalFromPath = () => {
    if (path.startsWith('/parent') || path.startsWith('/parentaccount')) return 'parent';
    if (path.startsWith('/student') || path.startsWith('/studentaccount')) return 'student';
    if (path.startsWith('/teacher') || path.startsWith('/teacheraccount')) return 'teacher';
    return 'admin';
  };

  // 1. Strictly portal-owned auth & subscription routes (never overridden by pathname)
  if (
    cleanUrl.startsWith('/admin/auth') ||
    cleanUrl.startsWith('/v1/admin/auth') ||
    cleanUrl.startsWith('/admin/subscription') ||
    cleanUrl.startsWith('/v1/admin/subscription')
  ) {
    return 'admin';
  }
  if (
    cleanUrl.startsWith('/teacher') ||
    cleanUrl.startsWith('/v1/teacher') ||
    cleanUrl.includes('/teacheraccount')
  ) {
    return 'teacher';
  }
  if (
    cleanUrl.startsWith('/parent') ||
    cleanUrl.startsWith('/v1/parent') ||
    cleanUrl.includes('/parentaccount') ||
    cleanUrl.includes('/parentchild')
  ) {
    return 'parent';
  }
  if (
    cleanUrl.startsWith('/student') ||
    cleanUrl.startsWith('/v1/student') ||
    cleanUrl.includes('/studentaccount')
  ) {
    return 'student';
  }

  // 2. Shared / multi-portal endpoints resolve from current portal pathname
  if (
    cleanUrl.startsWith('/messages') ||
    cleanUrl.startsWith('/v1/messages') ||
    cleanUrl.startsWith('/notifications') ||
    cleanUrl.startsWith('/v1/notifications') ||
    cleanUrl.startsWith('/upload') ||
    cleanUrl.startsWith('/v1/upload') ||
    cleanUrl.startsWith('/common') ||
    cleanUrl.startsWith('/v1/common') ||
    cleanUrl.startsWith('/admin/academics') ||
    cleanUrl.startsWith('/v1/admin/academics')
  ) {
    return portalFromPath();
  }

  // 3. Remaining Admin routes (allow Teacher portal's shared admin reads, otherwise strictly Admin)
  if (cleanUrl.startsWith('/admin') || cleanUrl.startsWith('/v1/admin')) {
    return path.startsWith('/teacher') ? 'teacher' : 'admin';
  }

  // 4. Fallback to pathname
  return portalFromPath();
}

export function getPortalAccessToken(portal) {
  if (typeof window === 'undefined') return null;
  const key = normalizePortal(portal);
  if (key === 'admin') {
    return localStorage.getItem('admin_token') || localStorage.getItem('token');
  }
  return localStorage.getItem(PORTAL_META[key].tokenKey);
}

export function parseJwtClaims(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = JSON.parse(atob(padded));
    const expSec = Number(decoded?.exp);
    const iatSec = Number(decoded?.iat);
    const expMs = Number.isFinite(expSec) && expSec > 0 ? expSec * 1000 : null;
    const iatMs = Number.isFinite(iatSec) && iatSec > 0 ? iatSec * 1000 : null;
    return {
      expMs,
      iatMs,
      ttlMs: expMs && iatMs && expMs > iatMs ? expMs - iatMs : null,
    };
  } catch {
    return null;
  }
}

export function parseJwtExpiryMs(token) {
  return parseJwtClaims(token)?.expMs ?? null;
}

export function isTokenExpiringSoon(token, bufferMs = 120_000) {
  if (!token) return true;
  const expMs = parseJwtExpiryMs(token);
  if (!expMs) return false;
  return expMs - getAdjustedNowMs() <= bufferMs;
}

export function cancelProactiveRefresh(portal) {
  const key = normalizePortal(portal);
  if (refreshTimers[key]) {
    clearTimeout(refreshTimers[key]);
    refreshTimers[key] = null;
  }
  transientRetryCounts[key] = 0;
}

function scheduleProactiveRetry(portal) {
  if (typeof window === 'undefined') return;
  const key = normalizePortal(portal);
  if (!getPortalAccessToken(key)) return;
  const attempt = Math.min(4, transientRetryCounts[key] + 1);
  transientRetryCounts[key] = attempt;
  const retryDelayMs = Math.min(120_000, 30_000 * attempt);
  if (refreshTimers[key]) {
    clearTimeout(refreshTimers[key]);
  }
  refreshTimers[key] = setTimeout(() => {
    refreshTimers[key] = null;
    if (!getPortalAccessToken(key)) return;
    runProactiveRefreshTick(key);
  }, retryDelayMs);
}

function runProactiveRefreshTick(key) {
  refreshPortalSession(key, { force: true }).then((res) => {
    if (res.ok) {
      transientRetryCounts[key] = 0;
      return;
    }
    if (res.terminal && typeof window !== 'undefined') {
      clearPortalAccessToken(key);
      window.dispatchEvent(
        new CustomEvent('auth_unauthorized', {
          detail: { url: '/auth/refresh', pathname: window.location.pathname || '', portal: key },
        })
      );
      return;
    }
    // Non-terminal error (network outage, 5xx, 429, or concurrent collision): retry with backoff
    scheduleProactiveRetry(key);
  });
}

export function scheduleProactiveRefresh(portal, token, { expiresIn = null } = {}) {
  if (typeof window === 'undefined') return;
  const key = normalizePortal(portal);
  if (refreshTimers[key]) {
    clearTimeout(refreshTimers[key]);
    refreshTimers[key] = null;
  }

  const activeToken = token || getPortalAccessToken(key);
  const claims = parseJwtClaims(activeToken);
  const explicitExpiresInSec = Number(expiresIn);

  let remainingMs = null;
  if (Number.isFinite(explicitExpiresInSec) && explicitExpiresInSec > 0) {
    remainingMs = explicitExpiresInSec * 1000;
  } else if (claims?.expMs) {
    remainingMs = claims.expMs - getAdjustedNowMs();
  }

  if (remainingMs === null) return;

  // Refresh 2 minutes prior to expiry (or at 75% elapsed for short test TTLs)
  const leadMs = Math.min(120_000, Math.max(2_000, Math.floor(Math.max(remainingMs, 0) * 0.25)));
  let delayMs = Math.min(MAX_TIMEOUT_MS, Math.max(3_000, remainingMs - leadMs));

  // Add slight jitter (0-15s) when sufficient window remains so sibling tabs don't collide
  if (delayMs > 30_000) {
    const jitterMs = Math.floor(Math.random() * 15_000);
    delayMs = Math.max(15_000, delayMs - jitterMs);
  }

  refreshTimers[key] = setTimeout(() => {
    refreshTimers[key] = null;
    if (!getPortalAccessToken(key)) return;
    runProactiveRefreshTick(key);
  }, delayMs);
}

export function setPortalAccessToken(portal, token, { broadcast = false, expiresIn = null } = {}) {
  if (typeof window === 'undefined' || !token) return;
  const key = normalizePortal(portal);

  // Calibrate clock skew from a freshly minted token's `iat` claim to avoid 3s refresh loops
  const claims = parseJwtClaims(token);
  if (claims?.iatMs) {
    const rawSkew = Date.now() - claims.iatMs;
    estimatedClockSkewMs = Math.abs(rawSkew) > 60_000 ? rawSkew : 0;
  }

  transientRetryCounts[key] = 0;
  localStorage.setItem(getPortalTokenKey(key), token);

  window.dispatchEvent(
    new CustomEvent('auth_token_refreshed', {
      detail: { portal: key, token },
    })
  );

  scheduleProactiveRefresh(key, token, { expiresIn });

  if (broadcast) {
    const channel = getBroadcastChannel();
    if (channel) {
      try {
        channel.postMessage({ type: 'token_refreshed', portal: key, token, expiresIn });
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
    localStorage.removeItem('active_branch_school_id');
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readLocalLock(lockKey) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(lockKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Cross-tab mutual exclusion lock.
 * Uses Web Locks API in secure contexts (`https://` and `localhost`), and falls back
 * to a `localStorage` lease lock on non-secure HTTP LAN origins (`http://192.168.x.x`)
 * where `navigator.locks` is unavailable. Stores only `{ owner, expiresAt }` (no secrets).
 */
async function runWithCrossTabLock(lockName, fn, { portal = null, tokenAtStart = null } = {}) {
  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    return navigator.locks.request(lockName, fn);
  }

  if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
    return fn();
  }

  const lockKey = `${lockName}_lease`;
  const deadline = Date.now() + LOCK_WAIT_TIMEOUT_MS;
  let acquired = false;

  while (Date.now() < deadline) {
    // If a sibling tab already wrote a fresh token while we waited, skip lock contention
    if (portal && tokenAtStart) {
      const latest = getPortalAccessToken(portal);
      if (latest && latest !== tokenAtStart && !isTokenExpiringSoon(latest, 30_000)) {
        break;
      }
    }

    const current = readLocalLock(lockKey);
    if (!current || Number(current.expiresAt || 0) <= Date.now() || current.owner === TAB_LOCK_OWNER) {
      try {
        localStorage.setItem(
          lockKey,
          JSON.stringify({ owner: TAB_LOCK_OWNER, expiresAt: Date.now() + LOCK_LEASE_MS })
        );
      } catch {
        // Storage quota/disabled — run directly
        return fn();
      }
      await sleep(40);
      const verified = readLocalLock(lockKey);
      if (verified?.owner === TAB_LOCK_OWNER) {
        acquired = true;
        break;
      }
    }

    await sleep(100);
  }

  try {
    return await fn();
  } finally {
    if (acquired) {
      try {
        const current = readLocalLock(lockKey);
        if (current?.owner === TAB_LOCK_OWNER) {
          localStorage.removeItem(lockKey);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

async function postRefreshRequest(key) {
  const { refreshEndpoint, portalHeader } = PORTAL_META[key];
  const headers = {
    'Content-Type': 'application/json',
    'X-Client-Type': 'web',
    ...(portalHeader ? { 'X-Portal-Type': portalHeader } : {}),
  };

  const response = await fetch(`${getApiBaseUrl()}${refreshEndpoint}`, {
    method: 'POST',
    credentials: 'include',
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  const newToken = payload?.data?.token || payload?.token || null;
  const expiresIn = payload?.data?.expiresIn ?? payload?.expiresIn ?? null;
  const errCode = payload?.errors?.code || payload?.code || null;

  return { response, payload, newToken, expiresIn, errCode };
}

async function waitForSiblingToken(key, tokenAtStart, maxWaitMs = CONCURRENT_SYNC_MAX_WAIT_MS) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    await sleep(CONCURRENT_SYNC_POLL_MS);
    const syncedToken = getPortalAccessToken(key);
    if (syncedToken && syncedToken !== tokenAtStart && !isTokenExpiringSoon(syncedToken, 15_000)) {
      return syncedToken;
    }
  }
  return null;
}

async function executeRefreshNetworkCall(portal, tokenAtStart, force) {
  const key = normalizePortal(portal);
  return runWithCrossTabLock(
    `growvidya_refresh_${key}`,
    async () => {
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

      try {
        const first = await postRefreshRequest(key);

        if (first.response.ok && first.newToken) {
          setPortalAccessToken(key, first.newToken, {
            broadcast: true,
            expiresIn: first.expiresIn,
          });
          return {
            ok: true,
            token: first.newToken,
            data: first.payload?.data || first.payload,
          };
        }

        const isConcurrentCollision =
          (first.response.status === 409 || first.response.status === 401) &&
          first.errCode === 'REFRESH_CONCURRENT';

        if (isConcurrentCollision) {
          // Wait for the winning tab to write its new access token to localStorage
          const syncedToken = await waitForSiblingToken(key, tokenAtStart);
          if (syncedToken) {
            scheduleProactiveRefresh(key, syncedToken);
            return { ok: true, token: syncedToken, adopted: true };
          }

          // Winning tab may have updated the shared browser cookie jar and closed before saving to localStorage;
          // make a single follow-up request with the updated cookie jar.
          const retry = await postRefreshRequest(key);
          if (retry.response.ok && retry.newToken) {
            setPortalAccessToken(key, retry.newToken, {
              broadcast: true,
              expiresIn: retry.expiresIn,
            });
            return {
              ok: true,
              token: retry.newToken,
              data: retry.payload?.data || retry.payload,
            };
          }

          const retryConcurrent =
            (retry.response.status === 409 || retry.response.status === 401) &&
            retry.errCode === 'REFRESH_CONCURRENT';

          if (retryConcurrent) {
            return {
              ok: false,
              status: retry.response.status,
              terminal: false,
              code: 'REFRESH_CONCURRENT',
              message: retry.payload?.message || 'Session refresh already in progress.',
            };
          }

          const retryTerminal = retry.response.status === 401 || retry.response.status === 403;
          return {
            ok: false,
            status: retry.response.status,
            terminal: retryTerminal,
            code: retry.errCode,
            message: retry.payload?.message || 'Session expired. Please sign in again.',
          };
        }

        const isTerminal =
          (first.response.status === 401 || first.response.status === 403) &&
          first.errCode !== 'REFRESH_CONCURRENT';

        return {
          ok: false,
          status: first.response.status,
          terminal: isTerminal,
          code: first.errCode,
          message: first.payload?.message || 'Session expired. Please sign in again.',
        };
      } catch (error) {
        return {
          ok: false,
          status: 0,
          terminal: false,
          message: error?.message || 'Unable to reach server to refresh session.',
        };
      }
    },
    { portal: key, tokenAtStart }
  );
}

/**
 * Silently rotate the HttpOnly refresh cookie and obtain a fresh short-lived access JWT.
 * Deduplicated per portal within the current tab and serialized across tabs via Web Locks
 * (with a localStorage lease-lock fallback for non-secure HTTP LAN origins).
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
      transientRetryCounts[portal] = 0;
      scheduleProactiveRefresh(portal, msg.token, { expiresIn: msg.expiresIn ?? null });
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

    if (pathname.startsWith('/teacher') || pathname.startsWith('/teacheraccount')) {
      portalsToCheck.push('teacher');
    } else if (pathname.startsWith('/parent') || pathname.startsWith('/parentaccount')) {
      portalsToCheck.push('parent');
    } else if (pathname.startsWith('/student') || pathname.startsWith('/studentaccount')) {
      portalsToCheck.push('student');
    } else if (
      pathname.startsWith('/admin') ||
      pathname.startsWith('/account/login/adminlogin') ||
      pathname.startsWith('/account/login/stafflogin') ||
      pathname.startsWith('/records/') ||
      pathname.startsWith('/dev/records/')
    ) {
      portalsToCheck.push('admin');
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
