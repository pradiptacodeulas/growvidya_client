import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Alert, Badge, Button, Dropdown, ListGroup } from 'react-bootstrap';
import { clearAllUnread } from '../../store/slices/messageNotificationSlice';
import { resolveImageUrl } from '../../utils/url.util';
import { encodeParam } from '../../utils/idHelper';
import Avatar from './Avatar';
import {
  isWebPushSupported,
  getNotificationPermission,
  subscribeToWebPush,
} from '../../services/webPush.service';

const READ_NOTICES_STORAGE_PREFIX = 'growvidya_read_notices_';

function loadReadNoticeIds(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveReadNoticeIds(storageKey, idSet) {
  try {
    const capped = Array.from(idSet).slice(-200);
    localStorage.setItem(storageKey, JSON.stringify(capped));
  } catch (_) {}
}

const NavbarNotificationDropdown = ({
  messagesPath = '/admin/message',
  noticesPath = '/admin/announcement/notice',
  notices = [],
}) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const portalKey = noticesPath.split('/')[1] || 'admin';
  const readStorageKey = `${READ_NOTICES_STORAGE_PREFIX}${portalKey}`;

  const [isOpen, setIsOpen] = useState(false);
  const [readNoticeIds, setReadNoticeIds] = useState(() => loadReadNoticeIds(readStorageKey));
  const [pushPerm, setPushPerm] = useState(() => getNotificationPermission());
  const [subscribingPush, setSubscribingPush] = useState(false);

  const { unreadCount: messageUnreadCount, unreadConversations } = useSelector(
    (state) => state.messageNotification || { unreadCount: 0, unreadConversations: [] }
  );

  const [activeTab, setActiveTab] = useState(() =>
    messageUnreadCount > 0 ? 'messages' : 'notices'
  );

  // Sync browser push permission when updated from NotificationPermissionBanner
  useEffect(() => {
    const handlePermSync = (event) => {
      setPushPerm(event?.detail?.permission || getNotificationPermission());
    };
    window.addEventListener('growvidya:push_permission_changed', handlePermSync);
    return () => window.removeEventListener('growvidya:push_permission_changed', handlePermSync);
  }, []);

  const hasNoticeUnread = notices.some(
    (n) => n?.id !== undefined && n?.id !== null && !readNoticeIds.has(String(n.id))
  );

  const handleEnablePush = async () => {
    setSubscribingPush(true);
    try {
      const res = await subscribeToWebPush(true);
      setPushPerm(getNotificationPermission());
      if (res?.success) {
        setPushPerm('granted');
      }
    } finally {
      setSubscribingPush(false);
    }
  };

  const handleToggle = (nextShow) => {
    setIsOpen(nextShow);
    setPushPerm(getNotificationPermission());
    if (nextShow && messageUnreadCount > 0) {
      setActiveTab('messages');
    }
  };

  const handleOpenConversation = (contact) => {
    setIsOpen(false);
    if (contact?.id && contact?.role) {
      navigate(`${messagesPath}?contactId=${contact.id}&contactRole=${contact.role}`);
    } else {
      navigate(messagesPath);
    }
  };

  const handleOpenNotice = (notice) => {
    setIsOpen(false);
    if (notice?.id !== undefined && notice?.id !== null) {
      setReadNoticeIds((prev) => {
        const next = new Set(prev);
        next.add(String(notice.id));
        saveReadNoticeIds(readStorageKey, next);
        return next;
      });
    }
    const supportsViewRoute =
      noticesPath.startsWith('/admin/') || noticesPath.startsWith('/teacher/');
    if (notice?.url && notice.url.startsWith('/')) {
      navigate(notice.url);
    } else if (
      (notice?.type === 'activity' || notice?.category === 'activity') &&
      noticesPath.startsWith('/parent/')
    ) {
      navigate('/parent/activities');
    } else if (notice?.id && supportsViewRoute) {
      navigate(`${noticesPath}/view/${encodeParam(notice.id)}`);
    } else {
      navigate(noticesPath, {
        state: notice ? { openNotice: notice, openNoticeId: notice.id } : null,
      });
    }
  };

  const handleMarkAllRead = () => {
    if (activeTab === 'messages') {
      dispatch(clearAllUnread());
    } else {
      setReadNoticeIds((prev) => {
        const next = new Set(prev);
        for (const n of notices) {
          if (n?.id !== undefined && n?.id !== null) {
            next.add(String(n.id));
          }
        }
        saveReadNoticeIds(readStorageKey, next);
        return next;
      });
    }
  };

  const formatMessageTime = (timeStr) => {
    if (!timeStr) return 'Recent';
    try {
      const date = new Date(timeStr);
      if (isNaN(date.getTime())) return timeStr;
      const diffMins = Math.floor((Date.now() - date.getTime()) / 60000);
      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;
      return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch {
      return timeStr;
    }
  };

  const hasAnyUnread = messageUnreadCount > 0 || (hasNoticeUnread && notices.length > 0);

  return (
    <Dropdown show={isOpen} onToggle={handleToggle} align="end" className="me-1">
      <Dropdown.Toggle
        as={Button}
        variant="outline-secondary"
        size="sm"
        id="notification_popup"
        title="Notifications"
        className="no-caret position-relative d-inline-flex align-items-center justify-content-center p-0"
        style={{ width: '34px', height: '34px' }}
      >
        <i className="ti ti-bell"></i>
        {messageUnreadCount > 0 ? (
          <Badge
            bg="danger"
            pill
            className="position-absolute top-0 start-100 translate-middle"
            style={{ fontSize: '0.65rem' }}
          >
            {messageUnreadCount > 99 ? '99+' : messageUnreadCount}
          </Badge>
        ) : hasNoticeUnread && notices.length > 0 ? (
          <span
            className="position-absolute top-0 start-100 translate-middle p-1 bg-danger border border-light rounded-circle"
          >
            <span className="visually-hidden">New notices</span>
          </span>
        ) : null}
      </Dropdown.Toggle>

      <Dropdown.Menu
        className="notification-dropdown p-3 shadow border"
        style={{ minWidth: '340px', width: '360px', maxWidth: 'calc(100vw - 24px)' }}
      >
        <div className="d-flex align-items-center justify-content-between pb-2 mb-2 border-bottom">
          <h6 className="mb-0 fw-bold">Notifications</h6>
          {hasAnyUnread && (
            <Button
              variant="link"
              size="sm"
              className="p-0 text-decoration-none"
              onClick={handleMarkAllRead}
            >
              Mark all as read
            </Button>
          )}
        </div>

        {isWebPushSupported() && pushPerm === 'default' && (
          <Alert
            variant="primary"
            className="py-2 px-2 d-flex align-items-center justify-content-between mb-2 small"
          >
            <span className="d-flex align-items-center gap-1">
              <i className="ti ti-bell-ringing"></i>
              <span>Enable desktop alerts</span>
            </span>
            <Button
              size="sm"
              variant="primary"
              className="py-0 px-2"
              onClick={handleEnablePush}
              disabled={subscribingPush}
            >
              {subscribingPush ? 'Enabling...' : 'Enable'}
            </Button>
          </Alert>
        )}

        {isWebPushSupported() && pushPerm === 'granted' && (
          <div className="bg-light border rounded py-1 px-2 d-flex align-items-center mb-2 small text-success">
            <i className="ti ti-bell-check me-1"></i>
            <span>Desktop alerts enabled</span>
          </div>
        )}

        {isWebPushSupported() && pushPerm === 'denied' && (
          <div className="bg-light border rounded py-1 px-2 d-flex align-items-center mb-2 small text-muted">
            <i className="ti ti-bell-off me-1"></i>
            <span>Alerts blocked — allow notifications from the browser address bar lock icon.</span>
          </div>
        )}

        <div className="p-1 bg-light rounded d-flex mb-3 gap-1">
          <Button
            size="sm"
            variant={activeTab === 'messages' ? 'primary' : 'light'}
            className="flex-fill d-flex align-items-center justify-content-center gap-1"
            onClick={() => setActiveTab('messages')}
          >
            <i className="ti ti-message-dots"></i>
            <span>Messages</span>
          </Button>
          <Button
            size="sm"
            variant={activeTab === 'notices' ? 'primary' : 'light'}
            className="flex-fill d-flex align-items-center justify-content-center gap-1"
            onClick={() => setActiveTab('notices')}
          >
            <i className="ti ti-speakerphone"></i>
            <span>Notices</span>
          </Button>
        </div>

        <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
          {activeTab === 'messages' ? (
            unreadConversations.length > 0 ? (
              <ListGroup variant="flush">
                {unreadConversations.map((contact) => (
                  <ListGroup.Item
                    key={`${contact.role}_${contact.id}`}
                    action
                    className="px-2 py-2 d-flex align-items-center gap-2"
                    onClick={() => handleOpenConversation(contact)}
                  >
                    <Avatar
                      src={resolveImageUrl(contact.picture)}
                      name={contact.name || 'User'}
                      size={36}
                      rounded
                    />
                    <div className="overflow-hidden flex-fill">
                      <div className="d-flex align-items-center justify-content-between">
                        <span className="small fw-bold text-truncate">{contact.name}</span>
                        <span className="text-muted flex-shrink-0 ms-1" style={{ fontSize: '0.8125rem' }}>
                          {formatMessageTime(contact.last_message_time)}
                        </span>
                      </div>
                      <div className="d-flex align-items-center justify-content-between mt-1">
                        <span className="small text-muted text-truncate">
                          {contact.last_message || 'New message'}
                        </span>
                        {contact.unread_count > 0 && (
                          <Badge bg="danger" pill className="ms-1 flex-shrink-0">
                            {contact.unread_count > 99 ? '99+' : contact.unread_count} new
                          </Badge>
                        )}
                      </div>
                    </div>
                  </ListGroup.Item>
                ))}
              </ListGroup>
            ) : (
              <div className="text-center py-4">
                <div
                  className="bg-light rounded-circle text-primary mx-auto mb-2 d-flex align-items-center justify-content-center"
                  style={{ width: '48px', height: '48px' }}
                >
                  <i className="ti ti-message-check fs-4"></i>
                </div>
                <p className="small text-muted fw-semibold mb-3">No unread messages</p>
                <Button
                  as={Link}
                  to={messagesPath}
                  size="sm"
                  variant="outline-primary"
                  onClick={() => setIsOpen(false)}
                >
                  Start a Chat
                </Button>
              </div>
            )
          ) : notices.length > 0 ? (
            <ListGroup variant="flush">
              {notices.slice(0, 6).map((notice, idx) => (
                <ListGroup.Item
                  key={notice.id || idx}
                  action
                  className="px-2 py-2"
                  onClick={() => handleOpenNotice(notice)}
                >
                  <div className="d-flex align-items-start gap-2">
                    <span
                      className="bg-primary-subtle text-primary rounded-circle flex-shrink-0 d-inline-flex align-items-center justify-content-center mt-1"
                      style={{ width: '28px', height: '28px' }}
                    >
                      <i className="ti ti-note small"></i>
                    </span>
                    <div className="overflow-hidden flex-fill">
                      <div className="small fw-semibold text-truncate">{notice.title}</div>
                      {notice.message && (
                        <div className="small text-muted text-truncate">
                          {String(notice.message)
                            .replace(/<[^>]*>/g, ' ')
                            .replace(/&nbsp;/gi, ' ')
                            .replace(/\s+/g, ' ')
                            .trim()}
                        </div>
                      )}
                      <small className="text-muted">
                        <i className="ti ti-calendar me-1"></i>
                        {String(notice.publish_on || notice.notice_date || '').split('T')[0] ||
                          'Recent'}
                      </small>
                    </div>
                  </div>
                </ListGroup.Item>
              ))}
            </ListGroup>
          ) : (
            <div className="text-center py-4">
              <div
                className="bg-light rounded-circle text-muted mx-auto mb-2 d-flex align-items-center justify-content-center"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-bell-off fs-4"></i>
              </div>
              <p className="small text-muted fw-semibold mb-0">No new notices at this moment</p>
            </div>
          )}
        </div>

        <div className="pt-2 mt-2 border-top">
          <Button
            as={Link}
            to={activeTab === 'messages' ? messagesPath : noticesPath}
            variant="primary"
            size="sm"
            className="w-100"
            onClick={() => setIsOpen(false)}
          >
            <i
              className={`ti ${activeTab === 'messages' ? 'ti-messages' : 'ti-list-details'} me-1`}
            ></i>
            {activeTab === 'messages' ? 'Open All Messages' : 'View All Notices'}
          </Button>
        </div>
      </Dropdown.Menu>
    </Dropdown>
  );
};

export default NavbarNotificationDropdown;
