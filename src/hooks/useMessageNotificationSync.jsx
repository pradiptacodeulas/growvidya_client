import { useEffect, useRef } from 'react';
import { useDispatch as useReduxDispatch, useSelector } from 'react-redux';
import { toast } from '../utils/toast';
import {
  fetchUnreadSummaryThunk,
  addIncomingMessage,
  markConversationRead,
  clearAllUnread,
} from '../store/slices/messageNotificationSlice';
import { getSocket, getActiveAuthToken, reconnectSocket } from '../services/socket.service';
import { useBranch } from '../context/BranchContext';
import {
  registerServiceWorker,
  subscribeToWebPush,
  getNotificationPermission,
} from '../services/webPush.service';
import { playNotificationChime } from '../utils/notificationAudio';

const DEDUP_WINDOW_MS = 15000;

/**
 * Custom hook to keep global unread message counts & notifications
 * synchronized via Socket.IO, Service Worker Web Push, and REST API across all portals.
 * Deduplicates events that arrive over both Socket.IO and Web Push so users never get double toasts/chimes.
 */
export const useMessageNotificationSync = () => {
  const dispatch = useReduxDispatch();
  const socketRef = useRef(null);
  const recentEventKeysRef = useRef(new Set());
  const prevScopeKeyRef = useRef('');
  const prevParentRoomKeyRef = useRef('');

  const { user: adminUser } = useSelector((state) => state.auth || {});
  const { teacher } = useSelector((state) => state.teacherAuth || {});
  const { parent, activeSchool, activeChild } = useSelector((state) => state.parentAuth || {});
  const { student } = useSelector((state) => state.studentAuth || {});
  const { activeBranchId: adminActiveBranchId, isReady: isBranchReady } = useBranch();

  const currentPath = typeof window !== 'undefined' ? window.location.pathname || '' : '';
  const portal = currentPath.startsWith('/parent')
    ? 'parent'
    : currentPath.startsWith('/teacher')
      ? 'teacher'
      : currentPath.startsWith('/student')
        ? 'student'
        : currentPath.startsWith('/admin')
          ? 'admin'
          : 'unknown';

  const parentRoomKey =
    portal === 'parent'
      ? `${activeSchool?.schoolId || parent?.schoolId || ''}:${activeChild?.branch_id || ''}`
      : '';

  const scopeKey =
    portal === 'parent'
      ? `parent:${parent?.id || ''}:${activeSchool?.schoolId || parent?.schoolId || ''}:${activeChild?.branch_id || ''}:${activeChild?.id || ''}`
      : portal === 'admin'
        ? `admin:${adminUser?.id || adminUser?.userId || ''}:${adminUser?.schoolId || ''}:${adminActiveBranchId || ''}`
        : portal === 'teacher'
          ? `teacher:${teacher?.id || teacher?.teacher_id || ''}:${teacher?.schoolId || teacher?.school_id || ''}:${teacher?.branch_id || teacher?.branchId || ''}`
          : portal === 'student'
            ? `student:${student?.id || ''}:${student?.schoolId || student?.school_id || ''}:${student?.branch_id || student?.branchId || ''}`
            : '';

  useEffect(() => {
    const token = getActiveAuthToken();
    const isAdminPath = portal === 'admin';

    if (!token && !isAdminPath) return;
    if (isAdminPath && !isBranchReady) return;

    const isScopeChanged = Boolean(prevScopeKeyRef.current && prevScopeKeyRef.current !== scopeKey);
    prevScopeKeyRef.current = scopeKey;

    if (isScopeChanged) {
      recentEventKeysRef.current.clear();
      dispatch(clearAllUnread());
    }

    if (portal === 'parent') {
      const isParentRoomChanged = Boolean(
        prevParentRoomKeyRef.current && prevParentRoomKeyRef.current !== parentRoomKey
      );
      prevParentRoomKeyRef.current = parentRoomKey;
      if (isParentRoomChanged) {
        reconnectSocket(null, { force: true });
      }
    }

    const markEventHandled = (keys = []) => {
      const validKeys = keys.filter(Boolean).map(String);
      if (validKeys.length === 0) return true;
      if (validKeys.some((k) => recentEventKeysRef.current.has(k))) {
        return false;
      }
      for (const k of validKeys) {
        recentEventKeysRef.current.add(k);
        setTimeout(() => {
          recentEventKeysRef.current.delete(k);
        }, DEDUP_WINDOW_MS);
      }
      return true;
    };

    // Background registration of Service Worker and Web Push Sync
    try {
      if (getNotificationPermission() === 'granted') {
        subscribeToWebPush(false).catch(() => {});
      } else {
        registerServiceWorker().catch(() => {});
      }
    } catch (_) {}

    // Listen for Web Push notifications forwarded by sw.js
    const handleSwPushMessage = (event) => {
      if (event.data?.type !== 'GROWVIDYA_PUSH_RECEIVED') return;

      const payload = event.data.payload || {};
      const data = payload.data || {};
      const category = String(data.category || data.type || '').toLowerCase();

      const dedupKeys = [
        data.eventKey,
        data.messageId ? `chat_msg_${data.messageId}` : null,
        data.noticeId ? `notice_${data.noticeId}` : null,
        data.eventId ? `event_${data.eventId}` : null,
        data.holidayId ? `holiday_${data.holidayId}` : null,
        data.leaveId && data.status ? `leave_${data.leaveId}_${data.status}` : null,
      ];

      if (!markEventHandled(dedupKeys)) {
        return; // Already processed via real-time Socket.IO
      }

      if (category === 'support_ticket') {
        playNotificationChime();
        const msg = payload.body
          ? `${payload.title || 'Support Update'}: ${payload.body}`
          : payload.title || 'New Support Ticket Update';
        toast.info(msg);
      } else if (category === 'leave') {
        playNotificationChime();
        const statusNum = Number(data.status);
        const msg = payload.body || payload.title || 'Leave application status updated';
        if (statusNum === 2) {
          toast.success(msg);
        } else if (statusNum === 3) {
          toast.error(msg);
        } else {
          toast.info(msg);
        }
        try {
          window.dispatchEvent(new CustomEvent('growvidya:new_notice', { detail: payload }));
          window.dispatchEvent(new CustomEvent('growvidya:leave_status_updated', { detail: data }));
        } catch (_) {}
      } else if (category === 'activity') {
        const activePath = typeof window !== 'undefined' ? window.location.pathname || '' : '';
        if (activePath.startsWith('/student')) return;
        playNotificationChime();
        const msg = payload.body
          ? `${payload.title || 'New Student Activity'}: ${payload.body}`
          : payload.title || 'New student activity recorded';
        toast.info(msg);
        try {
          window.dispatchEvent(new CustomEvent('growvidya:new_activity', { detail: data || payload }));
          window.dispatchEvent(new CustomEvent('growvidya:new_notice', { detail: payload }));
        } catch (_) {}
      } else if (category === 'notice' || category === 'event' || category === 'holiday') {
        playNotificationChime();
        const msg = payload.body
          ? `${payload.title || 'Announcement'}: ${payload.body}`
          : payload.title || 'New school announcement';
        toast.info(msg);
        try {
          window.dispatchEvent(new CustomEvent('growvidya:new_notice', { detail: payload }));
        } catch (_) {}
      } else if (category === 'system_test') {
        playNotificationChime();
        toast.success(payload.body || payload.title || 'Push notifications are active!');
      }
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwPushMessage);
    }

    // 1. Fetch initial unread count & unread conversations summary
    dispatch(fetchUnreadSummaryThunk({ resetRecent: isScopeChanged }));

    // 2. Initialize or retrieve persistent socket connection
    const socket = getSocket();
    socketRef.current = socket;

    if (!socket) {
      return () => {
        if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
          navigator.serviceWorker.removeEventListener('message', handleSwPushMessage);
        }
      };
    }

    // 3. Socket event handler for incoming messages
    const handleReceiveMessage = (incomingMsg) => {
      if (!incomingMsg) return;

      if (incomingMsg.id) {
        markEventHandled([`chat_msg_${incomingMsg.id}`]);
      }

      const activeChat = window.__GROWVIDYA_ACTIVE_CHAT__;
      const senderId = Number(incomingMsg.sender);
      const senderRole = String(incomingMsg.sender_role || '').toLowerCase();

      // If the user currently has this exact conversation open, don't increment unread count
      if (
        activeChat &&
        Number(activeChat.id) === senderId &&
        String(activeChat.role).toLowerCase() === senderRole
      ) {
        return;
      }

      // Add to global unread state
      dispatch(addIncomingMessage(incomingMsg));

      // Play soft audio chime
      playNotificationChime();

      // Dispatch window event in case other listeners want to respond
      try {
        window.dispatchEvent(
          new CustomEvent('new_chat_message_received', { detail: incomingMsg })
        );
      } catch {
        // window dispatch error fallback
      }
    };

    // 4. Socket event handler for multi-tab unread count sync
    const handleUnreadCountUpdated = (data) => {
      if (data?.senderId && data?.senderRole) {
        dispatch(
          markConversationRead({
            senderId: data.senderId,
            senderRole: data.senderRole,
          })
        );
      } else {
        dispatch(fetchUnreadSummaryThunk());
      }
    };

    // 5. Window event listener when current tab's ChatBox marks a conversation as read
    const handleLocalMessagesRead = (event) => {
      const { senderId, senderRole } = event.detail || {};
      if (senderId && senderRole) {
        dispatch(markConversationRead({ senderId, senderRole }));
      } else {
        dispatch(fetchUnreadSummaryThunk());
      }
    };

    // 6. Socket event handler for real-time notice / event / holiday broadcast
    const handleNewNotice = (notice) => {
      if (!notice) return;
      const keys = [notice.eventKey, notice.id ? `notice_${notice.id}` : null];
      if (!markEventHandled(keys)) return;

      playNotificationChime();
      try {
        window.dispatchEvent(new CustomEvent('growvidya:new_notice', { detail: notice }));
      } catch (_) {}
    };

    const handleNewEvent = (evt) => {
      if (!evt) return;
      const keys = [evt.eventKey, evt.id ? `event_${evt.id}` : null];
      if (!markEventHandled(keys)) return;

      playNotificationChime();
      toast.info(`Event: ${evt.title || 'New school event'}`);
      try {
        window.dispatchEvent(new CustomEvent('growvidya:new_notice', { detail: evt }));
      } catch (_) {}
    };

    const handleNewHoliday = (holiday) => {
      if (!holiday) return;
      const keys = [holiday.eventKey, holiday.id ? `holiday_${holiday.id}` : null];
      if (!markEventHandled(keys)) return;

      playNotificationChime();
      toast.info(`Holiday: ${holiday.title || 'New school holiday'}`);
      try {
        window.dispatchEvent(new CustomEvent('growvidya:new_notice', { detail: holiday }));
      } catch (_) {}
    };

    // 7. Socket event handler for real-time leave approval/rejection
    const handleLeaveStatusUpdated = (leaveEvent) => {
      if (!leaveEvent) return;
      const keys = [
        leaveEvent.eventKey,
        leaveEvent.leaveId && leaveEvent.status
          ? `leave_${leaveEvent.leaveId}_${leaveEvent.status}`
          : null,
      ];
      if (!markEventHandled(keys)) return;

      playNotificationChime();

      const statusNum = Number(leaveEvent.status);
      const msg =
        leaveEvent.message || leaveEvent.title || 'Your leave application status has been updated.';
      if (statusNum === 2) {
        toast.success(msg);
      } else if (statusNum === 3) {
        toast.error(msg);
      } else {
        toast.info(msg);
      }

      try {
        window.dispatchEvent(
          new CustomEvent('growvidya:leave_status_updated', { detail: leaveEvent })
        );
        window.dispatchEvent(
          new CustomEvent('growvidya:new_notice', { detail: leaveEvent })
        );
      } catch (_) {}
    };

    // 8. Socket event handler for real-time student activity logged (Parent Portal only)
    const handleStudentActivityAdded = (activityEvent) => {
      if (!activityEvent) return;
      const activePath = typeof window !== 'undefined' ? window.location.pathname || '' : '';
      if (activePath.startsWith('/student')) return;

      const keys = [activityEvent.eventKey, activityEvent.id ? String(activityEvent.id) : null];
      if (!markEventHandled(keys)) return;

      playNotificationChime();

      const msg =
        activityEvent.message ||
        activityEvent.activity_description ||
        activityEvent.title ||
        'A new student activity has been recorded.';
      toast.info(msg);

      try {
        window.dispatchEvent(
          new CustomEvent('growvidya:new_activity', { detail: activityEvent })
        );
        window.dispatchEvent(
          new CustomEvent('growvidya:new_notice', { detail: activityEvent })
        );
      } catch (_) {}
    };

    socket.on('receive_message', handleReceiveMessage);
    socket.on('unread_count_updated', handleUnreadCountUpdated);
    socket.on('new_notice', handleNewNotice);
    socket.on('new_event', handleNewEvent);
    socket.on('new_holiday', handleNewHoliday);
    socket.on('leave_status_updated', handleLeaveStatusUpdated);
    socket.on('student_activity_added', handleStudentActivityAdded);
    window.addEventListener('chat_messages_marked_read', handleLocalMessagesRead);

    return () => {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwPushMessage);
      }
      socket.off('receive_message', handleReceiveMessage);
      socket.off('unread_count_updated', handleUnreadCountUpdated);
      socket.off('new_notice', handleNewNotice);
      socket.off('new_event', handleNewEvent);
      socket.off('new_holiday', handleNewHoliday);
      socket.off('leave_status_updated', handleLeaveStatusUpdated);
      socket.off('student_activity_added', handleStudentActivityAdded);
      window.removeEventListener('chat_messages_marked_read', handleLocalMessagesRead);
    };
  }, [dispatch, portal, scopeKey, parentRoomKey, isBranchReady]);
};

export default useMessageNotificationSync;
