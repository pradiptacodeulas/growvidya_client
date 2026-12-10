/**
 * Dynamic Contact Classification & Filter Helpers for Growvidya Chat
 *
 * All filter tabs are computed directly from the live contacts returned by
 * GET /api/v1/messages/contacts — no hardcoded role lists or dummy fallbacks.
 */

const ADMIN_ROLE_PATTERN = /\b(super\s*admin|admin|administrator|principal|branch\s*head|director)\b/i;

/**
 * Determine whether a `user_master` contact represents a school Admin role
 * versus a custom Staff role (e.g. Accountant, Librarian, Receptionist).
 */
export function isAdminDisplayRole(label, adminType) {
  if (Number(adminType) === 1) return true;
  const text = String(label || '').trim();
  if (!text) return true;
  return ADMIN_ROLE_PATTERN.test(text);
}

/**
 * Classify a chat contact into its normalized user-type bucket:
 * 'admin' | 'staff' | 'teacher' | 'parent' | 'student'
 */
export function getContactUserCategory(contact) {
  const role = String(contact?.role || '').trim().toLowerCase();
  if (role === 'teacher') return 'teacher';
  if (role === 'parent') return 'parent';
  if (role === 'student') return 'student';

  // Contacts from user_master arrive with role === 'admin' and a dynamic role_name/designation
  const displayLabel = String(contact?.role_name || contact?.designation || '').trim();
  return isAdminDisplayRole(displayLabel, contact?.admin_type) ? 'admin' : 'staff';
}

const USER_CATEGORY_ORDER = [
  { key: 'admin', label: 'Admins' },
  { key: 'staff', label: 'Staff' },
  { key: 'teacher', label: 'Teachers' },
  { key: 'parent', label: 'Parents' },
  { key: 'student', label: 'Students' },
];

/**
 * Build dynamic filter tabs from the live contact array.
 * Only user categories that actually exist in `contacts` are included so users
 * never see irrelevant or empty tabs.
 *
 * @param {Array} contacts
 * @returns {Array<{ key: string, label: string, count: number, unreadCount: number }>}
 */
export function buildDynamicChatFilterTabs(contacts = []) {
  const list = Array.isArray(contacts) ? contacts : [];
  const stats = new Map();
  let unreadConversations = 0;
  let totalUnreadMessages = 0;

  for (const contact of list) {
    const category = getContactUserCategory(contact);
    const unread = Number(contact?.unread_count || contact?.unread || 0);
    if (unread > 0) {
      unreadConversations += 1;
      totalUnreadMessages += unread;
    }

    const current = stats.get(category) || { count: 0, unreadCount: 0 };
    current.count += 1;
    current.unreadCount += unread;
    stats.set(category, current);
  }

  const tabs = [
    {
      key: 'all',
      label: 'All',
      count: list.length,
      unreadCount: totalUnreadMessages,
    },
  ];

  // Add each user category dynamically only when at least one contact of that type exists
  for (const meta of USER_CATEGORY_ORDER) {
    const bucket = stats.get(meta.key);
    if (bucket && bucket.count > 0) {
      tabs.push({
        key: meta.key,
        label: meta.label,
        count: bucket.count,
        unreadCount: bucket.unreadCount,
      });
    }
  }

  // Always include an Unread quick-filter when contacts exist
  if (list.length > 0) {
    tabs.push({
      key: 'unread',
      label: 'Unread',
      count: unreadConversations,
      unreadCount: totalUnreadMessages,
    });
  }

  return tabs;
}

/**
 * Evaluate whether a contact matches the active user-type/unread filter and search query.
 */
export function matchesChatFilter(contact, activeFilter = 'all', searchTerm = '') {
  if (!contact) return false;

  if (activeFilter === 'unread') {
    if (Number(contact.unread_count || contact.unread || 0) <= 0) return false;
  } else if (activeFilter && activeFilter !== 'all') {
    if (getContactUserCategory(contact) !== activeFilter) return false;
  }

  const q = String(searchTerm || '').trim().toLowerCase();
  if (!q) return true;

  const searchableFields = [
    contact.name,
    contact.email,
    contact.phone,
    contact.code,
    contact.child_name,
    contact.class_name,
    contact.section_name,
    contact.role,
    contact.role_name,
    contact.designation,
    contact.subject_name,
  ];

  return searchableFields.some((field) => String(field || '').toLowerCase().includes(q));
}
