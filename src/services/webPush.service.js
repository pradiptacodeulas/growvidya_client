import { getApiBaseUrl } from '../utils/url.util';
import { apiFetch } from '../api/fetch.config';

/**
 * Utility to convert URL-safe base64 string to Uint8Array for VAPID applicationServerKey
 */
function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Check if the current browser environment supports Service Workers and Push API
 */
export const isWebPushSupported = () => {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
};

/**
 * Get current browser notification permission status ('default', 'granted', 'denied')
 */
export const getNotificationPermission = () => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
};

/**
 * Register the Service Worker in the browser
 */
export const registerServiceWorker = async () => {
  if (!isWebPushSupported()) return null;

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return registration;
  } catch (err) {
    console.warn('[ServiceWorker registration failed]:', err);
    return null;
  }
};

/**
 * Compare an existing browser PushSubscription's applicationServerKey against the
 * server's current VAPID key so key rotation automatically re-subscribes cleanly.
 */
function subscriptionMatchesVapidKey(subscription, expectedKeyBytes) {
  const existingKeyBuffer = subscription?.options?.applicationServerKey;
  if (!existingKeyBuffer || !expectedKeyBytes) return true;
  const existingBytes = new Uint8Array(existingKeyBuffer);
  if (existingBytes.length !== expectedKeyBytes.length) return false;
  for (let i = 0; i < existingBytes.length; i += 1) {
    if (existingBytes[i] !== expectedKeyBytes[i]) return false;
  }
  return true;
}

function notifyPermissionChanged(permission) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent('growvidya:push_permission_changed', {
        detail: { permission: permission || getNotificationPermission() },
      })
    );
  } catch (_) {}
}

let inFlightSubscribePromise = null;

/**
 * Subscribe to Web Push notifications and register token with Growvidya backend
 * @param {boolean} userInitiated - true if triggered by clicking a button (allows permission prompt)
 */
export const subscribeToWebPush = (userInitiated = false) => {
  if (!isWebPushSupported()) {
    return Promise.resolve({ success: false, reason: 'unsupported' });
  }

  if (inFlightSubscribePromise && !userInitiated) {
    return inFlightSubscribePromise;
  }

  const subscribePromise = (async () => {
    try {
      // 1. Check or request permission
      let permission = Notification.permission;
      if (userInitiated && permission !== 'granted') {
        permission = await Notification.requestPermission();
        notifyPermissionChanged(permission);
      }

      if (permission !== 'granted') {
        return { success: false, reason: 'permission_denied' };
      }

      // 2. Ensure Service Worker is registered and active
      let registration = await navigator.serviceWorker.getRegistration();
      if (!registration) {
        registration = await registerServiceWorker();
      }
      if (!registration) {
        throw new Error('Service Worker could not be registered in this browser.');
      }
      await navigator.serviceWorker.ready;

      // 3. Fetch public VAPID key from backend
      const vapidRes = await fetch(`${getApiBaseUrl()}/notifications/vapid-public-key`);
      if (!vapidRes.ok) {
        throw new Error(`VAPID key request failed (${vapidRes.status})`);
      }
      const vapidJson = await vapidRes.json();
      if (!vapidJson.success || !vapidJson.vapidPublicKey) {
        throw new Error('Failed to retrieve VAPID public key from server');
      }

      // 4. Retrieve existing or create new push subscription (re-subscribing if VAPID key rotated)
      const convertedVapidKey = urlBase64ToUint8Array(vapidJson.vapidPublicKey);
      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !subscriptionMatchesVapidKey(subscription, convertedVapidKey)) {
        await apiFetch('/notifications/device-token', {
          method: 'DELETE',
          body: JSON.stringify({ token: subscription }),
        }).catch(() => {});
        await subscription.unsubscribe().catch(() => {});
        subscription = null;
      }
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedVapidKey,
        });
      }

      // 5. Send subscription to Growvidya backend (apiFetch throws on non-2xx)
      const browserName = getBrowserName();
      await apiFetch('/notifications/device-token', {
        method: 'POST',
        body: JSON.stringify({
          token: subscription,
          device_type: 'web',
          device_name: browserName,
        }),
      });

      localStorage.setItem('web_push_subscribed', 'true');
      notifyPermissionChanged('granted');
      return { success: true, subscription };
    } catch (err) {
      console.error('[subscribeToWebPush Error]:', err);
      return { success: false, error: err.message };
    }
  })();

  inFlightSubscribePromise = subscribePromise;
  subscribePromise.finally(() => {
    if (inFlightSubscribePromise === subscribePromise) {
      inFlightSubscribePromise = null;
    }
  });

  return subscribePromise;
};

/**
 * Unregister Web Push token on logout (call BEFORE clearing auth tokens).
 * @param {string|null} [explicitAuthToken] Optional JWT of the portal being logged out, ensuring
 * the backend deactivates the right user's subscription even if called off-route.
 */
export const unsubscribeFromWebPush = async (explicitAuthToken = null) => {
  if (!isWebPushSupported()) return;

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return;

    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      // Notify backend to deactivate token (keepalive ensures request survives navigation)
      await apiFetch('/notifications/device-token', {
        method: 'DELETE',
        keepalive: true,
        ...(explicitAuthToken ? { headers: { Authorization: `Bearer ${explicitAuthToken}` } } : {}),
        body: JSON.stringify({
          token: subscription,
        }),
      }).catch(() => {});

      await subscription.unsubscribe().catch(() => {});
    }

    localStorage.removeItem('web_push_subscribed');
  } catch (err) {
    console.warn('[unsubscribeFromWebPush Error]:', err);
  }
};

/**
 * Helper to identify browser name for friendly device listing
 */
function getBrowserName() {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;
  if (ua.includes('Edg/')) return 'Microsoft Edge';
  if (ua.includes('Chrome/')) return 'Google Chrome';
  if (ua.includes('Firefox/')) return 'Mozilla Firefox';
  if (ua.includes('Safari/') && !ua.includes('Chrome')) return 'Apple Safari';
  return 'Web Browser';
}
