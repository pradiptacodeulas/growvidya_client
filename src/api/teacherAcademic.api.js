import { apiFetch } from './fetch.config';
import csvClient from './csv.config';
import {
  sortClassesDesc,
  sortSectionsDesc,
  sortSubjectsDesc,
} from '../utils/dropdownSort.util';

/**
 * Dedicated Teacher Academic API client
 * All endpoints target /teacher/academics/*
 */

// Classes
export const fetchTeacherClassesApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  const res = await apiFetch(`/teacher/academics/classes${query ? `?${query}` : ''}`);
  if (Array.isArray(res)) return sortClassesDesc(res);
  if (Array.isArray(res?.data)) res.data = sortClassesDesc(res.data);
  if (Array.isArray(res?.data?.classes)) res.data.classes = sortClassesDesc(res.data.classes);
  if (Array.isArray(res?.classes)) res.classes = sortClassesDesc(res.classes);
  return res;
};

export const fetchTeacherClassByIdApi = async (id) =>
  await apiFetch(`/teacher/academics/classes/${id}`);

// Shifts
export const fetchTeacherShiftsApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/academics/shifts${query ? `?${query}` : ''}`);
};

// Sections
export const fetchTeacherSectionsApi = async (paramsOrClassId = null) => {
  let queryString = '';
  if (typeof paramsOrClassId === 'object' && paramsOrClassId !== null) {
    const q = new URLSearchParams();
    if (paramsOrClassId.classId || paramsOrClassId.class_id) {
      q.append('classId', paramsOrClassId.classId || paramsOrClassId.class_id);
    }
    if (paramsOrClassId.branch_id || paramsOrClassId.branchId) {
      q.append('branch_id', paramsOrClassId.branch_id || paramsOrClassId.branchId);
    }
    queryString = q.toString() ? `?${q.toString()}` : '';
  } else if (paramsOrClassId) {
    queryString = `?classId=${paramsOrClassId}`;
  }
  const res = await apiFetch(`/teacher/academics/sections${queryString}`);
  if (Array.isArray(res)) return sortSectionsDesc(res);
  if (Array.isArray(res?.data)) res.data = sortSectionsDesc(res.data);
  if (Array.isArray(res?.data?.sections)) res.data.sections = sortSectionsDesc(res.data.sections);
  if (Array.isArray(res?.sections)) res.sections = sortSectionsDesc(res.sections);
  return res;
};

export const fetchTeacherSectionByIdApi = async (id) =>
  await apiFetch(`/teacher/academics/sections/detail/${id}`);

// Subjects
export const fetchTeacherSubjectsApi = async (params = {}) => {
  let queryString = '';
  if (typeof params === 'object' && params !== null) {
    const q = new URLSearchParams();
    if (params.classId || params.class_id) q.append('classId', params.classId || params.class_id);
    if (params.branch_id || params.branchId) q.append('branch_id', params.branch_id || params.branchId);
    queryString = q.toString() ? `?${q.toString()}` : '';
  } else if (params) {
    queryString = `?classId=${params}`;
  }
  const res = await apiFetch(`/teacher/academics/subjects${queryString}`);
  if (Array.isArray(res)) return sortSubjectsDesc(res);
  if (Array.isArray(res?.data)) res.data = sortSubjectsDesc(res.data);
  if (Array.isArray(res?.data?.subjects)) res.data.subjects = sortSubjectsDesc(res.data.subjects);
  if (Array.isArray(res?.subjects)) res.subjects = sortSubjectsDesc(res.subjects);
  return res;
};

export const fetchTeacherSubjectByIdApi = async (id) =>
  await apiFetch(`/teacher/academics/subjects/${id}`);

// Routine / Timetable & Days
export const fetchTeacherDaysApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/academics/days${query ? `?${query}` : ''}`);
};

export const fetchTeacherRoutineApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/academics/routine${query ? `?${query}` : ''}`);
};

// Syllabus
export const fetchTeacherSyllabusApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/academics/syllabus${query ? `?${query}` : ''}`);
};

export const fetchTeacherSyllabusByIdApi = async (id) =>
  await apiFetch(`/teacher/academics/syllabus/${id}`);

export const createTeacherSyllabusApi = async (data) =>
  await apiFetch('/teacher/academics/syllabus', {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const updateTeacherSyllabusApi = async (id, data) =>
  await apiFetch(`/teacher/academics/syllabus/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });

export const updateTeacherSyllabusStatusApi = async (id, status) => {
  return await apiFetch(`/teacher/academics/syllabus/${id}/status`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
  });
};

export const deleteTeacherSyllabusApi = async (id) =>
  await apiFetch(`/teacher/academics/syllabus/${id}`, {
    method: 'DELETE',
  });

// Assignments
export const fetchTeacherAssignmentsApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/academics/assignments${query ? `?${query}` : ''}`);
};

export const fetchTeacherAssignmentByIdApi = async (id) =>
  await apiFetch(`/teacher/academics/assignments/${id}`);

export const createTeacherAssignmentApi = async (data) =>
  await apiFetch('/teacher/academics/assignments', { method: 'POST', body: JSON.stringify(data) });

export const updateTeacherAssignmentApi = async (id, data) =>
  await apiFetch(`/teacher/academics/assignments/${id}`, { method: 'PUT', body: JSON.stringify(data) });

export const deleteTeacherAssignmentApi = async (id) =>
  await apiFetch(`/teacher/academics/assignments/${id}`, { method: 'DELETE' });

export const publishTeacherAssignmentApi = async (id) =>
  await apiFetch(`/teacher/academics/assignments/${id}/publish`, { method: 'POST' });

export const fetchTeacherAssignmentQuestionsApi = async (id) =>
  await apiFetch(`/teacher/academics/assignments/${id}/questions`);

export const fetchTeacherAssignmentSubmissionsApi = async (id) =>
  await apiFetch(`/teacher/academics/assignments/${id}/submissions`);

export const fetchTeacherStudentAssignmentSubmissionDetailApi = async (assignmentId, studentId) =>
  await apiFetch(`/teacher/academics/assignments/${assignmentId}/submissions/${studentId}`);

export const evaluateTeacherStudentAssignmentSubmissionApi = async (assignmentId, studentId, data) =>
  await apiFetch(`/teacher/academics/assignments/${assignmentId}/submissions/${studentId}/evaluate`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });

