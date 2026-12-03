import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
  requestStudentChangePasswordOtpApi,
  changeStudentPasswordApi,
} from '../../api/studentAuth.api';

const StudentChangePassword = () => {
  const [formData, setFormData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [showCurPass, setShowCurPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConPass, setShowConPass] = useState(false);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [emailMissingWarning, setEmailMissingWarning] = useState('');

  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpError, setOtpError] = useState('');
  const otpInputRefs = useRef([]);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const triggerOtpRequest = async () => {
    if (!formData.currentPassword) {
      toast.error('Please enter your current password.');
      return;
    }
    if (!formData.newPassword) {
      toast.error('Please enter your new password.');
      return;
    }
    if (formData.newPassword.length < 6) {
      toast.error('New password must be at least 6 characters long.');
      return;
    }
    if (formData.newPassword !== formData.confirmPassword) {
      toast.error('New password and confirm password do not match.');
      return;
    }

    try {
      setRequestingOtp(true);
      setOtpError('');
      setEmailMissingWarning('');

      const res = await requestStudentChangePasswordOtpApi(formData);
      const resData = res?.data?.data || res?.data || res;
      const masked = resData?.maskedEmail || 'your registered email';

      setOtpMaskedEmail(masked);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpCooldown(30);
      setOtpModalOpen(true);
      toast.info(
        res?.data?.message || res?.message || `A 6-digit verification code has been sent to ${masked}`
      );
      setTimeout(() => otpInputRefs.current[0]?.focus(), 100);
    } catch (err) {
      const errData = err.response?.data;
      const msg = errData?.message || 'Failed to send verification OTP.';
      if (errData?.errors?.emailMissing || errData?.data?.emailMissing) {
        setEmailMissingWarning(msg);
      }
      toast.error(msg);
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await triggerOtpRequest();
  };

  const handleOtpDigitChange = (index, value) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const updated = [...otpDigits];
    updated[index] = digit;
    setOtpDigits(updated);
    if (otpError) setOtpError('');
    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const updated = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      updated[i] = pasted[i];
    }
    setOtpDigits(updated);
    if (otpError) setOtpError('');
    otpInputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleConfirmPasswordChange = async (e) => {
    if (e) e.preventDefault();
    const otpValue = otpDigits.join('');
    if (otpValue.length !== 6) {
      setOtpError('Please enter the complete 6-digit verification code.');
      return;
    }

    try {
      setSubmitting(true);
      setOtpError('');
      const res = await changeStudentPasswordApi({
        ...formData,
        otp: otpValue,
      });
      if (res.data?.status || res.data?.success) {
        toast.success(res.data?.message || 'Password changed successfully.');
        setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setOtpModalOpen(false);
      } else {
        const msg = res.data?.message || 'Failed to update password.';
        setOtpError(msg);
        toast.error(msg);
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Error updating password.';
      setOtpError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">Change Password</h3>
          <p className="text-muted small mb-0">
            Update your student portal password with 6-digit email OTP verification.
          </p>
        </div>
      </div>

      <Row className="justify-content-center">
        <Col lg={7} md={10}>
          <Card className="border-0 shadow-sm">
            <Card.Header className="bg-white border-bottom py-3">
              <h5 className="card-title mb-0 fw-bold">Security Settings</h5>
              <span className="text-muted fs-13">
                Keep your student account secure with a strong password.
              </span>
            </Card.Header>

            <Card.Body>
              {emailMissingWarning && (
                <Alert variant="warning" className="d-flex align-items-center gap-2 mb-3">
                  <i className="ti ti-alert-triangle"></i>
                  <span>{emailMissingWarning}</span>
                </Alert>
              )}

              <Form id="changePasswordForm" onSubmit={handleSubmit}>
                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold">
                    Current Password <span className="text-danger">*</span>
                  </Form.Label>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-key text-muted"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type={showCurPass ? 'text' : 'password'}
                      id="cur_pass"
                      name="currentPassword"
                      placeholder="Enter current password"
                      required
                      value={formData.currentPassword}
                      onChange={handleChange}
                    />
                    <Button
                      variant="outline-secondary"
                      type="button"
                      onClick={() => setShowCurPass((p) => !p)}
                      title={showCurPass ? 'Hide password' : 'Show password'}
                    >
                      <i className={`ti ${showCurPass ? 'ti-eye-off' : 'ti-eye'}`}></i>
                    </Button>
                  </InputGroup>
                  <Form.Text className="text-muted">
                    If you haven&apos;t changed your password yet, your default password is your Date of Birth (e.g. DD-MM-YYYY or YYYY-MM-DD).
                  </Form.Text>
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label className="small fw-semibold">
                    New Password <span className="text-danger">*</span>
                  </Form.Label>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-lock text-muted"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type={showNewPass ? 'text' : 'password'}
                      id="new_pass"
                      name="newPassword"
                      placeholder="Enter new password (min. 6 chars)"
                      required
                      minLength={6}
                      value={formData.newPassword}
                      onChange={handleChange}
                    />
                    <Button
                      variant="outline-secondary"
                      type="button"
                      onClick={() => setShowNewPass((p) => !p)}
                      title={showNewPass ? 'Hide password' : 'Show password'}
                    >
                      <i className={`ti ${showNewPass ? 'ti-eye-off' : 'ti-eye'}`}></i>
                    </Button>
                  </InputGroup>
                </Form.Group>

                <Form.Group className="mb-4">
                  <Form.Label className="small fw-semibold">
                    Confirm New Password <span className="text-danger">*</span>
                  </Form.Label>
                  <InputGroup>
                    <InputGroup.Text>
                      <i className="ti ti-lock-check text-muted"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type={showConPass ? 'text' : 'password'}
                      id="con_pass"
                      name="confirmPassword"
                      placeholder="Confirm new password"
                      required
                      minLength={6}
                      value={formData.confirmPassword}
                      onChange={handleChange}
                    />
                    <Button
                      variant="outline-secondary"
                      type="button"
                      onClick={() => setShowConPass((p) => !p)}
                      title={showConPass ? 'Hide password' : 'Show password'}
                    >
                      <i className={`ti ${showConPass ? 'ti-eye-off' : 'ti-eye'}`}></i>
                    </Button>
                  </InputGroup>
                </Form.Group>

                <div className="d-flex align-items-center justify-content-end gap-2">
                  <Link to="/student/dashboard" className="btn btn-outline-secondary btn-sm">
                    Cancel
                  </Link>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    id="savePassBtn"
                    disabled={requestingOtp || submitting}
                  >
                    {requestingOtp ? (
                      <>
                        <Spinner animation="border" size="sm" className="me-1" />
                        Sending OTP...
                      </>
                    ) : (
                      <>
                        <i className="ti ti-check me-1"></i>Update Password
                      </>
                    )}
                  </Button>
                </div>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* 6-Digit Email OTP Confirmation Modal */}
      <Modal
        show={otpModalOpen}
        onHide={() => !submitting && setOtpModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!submitting}>
          <Modal.Title className="fw-bold h5 d-flex align-items-center gap-2">
            <i className="ti ti-shield-lock text-primary"></i>
            Confirm Password Change
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleConfirmPasswordChange}>
          <Modal.Body>
            <p className="text-muted small mb-3">
              Enter the 6-digit verification code sent to{' '}
              <strong className="text-dark">{otpMaskedEmail}</strong> to confirm changing your password.
            </p>

            {otpError && (
              <Alert variant="danger" className="py-2 small mb-3">
                <i className="ti ti-alert-circle me-1"></i>
                {otpError}
              </Alert>
            )}

            <div className="d-flex justify-content-between gap-2 mb-3" onPaste={handleOtpPaste}>
              {otpDigits.map((digit, idx) => (
                <Form.Control
                  key={idx}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  className="text-center fw-bold form-control-lg"
                  disabled={submitting}
                />
              ))}
            </div>

            <div className="d-flex align-items-center justify-content-between small">
              <span className="text-muted">Didn&apos;t receive the code?</span>
              <Button
                variant="link"
                size="sm"
                className="p-0 text-decoration-none fw-semibold"
                disabled={otpCooldown > 0 || requestingOtp || submitting}
                onClick={triggerOtpRequest}
              >
                {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend OTP'}
              </Button>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="outline-secondary"
              size="sm"
              disabled={submitting}
              onClick={() => setOtpModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={submitting || otpDigits.join('').length !== 6}
            >
              {submitting ? (
                <>
                  <Spinner animation="border" size="sm" className="me-1" />
                  Verifying...
                </>
              ) : (
                <>
                  <i className="ti ti-check me-1"></i>Confirm &amp; Update
                </>
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default StudentChangePassword;
