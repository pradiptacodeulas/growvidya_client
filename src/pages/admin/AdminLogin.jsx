import React, { useState, useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  loginAdmin,
  loginAdminWithOtp,
  logoutAdmin,
  clearAuthError,
  resetAdminAuthState,
  clearAdminSessionStorage,
} from '../../store/slices/authSlice';
import {
  requestAdminOtpApi,
  requestAdminForgotPasswordOtpApi,
  verifyAdminForgotPasswordOtpApi,
  resetAdminPasswordApi,
} from '../../api/adminAuth.api';
import { toast } from '../../utils/toast';
import LoadingScreen from '../../components/common/LoadingScreen';
import PublicFooter from '../../components/common/PublicFooter';
import logoDark from '../../assets/logo_dark.png';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+]?[\d\s\-()]{7,15}$/;

const AdminLogin = ({ portalMode = 'admin' }) => {
  const isStaffPortal = portalMode === 'staff';
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const registeredFromQuery = !isStaffPortal && searchParams.get('registered') === '1';
  const emailFromQuery = !isStaffPortal ? searchParams.get('email') : '';

  // Mode: 'otp' (default), 'password', or 'forgot'
  const [authMethod, setAuthMethod] = useState('otp');
  // OTP flow step: 1 (Identifier) or 2 (6-digit OTP)
  const [step, setStep] = useState(1);

  const [email, setEmail] = useState((!isStaffPortal && location.state?.registeredEmail) || emailFromQuery || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [pendingApprovalMsg, setPendingApprovalMsg] = useState(null);
  const [missingEmailWarning, setMissingEmailWarning] = useState(null);

  // OTP states
  const [otp, setOtp] = useState('');
  const [maskedIdentifier, setMaskedIdentifier] = useState('');
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Forgot Password states (Step 1: Email -> Step 2: Verify OTP -> Step 3: Set New Password)
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotOtp, setForgotOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);

  const dispatch = useDispatch();
  const { user, isAuthenticated, loading, checkingAuth, error } = useSelector((state) => state.auth);

  const incomingRegisteredEmail = !isStaffPortal
    ? (location.state?.registeredEmail || emailFromQuery || '').trim().toLowerCase()
    : '';
  const isFreshRegistrationArrival = Boolean(
    !isStaffPortal &&
      (registeredFromQuery ||
        location.state?.registrationSuccess ||
        incomingRegisteredEmail)
  );

  // Reset transient form state when switching between Admin Login and Staff Login
  useEffect(() => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('post_logout_login_path');
    }
    setAuthMethod('otp');
    setStep(1);
    setOtp('');
    setPassword('');
    setRememberMe(false);
    setForgotStep(1);
    setForgotOtp('');
    setResetToken('');
    setPendingApprovalMsg(null);
    setMissingEmailWarning(null);
  }, [portalMode]);

  // If arriving directly from a new school registration while an older school's admin session is still present, clear ONLY the stale admin session
  useEffect(() => {
    if (!isFreshRegistrationArrival) return;
    const currentEmail = (user?.email || '').trim().toLowerCase();
    const hasMismatch = !incomingRegisteredEmail || !currentEmail || currentEmail !== incomingRegisteredEmail;
    if (hasMismatch && (localStorage.getItem('admin_token') || isAuthenticated || user || checkingAuth)) {
      clearAdminSessionStorage();
      dispatch(resetAdminAuthState());
      dispatch(logoutAdmin());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFreshRegistrationArrival, incomingRegisteredEmail]);

  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;

  // Cooldown countdown timer
  useEffect(() => {
    let timer;
    if (resendCooldown > 0) {
      timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      dispatch(clearAuthError());
    }
  }, [error, dispatch]);

  const checkIsMultiBranchSuperAdmin = (u) => {
    if (!u) return false;
    const regType = String(u.registrationType || u.registration_type || '').toLowerCase();
    const isAdmin = Boolean(
      u.isSuperAdmin ||
      Number(u.adminType || u.admin_type) === 1 ||
      String(u.roleName || u.role_name || '').toLowerCase() === 'super admin'
    );
    return regType === 'multiple' && isAdmin;
  };

  const redirectAuthenticatedAdmin = (loggedUser) => {
    if (loggedUser?.isExpired) {
      window.location.href = '/admin/subscription';
    } else if (checkIsMultiBranchSuperAdmin(loggedUser)) {
      window.location.href = '/admin/super-admin/dashboard';
    } else {
      window.location.href = '/admin/dashboard';
    }
  };

  const isMismatchWithRegisteredEmail = Boolean(
    isFreshRegistrationArrival &&
      (!user?.email ||
        (incomingRegisteredEmail && user.email.trim().toLowerCase() !== incomingRegisteredEmail))
  );

  useEffect(() => {
    if (token && isAuthenticated && user && !isMismatchWithRegisteredEmail) {
      redirectAuthenticatedAdmin(user);
    }
  }, [token, isAuthenticated, user, isMismatchWithRegisteredEmail]);

  if (token && !isMismatchWithRegisteredEmail && (checkingAuth || (isAuthenticated && user))) {
    return <LoadingScreen message="Checking session..." />;
  }

  const validateIdentifierField = (val) => {
    const clean = String(val || '').trim();
    if (!clean) {
      toast.warning(
        isStaffPortal
          ? 'Please enter your registered email address or Staff ID.'
          : 'Please enter your registered email address.'
      );
      return null;
    }

    if (isStaffPortal) {
      if (EMAIL_REGEX.test(clean)) return clean;
      if (PHONE_REGEX.test(clean)) {
        toast.warning('Phone number login is not supported. Please enter your registered email address or Staff ID.');
        return null;
      }
      if (clean.includes('@')) {
        toast.warning('Please enter a valid registered email address or Staff ID.');
        return null;
      }
      return clean;
    }

    if (!EMAIL_REGEX.test(clean)) {
      toast.warning('Please enter a valid email address. Phone number login is not supported.');
      return null;
    }
    return clean;
  };

  // Step 1: Request 6-Digit Sign-In OTP
  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanIdent = validateIdentifierField(email);
    if (!cleanIdent) return;

    setRequestingOtp(true);
    setMissingEmailWarning(null);
    try {
      const res = await requestAdminOtpApi(cleanIdent);
      const resData = res.data || res || {};

      setPendingApprovalMsg(null);
      setMaskedIdentifier(resData.maskedIdentifier || cleanIdent);
      setOtp('');
      setStep(2);
      setResendCooldown(30);
      toast.success(res.message || '6-digit OTP sent to your registered email address!');
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        (isStaffPortal
          ? 'Failed to send OTP. Please check your email address or Staff ID.'
          : 'Failed to send OTP. Please check your email address.');
      const isEmailMissing = Boolean(
        err.response?.data?.errors?.emailMissing ||
          errMsg.toLowerCase().includes('no valid email address')
      );
      if (isStaffPortal && isEmailMissing) {
        setMissingEmailWarning(errMsg);
      }
      if (errMsg.toLowerCase().includes('pending') || errMsg.toLowerCase().includes('approval')) {
        setPendingApprovalMsg(errMsg);
      } else {
        setPendingApprovalMsg(null);
      }
      toast.error(errMsg);
    } finally {
      setRequestingOtp(false);
    }
  };

  // Step 2: Verify 6-Digit OTP & Sign In
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const cleanIdent = validateIdentifierField(email);
    if (!cleanIdent) return;

    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      toast.warning('Please enter the full 6-digit OTP.');
      return;
    }

    const res = await dispatch(
      loginAdminWithOtp({ identifier: cleanIdent, otp: cleanOtp, rememberMe })
    );
    if (loginAdminWithOtp.fulfilled.match(res)) {
      setPendingApprovalMsg(null);
      toast.success('Signed in successfully!');
      redirectAuthenticatedAdmin(res.payload?.user);
    } else {
      const errMsg = typeof res.payload === 'string' ? res.payload : (res.payload?.message || '');
      if (errMsg.toLowerCase().includes('pending') || errMsg.toLowerCase().includes('approval')) {
        setPendingApprovalMsg(errMsg);
      } else {
        setPendingApprovalMsg(null);
      }
    }
  };

  // Password-based Sign In
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    const cleanIdent = validateIdentifierField(email);
    if (!cleanIdent) return;
    if (!password.trim()) {
      toast.warning('Please enter your password.');
      return;
    }
    const res = await dispatch(
      loginAdmin({ email: cleanIdent, identifier: cleanIdent, password, rememberMe })
    );
    if (loginAdmin.fulfilled.match(res)) {
      setPendingApprovalMsg(null);
      toast.success('Signed in successfully!');
      redirectAuthenticatedAdmin(res.payload?.user);
    } else {
      const errMsg = typeof res.payload === 'string' ? res.payload : (res.payload?.message || '');
      if (errMsg.toLowerCase().includes('pending') || errMsg.toLowerCase().includes('approval')) {
        setPendingApprovalMsg(errMsg);
      } else {
        setPendingApprovalMsg(null);
      }
    }
  };

  // Forgot Password Step 1: Request Reset OTP
  const handleRequestForgotOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanIdent = validateIdentifierField(email);
    if (!cleanIdent) return;

    setForgotLoading(true);
    setMissingEmailWarning(null);
    try {
      const res = await requestAdminForgotPasswordOtpApi(cleanIdent);
      const resData = res.data || res || {};
      setMaskedIdentifier(resData.maskedIdentifier || cleanIdent);
      setForgotOtp('');
      setForgotStep(2);
      setResendCooldown(30);
      toast.success(res.message || 'Password reset OTP sent to your registered email!');
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Failed to send password reset OTP.';
      const isEmailMissing = Boolean(
        err.response?.data?.errors?.emailMissing ||
          errMsg.toLowerCase().includes('no valid email address')
      );
      if (isStaffPortal && isEmailMissing) {
        setMissingEmailWarning(errMsg);
      }
      toast.error(errMsg);
    } finally {
      setForgotLoading(false);
    }
  };

  // Forgot Password Step 2: Verify Reset OTP
  const handleVerifyForgotOtp = async (e) => {
    e.preventDefault();
    const cleanIdent = validateIdentifierField(email);
    if (!cleanIdent) return;

    const cleanOtp = forgotOtp.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      toast.warning('Please enter the full 6-digit OTP.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await verifyAdminForgotPasswordOtpApi(cleanIdent, cleanOtp);
      const resData = res.data || res || {};
      setResetToken(resData.resetToken || '');
      setNewPassword('');
      setConfirmPassword('');
      setForgotStep(3);
      toast.success(res.message || 'OTP verified! Please set your new password.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Invalid or expired OTP.');
    } finally {
      setForgotLoading(false);
    }
  };

  // Forgot Password Step 3: Save New Password
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!newPassword.trim() || newPassword.trim().length < 6) {
      toast.warning('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      toast.warning('New password and confirm password do not match.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await resetAdminPasswordApi({
        resetToken,
        newPassword: newPassword.trim(),
        confirmPassword: confirmPassword.trim(),
      });
      toast.success(res.message || 'Password reset successfully! Please sign in.');
      setPassword('');
      setResetToken('');
      setForgotStep(1);
      setAuthMethod('password');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to reset password.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="main-wrapper bg-light min-vh-100 d-flex flex-column pt-3 pt-md-4 pb-4">
      <div className="container">
        <div className="row justify-content-center text-center mb-4 mb-md-5">
          <div className="col-12 col-md-8 col-lg-6">
            <div className="mb-2 mt-3 mt-md-4 pt-2">
              <img
                src={logoDark}
                className="img-fluid"
                alt="Growvidya Logo"
                style={{
                  maxHeight: '145px',
                  maxWidth: '100%',
                  height: 'auto',
                  objectFit: 'contain',
                }}
              />
            </div>
          </div>
        </div>

        <div className="row justify-content-center pt-4 pt-md-5">
          <div className="col-12 col-sm-10 col-md-8 col-lg-5 mx-auto">
            <div className="card auth-form-card rounded-4 w-100">
                <div className="card-body p-4 p-md-5">
                  {!isStaffPortal && (location.state?.registrationSuccess || registeredFromQuery) && (
                    <div className="alert alert-success d-flex align-items-center mb-4 py-2 px-3 small">
                      <i className="ti ti-circle-check fs-5 me-2"></i>
                      <div>
                        <strong>Registration Complete!</strong> Your school and Super Admin account have been created. Please sign in below.
                      </div>
                    </div>
                  )}
                  {pendingApprovalMsg && (
                    <div className="alert alert-warning border-warning d-flex align-items-start mb-4 py-2 px-3 small bg-warning-subtle">
                      <i className="ti ti-clock-hour-4 fs-5 text-warning-emphasis me-2 mt-1 flex-shrink-0"></i>
                      <div>
                        <strong className="d-block text-dark mb-1">Plan Approval Pending</strong>
                        <span className="text-secondary">{pendingApprovalMsg}</span>
                      </div>
                    </div>
                  )}
                  {isStaffPortal && missingEmailWarning && (
                    <div className="alert alert-warning border-warning d-flex align-items-start mb-4 py-2 px-3 small bg-warning-subtle">
                      <i className="ti ti-mail-off fs-5 text-warning-emphasis me-2 mt-1 flex-shrink-0"></i>
                      <div>
                        <strong className="d-block text-dark mb-1">No Registered Email Found</strong>
                        <span className="text-secondary d-block mb-1">{missingEmailWarning}</span>
                        {authMethod !== 'password' && (
                          <button
                            type="button"
                            className="btn btn-link p-0 text-decoration-none fw-semibold small"
                            onClick={() => {
                              setAuthMethod('password');
                              setStep(1);
                              setMissingEmailWarning(null);
                            }}
                          >
                            Sign in with Password instead
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="text-center mb-4">
                    <h3 className="fw-bold mb-0">
                      {authMethod === 'forgot'
                        ? isStaffPortal
                          ? 'Reset Staff Password'
                          : 'Reset Admin Password'
                        : isStaffPortal
                          ? 'Staff Login'
                          : 'Admin Login'}
                    </h3>
                    {((authMethod === 'otp' && step === 2) || authMethod === 'forgot') && (
                      <p className="text-muted small mt-1 mb-0">
                        {authMethod === 'otp'
                          ? `Enter the 6-digit OTP sent to ${maskedIdentifier || email}.`
                          : forgotStep === 1
                            ? isStaffPortal
                              ? 'Enter your registered email address or Staff ID to receive a password reset OTP.'
                              : 'Enter your registered email address to receive a password reset OTP.'
                            : forgotStep === 2
                              ? `Enter the 6-digit OTP sent to ${maskedIdentifier || email}.`
                              : isStaffPortal
                                ? 'Create a strong new password for your Staff account.'
                                : 'Create a strong new password for your Admin account.'}
                      </p>
                    )}
                  </div>

                  {/* =================================================== */}
                  {/* OTP AUTHENTICATION FLOW                             */}
                  {/* =================================================== */}
                  {authMethod === 'otp' && (
                    <>
                      {step === 1 ? (
                        <form onSubmit={handleRequestOtp}>
                          <div className="mb-3">
                            <label className="form-label small fw-semibold text-dark">
                              {isStaffPortal ? 'Email Address or Staff ID' : 'Email Address'}{' '}
                              <span className="text-danger">*</span>
                            </label>
                            <div className="input-group input-group-lg">
                              <span className="input-group-text bg-light border-end-0 fs-5">
                                <i className={isStaffPortal ? 'ti ti-id-badge-2 text-muted' : 'ti ti-mail text-muted'}></i>
                              </span>
                              <input
                                type={isStaffPortal ? 'text' : 'email'}
                                name="email"
                                id="email"
                                className="form-control border-start-0 ps-0 fs-6 py-2"
                                placeholder={
                                  isStaffPortal
                                    ? 'Enter registered email or Staff ID'
                                    : 'Enter registered email address'
                                }
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoFocus
                              />
                            </div>
                          </div>

                          <div className="mb-4 d-flex align-items-center justify-content-between gap-2">
                            <label
                              htmlFor="rememberOtp"
                              className="d-inline-flex align-items-center gap-2 mb-0 text-secondary user-select-none"
                              style={{ cursor: 'pointer', fontSize: '0.9375rem', lineHeight: 1.2 }}
                              title="Keep me signed in for 30 days on this device"
                            >
                              <input
                                className="form-check-input m-0 flex-shrink-0"
                                type="checkbox"
                                id="rememberOtp"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                                style={{ cursor: 'pointer', width: '1.1rem', height: '1.1rem' }}
                              />
                              <span>Remember Me</span>
                            </label>
                          </div>

                          <div className="d-grid mb-3">
                            <button
                              type="submit"
                              disabled={requestingOtp}
                              className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                            >
                              {requestingOtp ? (
                                <>
                                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                  Sending OTP to Email...
                                </>
                              ) : (
                                'Send OTP'
                              )}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <form onSubmit={handleVerifyOtp}>
                          <div className="mb-4">
                            <label className="form-label small fw-semibold text-dark text-center d-block">
                              Enter 6-Digit Email OTP <span className="text-danger">*</span>
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength="6"
                              className="form-control form-control-lg text-center fw-bold fs-4 py-3"
                              style={{ letterSpacing: '8px', fontFamily: 'monospace' }}
                              placeholder="••••••"
                              value={otp}
                              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              autoFocus
                              required
                            />
                            <div className="d-flex justify-content-between align-items-center mt-2 px-1">
                              <button
                                type="button"
                                className="btn btn-link p-0 text-decoration-none text-muted"
                                style={{ fontSize: '0.9375rem' }}
                                onClick={() => {
                                  setStep(1);
                                  setOtp('');
                                }}
                              >
                                {isStaffPortal ? 'Change Email / Staff ID' : 'Change Email'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-link p-0 text-decoration-none fw-semibold"
                                style={{ fontSize: '0.9375rem' }}
                                disabled={resendCooldown > 0 || requestingOtp}
                                onClick={handleRequestOtp}
                              >
                                {resendCooldown > 0 ? (
                                  <span className="text-muted">Resend in {resendCooldown}s</span>
                                ) : (
                                  'Resend OTP'
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="d-grid mb-3">
                            <button
                              type="submit"
                              disabled={loading || otp.length !== 6}
                              className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                            >
                              {loading ? (
                                <>
                                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                  Verifying &amp; Signing In...
                                </>
                              ) : (
                                <>
                                  <i className="ti ti-login me-2"></i>Verify &amp; Sign In
                                </>
                              )}
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="text-center pt-2">
                        <button
                          type="button"
                          className="btn btn-link text-decoration-none text-primary fw-semibold"
                          style={{ fontSize: '0.9375rem' }}
                          onClick={() => {
                            setAuthMethod('password');
                            setStep(1);
                            setMissingEmailWarning(null);
                          }}
                        >
                          {isStaffPortal ? 'Sign in with Password' : 'Sign in with Email and Password'}
                        </button>
                      </div>
                    </>
                  )}

                  {/* =================================================== */}
                  {/* PASSWORD AUTHENTICATION FLOW                        */}
                  {/* =================================================== */}
                  {authMethod === 'password' && (
                    <form onSubmit={handlePasswordSubmit}>
                      <div className="mb-3">
                        <label className="form-label small fw-semibold text-dark">
                          {isStaffPortal ? 'Email Address or Staff ID' : 'Email Address'}{' '}
                          <span className="text-danger">*</span>
                        </label>
                        <div className="input-group input-group-lg">
                          <span className="input-group-text bg-light border-end-0 fs-5">
                            <i className={isStaffPortal ? 'ti ti-id-badge-2 text-muted' : 'ti ti-mail text-muted'}></i>
                          </span>
                          <input
                            type={isStaffPortal ? 'text' : 'email'}
                            name="email"
                            id="email"
                            className="form-control border-start-0 ps-0 fs-6 py-2"
                            placeholder={
                              isStaffPortal
                                ? 'Enter registered email or Staff ID'
                                : 'Enter registered email address'
                            }
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            autoFocus
                          />
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold text-dark">
                          Password <span className="text-danger">*</span>
                        </label>
                        <div className="input-group input-group-lg">
                          <span className="input-group-text bg-light border-end-0 fs-5">
                            <i className="ti ti-lock text-muted"></i>
                          </span>
                          <input
                            type={showPassword ? 'text' : 'password'}
                            id="password"
                            name="password"
                            className="form-control border-start-0 border-end-0 ps-0 fs-6 py-2"
                            placeholder="Enter password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                          />
                          <button
                            type="button"
                            className="input-group-text bg-light border-start-0 text-muted fs-5"
                            onClick={() => setShowPassword(!showPassword)}
                            title={showPassword ? 'Hide password' : 'Show password'}
                          >
                            <i className={showPassword ? 'ti ti-eye-off' : 'ti ti-eye'}></i>
                          </button>
                        </div>
                      </div>

                      <div className="mb-3 d-flex align-items-center justify-content-between gap-2">
                        <label
                          htmlFor="remember"
                          className="d-inline-flex align-items-center gap-2 mb-0 text-secondary user-select-none"
                          style={{ cursor: 'pointer', fontSize: '0.9375rem', lineHeight: 1.2 }}
                          title="Keep me signed in for 30 days on this device"
                        >
                          <input
                            className="form-check-input m-0 flex-shrink-0"
                            type="checkbox"
                            id="remember"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            style={{ cursor: 'pointer', width: '1.1rem', height: '1.1rem' }}
                          />
                          <span>Remember Me</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMethod('forgot');
                            setForgotStep(1);
                            setForgotOtp('');
                            setResetToken('');
                          }}
                          className="btn btn-link p-0 link-danger text-decoration-none fw-semibold lh-1"
                          style={{ fontSize: '0.9375rem' }}
                        >
                          Forgot Password?
                        </button>
                      </div>

                      <div className="d-grid mb-3">
                        <button
                          type="submit"
                          disabled={loading}
                          className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                        >
                          {loading ? (
                            <>
                              <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                              Signing In...
                            </>
                          ) : (
                            'Sign In'
                          )}
                        </button>
                      </div>

                      <div className="text-center pt-2">
                        <button
                          type="button"
                          className="btn btn-link text-decoration-none text-primary fw-semibold"
                          style={{ fontSize: '0.9375rem' }}
                          onClick={() => {
                            setAuthMethod('otp');
                            setStep(1);
                          }}
                        >
                          Sign in with OTP
                        </button>
                      </div>
                    </form>
                  )}

                  {/* =================================================== */}
                  {/* FORGOT PASSWORD FLOW (3-STEP EMAIL OTP RESET)       */}
                  {/* =================================================== */}
                  {authMethod === 'forgot' && (
                    <>
                      {forgotStep === 1 && (
                        <form onSubmit={handleRequestForgotOtp}>
                          <div className="mb-4">
                            <label className="form-label small fw-semibold text-dark">
                              {isStaffPortal ? 'Registered Email or Staff ID' : 'Registered Email Address'}{' '}
                              <span className="text-danger">*</span>
                            </label>
                            <div className="input-group input-group-lg">
                              <span className="input-group-text bg-light border-end-0 fs-5">
                                <i className={isStaffPortal ? 'ti ti-id-badge-2 text-muted' : 'ti ti-mail text-muted'}></i>
                              </span>
                              <input
                                type={isStaffPortal ? 'text' : 'email'}
                                className="form-control border-start-0 ps-0 fs-6 py-2"
                                placeholder={
                                  isStaffPortal
                                    ? 'Enter registered email or Staff ID'
                                    : 'Enter registered email address'
                                }
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                autoFocus
                              />
                            </div>
                          </div>

                          <div className="d-grid mb-3">
                            <button
                              type="submit"
                              disabled={forgotLoading}
                              className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                            >
                              {forgotLoading ? (
                                <>
                                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                  Sending Reset OTP...
                                </>
                              ) : (
                                'Send'
                              )}
                            </button>
                          </div>
                        </form>
                      )}

                      {forgotStep === 2 && (
                        <form onSubmit={handleVerifyForgotOtp}>
                          <div className="mb-4">
                            <label className="form-label small fw-semibold text-dark text-center d-block">
                              Enter 6-Digit Reset OTP <span className="text-danger">*</span>
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength="6"
                              className="form-control form-control-lg text-center fw-bold fs-4 py-3"
                              style={{ letterSpacing: '8px', fontFamily: 'monospace' }}
                              placeholder="••••••"
                              value={forgotOtp}
                              onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              autoFocus
                              required
                            />
                            <div className="d-flex justify-content-between align-items-center mt-2 px-1">
                              <button
                                type="button"
                                className="btn btn-link p-0 text-decoration-none text-muted"
                                style={{ fontSize: '0.9375rem' }}
                                onClick={() => {
                                  setForgotStep(1);
                                  setForgotOtp('');
                                }}
                              >
                                {isStaffPortal ? 'Change Email / Staff ID' : 'Change Email'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-link p-0 text-decoration-none fw-semibold"
                                style={{ fontSize: '0.9375rem' }}
                                disabled={resendCooldown > 0 || forgotLoading}
                                onClick={handleRequestForgotOtp}
                              >
                                {resendCooldown > 0 ? (
                                  <span className="text-muted">Resend in {resendCooldown}s</span>
                                ) : (
                                  'Resend OTP'
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="d-grid mb-3">
                            <button
                              type="submit"
                              disabled={forgotLoading || forgotOtp.length !== 6}
                              className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                            >
                              {forgotLoading ? (
                                <>
                                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                  Verifying OTP...
                                </>
                              ) : (
                                'Submit'
                              )}
                            </button>
                          </div>
                        </form>
                      )}

                      {forgotStep === 3 && (
                        <form onSubmit={handleResetPasswordSubmit}>
                          <div className="mb-3">
                            <label className="form-label small fw-semibold text-dark">
                              New Password <span className="text-danger">*</span>
                            </label>
                            <div className="input-group input-group-lg">
                              <span className="input-group-text bg-light border-end-0 fs-5">
                                <i className="ti ti-lock text-muted"></i>
                              </span>
                              <input
                                type={showNewPassword ? 'text' : 'password'}
                                className="form-control border-start-0 border-end-0 ps-0 fs-6 py-2"
                                placeholder="Minimum 6 characters"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                minLength={6}
                                required
                                autoFocus
                              />
                              <button
                                type="button"
                                className="input-group-text bg-light border-start-0 text-muted fs-5"
                                onClick={() => setShowNewPassword(!showNewPassword)}
                              >
                                <i className={showNewPassword ? 'ti ti-eye-off' : 'ti ti-eye'}></i>
                              </button>
                            </div>
                          </div>

                          <div className="mb-4">
                            <label className="form-label small fw-semibold text-dark">
                              Confirm New Password <span className="text-danger">*</span>
                            </label>
                            <div className="input-group input-group-lg">
                              <span className="input-group-text bg-light border-end-0 fs-5">
                                <i className="ti ti-lock-check text-muted"></i>
                              </span>
                              <input
                                type={showConfirmPassword ? 'text' : 'password'}
                                className="form-control border-start-0 border-end-0 ps-0 fs-6 py-2"
                                placeholder="Re-enter new password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                minLength={6}
                                required
                              />
                              <button
                                type="button"
                                className="input-group-text bg-light border-start-0 text-muted fs-5"
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                              >
                                <i className={showConfirmPassword ? 'ti ti-eye-off' : 'ti ti-eye'}></i>
                              </button>
                            </div>
                          </div>

                          <div className="d-grid mb-3">
                            <button
                              type="submit"
                              disabled={forgotLoading}
                              className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                            >
                              {forgotLoading ? (
                                <>
                                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                  Updating Password...
                                </>
                              ) : (
                                <>
                                  <i className="ti ti-check me-2"></i>Update Password
                                </>
                              )}
                            </button>
                          </div>
                        </form>
                      )}

                      <div className="text-center pt-2">
                        <button
                          type="button"
                          className="btn btn-link text-decoration-none text-muted"
                          style={{ fontSize: '0.9375rem' }}
                          onClick={() => {
                            setAuthMethod('password');
                            setForgotStep(1);
                            setForgotOtp('');
                            setResetToken('');
                          }}
                        >
                          Back to Sign In
                        </button>
                      </div>
                    </>
                  )}

                  <div className="text-center pt-3 border-top mt-3">
                    <Link
                      to="/account/login"
                      className="text-secondary fw-semibold text-decoration-none"
                      style={{ fontSize: '0.9375rem' }}
                    >
                      Go to Main Portal Selection
                    </Link>
                  </div>
                </div>
              </div>
          </div>
        </div>
      </div>

      <PublicFooter className="mt-auto pt-4 px-3" />
    </div>
  );
};

export default AdminLogin;
