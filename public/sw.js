// Growvidya Service Worker for Web Push Notifications
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Listen for incoming Web Push events from the Growvidya server
self.addEventListener('push', (event) => {
  let notificationData = {
    title: 'Growvidya Notification',
    body: 'You have a new update.',
    icon: '/favicon.png',
    badge: '/favicon.png',
    data: { url: '/' },
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      notificationData = {
        title: parsed.title || notificationData.title,
        body: parsed.body || notificationData.body,
        icon: parsed.icon || notificationData.icon,
        badge: parsed.badge || notificationData.badge,
        data: parsed.data || notificationData.data,
        tag: parsed.tag || parsed.data?.tag || null,
      };
    }
  } catch (err) {
    if (event.data) {
      notificationData.body = event.data.text();
    }
  }

  // Derive deterministic tag so that multiple messages in the same chat update in-place
  // and duplicate push deliveries are seamlessly collapsed by the OS
  const determinedTag =
    notificationData.tag ||
    notificationData.data?.tag ||
    (notificationData.data?.type === 'chat'
      ? `chat_${notificationData.data?.senderRole || 'user'}_${notificationData.data?.senderId || 'anon'}`
      : `growvidya-${notificationData.data?.category || 'alert'}`);

  const options = {
    body: notificationData.body,
    icon: notificationData.icon,
    badge: notificationData.badge,
    vibrate: [200, 100, 200],
    data: notificationData.data,
    tag: determinedTag,
    renotify: true,
  };

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Forward payload to all open portal windows so in-app UI stays synchronized
      let hasFocusedVisibleClient = false;
      for (const client of clientList) {
        if (client.focused && client.visibilityState === 'visible') {
          hasFocusedVisibleClient = true;
        }
        client.postMessage({
          type: 'GROWVIDYA_PUSH_RECEIVED',
          payload: notificationData,
        });
      }

      // Suppress redundant OS desktop banners when the user is actively looking at the portal tab
      if (hasFocusedVisibleClient) {
        return;
      }

      return self.registration.showNotification(notificationData.title, options);
    })
  );
});

// Handle notification banner clicks (focus open tab or open target page)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const targetUrl = event.notification.data?.url || '/';
  const resolvedTarget = new URL(targetUrl, self.location.origin);
  const targetFullPath = `${resolvedTarget.pathname}${resolvedTarget.search}`;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // 1. Prefer an existing tab already showing the exact target path + query string
      for (const client of clientList) {
        if ('focus' in client) {
          try {
            const clientUrl = new URL(client.url);
            if (`${clientUrl.pathname}${clientUrl.search}` === targetFullPath) {
              return client.focus();
            }
          } catch (_) {}
        }
      }

      // 2. Otherwise focus the first open Growvidya tab and navigate it to the target route
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client) {
            return client.focus().then(() => client.navigate(resolvedTarget.href));
          }
          return client.focus();
        }
      }

      // 3. No open tab: open a new window
      if (clients.openWindow) {
        return clients.openWindow(resolvedTarget.href);
      }
    })
  );
});
