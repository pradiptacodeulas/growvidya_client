import { apiFetch } from './fetch.config';

/**
 * Super Admin Organization Dashboard API
 */
export const fetchSuperAdminDashboardApi = async (branchId = null) => {
  const query = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : '';
  return await apiFetch(`/admin/super-admin/dashboard${query}`);
};

/**
 * Super Admin Branches Performance Matrix API
 */
export const fetchSuperAdminBranchesApi = async () => {
  return await apiFetch('/admin/super-admin/branches');
};

/**
 * Super Admin Branch Drill-down Details API
 */
export const fetchSuperAdminBranchDetailsApi = async (branchId, params = {}) => {
  const searchParams = new URLSearchParams();
  if (params?.teachersPage) searchParams.set('teachersPage', String(params.teachersPage));
  if (params?.teachersLimit) searchParams.set('teachersLimit', String(params.teachersLimit));
  const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
  return await apiFetch(`/admin/super-admin/branches/${branchId}${query}`);
};

/**
 * Super Admin Branch Assigned Faculty (Server-Side Paginated) API
 */
export const fetchSuperAdminBranchTeachersApi = async (branchId, { page = 1, limit = 10 } = {}) => {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  }).toString();
  return await apiFetch(`/admin/super-admin/branches/${branchId}/teachers?${query}`);
};

/**
 * Super Admin Storage Analytics API
 */
export const fetchSuperAdminStorageApi = async () => {
  return await apiFetch('/admin/super-admin/storage');
};

/**
 * Super Admin Subscription & Limits API
 */
export const fetchSuperAdminSubscriptionApi = async () => {
  return await apiFetch('/admin/super-admin/subscription');
};
