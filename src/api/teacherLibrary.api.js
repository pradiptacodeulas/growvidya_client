import { apiFetch } from './fetch.config';

export const fetchTeacherLibraryOverviewApi = async (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/library/overview${qs ? `?${qs}` : ''}`);
};

export const teacherSelfRenewLoanApi = async (circulationId) =>
  await apiFetch(`/teacher/library/circulations/${circulationId}/renew`, {
    method: 'PUT',
  });

export const createTeacherReservationApi = async (data) =>
  await apiFetch('/teacher/library/reservations', {
    method: 'POST',
    body: JSON.stringify(data),
  });
