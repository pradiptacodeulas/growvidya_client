import axiosInstance from './axios.config';
import { parsePositiveBranchId } from '../utils/branchHeader.util';

// ================= NOTICE API =================
export const fetchNoticesApi = async (params = {}) => {
  const response = await axiosInstance.get('/admin/announcement/notices', { params });
  return response.data;
};

export const fetchNoticeByIdApi = async (id) => {
  const response = await axiosInstance.get(`/admin/announcement/notices/${id}`);
  return response.data;
};

export const createNoticeApi = async (data) => {
  const response = await axiosInstance.post('/admin/announcement/notices', data);
  return response.data;
};

export const updateNoticeApi = async (id, data) => {
  const response = await axiosInstance.put(`/admin/announcement/notices/${id}`, data);
  return response.data;
};

export const deleteNoticeApi = async (id) => {
  const response = await axiosInstance.delete(`/admin/announcement/notices/${id}`);
  return response.data;
};

export const searchAnnouncementUsersApi = async (query = '', role = '', branchId = null) => {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (role) params.set('role', role);
  if (branchId === 'all') {
    params.set('branch_id', 'all');
  } else {
    const parsedBranchId = parsePositiveBranchId(branchId);
    if (parsedBranchId) {
      params.set('branch_id', String(parsedBranchId));
    }
  }
  const qs = params.toString();
  const response = await axiosInstance.get(`/admin/announcement/search-users${qs ? `?${qs}` : ''}`);
  return response.data;
};

// ================= EVENT API =================
export const fetchEventsApi = async (params = {}) => {
  const response = await axiosInstance.get('/admin/announcement/events', { params });
  return response.data;
};

export const fetchEventByIdApi = async (id) => {
  const response = await axiosInstance.get(`/admin/announcement/events/${id}`);
  return response.data;
};

export const createEventApi = async (data) => {
  const response = await axiosInstance.post('/admin/announcement/events', data);
  return response.data;
};

export const updateEventApi = async (id, data) => {
  const response = await axiosInstance.put(`/admin/announcement/events/${id}`, data);
  return response.data;
};

export const deleteEventApi = async (id) => {
  const response = await axiosInstance.delete(`/admin/announcement/events/${id}`);
  return response.data;
};

// ================= HOLIDAY API =================
export const fetchHolidaysApi = async (params = {}) => {
  const response = await axiosInstance.get('/admin/announcement/holidays', { params });
  return response.data;
};

export const fetchHolidayByIdApi = async (id) => {
  const response = await axiosInstance.get(`/admin/announcement/holidays/${id}`);
  return response.data;
};

export const createHolidayApi = async (data) => {
  const response = await axiosInstance.post('/admin/announcement/holidays', data);
  return response.data;
};

export const updateHolidayApi = async (id, data) => {
  const response = await axiosInstance.put(`/admin/announcement/holidays/${id}`, data);
  return response.data;
};

export const deleteHolidayApi = async (id) => {
  const response = await axiosInstance.delete(`/admin/announcement/holidays/${id}`);
  return response.data;
};

export default {
  fetchNoticesApi,
  fetchNoticeByIdApi,
  createNoticeApi,
  updateNoticeApi,
  deleteNoticeApi,
  fetchEventsApi,
  fetchEventByIdApi,
  createEventApi,
  updateEventApi,
  deleteEventApi,
  fetchHolidaysApi,
  fetchHolidayByIdApi,
  createHolidayApi,
  updateHolidayApi,
  deleteHolidayApi,
};
