import apiClient from './axios.config';
import { sortExamsDesc, sortDropdownDesc } from '../utils/dropdownSort.util';

const toQueryString = (params = {}) => {
  const searchParams = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      searchParams.set(key, String(val));
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
};

export const fetchStudentDashboardApi = async () => {
  return apiClient.get('/student/portal/dashboard');
};

export const fetchStudentProfileApi = async () => {
  return apiClient.get('/student/portal/profile');
};

export const updateStudentProfileApi = async (profileData) => {
  return apiClient.put('/student/portal/profile', profileData);
};

export const fetchStudentAttendanceApi = async (month, year, extraParams = {}) => {
  const query = toQueryString({
    month,
    year,
    ...extraParams,
  });
  return apiClient.get(`/student/portal/attendance${query}`);
};

export const fetchStudentTimetableApi = async () => {
  return apiClient.get('/student/portal/timetable');
};

export const fetchStudentExamResultsApi = async (params = {}) => {
  const res = await apiClient.get(`/student/portal/exam-results${toQueryString(params)}`);
  if (Array.isArray(res?.data?.data)) {
    res.data.data = sortExamsDesc(res.data.data);
  } else if (Array.isArray(res?.data?.data?.items)) {
    res.data.data.items = sortExamsDesc(res.data.data.items);
  } else if (Array.isArray(res?.data)) {
    res.data = sortExamsDesc(res.data);
  }
  return res;
};

export const fetchStudentSyllabusApi = async (params = {}) => {
  return apiClient.get(`/student/portal/syllabus${toQueryString(params)}`);
};

export const fetchStudentSyllabusByIdApi = async (id) => {
  return apiClient.get(`/student/portal/syllabus/${id}`);
};

export const fetchStudentStudyMaterialsApi = async (params = {}) => {
  return apiClient.get(`/student/portal/study-materials${toQueryString(params)}`);
};

export const fetchStudentMaterialTypesApi = async () => {
  return apiClient.get('/student/portal/material-types');
};

export const fetchStudentTransportApi = async () => {
  return apiClient.get('/student/portal/transport');
};

export const fetchStudentHostelApi = async () => {
  return apiClient.get('/student/portal/hostel');
};

export const fetchStudentNoticesApi = async (params = {}) => {
  return apiClient.get(`/student/portal/notices${toQueryString(params)}`);
};

export const fetchStudentHolidaysApi = async (params = {}) => {
  const res = await apiClient.get(`/student/portal/holidays${toQueryString(params)}`);
  return res.data;
};

export const fetchStudentHolidayByIdApi = async (id) => {
  return apiClient.get(`/student/portal/holidays/${id}`);
};

export const fetchStudentAssignmentsApi = async (params = {}) => {
  const res = await apiClient.get(`/student/portal/assignments${toQueryString(params)}`);
  if (Array.isArray(res?.data?.data)) {
    res.data.data = sortDropdownDesc(res.data.data, ['due_date', 'id']);
  } else if (Array.isArray(res?.data?.data?.items)) {
    res.data.data.items = sortDropdownDesc(res.data.data.items, ['due_date', 'id']);
  } else if (Array.isArray(res?.data)) {
    res.data = sortDropdownDesc(res.data, ['due_date', 'id']);
  }
  return res;
};

export const fetchStudentAssignmentForAttemptApi = async (id) => {
  return apiClient.get(`/student/portal/assignments/${id}/attempt`);
};

export const submitStudentAssignmentAttemptApi = async (id, data) => {
  return apiClient.post(`/student/portal/assignments/${id}/submit`, data);
};

export const fetchStudentAssignmentResultApi = async (id) => {
  return apiClient.get(`/student/portal/assignments/${id}/result`);
};
