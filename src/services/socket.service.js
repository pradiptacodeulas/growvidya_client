import { io } from 'socket.io-client';
import { getServerBaseUrl } from '../utils/url.util';

let socket = null;
let lastReconnectAt = 0;

/**
 * Keep socket handshake auth synced whenever the access token is silently rotated
 * or when switching parent school/branch; cleanly disconnects & reconnects so the
 * server immediately leaves old branch/school Socket.IO rooms and joins new ones.
 */
export const reconnectSocket = (token = null, { force = false } = {}) => {
  if (!socket) return null;
  const nextToken = token || getActiveAuthToken();
  if (!nextToken) return socket;

  const previousToken = socket.auth?.token;
  socket.auth = { token: nextToken };

  const tokenChanged = previousToken !== nextToken;
  const recentlyReconnectedSameToken =
    !tokenChanged && Date.now() - lastReconnectAt < 500;

  if (tokenChanged || (force && !recentlyReconnectedSameToken)) {
    lastReconnectAt = Date.now();
    if (socket.connected) {
      socket.disconnect();
    }
    socket.connect();
  }
  return socket;
};

export const updateSocketAuthToken = (token) => {
  if (socket && token) {
    reconnectSocket(token);
  }
};

if (typeof window !== 'undefined') {
  window.addEventListener('auth_token_refreshed', (event) => {
    const detail = event?.detail || {};
    if (!detail.token) return;
    const currentPath = window.location.pathname || '';
    const activePortal = currentPath.startsWith('/teacher')
      ? 'teacher'
      : currentPath.startsWith('/parent')
        ? 'parent'
        : currentPath.startsWith('/student')
          ? 'student'
          : 'admin';
    if (detail.portal === activePortal) {
      updateSocketAuthToken(detail.token);
    }
  });
}

/**
 * Get active auth token based on current portal path or stored token
 */
export const getActiveAuthToken = () => {
  if (typeof window === 'undefined') return null;
  const currentPath = window.location.pathname || '';

  if (currentPath.startsWith('/parent')) {
    return localStorage.getItem('parent_token');
  }
  if (currentPath.startsWith('/teacher')) {
    return localStorage.getItem('teacher_token');
  }
  if (currentPath.startsWith('/student')) {
    return localStorage.getItem('student_token');
  }
  if (currentPath.startsWith('/admin')) {
    return localStorage.getItem('admin_token') || localStorage.getItem('token');
  }
  return (
    localStorage.getItem('admin_token') ||
    localStorage.getItem('token') ||
    localStorage.getItem('teacher_token') ||
    localStorage.getItem('parent_token') ||
    localStorage.getItem('student_token')
  );
};

/**
 * Initialize and connect Socket.IO client
 */
export const connectSocket = () => {
  const token = getActiveAuthToken();
  const currentPath = typeof window !== 'undefined' ? window.location.pathname || '' : '';
  const effectiveToken = token || (currentPath.startsWith('/admin') ? 'cookie_session' : null);
  if (!effectiveToken) return null;

  if (socket && socket.connected) {
    if (socket.auth?.token !== effectiveToken) {
      socket.auth = { token: effectiveToken };
      socket.disconnect();
      socket.connect();
    }
    return socket;
  }

  // If socket exists but disconnected, reconnect
  if (socket) {
    socket.auth = { token: effectiveToken };
    socket.connect();
    return socket;
  }

  const serverUrl = getServerBaseUrl();

  socket = io(serverUrl, {
    auth: { token: effectiveToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    withCredentials: true,
  });

  socket.on('connect', () => {
    // Connected to server
  });

  socket.on('connect_error', (error) => {
    console.warn('[Socket Connection Warning]:', error.message);
  });

  return socket;
};

/**
 * Get the current socket instance
 */
export const getSocket = () => {
  if (!socket || !socket.connected) {
    return connectSocket();
  }
  return socket;
};

/**
 * Disconnect socket
 */
export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

/**
 * Send real-time message via socket with fallback callback
 */
export const emitSendMessage = (payload, callback) => {
  const s = getSocket();
  if (s && s.connected) {
    let responded = false;
    const timer = setTimeout(() => {
      if (!responded) {
        responded = true;
        if (typeof callback === 'function') {
          callback({ success: false, error: 'Socket response timed out after 5 seconds' });
        }
      }
    }, 5000);

    try {
      s.emit('send_message', payload, (response) => {
        if (!responded) {
          responded = true;
          clearTimeout(timer);
          if (typeof callback === 'function') {
            callback(response);
          }
        }
      });
    } catch (err) {
      if (!responded) {
        responded = true;
        clearTimeout(timer);
        if (typeof callback === 'function') {
          callback({ success: false, error: err.message });
        }
      }
    }
  } else if (typeof callback === 'function') {
    callback({ success: false, error: 'Socket not connected' });
  }
};

/**
 * Emit typing status
 */
export const emitTyping = (receiverId, receiverRole) => {
  const s = getSocket();
  if (s && s.connected) {
    s.emit('typing', { receiverId, receiverRole });
  }
};

/**
 * Emit stop typing status
 */
export const emitStopTyping = (receiverId, receiverRole) => {
  const s = getSocket();
  if (s && s.connected) {
    s.emit('stop_typing', { receiverId, receiverRole });
  }
};

/**
 * Emit mark as read
 */
export const emitMarkRead = (senderId, senderRole, callback) => {
  const s = getSocket();
  if (s && s.connected) {
    s.emit('mark_read', { senderId, senderRole }, callback);
  } else if (typeof callback === 'function') {
    callback({ success: false });
  }
};
