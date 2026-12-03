import { apiFetch } from './fetch.config';

export const fetchParentChildLibraryOverviewApi = async (studentId) => {
  const qs = studentId ? `?student_id=${encodeURIComponent(studentId)}` : '';
  return await apiFetch(`/parent/library/overview${qs}`);
};
