import { apiFetch } from './fetch.config';

export const fetchStudentLibraryOverviewApi = async (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return await apiFetch(`/student/library/overview${qs ? `?${qs}` : ''}`);
};

export const fetchParentChildLibraryOverviewApi = async (studentId) => {
  const qs = studentId ? `?student_id=${encodeURIComponent(studentId)}` : '';
  return await apiFetch(`/parent/library/overview${qs}`);
};
