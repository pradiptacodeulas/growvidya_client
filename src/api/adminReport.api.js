import apiClient from './axios.config';
import {
  sortAcademicYearsDesc,
  sortClassesDesc,
  sortSectionsDesc,
  sortDropdownDesc,
} from '../utils/dropdownSort.util';

/**
 * Fetches dropdown options (academic years, shifts, classes, sections) for report filters
 */
export const getAcademicReportOptionsApi = async (params = {}) => {
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const finalParams = {
    ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
    ...params,
  };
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
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const finalParams = {
    ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
    ...params,
  };
  const response = await apiClient.get('/admin/reports/academic-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches filter options (academic years, classes, sections, promotion statuses) for Promotion Report
 */
export const getPromotionReportOptionsApi = async (params = {}) => {
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const finalParams = {
    ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
    ...params,
  };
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
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const finalParams = {
    ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
    ...params,
  };
  const response = await apiClient.get('/admin/reports/promotion-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches Monthly Attendance Report for Students, Teachers, or Staff
 */
export const getAttendanceReportApi = async (params = {}) => {
  const response = await apiClient.get('/admin/reports/attendance-report', { params });
  return response.data;
};

/**
 * Fetches Calendar Events (School Events, Holidays, Exams)
 */
export const getCalendarEventsApi = async (params = {}) => {
  const response = await apiClient.get('/admin/reports/calendar-events', { params });
  return response.data;
};

/**
 * Fetches Fee Collection, Invoices & Defaulters Report
 */
export const getFeeReportApi = async (params = {}) => {
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const finalParams = {
    ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
    ...params,
  };
  const response = await apiClient.get('/admin/reports/fee-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches dropdown options (academic years, exams, classes, sections) for Exam Report
 */
export const getExamReportOptionsApi = async (params = {}) => {
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const finalParams = {
    ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
    ...params,
  };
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
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const finalParams = {
    ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
    ...params,
  };
  const response = await apiClient.get('/admin/reports/exam-report', { params: finalParams });
  return response.data;
};

/**
 * Fetches Payroll & Salary Payout Report
 */
export const getPayrollReportApi = async (params = {}) => {
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
  const finalParams = {
    ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
    ...params,
  };
  const response = await apiClient.get('/admin/reports/payroll-report', { params: finalParams });
  return response.data;
};