export const fetchTeacherStudentPerformanceApi = async (studentId) =>
  await apiFetch(`/teacher/academics/students/${studentId}/performance`);

export const fetchTeacherAssignmentTypesApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/academics/assignment-types${query ? `?${query}` : ''}`);
};

export const downloadTeacherAssignmentQuestionsTemplateApi = async () => {
  const res = await csvClient.get('/teacher/academics/assignments/questions/template.xlsx', {
    responseType: 'blob',
  });
  return res.data;
};

export const parseTeacherAssignmentQuestionsExcelApi = async (formData) => {
  const res = await csvClient.post('/teacher/academics/assignments/questions/parse-excel', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

// Study Materials
export const fetchTeacherStudyMaterialsApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/academics/study-materials${query ? `?${query}` : ''}`);
};

export const fetchTeacherStudyMaterialByIdApi = async (id) =>
  await apiFetch(`/teacher/academics/study-materials/${id}`);

export const createTeacherStudyMaterialApi = async (data) =>
  await apiFetch('/teacher/academics/study-materials', { method: 'POST', body: JSON.stringify(data) });

export const updateTeacherStudyMaterialApi = async (id, data) =>
  await apiFetch(`/teacher/academics/study-materials/${id}`, { method: 'PUT', body: JSON.stringify(data) });

export const toggleTeacherStudyMaterialStatusApi = async (id) =>
  await apiFetch(`/teacher/academics/study-materials/toggle_status/${id}`, { method: 'POST' });

export const deleteTeacherStudyMaterialApi = async (id) =>
  await apiFetch(`/teacher/academics/study-materials/${id}`, { method: 'DELETE' });

// Material Types
export const fetchTeacherMaterialTypesApi = async (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return await apiFetch(`/teacher/academics/material-types${query ? `?${query}` : ''}`);
};

export const createTeacherMaterialTypeApi = async (data) =>
  await apiFetch('/teacher/academics/material-types', { method: 'POST', body: JSON.stringify(data) });

export const updateTeacherMaterialTypeApi = async (id, data) =>
  await apiFetch(`/teacher/academics/material-types/${id}`, { method: 'PUT', body: JSON.stringify(data) });

export const deleteTeacherMaterialTypeApi = async (id) =>
  await apiFetch(`/teacher/academics/material-types/${id}`, { method: 'DELETE' });

// Academic Years
export const fetchTeacherAcademicYearsApi = async () =>
  await apiFetch('/teacher/academics/years');

export default {
  fetchTeacherShiftsApi,
  fetchTeacherClassesApi,
  fetchTeacherClassByIdApi,
  fetchTeacherSectionsApi,
  fetchTeacherSectionByIdApi,
  fetchTeacherSubjectsApi,
  fetchTeacherSubjectByIdApi,
  fetchTeacherRoutineApi,
  fetchTeacherSyllabusApi,
  fetchTeacherSyllabusByIdApi,
  createTeacherSyllabusApi,
  updateTeacherSyllabusApi,
  updateTeacherSyllabusStatusApi,
  deleteTeacherSyllabusApi,
  fetchTeacherAssignmentsApi,
  fetchTeacherAssignmentByIdApi,
  createTeacherAssignmentApi,
  updateTeacherAssignmentApi,
  deleteTeacherAssignmentApi,
  publishTeacherAssignmentApi,
  fetchTeacherAssignmentQuestionsApi,
  fetchTeacherAssignmentSubmissionsApi,
  fetchTeacherStudentAssignmentSubmissionDetailApi,
  evaluateTeacherStudentAssignmentSubmissionApi,
  fetchTeacherStudentPerformanceApi,
  fetchTeacherAssignmentTypesApi,
  downloadTeacherAssignmentQuestionsTemplateApi,
  parseTeacherAssignmentQuestionsExcelApi,
  fetchTeacherStudyMaterialsApi,
  fetchTeacherStudyMaterialByIdApi,
  createTeacherStudyMaterialApi,
  updateTeacherStudyMaterialApi,
  toggleTeacherStudyMaterialStatusApi,
  deleteTeacherStudyMaterialApi,
  fetchTeacherMaterialTypesApi,
  createTeacherMaterialTypeApi,
  updateTeacherMaterialTypeApi,
  deleteTeacherMaterialTypeApi,
  fetchTeacherAcademicYearsApi,
};
