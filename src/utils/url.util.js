/**
 * Dynamic URL Resolution Utility
 * Automatically resolves the server IP/hostname based on the current browser URL,
 * allowing seamless access from localhost, local network IP (e.g. 192.168.x.x), or domain.
 */

/**
 * Determine whether the Vite dev server same-origin proxy should be used.
 * Over plain HTTP in local/LAN dev, browsers treat different hosts (e.g. `localhost` vs `192.168.x.x`)
 * as cross-site and block `SameSite=Lax` HttpOnly refresh cookies. Routing cross-host HTTP dev calls
 * through Vite's same-origin proxy keeps cookies first-party without weakening cookie security.
 * Always returns false in production builds (`import.meta.env.DEV === false`) or over HTTPS.
 */
export const shouldUseDevSameOriginProxy = (
  configuredUrl,
  {
    isDev = Boolean(import.meta.env?.DEV),
    locationObj = typeof window !== 'undefined' ? window.location : null,
  } = {}
) => {
  if (!isDev || !locationObj || !configuredUrl) return false;
  if (locationObj.protocol !== 'http:') return false;
  try {
    const parsed = new URL(configuredUrl);
    return parsed.hostname !== locationObj.hostname;
  } catch {
    return false;
  }
};

export const getServerBaseUrl = () => {
  const hostname = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
  const protocol = typeof window !== 'undefined' && window.location?.protocol ? window.location.protocol : 'http:';

  if (import.meta.env?.VITE_SERVER_BASE_URL) {
    const raw = import.meta.env.VITE_SERVER_BASE_URL.replace('localhost', hostname).replace(/\/+$/, '');
    if (shouldUseDevSameOriginProxy(raw) && typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin.replace(/\/+$/, '');
    }
    return raw;
  }

  return `${protocol}//${hostname}:5172`;
};

export const getApiBaseUrl = () => {
  const hostname = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';

  if (import.meta.env?.VITE_API_BASE_URL) {
    const raw = import.meta.env.VITE_API_BASE_URL.replace('localhost', hostname).replace(/\/+$/, '');
    if (shouldUseDevSameOriginProxy(raw) && typeof window !== 'undefined' && window.location?.origin) {
      try {
        const parsed = new URL(raw);
        const pathPart = parsed.pathname.replace(/\/+$/, '');
        return `${window.location.origin.replace(/\/+$/, '')}${pathPart}`;
      } catch {
        return `${window.location.origin.replace(/\/+$/, '')}/api/v1`;
      }
    }
    return raw;
  }

  return `${getServerBaseUrl()}/api/v1`;
};

export const getCsvApiBaseUrl = () => {
  const hostname = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : 'localhost';
  const protocol = typeof window !== 'undefined' && window.location?.protocol ? window.location.protocol : 'http:';

  if (import.meta.env?.VITE_CSV_API_BASE_URL) {
    return import.meta.env.VITE_CSV_API_BASE_URL.replace('localhost', hostname).replace(/\/+$/, '');
  }

  return `${protocol}//${hostname}:5175/api/v1`;
};

export const getOnboardingBaseUrl = () => {
  const hostname = typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '';
  const raw = String(import.meta.env?.VITE_ONBOARDING_URL || '').trim();
  if (!raw) return '';
  return (hostname ? raw.replace('localhost', hostname) : raw).replace(/\/+$/, '');
};

export const SERVER_BASE_URL = getServerBaseUrl();
export const API_BASE_URL = getApiBaseUrl();
export const CSV_API_BASE_URL = getCsvApiBaseUrl();
export const ONBOARDING_BASE_URL = getOnboardingBaseUrl();

import maleUserDefault from '../assets/male-user.png';
import femaleUserDefault from '../assets/female-user.png';

export { maleUserDefault, femaleUserDefault };

/**
 * Helper to retrieve stored auth token for media/download authorization
 */
export const getAuthToken = () => {
  if (typeof window === 'undefined') return null;
  const pathname = window.location.pathname || '';
  if (pathname.startsWith('/parent')) {
    return localStorage.getItem('parent_token');
  }
  if (pathname.startsWith('/student')) {
    return localStorage.getItem('student_token');
  }
  if (pathname.startsWith('/teacher')) {
    return localStorage.getItem('teacher_token');
  }
  if (pathname.startsWith('/admin')) {
    return localStorage.getItem('admin_token') || localStorage.getItem('token');
  }
  return (
    localStorage.getItem('admin_token') ||
    localStorage.getItem('token') ||
    localStorage.getItem('teacher_token') ||
    localStorage.getItem('student_token') ||
    localStorage.getItem('parent_token') ||
    null
  );
};

/**
 * Universal helper to resolve certificate border & template image URLs with auth token
 */
export const getBorderUrl = (borderPath) => {
  if (!borderPath) return '';
  const token = getAuthToken();

  let url = '';
  if (borderPath.startsWith('http://') || borderPath.startsWith('https://')) {
    url = borderPath;
  } else {
    const cleanPath = borderPath.startsWith('/') ? borderPath.slice(1) : borderPath;
    url = `${getServerBaseUrl()}/${cleanPath}`;
  }

  if (token && !url.includes('token=')) {
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}token=${encodeURIComponent(token)}`;
  }
  return url;
};

export const appendAuthToken = (url) => {
  if (!url || typeof url !== 'string' || url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }
  if (!url.includes('token=')) {
    const token = getAuthToken();
    if (token) {
      const sep = url.includes('?') ? '&' : '?';
      return `${url}${sep}token=${encodeURIComponent(token)}`;
    }
  }
  return url;
};

/**
 * Universal helper to resolve image & document attachment URLs
 */
export const resolveImageUrl = (pic, fallback = null) => {
  if (!pic || String(pic).trim() === '' || pic === 'null' || pic === 'undefined' || String(pic).startsWith('blob:')) {
    return fallback;
  }
  const clean = String(pic).trim();
  if (clean.includes('female-user.png')) return femaleUserDefault;
  if (clean.includes('male-user.png')) return maleUserDefault;
  if (clean.startsWith('data:')) {
    return clean;
  }
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    if (clean.includes('/upload/') || clean.includes('/template/')) {
      return appendAuthToken(clean);
    }
    return clean;
  }
  const baseUrl = getServerBaseUrl();
  let fullUrl = '';
  if (clean.startsWith('/upload/')) fullUrl = `${baseUrl}${clean}`;
  else if (clean.startsWith('upload/')) fullUrl = `${baseUrl}/${clean}`;
  else if (clean.startsWith('/vidya_assets/')) fullUrl = `${baseUrl}${clean.replace('/vidya_assets/', '/upload/')}`;
  else if (clean.startsWith('vidya_assets/')) fullUrl = `${baseUrl}/${clean.replace('vidya_assets/', 'upload/')}`;
  else if (clean.startsWith('/')) fullUrl = `${baseUrl}${clean}`;
  else fullUrl = `${baseUrl}/upload/${clean}`;

  return appendAuthToken(fullUrl);
};
