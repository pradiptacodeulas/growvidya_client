const NON_ADMIN_PATH_PREFIXES = [
  '/teacher',
  '/parent',
  '/student',
  '/login',
  '/account',
  '/portal',
  '/pricing',
  '/plans',
  '/register',
  '/subscribe',
  '/auth',
  '/configure',
  '/staff/login',
  '/staffaccount',
  '/admin/login',
];

const NON_BRANCH_API_PREFIXES = [
  '/public',
  '/v1/public',
  '/saas',
  '/v1/saas',
  '/teacher',
  '/v1/teacher',
  '/parent',
  '/v1/parent',
  '/student',
  '/v1/student',
];

const NON_BRANCH_API_SUBSTRINGS = [
  '/teacheraccount',
  '/parentaccount',
  '/parentchild',
  '/studentaccount',
  '/login',
  '/register',
  '/verify-otp',
  '/verify-passcode',
  '/request-otp',
  '/request-passcode',
  '/forgot-password',
  '/set-initial-password',
  '/exchange-handover',
];

/**
 * Parse a raw branch ID into a positive integer, or null if invalid / 'all'.
 */
export const parsePositiveBranchId = (raw) => {
  if (
    raw === undefined ||
    raw === null ||
    raw === '' ||
    raw === 'all' ||
    raw === 'null' ||
    raw === 'undefined'
  ) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

/**
 * Returns true only when the browser pathname is an authenticated Admin Portal route.
 */
export const isAdminPortalPath = (pathname) => {
  const path = String(
    pathname !== undefined
      ? pathname
      : typeof window !== 'undefined'
        ? window.location.pathname || ''
        : ''
  ).toLowerCase();

  if (!path || path === '/') return false;
  if (NON_ADMIN_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return false;
  }
  return (
    path.startsWith('/admin') ||
    path.startsWith('/records/') ||
    path.startsWith('/dev/records/')
  );
};

/**
 * Returns true when an API URL is a public, auth/login, SaaS, or non-admin portal endpoint
 * that must never receive Admin's X-Branch-Id header.
 */
export const isNonBranchApiUrl = (rawUrl = '') => {
  const cleanUrl = String(rawUrl || '')
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/api/i, '')
    .toLowerCase();

  if (!cleanUrl) return false;
  if (NON_BRANCH_API_PREFIXES.some((prefix) => cleanUrl.startsWith(prefix))) {
    return true;
  }
  return NON_BRANCH_API_SUBSTRINGS.some((segment) => cleanUrl.includes(segment));
};

/**
 * Strictly determines whether Admin's X-Branch-Id header should be attached to an outgoing request.
 */
export const shouldAttachAdminBranchHeader = (url = '', pathname) => {
  if (typeof window === 'undefined') return false;
  if (!isAdminPortalPath(pathname)) return false;
  if (isNonBranchApiUrl(url)) return false;
  return true;
};

/**
 * Reads the validated Admin X-Branch-Id header value (positive integer string, or null when unset).
 */
export const getAdminBranchHeaderValue = () => {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem('active_branch_id');
  const parsed = parsePositiveBranchId(stored);
  return parsed ? String(parsed) : null;
};

/**
 * Resolves the X-Portal-Type header for non-admin portals based on browser pathname.
 */
export const getPortalTypeHeader = (pathname) => {
  const path = String(
    pathname !== undefined
      ? pathname
      : typeof window !== 'undefined'
        ? window.location.pathname || ''
        : ''
  ).toLowerCase();

  if (path.startsWith('/teacher')) return 'TeacherPortal';
  if (path.startsWith('/parent')) return 'ParentPortal';
  if (path.startsWith('/student')) return 'StudentPortal';
  return null;
};

const STATIC_NON_ID_SEGMENTS = new Set([
  'add',
  'add_student',
  'add_teacher',
  'create',
  'new',
  'list',
  'form',
  'activities',
  'promote',
  'assign',
  'apply',
  'types',
  'approve',
  'approved',
  'dashboard',
  'collect',
  'components',
  'structures',
  'allocations',
  'invoices',
  'payments',
  'receipts',
  'history',
  'edit',
  'profile',
  'configure',
  'payment-success',
  'payment-failed',
  'generate-marksheet',
  'salary-history',
  'settings',
  'branches',
  'no-dues',
  'reports',
  'audits',
  'fines',
  'acquisitions',
  'reservations',
  'members',
  'circulation',
  'catalog',
  'copies',
  'racks',
  'libraries',
  'policies',
  'publishers',
  'authors',
  'categories',
]);

const isEntityIdSegment = (segment) => {
  if (!segment) return false;
  const trimmed = String(segment).trim();
  if (!trimmed || STATIC_NON_ID_SEGMENTS.has(trimmed.toLowerCase())) {
    return false;
  }
  if (/^\d+$/.test(trimmed)) return true;
  try {
    const decoded = atob(decodeURIComponent(trimmed));
    if (/^\d+$/.test(decoded)) return true;
  } catch {
    // Not a Base64-encoded numeric ID
  }
  return false;
};

const LIBRARY_DETAIL_REDIRECTS = {
  library: '/admin/library/libraries',
  rack: '/admin/library/racks',
  book: '/admin/library/catalog',
  copy: '/admin/library/catalog',
  category: '/admin/library/categories',
  author: '/admin/library/authors',
  publisher: '/admin/library/publishers',
  policy: '/admin/library/policies',
  circulation: '/admin/library/circulation',
  member: '/admin/library/members',
  vendor: '/admin/library/acquisitions',
  acquisition: '/admin/library/acquisitions',
  fine: '/admin/library/fines',
  audit: '/admin/library/audits',
};

/**
 * Resolves a safe module parent list route when switching branches from an entity detail/edit route
 * so Branch A's record ID is never re-requested under Branch B.
 */
