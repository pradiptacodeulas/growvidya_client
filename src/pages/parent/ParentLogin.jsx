import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  loginParent,
  loginParentWithPasscode,
  completeParentInitialPassword,
  clearParentAuthError,
} from '../../store/slices/parentAuthSlice';
import {
  requestParentPasscodeApi,
  requestParentForgotPasswordOtpApi,
  verifyParentForgotPasswordOtpApi,
  resetParentPasswordApi,
} from '../../api/parentAuth.api';
import { toast } from '../../utils/toast';
import LoadingScreen from '../../components/common/LoadingScreen';
import PublicFooter from '../../components/common/PublicFooter';
import logoDark from '../../assets/logo_dark.png';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_NOT_SET_TOAST_ID = 'parent-password-not-set';

const ParentLogin = () => {
  // Mode: 'passcode' (OTP default), 'password', or 'forgot'
  const [authMethod, setAuthMethod] = useState('passcode');
  // OTP flow step: 1 (Email), 2 (6-digit OTP), or 3 (First-time Password Setup)
  const [step, setStep] = useState(1);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // OTP & First-Time Password Setup states
  const [passcode, setPasscode] = useState('');
  const [maskedIdentifier, setMaskedIdentifier] = useState('');
  const [requestingPasscode, setRequestingPasscode] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [setupToken, setSetupToken] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [confirmInitialPassword, setConfirmInitialPassword] = useState('');
  const [showInitialPassword, setShowInitialPassword] = useState(false);
  const [showConfirmInitialPassword, setShowConfirmInitialPassword] = useState(false);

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
  const navigate = useNavigate();
  const { parent, isAuthenticated, loading, checkingAuth, error } = useSelector((state) => state.parentAuth);

  const token = typeof window !== 'undefined' ? localStorage.getItem('parent_token') : null;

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
      dispatch(clearParentAuthError());
    }
  }, [error, dispatch]);

  useEffect(() => {
    if (isAuthenticated && parent) {
      navigate('/parent/dashboard', { replace: true });
    }
  }, [isAuthenticated, parent, navigate]);

  if ((token && checkingAuth) || (isAuthenticated && parent)) {
    return <LoadingScreen message="Checking parent session..." />;
  }

  const validateEmailField = (val) => {
    const clean = String(val || '').trim();
    if (!clean) {
      toast.warning('Please enter your registered email address.');
      return null;
    }
    if (!EMAIL_REGEX.test(clean)) {
      toast.warning('Please enter a valid email address. Phone number login is not supported.');
      return null;
    }
    return clean;
  };

  // Step 1: Request 6-Digit Sign-In OTP
  const handleRequestPasscode = async (e) => {
    if (e) e.preventDefault();
    const cleanEmail = validateEmailField(identifier);
    if (!cleanEmail) return;

    setRequestingPasscode(true);
    toast.dismiss(PASSWORD_NOT_SET_TOAST_ID);
    try {
      const res = await requestParentPasscodeApi(cleanEmail);
      const resData = res.data?.data || res.data || {};

      setMaskedIdentifier(resData.maskedIdentifier || cleanEmail);
      setPasscode('');
      setStep(2);
      setResendCooldown(30);
      toast.success(res.data?.message || '6-digit OTP sent to your registered email address!');
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to send OTP. Please check your email address.';
      toast.error(msg);
    } finally {
      setRequestingPasscode(false);
    }
  };

  // Step 2: Verify 6-Digit OTP (either signs in directly or enters first-time password setup)
  const handleVerifyPasscode = async (e) => {
    e.preventDefault();
    const cleanEmail = validateEmailField(identifier);
    if (!cleanEmail) return;

    const cleanCode = passcode.trim();
    if (!cleanCode || cleanCode.length !== 6) {
      toast.warning('Please enter the full 6-digit OTP.');
      return;
    }

    const resultAction = await dispatch(
      loginParentWithPasscode({ identifier: cleanEmail, passcode: cleanCode, rememberMe })
    );

    if (loginParentWithPasscode.fulfilled.match(resultAction)) {
      if (resultAction.payload?.requiresPasswordSetup && resultAction.payload?.setupToken) {
        setSetupToken(resultAction.payload.setupToken);
        setInitialPassword('');
        setConfirmInitialPassword('');
        setStep(3);
        toast.info('OTP verified. Please create a password to finish your first-time sign-in.');
        return;
      }
      toast.success('Signed in successfully!');
      navigate('/parent/dashboard', { replace: true });
    }
  };

  // Step 3 (First-Time Onboarding): Set Initial Password & Complete Sign-In
  const handleInitialPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!initialPassword.trim() || initialPassword.trim().length < 6) {
      toast.warning('Password must be at least 6 characters long.');
      return;
    }
    if (initialPassword.trim() !== confirmInitialPassword.trim()) {
      toast.warning('Password and confirm password do not match.');
      return;
    }

    const resultAction = await dispatch(
      completeParentInitialPassword({
        setupToken,
        newPassword: initialPassword.trim(),
        confirmPassword: confirmInitialPassword.trim(),
        rememberMe,
      })
    );

    if (completeParentInitialPassword.fulfilled.match(resultAction)) {
      toast.success('Password set and signed in successfully!');
      navigate('/parent/dashboard', { replace: true });
    }
  };

  // Password-based Sign in
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = validateEmailField(identifier);
    if (!cleanEmail) return;
    if (!password.trim()) {
      toast.warning('Please enter your password.');
      return;
    }

    const resultAction = await dispatch(
      loginParent({ identifier: cleanEmail, email: cleanEmail, password, rememberMe })
    );

    if (loginParent.fulfilled.match(resultAction)) {
      toast.dismiss(PASSWORD_NOT_SET_TOAST_ID);
      toast.success('Signed in successfully!');
      navigate('/parent/dashboard', { replace: true });
    } else if (resultAction.payload?.code === 'PASSWORD_NOT_SET') {
      const setupMsg =
        resultAction.payload.message ||
        'Your password has not been set yet. Please sign in with Email OTP first to set your password.';
      toast.warning(setupMsg, {
        title: 'First-Time Setup Required',
        toastId: PASSWORD_NOT_SET_TOAST_ID,
        autoClose: 5000,
      });
    }
  };

  // Forgot Password Step 1: Request Reset OTP
  const handleRequestForgotOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanEmail = validateEmailField(identifier);
    if (!cleanEmail) return;

    setForgotLoading(true);
    try {
      const res = await requestParentForgotPasswordOtpApi(cleanEmail);
      const resData = res.data || res || {};
      setMaskedIdentifier(resData.maskedIdentifier || cleanEmail);
      setForgotOtp('');
      setForgotStep(2);
      setResendCooldown(30);
      toast.success(res.message || 'Password reset OTP sent to your registered email!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send password reset OTP.');
    } finally {
      setForgotLoading(false);
    }
  };

  // Forgot Password Step 2: Verify Reset OTP
  const handleVerifyForgotOtp = async (e) => {
    e.preventDefault();
    const cleanEmail = validateEmailField(identifier);
    if (!cleanEmail) return;

    const cleanOtp = forgotOtp.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      toast.warning('Please enter the full 6-digit OTP.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await verifyParentForgotPasswordOtpApi(cleanEmail, cleanOtp);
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
      const res = await resetParentPasswordApi({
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

  const headingText =
    authMethod === 'forgot'
      ? 'Reset Parent Password'
      : authMethod === 'passcode' && step === 3
        ? 'Set Your Password'
        : 'Parent Login';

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
                <div className="text-center mb-4">
                  <h3 className="fw-bold mb-0">{headingText}</h3>
                  {((authMethod === 'passcode' && step > 1) || authMethod === 'forgot') && (
                    <p className="text-muted small mt-1 mb-0">
                      {authMethod === 'passcode'
                        ? step === 2
                          ? `Enter the 6-digit OTP sent to ${maskedIdentifier || identifier}.`
                          : 'Create a password for future sign-ins across your Parent account.'
                        : forgotStep === 1
                          ? 'Enter your registered email address to receive a password reset OTP.'
                          : forgotStep === 2
                            ? `Enter the 6-digit OTP sent to ${maskedIdentifier || identifier}.`
                            : 'Create a strong new password for your Parent account.'}
                    </p>
                  )}
                </div>

                {/* =================================================== */}
                {/* OTP AUTHENTICATION & FIRST-TIME SETUP FLOW          */}
                {/* =================================================== */}
                {authMethod === 'passcode' && (
                  <>
                    {step === 1 && (
                      <form onSubmit={handleRequestPasscode}>
                        <div className="mb-3">
                          <label className="form-label small fw-semibold text-dark">
                            Email Address <span className="text-danger">*</span>
                          </label>
                          <div className="input-group input-group-lg">
                            <span className="input-group-text bg-light border-end-0 fs-5">
                              <i className="ti ti-mail text-muted"></i>
                            </span>
                            <input
                              type="email"
                              name="identifier"
                              id="parentIdentifierOtp"
                              className="form-control border-start-0 ps-0 fs-6 py-2"
                              placeholder="Enter registered email address"
                              value={identifier}
                              onChange={(e) => setIdentifier(e.target.value)}
                              required
                              autoFocus
                            />
                          </div>
                        </div>

                        <div className="mb-4 d-flex align-items-center justify-content-between gap-2">
                          <label
                            htmlFor="parentRememberOtp"
                            className="d-inline-flex align-items-center gap-2 mb-0 text-secondary user-select-none"
                            style={{ cursor: 'pointer', fontSize: '0.9375rem', lineHeight: 1.2 }}
                            title="Keep me signed in for 30 days on this device"
                          >
                            <input
                              className="form-check-input m-0 flex-shrink-0"
                              type="checkbox"
                              id="parentRememberOtp"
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
                            className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                            disabled={requestingPasscode}
                          >
                            {requestingPasscode ? (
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
                    )}

                    {step === 2 && (
                      <form onSubmit={handleVerifyPasscode}>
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
                            value={passcode}
                            onChange={(e) => setPasscode(e.target.value.replace(/\D/g, '').slice(0, 6))}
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
                                setPasscode('');
                              }}
                            >
                              Change Email
                            </button>
                            <button
                              type="button"
                              className="btn btn-link p-0 text-decoration-none fw-semibold"
                              style={{ fontSize: '0.9375rem' }}
                              disabled={resendCooldown > 0 || requestingPasscode}
                              onClick={handleRequestPasscode}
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
                            className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                            disabled={loading || passcode.length !== 6}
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

                    {step === 3 && (
                      <form onSubmit={handleInitialPasswordSubmit}>
                        <div className="mb-3">
                          <label className="form-label small fw-semibold text-dark">
                            New Password <span className="text-danger">*</span>
                          </label>
                          <div className="input-group input-group-lg">
                            <span className="input-group-text bg-light border-end-0 fs-5">
                              <i className="ti ti-lock text-muted"></i>
                            </span>
                            <input
                              type={showInitialPassword ? 'text' : 'password'}
                              className="form-control border-start-0 border-end-0 ps-0 fs-6 py-2"
                              placeholder="Minimum 6 characters"
                              value={initialPassword}
                              onChange={(e) => setInitialPassword(e.target.value)}
                              minLength={6}
                              required
                              autoFocus
                            />
                            <button
                              type="button"
                              className="input-group-text bg-light border-start-0 text-muted"
                              onClick={() => setShowInitialPassword(!showInitialPassword)}
                            >
                              <i className={showInitialPassword ? 'ti ti-eye-off' : 'ti ti-eye'}></i>
                            </button>
                          </div>
                        </div>

                        <div className="mb-4">
                          <label className="form-label small fw-semibold text-dark">
                            Confirm Password <span className="text-danger">*</span>
                          </label>
                          <div className="input-group input-group-lg">
                            <span className="input-group-text bg-light border-end-0 fs-5">
                              <i className="ti ti-lock-check text-muted"></i>
                            </span>
                            <input
                              type={showConfirmInitialPassword ? 'text' : 'password'}
                              className="form-control border-start-0 border-end-0 ps-0 fs-6 py-2"
                              placeholder="Re-enter password"
                              value={confirmInitialPassword}
                              onChange={(e) => setConfirmInitialPassword(e.target.value)}
                              minLength={6}
                              required
                            />
                            <button
                              type="button"
                              className="input-group-text bg-light border-start-0 text-muted"
                              onClick={() => setShowConfirmInitialPassword(!showConfirmInitialPassword)}
                            >
                              <i className={showConfirmInitialPassword ? 'ti ti-eye-off' : 'ti ti-eye'}></i>
                            </button>
                          </div>
                        </div>

                        <div className="d-grid mb-3">
                          <button
                            type="submit"
                            className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                            disabled={loading}
                          >
                            {loading ? (
                              <>
                                <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                                Saving Password...
                              </>
                            ) : (
                              'Save Password & Sign In'
                            )}
                          </button>
                        </div>
                      </form>
                    )}

                    {step !== 3 && (
                      <div className="text-center pt-2">
                        <button
                          type="button"
                          className="btn btn-link text-decoration-none text-primary fw-semibold"
                          style={{ fontSize: '0.9375rem' }}
                          onClick={() => {
                            setAuthMethod('password');
                            setStep(1);
                          }}
                        >
                          Sign in with Email and Password
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* =================================================== */}
                {/* PASSWORD AUTHENTICATION FLOW                        */}
                {/* =================================================== */}
                {authMethod === 'password' && (
                  <form onSubmit={handlePasswordSubmit}>
                    <div className="mb-3">
                      <label className="form-label small fw-semibold text-dark">
                        Email Address <span className="text-danger">*</span>
                      </label>
                      <div className="input-group input-group-lg">
                        <span className="input-group-text bg-light border-end-0 fs-5">
                          <i className="ti ti-mail text-muted"></i>
                        </span>
                        <input
                          type="email"
                          name="identifier"
                          id="parentIdentifierPassword"
                          className="form-control border-start-0 ps-0 fs-6 py-2"
                          placeholder="Enter registered email address"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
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
                          id="parentPassword"
                          name="password"
                          className="form-control border-start-0 border-end-0 ps-0 fs-6 py-2"
                          placeholder="Enter password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                        />
                        <button
                          type="button"
                          className="input-group-text bg-light border-start-0 text-muted"
                          onClick={() => setShowPassword(!showPassword)}
                          title={showPassword ? 'Hide password' : 'Show password'}
                        >
                          <i className={showPassword ? 'ti ti-eye-off' : 'ti ti-eye'}></i>
                        </button>
                      </div>
                    </div>

                    <div className="mb-4 d-flex align-items-center justify-content-between gap-2">
                      <label
                        htmlFor="parentRememberPwd"
                        className="d-inline-flex align-items-center gap-2 mb-0 text-secondary user-select-none"
                        style={{ cursor: 'pointer', fontSize: '0.9375rem', lineHeight: 1.2 }}
                        title="Keep me signed in for 30 days on this device"
                      >
                        <input
                          className="form-check-input m-0 flex-shrink-0"
                          type="checkbox"
                          id="parentRememberPwd"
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
                          toast.dismiss(PASSWORD_NOT_SET_TOAST_ID);
                        }}
                        className="btn btn-link p-0 link-danger text-decoration-none fw-semibold"
                        style={{ fontSize: '0.9375rem' }}
                      >
                        Forgot Password?
                      </button>
                    </div>

                    <div className="d-grid mb-3">
                      <button
                        type="submit"
                        className="btn btn-primary btn-lg rounded-3 fw-bold shadow-sm py-2 fs-6"
                        disabled={loading}
                      >
                        {loading ? (
                          <>
                            <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                            Signing in...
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
                          setAuthMethod('passcode');
                          setStep(1);
                          toast.dismiss(PASSWORD_NOT_SET_TOAST_ID);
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
                            Registered Email Address <span className="text-danger">*</span>
                          </label>
                          <div className="input-group input-group-lg">
                            <span className="input-group-text bg-light border-end-0 fs-5">
                              <i className="ti ti-mail text-muted"></i>
                            </span>
                            <input
                              type="email"
                              className="form-control border-start-0 ps-0 fs-6 py-2"
                              placeholder="Enter registered email address"
                              value={identifier}
                              onChange={(e) => setIdentifier(e.target.value)}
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
                              'Send OTP'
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
                              Change Email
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
                              'Verify OTP'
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
                              className="input-group-text bg-light border-start-0 text-muted"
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
                              className="input-group-text bg-light border-start-0 text-muted"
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

                <div className="text-center mt-3 pt-3 border-top">
                  <Link
                    to="/"
                    className="text-decoration-none text-muted small d-inline-flex align-items-center hover-primary"
                  >
                    <i className="ti ti-arrow-left me-1"></i>Switch to Another Portal
                  </Link>
                </div>
              </div>
            </div>

            <PublicFooter className="p-3" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ParentLogin;
