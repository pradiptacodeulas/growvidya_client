import apiClient from './axios.config';
import { sortDropdownDesc } from '../utils/dropdownSort.util';
import {
  parsePositiveBranchId,
  shouldAttachAdminBranchHeader,
} from '../utils/branchHeader.util';

const resolveValidatedAdminBranchId = () => {
  if (typeof window === 'undefined' || !shouldAttachAdminBranchHeader('/admin/leaves')) {
    return null;
  }
  return parsePositiveBranchId(localStorage.getItem('active_branch_id'));
};

const normalizeBranchQueryParams = (params = {}) => {
  const queryParams = {};
  if (typeof params === 'object' && params !== null) {
    Object.assign(queryParams, params);
  } else if (params !== undefined && params !== null && params !== '') {
    const parsed = parsePositiveBranchId(params);
    if (parsed) {
      queryParams.branch_id = parsed;
      return queryParams;
    }
  }

  if (
    Object.prototype.hasOwnProperty.call(queryParams, 'branch_id') ||
    Object.prototype.hasOwnProperty.call(queryParams, 'branchId')
  ) {
    const raw = queryParams.branch_id ?? queryParams.branchId;
    delete queryParams.branch_id;
    delete queryParams.branchId;
    const parsed = parsePositiveBranchId(raw);
    if (parsed) queryParams.branch_id = parsed;
    return queryParams;
  }

  const activeBranch = resolveValidatedAdminBranchId();
  if (activeBranch) {
    queryParams.branch_id = activeBranch;
  }
  return queryParams;
};

const attachValidatedBranchToPayload = (data = {}) => {
  const payload = { ...data };
  if (payload.branch_id === undefined && payload.branchId === undefined) {
    const activeBranch = resolveValidatedAdminBranchId();
    if (activeBranch) {
      payload.branch_id = activeBranch;
    }
  } else {
    const raw = payload.branch_id ?? payload.branchId;
    const parsed = parsePositiveBranchId(raw);
    if (parsed) {
      payload.branch_id = parsed;
    } else if (payload.branch_id !== null) {
      delete payload.branch_id;
    }
    delete payload.branchId;
  }
  return payload;
};

/**
 * Fetch all applied leaves with optional filters (name, role, date, status)
 */
export const fetchAllLeavesApi = async (params = {}) => {
  const queryParams = normalizeBranchQueryParams(params);
  const response = await apiClient.get('/admin/leaves', { params: queryParams });
  return response.data;
};

/**
 * Fetch leave details by ID
 */
export const fetchLeaveByIdApi = async (id) => {
  const response = await apiClient.get(`/admin/leaves/details/${id}`);
  return response.data;
};

/**
 * Apply for a new leave
 */
export const createLeaveApi = async (data) => {
  const payload = attachValidatedBranchToPayload(data);
  const response = await apiClient.post('/admin/leaves', payload);
  return response.data;
};

/**
 * Update overall leave status (1=Pending, 2=Approved, 3=Rejected)
 */
export const updateLeaveStatusApi = async (id, status) => {
  const response = await apiClient.put(`/admin/leaves/${id}/status`, { status });
  return response.data;
};

/**
 * Update single leave date status
 */
export const updateLeaveDateStatusApi = async (dateId, status) => {
  const response = await apiClient.put(`/admin/leaves/date/${dateId}/status`, { status });
  return response.data;
};

/**
 * Soft delete leave application (sets status = 4)
 */
export const deleteLeaveApi = async (id) => {
  const response = await apiClient.delete(`/admin/leaves/${id}`);
  return response.data;
};

/**
 * Fetch master leave types
 */
export const fetchLeaveTypesApi = async (params = {}) => {
  const queryParams = normalizeBranchQueryParams(params);
  const response = await apiClient.get('/admin/leaves/types', { params: queryParams });
  const data = response.data;
  if (Array.isArray(data?.leaveTypes)) data.leaveTypes = sortDropdownDesc(data.leaveTypes);
  if (Array.isArray(data?.data?.types)) data.data.types = sortDropdownDesc(data.data.types);
  if (Array.isArray(data?.data)) data.data = sortDropdownDesc(data.data);
  return data;
};

/**
 * Fetch a single master leave type by ID
 */
export const fetchLeaveTypeByIdApi = async (id) => {
  const response = await apiClient.get(`/admin/leaves/types/${id}`);
  return response.data;
};

/**
 * Create a new master leave type
 */
export const createLeaveTypeApi = async (data) => {
  const payload = attachValidatedBranchToPayload(data);
  const response = await apiClient.post('/admin/leaves/types', payload);
  return response.data;
};

/**
 * Update a master leave type
 */
export const updateLeaveTypeApi = async (id, data) => {
  const payload = attachValidatedBranchToPayload(data);
  const response = await apiClient.put(`/admin/leaves/types/${id}`, payload);
  return response.data;
};

/**
 * Delete a master leave type
 */
export const deleteLeaveTypeApi = async (id) => {
  const response = await apiClient.delete(`/admin/leaves/types/${id}`);
  return response.data;
};

export const fetchStaffByRoleApi = async (role, params = {}) => {
  const queryParams = normalizeBranchQueryParams(params);
  const response = await apiClient.get(`/admin/leaves/staff/${role}`, { params: queryParams });
  const isStaffActive = (st) => {
    if (!st) return false;
    if (st.status === undefined || st.status === null) return true;
    const statusNum = Number(st.status);
    return statusNum === 1 && statusNum !== 4 && statusNum !== 2 && statusNum !== 0;
  };
  if (Array.isArray(response?.data?.staff)) {
    response.data.staff = sortDropdownDesc(response.data.staff.filter(isStaffActive));
  } else if (Array.isArray(response?.data?.data)) {
    response.data.data = sortDropdownDesc(response.data.data.filter(isStaffActive));
  } else if (Array.isArray(response?.data)) {
    response.data = sortDropdownDesc(response.data.filter(isStaffActive));
  }
  return response.data;
};
