import { apiFetch } from './fetch.config';

export const fetchStudentLibraryOverviewApi = async (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return await apiFetch(`/student/library/overview${qs ? `?${qs}` : ''}`);
};

export const studentSelfRenewLoanApi = async (circulationId) =>
  await apiFetch(`/student/library/circulations/${circulationId}/renew`, {
    method: 'PUT',
  });

export const createStudentReservationApi = async (data) =>
  await apiFetch('/student/library/reservations', {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const fetchParentChildLibraryOverviewApi = async (studentId) => {
  const qs = studentId ? `?student_id=${encodeURIComponent(studentId)}` : '';
  return await apiFetch(`/parent/library/overview${qs}`);
};