export const getBranchSwitchRedirectPath = (rawPathname = '') => {
  const pathname = String(rawPathname || '').replace(/\/+$/, '');
  if (!pathname.startsWith('/admin/')) return null;

  // Library entity detail/view routes
  const libraryDetailMatch = pathname.match(/^\/admin\/library\/details\/([^/]+)\/[^/]+$/i);
  if (libraryDetailMatch) {
    const entityType = libraryDetailMatch[1].toLowerCase();
    return LIBRARY_DETAIL_REDIRECTS[entityType] || '/admin/library/catalog';
  }
  if (/^\/admin\/library\/audits\/view\/[^/]+$/i.test(pathname)) {
    return '/admin/library/audits';
  }
  const libraryGenericDetailMatch = pathname.match(/^\/admin\/library\/([^/]+)\/([^/]+)$/i);
  if (libraryGenericDetailMatch && isEntityIdSegment(libraryGenericDetailMatch[2])) {
    return `/admin/library/${libraryGenericDetailMatch[1]}`;
  }

  // Super Admin branch detail view
  if (/^\/admin\/super-admin\/branches\/[^/]+$/i.test(pathname)) {
    return '/admin/super-admin/dashboard';
  }

  // Inventory item/kit edit routes
  if (/^\/admin\/inventory\/items\/edit\/[^/]+$/i.test(pathname)) {
    return '/admin/inventory/masters';
  }
  if (/^\/admin\/inventory\/kits\/edit\/[^/]+$/i.test(pathname)) {
    return '/admin/inventory/kits';
  }

  // Hostel edit/form routes
  if (
    /^\/admin\/hostel\/(?:edit|hostelList\/form)\/[^/]+$/i.test(pathname) ||
    /^\/admin\/hostels\/(?:edit|form)\/[^/]+$/i.test(pathname)
  ) {
    return '/admin/hostel/list';
  }
  if (
    /^\/admin\/(?:hostel\/rooms|hostel\/hostelRooms|hostel-rooms)\/(?:edit|form)\/[^/]+$/i.test(
      pathname
    )
  ) {
    return '/admin/hostel/rooms';
  }

  // Academic nested class/section/assignment routes
  if (/^\/admin\/academics?\/routines?\/(?:section|list)\/.+$/i.test(pathname)) {
    return '/admin/academics/routine';
  }
  if (
    /^\/admin\/academics?\/assignments?\/(?:section|subject|viewAssignment|submissions|addForm|editForm)\/.+$/i.test(
      pathname
    )
  ) {
    return '/admin/academics/assignments';
  }

  // Records marksheet detail routes
  if (/^\/admin\/records\/marksheet\/(?:viewResult|view-result)\/.+$/i.test(pathname)) {
    return '/admin/records/marksheet';
  }

  // Fees receipt / invoice / structure detail & edit routes
  if (/^\/admin\/(?:fees|feesmanagement)\/(?:payments\/receipt|receipts)\/[^/]+$/i.test(pathname)) {
    return '/admin/fees/payments';
  }
  if (/^\/admin\/(?:fees|feesmanagement)\/invoices\/(?:view\/)?[^/]+$/i.test(pathname)) {
    const lastSeg = pathname.split('/').pop();
    if (pathname.includes('/view/') || isEntityIdSegment(lastSeg)) {
      return '/admin/fees/invoices';
    }
  }
  if (/^\/admin\/(?:fees|feesmanagement)\/structures\/edit\/[^/]+$/i.test(pathname)) {
    return '/admin/fees/structures';
  }

  // Payroll beneficiary edit routes
  if (
    /^\/admin\/payroll\/(?:beneficiaries|beneficiary|beneficiarysalary)\/edit\/[^/]+$/i.test(
      pathname
    )
  ) {
    return '/admin/payroll/beneficiaries';
  }

  // Leave detail / status / assign edit routes
  if (/^\/admin\/leaves\/assign\/(?:edit|form)\/[^/]+$/i.test(pathname)) {
    return '/admin/leaves/assign';
  }
  if (/^\/admin\/leaves\/(?:details|status)\/[^/]+$/i.test(pathname)) {
    return '/admin/leaves';
  }

  // Announcements (notices, events, holidays) view/edit/form/:id
  if (/^\/admin\/(?:announcement\/notices?|notices?)\/(?:view|edit|form)\/[^/]+$/i.test(pathname)) {
    return '/admin/announcement/notice';
  }
  if (/^\/admin\/(?:announcement\/events?|events?)\/(?:view|edit|form)\/[^/]+$/i.test(pathname)) {
    return '/admin/announcement/event';
  }
  if (/^\/admin\/(?:announcement\/holidays?|holidays?)\/(?:view|edit|form)\/[^/]+$/i.test(pathname)) {
    return '/admin/announcement/holiday';
  }

  // Explicit /edit/, /edit_student/, /edit_teacher/, /details/, /view/, /form/:id routes
  const actionMatch = pathname.match(
    /^(\/admin\/.+?)\/(?:edit|edit_student|edit_teacher|details|view|form)\/[^/]+$/i
  );
  if (actionMatch && actionMatch[1]) {
    const parentPath = actionMatch[1];
    return parentPath === '/admin' ? '/admin/dashboard' : parentPath;
  }

  // Direct entity detail routes ending in a numeric or Base64 ID
  const segments = pathname.split('/').filter(Boolean);
  const lastSegment = segments[segments.length - 1];
  if (segments.length >= 3 && isEntityIdSegment(lastSegment)) {
    const parentSegments = segments.slice(0, -1);
    const parentPath = `/${parentSegments.join('/')}`;
    return parentPath === '/admin' ? '/admin/dashboard' : parentPath;
  }

  return null;
};
