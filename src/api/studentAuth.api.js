import apiClient from './axios.config';

export const studentLoginApi = async (credentials) => {
  return apiClient.post('/student/auth/login', {
    ...credentials,
    rememberMe: Boolean(credentials?.rememberMe),
  });
};

export const requestStudentPasscodeApi = async (identifier, schoolId = null) => {
  return apiClient.post('/student/auth/request-passcode', {
    identifier,
    ...(schoolId ? { schoolId, school_id: schoolId } : {}),
  });
};

export const verifyStudentPasscodeApi = async (identifier, passcode, rememberMe = false, schoolId = null) => {
  return apiClient.post('/student/auth/verify-passcode', {
    identifier,
    passcode,
    rememberMe: Boolean(rememberMe),
    ...(schoolId ? { schoolId, school_id: schoolId } : {}),
  });
};

export const requestStudentForgotPasswordOtpApi = async (identifier, schoolId = null) => {
  const response = await apiClient.post('/student/auth/forgot-password/request-otp', {
    identifier,
    ...(schoolId ? { schoolId, school_id: schoolId } : {}),
  });
  return response.data;
};

export const verifyStudentForgotPasswordOtpApi = async (identifier, otp, schoolId = null) => {
  const response = await apiClient.post('/student/auth/forgot-password/verify-otp', {
    identifier,
    otp,
    ...(schoolId ? { schoolId, school_id: schoolId } : {}),
  });
  return response.data;
};

export const refreshStudentSessionApi = async () => {
  return apiClient.post('/student/auth/refresh', {}, { _skipAuthRefresh: true });
};

export const resetStudentPasswordApi = async ({ resetToken, newPassword, confirmPassword }) => {
  const response = await apiClient.post('/student/auth/forgot-password/reset', {
    resetToken,
    newPassword,
    confirmPassword,
  });
  return response.data;
};

export const getStudentProfileApi = async () => {
  return apiClient.get('/student/auth/me');
};

export const requestStudentChangePasswordOtpApi = async (data = {}) => {
  return apiClient.post('/student/auth/change-password/request-otp', {
    ...data,
    oldPassword: data.oldPassword || data.currentPassword,
    currentPassword: data.currentPassword || data.oldPassword,
  });
};

export const changeStudentPasswordApi = async (data) => {
  return apiClient.post('/student/auth/change-password', {
    ...data,
    oldPassword: data.oldPassword || data.currentPassword,
    currentPassword: data.currentPassword || data.oldPassword,
  });
};

export const studentLogoutApi = async () => {
  return apiClient.post('/student/auth/logout');
};
