import axios from 'axios';
import { apiFetch } from './fetch.config';
import {
  parsePositiveBranchId,
  shouldAttachAdminBranchHeader,
} from '../utils/branchHeader.util';

const CSV_API_BASE_URL = import.meta.env.VITE_CSV_API_BASE_URL;

const getAdminAuthHeaders = () => {
  if (typeof window === 'undefined') return {};
  const token = localStorage.getItem('admin_token') || localStorage.getItem('token');
  const activeBranch = shouldAttachAdminBranchHeader('/admin/students/csv')
    ? parsePositiveBranchId(localStorage.getItem('active_branch_id'))
    : null;
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(activeBranch ? { 'X-Branch-Id': String(activeBranch) } : {}),
  };
};

export const fetchStudentsApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/admin/students${query ? `?${query}` : ''}`);
};

export const fetchStudentByIdApi = async (id) => await apiFetch(`/admin/students/${id}`);
export const createStudentApi = async (data) => await apiFetch('/admin/students', { method: 'POST', body: JSON.stringify(data) });
export const updateStudentApi = async (id, data) => await apiFetch(`/admin/students/${id}`, { method: 'PUT', body: JSON.stringify(data) });
export const addStudentActivityApi = async (id, data) =>
  await apiFetch(`/admin/students/${id}/activity`, {
    method: 'POST',
    body: JSON.stringify({
      date: data?.date,
      activity_description: data?.activity_description,
      ...(data?.activity_image !== undefined ? { activity_image: data.activity_image } : {}),
      ...(data?.notify_parents !== undefined ? { notify_parents: data.notify_parents } : {}),
    }),
  });

export const addBulkStudentActivitiesApi = async (data) =>
  await apiFetch('/admin/students/activities/bulk', {
    method: 'POST',
    body: JSON.stringify({
      ...(data?.class_id ? { class_id: data.class_id } : {}),
      ...(data?.section_id ? { section_id: data.section_id } : {}),
      ...(data?.student_id ? { student_id: data.student_id } : {}),
      date: data?.date,
      activity_description: data?.activity_description,
      ...(data?.activity_image !== undefined ? { activity_image: data.activity_image } : {}),
      ...(data?.notify_parents !== undefined ? { notify_parents: data.notify_parents } : {}),
    }),
  });

export const fetchStudentActivitiesListApi = async (params = {}) => {
  const cleanParams = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      cleanParams[k] = v;
    }
  });
  const query = new URLSearchParams(cleanParams).toString();
  return await apiFetch(`/admin/students/activities/list${query ? `?${query}` : ''}`);
};

export const updateStudentActivityApi = async (activityId, data) =>
  await apiFetch(`/admin/students/activity/${activityId}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });

export const deleteStudentActivityApi = async (activityId, options = {}) => {
  const query = options?.scope === 'batch' ? '?scope=batch' : '';
  return await apiFetch(`/admin/students/activity/${activityId}${query}`, { method: 'DELETE' });
};

export const promoteStudentsApi = async (data) =>
  await apiFetch('/admin/students/promote', {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const fetchPromotionTargetStatusApi = async (params = {}) => {
  const cleanParams = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      cleanParams[k] = v;
    }
  });
  const query = new URLSearchParams(cleanParams).toString();
  return await apiFetch(`/admin/students/promotion-target-status${query ? `?${query}` : ''}`);
};

/**
 * Download Student Excel/CSV upload template from CSV server
 */
export const downloadStudentTemplateApi = async () => {
  const response = await axios.get(`${CSV_API_BASE_URL}/admin/students/csv/template.xlsx`, {
    headers: getAdminAuthHeaders(),
    responseType: 'blob',
    withCredentials: true,
  });
  return response.data;
};

/**
 * Upload Student Excel/CSV file to CSV server
 */
export const uploadStudentsCsvApi = async (formData) => {
  const response = await axios.post(`${CSV_API_BASE_URL}/admin/students/csv/upload`, formData, {
    headers: {
      ...getAdminAuthHeaders(),
    },
    withCredentials: true,
  });
  return response.data;
};

/**
 * Download Failed Student records CSV from CSV server
 */
export const downloadFailedStudentsCsvApi = async (batchId) => {
  const cleanBatchId = String(batchId || '').replace(/\.csv$/i, '').trim();
  const url = cleanBatchId
    ? `${CSV_API_BASE_URL}/admin/students/csv/failed-download/${cleanBatchId}`
    : `${CSV_API_BASE_URL}/admin/students/csv/failed-download`;
  const response = await axios.get(url, {
    headers: getAdminAuthHeaders(),
    responseType: 'blob',
    withCredentials: true,
  });
  return response.data;
};

const adminStudentApi = {
  getAllStudents: fetchStudentsApi,
  getStudentById: fetchStudentByIdApi,
  createStudent: createStudentApi,
  updateStudent: updateStudentApi,
  addStudentActivity: addStudentActivityApi,
  addBulkStudentActivities: addBulkStudentActivitiesApi,
  fetchStudentActivitiesList: fetchStudentActivitiesListApi,
  updateStudentActivity: updateStudentActivityApi,
  deleteStudentActivity: deleteStudentActivityApi,
  downloadStudentTemplate: downloadStudentTemplateApi,
  uploadStudentsCsv: uploadStudentsCsvApi,
  downloadFailedStudentsCsv: downloadFailedStudentsCsvApi,
};

export default adminStudentApi;
