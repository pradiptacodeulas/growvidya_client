import { useState, useEffect } from 'react';
import { Alert, Button, Spinner } from 'react-bootstrap';
import {
  isWebPushSupported,
  getNotificationPermission,
  subscribeToWebPush,
} from '../../services/webPush.service';
import { toast } from '../../utils/customToast';

/**
 * Pure React Bootstrap prompt banner for Web Push Notifications.
 * Displays when browser notifications are supported and permission is 'default'.
 */
const NotificationPermissionBanner = () => {
  const [permission, setPermission] = useState(() => getNotificationPermission());
  const [dismissed, setDismissed] = useState(() => {
    return sessionStorage.getItem('growvidya_push_banner_dismissed') === 'true';
  });
  const [loading, setLoading] = useState(false);

  // Sync permission state if enabled/denied via the Navbar notification dropdown
  useEffect(() => {
    const handlePermissionSync = (event) => {
      setPermission(event?.detail?.permission || getNotificationPermission());
    };
    window.addEventListener('growvidya:push_permission_changed', handlePermissionSync);
    return () => window.removeEventListener('growvidya:push_permission_changed', handlePermissionSync);
  }, []);

  if (!isWebPushSupported() || permission !== 'default' || dismissed) {
    return null;
  }

  const handleEnable = async () => {
    setLoading(true);
    try {
      const res = await subscribeToWebPush(true);
      const newPerm = getNotificationPermission();
      setPermission(newPerm);

      if (res?.success) {
        toast.success('Desktop notifications enabled! You will now receive instant alerts.');
      } else if (newPerm === 'denied' || res?.reason === 'permission_denied') {
        toast.info(
          'Notifications were not allowed. You can enable them anytime from the lock icon in your address bar.'
        );
      } else {
        toast.error(res?.error || 'Permission granted, but server push registration failed. Please try again.');
      }
    } catch (err) {
      console.warn('[NotificationPermissionBanner Enable Error]:', err);
      toast.error('Unable to enable notifications at this time.');
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem('growvidya_push_banner_dismissed', 'true');
    } catch {
      // Ignore storage quota / private-mode restrictions
    }
  };

  return (
    <Alert
      variant="primary"
      className="d-flex flex-wrap align-items-center justify-content-between gap-2 py-2 px-3 mb-3 shadow-sm"
    >
      <div className="d-flex align-items-center gap-2 small">
        <i className="ti ti-bell-ringing"></i>
        <span>
          <strong>Stay updated:</strong> Enable desktop notifications to get instant alerts for
          messages and notices.
        </span>
      </div>

      <div className="d-flex align-items-center gap-2 flex-shrink-0">
        <Button size="sm" variant="primary" onClick={handleEnable} disabled={loading}>
          {loading ? (
            <>
              <Spinner animation="border" size="sm" className="me-1" />
              Enabling...
            </>
          ) : (
            'Enable Notifications'
          )}
        </Button>
        <Button
          size="sm"
          variant="outline-secondary"
          onClick={handleDismiss}
          title="Dismiss for this session"
          aria-label="Dismiss notification banner"
        >
          <i className="ti ti-x"></i>
        </Button>
      </div>
    </Alert>
  );
};

export default NotificationPermissionBanner;
