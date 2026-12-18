import apiClient from './axios.config';

export const adminLoginApi = async (credentials) => {
  const response = await apiClient.post('/admin/auth/login', credentials);
  return response.data;
};

export const requestAdminOtpApi = async (identifier) => {
  const response = await apiClient.post('/admin/auth/request-otp', { identifier, email: identifier });
  return response.data;
};

export const verifyAdminOtpApi = async (identifier, otp, rememberMe = false) => {
  const response = await apiClient.post('/admin/auth/verify-otp', {
    identifier,
    email: identifier,
    otp,
    rememberMe: Boolean(rememberMe),
  });
  return response.data;
};

export const requestAdminForgotPasswordOtpApi = async (email) => {
  const response = await apiClient.post('/admin/auth/forgot-password/request-otp', { email, identifier: email });
  return response.data;
};

export const verifyAdminForgotPasswordOtpApi = async (email, otp) => {
  const response = await apiClient.post('/admin/auth/forgot-password/verify-otp', { email, identifier: email, otp });
  return response.data;
};

export const resetAdminPasswordApi = async ({ resetToken, newPassword, confirmPassword }) => {
  const response = await apiClient.post('/admin/auth/forgot-password/reset', {
    resetToken,
    newPassword,
    confirmPassword,
  });
  return response.data;
};

export const getAdminProfileApi = async () => {
  const response = await apiClient.get('/admin/auth/me');
  return response.data;
};

export const getAdminFullProfileApi = async () => {
  const response = await apiClient.get('/admin/auth/profile');
  return response.data;
};

export const requestAdminProfileOtpApi = async (data = {}) => {
  const response = await apiClient.post('/admin/auth/profile/request-otp', data);
  return response.data;
};

export const requestAdminEmailChangeOtpApi = async (newEmail) => {
  const response = await apiClient.post('/admin/auth/profile/email-change/request-otp', {
    new_email: newEmail,
    email: newEmail,
  });
  return response.data;
};

export const verifyAdminEmailChangeOtpApi = async (newEmail, otp) => {
  const response = await apiClient.post('/admin/auth/profile/email-change/verify-otp', {
    new_email: newEmail,
    email: newEmail,
    otp,
  });
  return response.data;
};

export const updateAdminProfileApi = async (data) => {
  const response = await apiClient.put('/admin/auth/profile', data);
  return response.data;
};

export const refreshAdminSessionApi = async () => {
  const response = await apiClient.post('/admin/auth/refresh');
  return response.data;
};

export const adminLogoutApi = async () => {
  const response = await apiClient.post('/admin/auth/logout');
  return response.data;
};

export const exchangeHandoverTokenApi = async (token) => {
  const response = await apiClient.post('/saas/auth/exchange-handover', { token });
  return response.data;
};
