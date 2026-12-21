import apiClient from './axios.config';
import {
  sortAcademicYearsDesc,
  sortClassesDesc,
  sortSectionsDesc,
  sortDropdownDesc,
} from '../utils/dropdownSort.util';
import {
  parsePositiveBranchId,
  shouldAttachAdminBranchHeader,
} from '../utils/branchHeader.util';

const withValidatedBranchParam = (params = {}) => {
  const cleanParams = { ...params };
  const hasExplicitBranch =
    cleanParams.branch_id !== undefined || cleanParams.branchId !== undefined;
  if (hasExplicitBranch) {
    const raw = cleanParams.branch_id ?? cleanParams.branchId;
    delete cleanParams.branch_id;
    delete cleanParams.branchId;
    const parsed = parsePositiveBranchId(raw);
    if (parsed) {
      cleanParams.branch_id = parsed;
    }
    return cleanParams;
  }

  delete cleanParams.branch_id;
  delete cleanParams.branchId;

  const activeBranchId =
    typeof window !== 'undefined' && shouldAttachAdminBranchHeader('/admin/reports')
      ? parsePositiveBranchId(localStorage.getItem('active_branch_id'))
      : null;

  return {
    ...(activeBranchId ? { branch_id: activeBranchId } : {}),
    ...cleanParams,
  };
};

/**
 * Fetches dropdown options (academic years, shifts, classes, sections) for report filters
 */
export const getAcademicReportOptionsApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/options', { params: finalParams });
  if (response?.data?.data) {
    if (Array.isArray(response.data.data.academicYears)) {
      response.data.data.academicYears = sortAcademicYearsDesc(response.data.data.academicYears);
    }
    if (Array.isArray(response.data.data.shifts)) {
      response.data.data.shifts = sortDropdownDesc(response.data.data.shifts, 'shift_name');
    }
    if (Array.isArray(response.data.data.classes)) {
      response.data.data.classes = sortClassesDesc(response.data.data.classes);
    }
    if (Array.isArray(response.data.data.sections)) {
      response.data.data.sections = sortSectionsDesc(response.data.data.sections);
    }
  }
  return response.data;
};

// Shared alias used by AttendanceReport
export const getClassReportOptionsApi = getAcademicReportOptionsApi;

/**
 * Fetches unified Academic Report students and summary metadata
 */
export const getAcademicReportApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/academic-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches filter options (academic years, classes, sections, promotion statuses) for Promotion Report
 */
export const getPromotionReportOptionsApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/promotion-report/options', { params: finalParams });
  if (response?.data?.data) {
    if (Array.isArray(response.data.data.academicYears)) {
      response.data.data.academicYears = sortAcademicYearsDesc(response.data.data.academicYears);
    }
    if (Array.isArray(response.data.data.classes)) {
      response.data.data.classes = sortClassesDesc(response.data.data.classes);
    }
    if (Array.isArray(response.data.data.sections)) {
      response.data.data.sections = sortSectionsDesc(response.data.data.sections);
    }
  }
  return response.data;
};

/**
 * Fetches Promoted & Graduated Students Report records and summary metadata
 */
export const getPromotionReportApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/promotion-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches Monthly Attendance Report for Students, Teachers, or Staff
 */
export const getAttendanceReportApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/attendance-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches Calendar Events (School Events, Holidays, Exams)
 */
export const getCalendarEventsApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/calendar-events', { params: finalParams });
  return response.data;
};

/**
 * Fetches Fee Collection, Invoices & Defaulters Report
 */
export const getFeeReportApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/fee-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches dropdown options (academic years, exams, classes, sections) for Exam Report
 */
export const getExamReportOptionsApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/exam-report/options', { params: finalParams });
  if (response?.data?.data) {
    if (Array.isArray(response.data.data.academicYears)) {
      response.data.data.academicYears = sortAcademicYearsDesc(response.data.data.academicYears);
    }
    if (Array.isArray(response.data.data.classes)) {
      response.data.data.classes = sortClassesDesc(response.data.data.classes);
    }
    if (Array.isArray(response.data.data.sections)) {
      response.data.data.sections = sortSectionsDesc(response.data.data.sections);
    }
  }
  return response.data;
};

/**
 * Fetches Exam Result & Analytics Report
 */
export const getExamReportApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/exam-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches Payroll & Salary Payout Report
 */
export const getPayrollReportApi = async (params = {}) => {
  const finalParams = withValidatedBranchParam(params);
  const response = await apiClient.get('/admin/reports/payroll-report', { params: finalParams });
  return response.data;
};
