import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Badge, Button, Dropdown, ListGroup } from 'react-bootstrap';
import { clearAllUnread } from '../../store/slices/messageNotificationSlice';
import Avatar from '../common/Avatar';
import { resolveImageUrl } from '../../utils/url.util';
import {
  isWebPushSupported,
  getNotificationPermission,
  subscribeToWebPush,
} from '../../services/webPush.service';

const stripHtml = (html) => {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const formatDate = (dateStr) => {
  if (!dateStr) return 'Recent';
  const str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.slice(0, 10).split('-').map(Number);
    const localDt = new Date(y, m - 1, d);
    if (!Number.isNaN(localDt.getTime())) {
      return localDt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return str;
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatMessageTime = (timeStr) => {
  if (!timeStr) return 'Recent';
  const date = new Date(timeStr);
  if (Number.isNaN(date.getTime())) return String(timeStr);
  const diffMins = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
};

const STUDENT_READ_NOTICES_KEY = 'growvidya_read_notices_student';

function loadStudentReadNoticeIds() {
  try {
    const raw = localStorage.getItem(STUDENT_READ_NOTICES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveStudentReadNoticeIds(idSet) {
  try {
    localStorage.setItem(STUDENT_READ_NOTICES_KEY, JSON.stringify(Array.from(idSet).slice(-200)));
  } catch (_) {}
}

const StudentNotificationDropdown = ({ notices = [] }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const [isOpen, setIsOpen] = useState(false);
  const [readNoticeIds, setReadNoticeIds] = useState(() => loadStudentReadNoticeIds());
  const [pushPerm, setPushPerm] = useState(() => getNotificationPermission());
  const [subscribingPush, setSubscribingPush] = useState(false);

  useEffect(() => {
    const handlePermSync = (event) => {
      setPushPerm(event?.detail?.permission || getNotificationPermission());
    };
    window.addEventListener('growvidya:push_permission_changed', handlePermSync);
    return () => window.removeEventListener('growvidya:push_permission_changed', handlePermSync);
  }, []);

  const { unreadCount: messageUnreadCount, unreadConversations } = useSelector(
    (state) => state.messageNotification || { unreadCount: 0, unreadConversations: [] }
  );

  const [activeTab, setActiveTab] = useState(() =>
    messageUnreadCount > 0 ? 'messages' : 'notices'
  );

  const unreadNoticesCount = notices.filter((n) => !readNoticeIds.has(String(n.id))).length;
  const totalUnreadCount = messageUnreadCount + unreadNoticesCount;

  const handleToggle = (nextShow) => {
    setIsOpen(nextShow);
    setPushPerm(getNotificationPermission());
    if (nextShow) {
      setActiveTab(messageUnreadCount > 0 ? 'messages' : 'notices');
    }
  };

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

  const handleOpenConversation = (contact) => {
    setIsOpen(false);
    if (contact?.id && contact?.role) {
      navigate(`/student/messages?contactId=${contact.id}&contactRole=${contact.role}`);
    } else {
      navigate('/student/messages');
    }
  };

  const handleOpenNotice = (notice) => {
    setIsOpen(false);
    if (notice?.id !== undefined && notice?.id !== null) {
      setReadNoticeIds((prev) => {
        const next = new Set(prev);
        next.add(String(notice.id));
        saveStudentReadNoticeIds(next);
        return next;
      });
    }
    navigate('/student/notices', {
      state: { openNotice: notice, openNoticeId: notice?.id ?? null },
    });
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
        saveStudentReadNoticeIds(next);
        return next;
      });
    }
  };

  const hasCurrentTabUnread =
    activeTab === 'messages' ? messageUnreadCount > 0 : unreadNoticesCount > 0;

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
        {totalUnreadCount > 0 && (
          <Badge
            bg="danger"
            pill
            className="position-absolute top-0 start-100 translate-middle"
            style={{ fontSize: '0.65rem' }}
          >
            {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
          </Badge>
        )}
      </Dropdown.Toggle>

      <Dropdown.Menu
        className="notification-dropdown shadow border p-0 overflow-hidden"
        style={{ width: '380px', maxWidth: 'calc(100vw - 24px)' }}
      >
        <div className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom bg-white">
          <div className="d-flex align-items-center gap-2">
            <h6 className="mb-0 fw-bold">Notifications</h6>
            {totalUnreadCount > 0 && (
              <Badge bg="primary" pill>
                {totalUnreadCount > 99 ? '99+' : totalUnreadCount} new
              </Badge>
            )}
          </div>
          {hasCurrentTabUnread && (
            <Button
              variant="link"
              size="sm"
              className="p-0 text-decoration-none"
              onClick={handleMarkAllRead}
            >
              Mark all read
            </Button>
          )}
        </div>

        {isWebPushSupported() && pushPerm === 'default' && (
          <div className="px-3 py-2 bg-light border-bottom d-flex align-items-center justify-content-between gap-2 small">
            <span>Enable browser push alerts</span>
            <Button
              variant="primary"
              size="sm"
              className="py-0 px-2"
              onClick={handleEnablePush}
              disabled={subscribingPush}
            >
              {subscribingPush ? 'Enabling...' : 'Enable'}
            </Button>
          </div>
        )}

        {isWebPushSupported() && pushPerm === 'denied' && (
          <div className="px-3 py-2 bg-light border-bottom small text-muted">
            <i className="ti ti-bell-off me-1"></i>
            Alerts blocked — allow notifications from your browser address bar lock icon.
          </div>
        )}

        <div className="px-3 py-2 border-bottom bg-light">
          <div className="d-flex gap-1 p-1 bg-white rounded border">
            <Button
              size="sm"
              variant={activeTab === 'messages' ? 'primary' : 'light'}
              className="flex-fill"
              onClick={() => setActiveTab('messages')}
            >
              Messages
            </Button>
            <Button
              size="sm"
              variant={activeTab === 'notices' ? 'primary' : 'light'}
              className="flex-fill"
              onClick={() => setActiveTab('notices')}
            >
              Notices
            </Button>
          </div>
        </div>

        <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
          {activeTab === 'messages' ? (
            unreadConversations.length > 0 ? (
              <ListGroup variant="flush">
                {unreadConversations.map((contact) => (
                  <ListGroup.Item
                    key={`${contact.role}_${contact.id}`}
                    action
                    onClick={() => handleOpenConversation(contact)}
                    className="px-3 py-2 d-flex align-items-start gap-2"
                  >
                    <Avatar
                      src={resolveImageUrl(contact.picture)}
                      name={contact.name || 'Teacher'}
                      size={36}
                      rounded
                    />
                    <div className="min-w-0 flex-grow-1">
                      <div className="d-flex align-items-center justify-content-between gap-2">
                        <span className="fw-semibold small text-truncate">
                          {contact.name || 'Teacher'}
                        </span>
                        <small className="text-muted flex-shrink-0">
                          {formatMessageTime(contact.last_message_time)}
                        </small>
                      </div>
                      <div className="d-flex align-items-center justify-content-between gap-2 mt-1">
                        <span className="text-muted small text-truncate">
                          {contact.last_message || 'New message'}
                        </span>
                        {contact.unread_count > 0 && (
                          <Badge bg="danger" pill className="flex-shrink-0">
                            {contact.unread_count > 99 ? '99+' : contact.unread_count}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </ListGroup.Item>
                ))}
              </ListGroup>
            ) : (
              <div className="text-center py-4 px-3">
                <div
                  className="rounded-circle bg-light border d-inline-flex align-items-center justify-content-center mb-2 text-muted"
                  style={{ width: 44, height: 44 }}
                >
                  <i className="ti ti-message-off fs-5"></i>
                </div>
                <p className="fw-semibold small mb-1">All caught up</p>
                <p className="text-muted small mb-0">You have no unread messages right now.</p>
              </div>
            )
          ) : notices.length > 0 ? (
            <ListGroup variant="flush">
              {notices.slice(0, 6).map((notice, idx) => {
                const excerpt = stripHtml(notice.message || '');
                const isUnread = !readNoticeIds.has(String(notice.id));
                return (
                  <ListGroup.Item
                    key={notice.id || idx}
                    action
                    onClick={() => handleOpenNotice(notice)}
                    className={`px-3 py-2 ${isUnread ? 'bg-light' : 'bg-white'}`}
                  >
                    <div className="d-flex align-items-start gap-2">
                      <span
                        className={`rounded-circle flex-shrink-0 mt-2 ${
                          isUnread ? 'bg-primary' : 'bg-secondary opacity-25'
                        }`}
                        style={{ width: 8, height: 8 }}
                      />
                      <div className="min-w-0 flex-grow-1">
                        <div className="d-flex align-items-start justify-content-between gap-2">
                          <span
                            className={`small text-truncate ${
                              isUnread ? 'fw-bold' : 'fw-semibold'
                            }`}
                          >
                            {notice.title || 'Announcement'}
                          </span>
                          <small className="text-muted flex-shrink-0">
                            {formatDate(
                              notice.publish_on || notice.notice_date || notice.created_at
                            )}
                          </small>
                        </div>
                        {excerpt && (
                          <div
                            className="text-muted small"
                            style={{
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                          >
                            {excerpt}
                          </div>
                        )}
                      </div>
                    </div>
                  </ListGroup.Item>
                );
              })}
            </ListGroup>
          ) : (
            <div className="text-center py-4 px-3">
              <div
                className="rounded-circle bg-light border d-inline-flex align-items-center justify-content-center mb-2 text-muted"
                style={{ width: 44, height: 44 }}
              >
                <i className="ti ti-bell-off fs-5"></i>
              </div>
              <p className="fw-semibold small mb-1">No notices yet</p>
              <p className="text-muted small mb-0">
                New school circulars and updates will appear here.
              </p>
            </div>
          )}
        </div>

        <div className="py-2 px-3 border-top bg-light text-center">
          <Link
            to={activeTab === 'messages' ? '/student/messages' : '/student/notices'}
            className="fw-semibold small text-decoration-none d-block py-1"
            onClick={() => setIsOpen(false)}
          >
            {activeTab === 'messages' ? 'Open All Messages' : 'View All Notices'}
          </Link>
        </div>
      </Dropdown.Menu>
    </Dropdown>
  );
};

export default StudentNotificationDropdown;
