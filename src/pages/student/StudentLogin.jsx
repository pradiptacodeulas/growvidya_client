import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  loginStudent,
  loginStudentWithPasscode,
  clearStudentAuthError,
} from '../../store/slices/studentAuthSlice';
import {
  requestStudentPasscodeApi,
  requestStudentForgotPasswordOtpApi,
  verifyStudentForgotPasswordOtpApi,
  resetStudentPasswordApi,
} from '../../api/studentAuth.api';
import { toast } from '../../utils/toast';
import LoadingScreen from '../../components/common/LoadingScreen';
import PublicFooter from '../../components/common/PublicFooter';
import logoDark from '../../assets/logo_dark.png';

const StudentLogin = () => {
  // Mode: 'passcode' (OTP default), 'password', or 'forgot'
  const [authMethod, setAuthMethod] = useState('passcode');
  // OTP flow step: 1 (Email or Student ID) or 2 (6-digit OTP)
  const [step, setStep] = useState(1);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [missingEmailWarning, setMissingEmailWarning] = useState(null);

  // Multi-school disambiguation (409 MULTIPLE_SCHOOLS_FOUND)
  const [availableSchools, setAvailableSchools] = useState([]);
  const [selectedSchoolId, setSelectedSchoolId] = useState('');

  // OTP states
  const [passcode, setPasscode] = useState('');
  const [maskedIdentifier, setMaskedIdentifier] = useState('');
  const [requestingPasscode, setRequestingPasscode] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Forgot Password states (Step 1: Email/Student ID -> Step 2: Verify OTP -> Step 3: Set New Password)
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
  const { student, isAuthenticated, loading, checkingAuth, error } = useSelector((state) => state.studentAuth);

  const token = typeof window !== 'undefined' ? localStorage.getItem('student_token') : null;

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
      dispatch(clearStudentAuthError());
    }
  }, [error, dispatch]);

  useEffect(() => {
    if (isAuthenticated && student) {
      navigate('/student/dashboard', { replace: true });
    }
  }, [isAuthenticated, student, navigate]);

  if ((token && checkingAuth) || (isAuthenticated && student)) {
    return <LoadingScreen message="Checking student session..." />;
  }

  const resetSchoolDisambiguation = () => {
    if (availableSchools.length > 0) {
      setAvailableSchools([]);
      setSelectedSchoolId('');
    }
  };

  // Step 1: Request 6-Digit OTP
  const handleRequestPasscode = async (e) => {
    if (e) e.preventDefault();
    const cleanIdent = identifier.trim();
    if (!cleanIdent) {
      toast.warning('Please enter your Email Address or Student ID (Admission No.).');
      return;
    }

    setRequestingPasscode(true);
    setMissingEmailWarning(null);
    try {
      const res = await requestStudentPasscodeApi(cleanIdent, selectedSchoolId || null);
      const resData = res.data?.data || res.data || res || {};

      setMaskedIdentifier(resData.maskedIdentifier || cleanIdent);
      setPasscode('');
      setStep(2);
      setResendCooldown(30);
      toast.success(res.data?.message || '6-digit OTP sent to your registered email address!');
    } catch (err) {
      const errBody = err.response?.data || {};
      const errDetails = errBody.errors || errBody.data || {};
      if (errDetails.code === 'MULTIPLE_SCHOOLS_FOUND' && Array.isArray(errDetails.schools)) {
        setAvailableSchools(errDetails.schools);
        setSelectedSchoolId((prev) => prev || String(errDetails.schools[0]?.schoolId || ''));
        toast.info(errBody.message || 'Multiple schools found. Please select your school.');
        return;
      }

      const msg = errBody.message || 'Failed to send OTP. Please check your Email or Student ID.';
      const isEmailMissing =
        errDetails.emailMissing || msg.toLowerCase().includes('no email address');
      if (isEmailMissing) {
        setMissingEmailWarning(msg);
      }
      toast.error(msg);
    } finally {
      setRequestingPasscode(false);
    }
  };

  // Step 2: Verify 6-Digit OTP & Sign in
  const handleVerifyPasscode = async (e) => {
    e.preventDefault();
    const cleanCode = passcode.trim();
    if (!cleanCode || cleanCode.length !== 6) {
      toast.warning('Please enter the full 6-digit OTP.');
      return;
    }

    const resultAction = await dispatch(
      loginStudentWithPasscode({
        identifier: identifier.trim(),
        passcode: cleanCode,
        rememberMe,
        schoolId: selectedSchoolId || null,
      })
    );

    if (loginStudentWithPasscode.fulfilled.match(resultAction)) {
      toast.success('Signed in successfully!');
      navigate('/student/dashboard', { replace: true });
    }
  };

  // Password-based Sign in (Email or Student ID + Password)
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      toast.warning('Please enter your Email Address or Student ID (Admission No.) and password.');
      return;
    }
    const resultAction = await dispatch(
      loginStudent({
        identifier: identifier.trim(),
        password,
        rememberMe,
        ...(selectedSchoolId ? { schoolId: selectedSchoolId, school_id: selectedSchoolId } : {}),
      })
    );
    if (loginStudent.fulfilled.match(resultAction)) {
      toast.success('Signed in successfully!');
      navigate('/student/dashboard', { replace: true });
    } else if (
      resultAction.payload?.code === 'MULTIPLE_SCHOOLS_FOUND' &&
      Array.isArray(resultAction.payload?.schools)
    ) {
      setAvailableSchools(resultAction.payload.schools);
      setSelectedSchoolId((prev) => prev || String(resultAction.payload.schools[0]?.schoolId || ''));
      toast.info(resultAction.payload.message || 'Multiple schools found. Please select your school.');
    }
  };

  // Forgot Password Step 1: Request Reset OTP
  const handleRequestForgotOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanIdent = identifier.trim();
    if (!cleanIdent) {
      toast.warning('Please enter your Email Address or Student ID (Admission No.).');
      return;
    }

    setForgotLoading(true);
    setMissingEmailWarning(null);
    try {
      const res = await requestStudentForgotPasswordOtpApi(cleanIdent, selectedSchoolId || null);
      const resData = res.data || res || {};
      setMaskedIdentifier(resData.maskedIdentifier || cleanIdent);
      setForgotOtp('');
      setForgotStep(2);
      setResendCooldown(30);
      toast.success(res.message || 'Password reset OTP sent to your registered email!');
    } catch (err) {
      const errBody = err.response?.data || {};
      const errDetails = errBody.errors || errBody.data || {};
      if (errDetails.code === 'MULTIPLE_SCHOOLS_FOUND' && Array.isArray(errDetails.schools)) {
        setAvailableSchools(errDetails.schools);
        setSelectedSchoolId((prev) => prev || String(errDetails.schools[0]?.schoolId || ''));
        toast.info(errBody.message || 'Multiple schools found. Please select your school.');
        return;
      }

      const msg = errBody.message || 'Failed to send password reset OTP.';
      const isEmailMissing =
        errDetails.emailMissing || msg.toLowerCase().includes('no email address');
      if (isEmailMissing) {
        setMissingEmailWarning(msg);
      }
      toast.error(msg);
    } finally {
      setForgotLoading(false);
    }
  };

  // Forgot Password Step 2: Verify Reset OTP
  const handleVerifyForgotOtp = async (e) => {
    e.preventDefault();
    const cleanOtp = forgotOtp.trim();
    if (!cleanOtp || cleanOtp.length !== 6) {
      toast.warning('Please enter the full 6-digit OTP.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await verifyStudentForgotPasswordOtpApi(
        identifier.trim(),
        cleanOtp,
        selectedSchoolId || null
      );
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
      const res = await resetStudentPasswordApi({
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

  const renderSchoolSelector = () => {
    if (!availableSchools || availableSchools.length === 0) return null;
    return (
      <div className="mb-3">
        <label className="form-label small fw-semibold text-dark">
          Select School <span className="text-danger">*</span>
        </label>
        <select
          className="form-select form-select-lg fs-6 py-2"
          value={selectedSchoolId}
          onChange={(e) => setSelectedSchoolId(e.target.value)}
          required
        >
          {availableSchools.map((sch) => (
            <option key={sch.schoolId} value={sch.schoolId}>
              {sch.schoolName}
              {sch.schoolCode ? ` (${sch.schoolCode})` : ''}
            </option>
          ))}
        </select>
      </div>
    );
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
                <div className="text-center mb-4">
                  <h3 className="fw-bold mb-0">
                    {authMethod === 'forgot' ? 'Reset Student Password' : 'Student Login'}
                  </h3>
                  {((authMethod === 'passcode' && step === 2) || authMethod === 'forgot') && (
                    <p className="text-muted small mt-1 mb-0">
                      {authMethod === 'passcode'
                        ? `Enter the 6-digit OTP sent to ${maskedIdentifier || identifier}.`
                        : forgotStep === 1
                          ? 'Enter your Email or Student ID (Admission No.) to receive a password reset OTP on your email.'
                          : forgotStep === 2
                            ? `Enter the 6-digit OTP sent to ${maskedIdentifier || identifier}.`
                            : 'Create a strong new password for your Student account.'}
                    </p>
                  )}
                </div>

                {missingEmailWarning && (
                  <div className="alert alert-warning border-warning d-flex flex-column gap-2 mb-4 py-2 px-3 small bg-warning-subtle">
                    <div className="d-flex align-items-start">
                      <i className="ti ti-alert-triangle fs-5 text-warning-emphasis me-2 mt-1 flex-shrink-0"></i>
                      <div>
                        <strong className="d-block text-dark mb-1">Email Not Linked to Student ID</strong>
                        <span className="text-secondary">{missingEmailWarning}</span>
                      </div>
                    </div>
                    {authMethod !== 'password' && (
                      <button
                        type="button"
                        className="btn btn-sm btn-warning fw-semibold align-self-start"
                        onClick={() => {
                          setMissingEmailWarning(null);
                          setAuthMethod('password');
                          setStep(1);
                        }}
                      >
                        <i className="ti ti-lock me-1"></i>Sign In with Student ID &amp; Password
                      </button>
                    )}
                  </div>
                )}

                {/* =================================================== */}
                {/* OTP AUTHENTICATION FLOW                             */}
                {/* =================================================== */}
                {authMethod === 'passcode' && (
                  <>
                    {step === 1 ? (
                      <form onSubmit={handleRequestPasscode}>
                        <div className="mb-3">
                          <label className="form-label small fw-semibold text-dark">
                            Email Address or Student ID (Admission No.) <span className="text-danger">*</span>
                          </label>
                          <div className="input-group input-group-lg">
                            <span className="input-group-text bg-light border-end-0 fs-5">
                              <i className="ti ti-id text-muted"></i>
                            </span>
                            <input
                              type="text"
                              name="identifier"
                              id="studentIdentifierOtp"
                              className="form-control border-start-0 ps-0 fs-6 py-2"
                              placeholder="Enter registered email or Student ID (Admission No.)"
                              value={identifier}
                              onChange={(e) => {
                                setIdentifier(e.target.value);
                                if (missingEmailWarning) setMissingEmailWarning(null);
                                resetSchoolDisambiguation();
                              }}
                              required
                              autoFocus
                            />
                          </div>
                        </div>

                        {renderSchoolSelector()}

                        <div className="mb-4 d-flex align-items-center justify-content-between gap-2">
                          <label
                            htmlFor="studentRememberOtp"
                            className="d-inline-flex align-items-center gap-2 mb-0 text-secondary user-select-none"
                            style={{ cursor: 'pointer', fontSize: '0.9375rem', lineHeight: 1.2 }}
                            title="Keep me signed in for 30 days on this device"
                          >
                            <input
                              className="form-check-input m-0 flex-shrink-0"
                              type="checkbox"
                              id="studentRememberOtp"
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
                    ) : (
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
                              Change Email / Student ID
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
                        Sign in with Email and Password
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
                        Email Address or Student ID (Admission No.) <span className="text-danger">*</span>
                      </label>
                      <div className="input-group input-group-lg">
                        <span className="input-group-text bg-light border-end-0 fs-5">
                          <i className="ti ti-id text-muted"></i>
                        </span>
                        <input
                          type="text"
                          name="identifier"
                          id="studentIdentifierPwd"
                          className="form-control border-start-0 ps-0 fs-6 py-2"
                          placeholder="Enter registered email or Student ID (Admission No.)"
                          value={identifier}
                          onChange={(e) => {
                            setIdentifier(e.target.value);
                            resetSchoolDisambiguation();
                          }}
                          required
                          autoFocus
                        />
                      </div>
                    </div>

                    {renderSchoolSelector()}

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
                          id="studentPassword"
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
                          aria-label="Toggle password visibility"
                        >
                          <i className={`ti ${showPassword ? 'ti-eye-off' : 'ti-eye'}`}></i>
                        </button>
                      </div>
                    </div>

                    <div className="mb-4 d-flex align-items-center justify-content-between gap-2">
                      <label
                        htmlFor="studentRememberPwd"
                        className="d-inline-flex align-items-center gap-2 mb-0 text-secondary user-select-none"
                        style={{ cursor: 'pointer', fontSize: '0.9375rem', lineHeight: 1.2 }}
                        title="Keep me signed in for 30 days on this device"
                      >
                        <input
                          className="form-check-input m-0 flex-shrink-0"
                          type="checkbox"
                          id="studentRememberPwd"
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
                          setMissingEmailWarning(null);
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
                          setAuthMethod('passcode');
                          setStep(1);
                          setMissingEmailWarning(null);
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
                        <div className="mb-3">
                          <label className="form-label small fw-semibold text-dark">
                            Email Address or Student ID (Admission No.) <span className="text-danger">*</span>
                          </label>
                          <div className="input-group input-group-lg">
                            <span className="input-group-text bg-light border-end-0 fs-5">
                              <i className="ti ti-id text-muted"></i>
                            </span>
                            <input
                              type="text"
                              className="form-control border-start-0 ps-0 fs-6 py-2"
                              placeholder="Enter registered email or Student ID (Admission No.)"
                              value={identifier}
                              onChange={(e) => {
                                setIdentifier(e.target.value);
                                if (missingEmailWarning) setMissingEmailWarning(null);
                                resetSchoolDisambiguation();
                              }}
                              required
                              autoFocus
                            />
                          </div>
                        </div>

                        {renderSchoolSelector()}

                        <div className="d-grid mb-3 mt-4">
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
                              Change Email / Student ID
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
                          setMissingEmailWarning(null);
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
                    className="text-decoration-none small text-muted d-inline-flex align-items-center gap-1 hover-primary"
                  >
                    <i className="ti ti-arrow-left"></i> Switch to Another Portal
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

export default StudentLogin;
