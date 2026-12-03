import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Badge, Button, ListGroup } from 'react-bootstrap';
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
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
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

const StudentNotificationDropdown = ({ notices = [] }) => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const containerRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);
  const [readNoticeIds, setReadNoticeIds] = useState(() => new Set());
  const [pushPerm, setPushPerm] = useState(() => getNotificationPermission());
  const [subscribingPush, setSubscribingPush] = useState(false);

  const { unreadCount: messageUnreadCount, unreadConversations } = useSelector(
    (state) => state.messageNotification || { unreadCount: 0, unreadConversations: [] }
  );

  const [activeTab, setActiveTab] = useState(() =>
    messageUnreadCount > 0 ? 'messages' : 'notices'
  );

  const unreadNoticesCount = notices.filter((n) => !readNoticeIds.has(String(n.id))).length;
  const totalUnreadCount = messageUnreadCount + unreadNoticesCount;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const toggleDropdown = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        if (messageUnreadCount > 0) setActiveTab('messages');
        else setActiveTab('notices');
      }
      return next;
    });
  };

  const handleEnablePush = async () => {
    setSubscribingPush(true);
    try {
      const res = await subscribeToWebPush(true);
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
      setReadNoticeIds(new Set(notices.map((n) => String(n.id))));
    }
  };

  const hasCurrentTabUnread =
    activeTab === 'messages' ? messageUnreadCount > 0 : unreadNoticesCount > 0;

  return (
    <div
      className={`pe-1 position-relative ${isOpen ? 'notification-item-show' : ''}`}
      id="notification_item"
      ref={containerRef}
    >
      {/* Bell Trigger Button */}
      <button
        type="button"
        className="btn btn-outline-light bg-white btn-icon position-relative me-1"
        id="notification_popup"
        onClick={toggleDropdown}
        title="Notifications"
        aria-expanded={isOpen}
      >
        <i className="ti ti-bell"></i>
        {totalUnreadCount > 0 && (
          <Badge
            bg="danger"
            pill
            className="position-absolute top-0 start-100 translate-middle d-inline-flex align-items-center justify-content-center"
            style={{
              fontSize: '10px',
              minWidth: '17px',
              height: '17px',
              lineHeight: 1,
              padding: '0 4px',
            }}
          >
            {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
          </Badge>
        )}
      </button>

      {/* Notification Dropdown Panel */}
      {isOpen && (
        <div
          className="dropdown-menu dropdown-menu-end shadow-lg border p-0 show overflow-hidden"
          style={{
            position: 'absolute',
            top: '100%',
            right: 0,
            left: 'auto',
            marginTop: '10px',
            width: '380px',
            maxWidth: 'calc(100vw - 24px)',
            borderRadius: '12px',
            display: 'block',
            zIndex: 1050,
          }}
        >
          {/* Header */}
          <div className="d-flex align-items-center justify-content-between px-3 py-3 border-bottom bg-white">
            <div className="d-flex align-items-center gap-2">
              <h6 className="mb-0 fw-bold text-dark fs-15">Notifications</h6>
              {totalUnreadCount > 0 && (
                <Badge bg="primary" pill className="fs-11 px-2 py-1 fw-semibold">
                  {totalUnreadCount > 99 ? '99+' : totalUnreadCount} new
                </Badge>
              )}
            </div>
            {hasCurrentTabUnread && (
              <Button
                variant="link"
                size="sm"
                className="p-0 text-decoration-none fs-12 fw-semibold"
                onClick={handleMarkAllRead}
              >
                Mark all read
              </Button>
            )}
          </div>

          {/* Optional Web Push Enable Banner */}
          {isWebPushSupported() && pushPerm === 'default' && (
            <div className="px-3 py-2 bg-light border-bottom d-flex align-items-center justify-content-between gap-2">
              <span className="fs-12 text-dark fw-medium">Enable browser push alerts</span>
              <Button
                variant="primary"
                size="sm"
                className="py-1 px-2 fs-12"
                onClick={handleEnablePush}
                disabled={subscribingPush}
              >
                {subscribingPush ? 'Enabling...' : 'Enable'}
              </Button>
            </div>
          )}

          {/* Segmented Tab Bar (Tab Names Only) */}
          <div className="px-3 py-2 border-bottom bg-light">
            <div className="d-flex gap-1 p-1 bg-white rounded border">
              <button
                type="button"
                className={`btn btn-sm flex-fill border-0 fw-semibold fs-13 py-1 ${
                  activeTab === 'messages' ? 'btn-primary text-white' : 'btn-white text-muted'
                }`}
                onClick={() => setActiveTab('messages')}
              >
                Messages
              </button>
              <button
                type="button"
                className={`btn btn-sm flex-fill border-0 fw-semibold fs-13 py-1 ${
                  activeTab === 'notices' ? 'btn-primary text-white' : 'btn-white text-muted'
                }`}
                onClick={() => setActiveTab('notices')}
              >
                Notices
              </button>
            </div>
          </div>

          {/* Scrollable List Content */}
          <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
            {activeTab === 'messages' ? (
              unreadConversations.length > 0 ? (
                <ListGroup variant="flush">
                  {unreadConversations.map((contact) => (
                    <ListGroup.Item
                      key={`${contact.role}_${contact.id}`}
                      action
                      onClick={() => handleOpenConversation(contact)}
                      className="px-3 py-3 d-flex align-items-start gap-3 border-bottom"
                    >
                      <Avatar
                        src={resolveImageUrl(contact.picture)}
                        name={contact.name || 'Teacher'}
                        size={38}
                        rounded
                      />
                      <div className="min-w-0 flex-grow-1">
                        <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                          <span className="fw-semibold text-dark fs-14 text-truncate">
                            {contact.name || 'Teacher'}
                          </span>
                          <span className="text-muted fs-11 flex-shrink-0">
                            {formatMessageTime(contact.last_message_time)}
                          </span>
                        </div>
                        <div className="d-flex align-items-center justify-content-between gap-2">
                          <span className="text-muted fs-13 text-truncate">
                            {contact.last_message || 'New message'}
                          </span>
                          {contact.unread_count > 0 && (
                            <Badge
                              bg="danger"
                              pill
                              className="flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                              style={{
                                fontSize: '11px',
                                minWidth: '18px',
                                height: '18px',
                                padding: '0 5px',
                              }}
                            >
                              {contact.unread_count > 99 ? '99+' : contact.unread_count}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </ListGroup.Item>
                  ))}
                </ListGroup>
              ) : (
                <div className="text-center py-5 px-3">
                  <div
                    className="rounded-circle bg-light border d-inline-flex align-items-center justify-content-center mb-2 text-muted"
                    style={{ width: 44, height: 44 }}
                  >
                    <i className="ti ti-message-off fs-20"></i>
                  </div>
                  <p className="fw-semibold text-dark fs-14 mb-1">All caught up</p>
                  <p className="text-muted fs-12 mb-0">You have no unread messages right now.</p>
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
                      className={`px-3 py-3 border-bottom ${isUnread ? 'bg-light' : 'bg-white'}`}
                    >
                      <div className="d-flex align-items-start gap-2">
                        <span
                          className={`rounded-circle flex-shrink-0 mt-2 ${
                            isUnread ? 'bg-primary' : 'bg-secondary opacity-25'
                          }`}
                          style={{ width: 8, height: 8 }}
                        />
                        <div className="min-w-0 flex-grow-1">
                          <div className="d-flex align-items-start justify-content-between gap-2 mb-1">
                            <span
                              className={`fs-14 text-dark text-truncate ${
                                isUnread ? 'fw-bold' : 'fw-semibold'
                              }`}
                            >
                              {notice.title || 'Announcement'}
                            </span>
                            <span className="text-muted fs-11 flex-shrink-0">
                              {formatDate(
                                notice.publish_on || notice.notice_date || notice.created_at
                              )}
                            </span>
                          </div>
                          {excerpt && (
                            <div
                              className="text-muted fs-13"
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
              <div className="text-center py-5 px-3">
                <div
                  className="rounded-circle bg-light border d-inline-flex align-items-center justify-content-center mb-2 text-muted"
                  style={{ width: 44, height: 44 }}
                >
                  <i className="ti ti-bell-off fs-20"></i>
                </div>
                <p className="fw-semibold text-dark fs-14 mb-1">No notices yet</p>
                <p className="text-muted fs-12 mb-0">
                  New school circulars and updates will appear here.
                </p>
              </div>
            )}
          </div>

          {/* Subtle Footer Link */}
          <div className="py-2 px-3 border-top bg-light text-center">
            {activeTab === 'messages' ? (
              <Link
                to="/student/messages"
                className="text-primary fw-semibold fs-13 text-decoration-none d-block py-1"
                onClick={() => setIsOpen(false)}
              >
                Open All Messages
              </Link>
            ) : (
              <Link
                to="/student/notices"
                className="text-primary fw-semibold fs-13 text-decoration-none d-block py-1"
                onClick={() => setIsOpen(false)}
              >
                View All Notices
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentNotificationDropdown;
