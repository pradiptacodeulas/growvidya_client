import { apiFetch } from './fetch.config';

export const fetchTeacherLibraryOverviewApi = async () => {
  return await apiFetch('/teacher/library/overview');
};
