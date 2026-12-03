import { apiFetch } from './fetch.config';

export const fetchStudentLibraryOverviewApi = async (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return await apiFetch(`/student/library/overview${qs ? `?${qs}` : ''}`);
};
