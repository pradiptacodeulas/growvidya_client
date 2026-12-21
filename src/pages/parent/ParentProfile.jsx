import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from '../../utils/toast';
import { Link } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Tab,
  Tabs,
} from 'react-bootstrap';
import apiClient from '../../api/axios.config';
import {
  getParentProfileApi,
  requestParentProfileOtpApi,
  updateParentProfileApi,
} from '../../api/parentAuth.api';
import { uploadFileApi } from '../../api/upload.api';
import { updateParentState } from '../../store/slices/parentAuthSlice';
import Avatar from '../../components/common/Avatar';
import AppSelect from '../../components/common/AppSelect';

const ParentProfile = () => {
  const dispatch = useDispatch();
  const { parent, activeChild, activeSchool } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'password'
  const [emailMissingWarning, setEmailMissingWarning] = useState('');

  // OTP Modal state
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

  // Dynamic Lookup Lists from DB
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
    occupation: '',
    address1: '',
    address2: '',
    country: '',
    state: '',
    city: '',
    postal_code: '',
    picture: '',
  });

  // Password State
  const [passwordData, setPasswordData] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Fetch Lookups from DB
  const fetchLookups = async () => {
    try {
      const res = await apiClient.get('/admin/academics/countries');
      const cList = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
        ? res.data
        : [];
      setCountries(cList);
      return cList;
    } catch (e) {
      console.error('Failed to load countries:', e);
      return [];
    }
  };

  const fetchStatesByCountry = async (countryId) => {
    if (!countryId) {
      setStates([]);
      setCities([]);
      return [];
    }
    try {
      setLoadingStates(true);
      const res = await apiClient.get(`/admin/academics/states?country_id=${countryId}`);
      const list = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
        ? res.data
        : [];
      setStates(list);
      return list;
    } catch (e) {
      console.error('Failed to load states:', e);
      setStates([]);
      return [];
    } finally {
      setLoadingStates(false);
    }
  };

  const fetchCitiesByState = async (stateId) => {
    if (!stateId) {
      setCities([]);
      return [];
    }
    try {
      setLoadingCities(true);
      const res = await apiClient.get(`/admin/academics/cities?state_id=${stateId}`);
      const list = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
        ? res.data
        : [];
      setCities(list);
      return list;
    } catch (e) {
      console.error('Failed to load cities:', e);
      setCities([]);
      return [];
    } finally {
      setLoadingCities(false);
    }
  };

  const loadProfile = useCallback(async () => {
    try {
      setLoading(true);
      const [cList, profileRes] = await Promise.all([
        fetchLookups(),
        getParentProfileApi(activeChild?.id).catch(() => null),
      ]);

      const p = profileRes?.data?.data?.parent || profileRes?.data?.parent || parent || {};

      let initialCountry = p.country ? String(p.country) : '';
      let initialState = p.state ? String(p.state) : '';
      let initialCity = p.city ? String(p.city) : '';

      if (!initialCountry && cList && cList.length > 0) {
        const india = cList.find(
          (c) => String(c.name).toLowerCase() === 'india' || c.id === 101
        );
        if (india) initialCountry = String(india.id);
      }

      setFormData({
        first_name: p.firstName || p.first_name || '',
        last_name: p.lastName || p.last_name || '',
        phone: p.phone || '',
        email: p.email || '',
        occupation: p.occupation || '',
        address1: p.address1 || '',
        address2: p.address2 || '',
        country: initialCountry,
        state: initialState,
        city: initialCity,
        postal_code: p.postalCode || p.postal_code || '',
        picture: p.picture || '',
      });

      if (initialCountry) {
        const loadedStates = await fetchStatesByCountry(initialCountry);
        if (initialState && loadedStates.length > 0) {
          const matchedState = loadedStates.find(
            (s) =>
              String(s.id) === String(initialState) ||
              String(s.name || s.state).toLowerCase() ===
                String(p.stateName || initialState).toLowerCase()
          );
          if (matchedState) {
            initialState = String(matchedState.id);
            setFormData((prev) => ({ ...prev, state: initialState }));
          }
        }

        if (initialState) {
          const loadedCities = await fetchCitiesByState(initialState);
          if (initialCity && loadedCities.length > 0) {
            const matchedCity = loadedCities.find(
              (c) =>
                String(c.id) === String(initialCity) ||
                String(c.name || c.city).toLowerCase() ===
                  String(p.cityName || initialCity).toLowerCase()
            );
            if (matchedCity) {
              initialCity = String(matchedCity.id);
              setFormData((prev) => ({ ...prev, city: initialCity }));
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to load parent profile:', err);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSchool?.schoolId, activeChild?.id]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const countryOptions = useMemo(
    () =>
      countries.map((c) => ({
        value: String(c.id),
        label: c.name || c.country || c.country_name || String(c.id),
      })),
    [countries]
  );

  const stateOptions = useMemo(
    () =>
      states.map((s) => ({
        value: String(s.id),
        label: s.name || s.state || s.state_name || String(s.id),
      })),
    [states]
  );

  const cityOptions = useMemo(
    () =>
      cities.map((c) => ({
        value: String(c.id),
        label: c.name || c.city || c.city_name || String(c.id),
      })),
    [cities]
  );

  const handleCountryChange = async (selectedCountry) => {
    setFormData((prev) => ({
      ...prev,
      country: selectedCountry,
      state: '',
      city: '',
    }));
    setCities([]);
    if (selectedCountry) {
      await fetchStatesByCountry(selectedCountry);
    } else {
      setStates([]);
    }
  };

  const handleStateChange = async (selectedState) => {
    setFormData((prev) => ({
      ...prev,
      state: selectedState,
      city: '',
    }));
    if (selectedState) {
      await fetchCitiesByState(selectedState);
    } else {
      setCities([]);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be less than 5MB.');
      return;
    }

    try {
      setUploadingPhoto(true);
      const uploadRes = await uploadFileApi(file, 'parent/profile');
      const uploadedPath =
        uploadRes?.data?.file_path || uploadRes?.data?.url || uploadRes?.file_path;

      if (uploadedPath) {
        setFormData((prev) => ({ ...prev, picture: uploadedPath }));
        const updateRes = await updateParentProfileApi({ picture: uploadedPath });
        const updatedParent = updateRes?.data?.data?.parent || updateRes?.data?.parent;
        if (updatedParent) {
          dispatch(updateParentState(updatedParent));
        }
        toast.success('Profile picture updated successfully!');
      }
    } catch (err) {
      console.error('Photo upload failed:', err);
      toast.error(err.response?.data?.message || 'Failed to upload picture.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();

    if (!formData.first_name.trim()) {
      toast.warning('First name is required.');
      return;
    }

    try {
      setSaving(true);
      const { phone: _phone, email: _email, ...updatableData } = formData;
      const res = await updateParentProfileApi(updatableData);
      const updatedParent = res?.data?.data?.parent || res?.data?.parent;
      if (updatedParent) {
        dispatch(updateParentState(updatedParent));
      }
      toast.success('Profile details saved successfully!');
    } catch (err) {
      console.error('Profile update failed:', err);
      toast.error(err.response?.data?.message || 'Failed to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const triggerParentOtpRequest = async () => {
    try {
      setRequestingOtp(true);
      setOtpError('');
      setEmailMissingWarning('');

      const res = await requestParentProfileOtpApi({
        action: 'change_password',
        current_password: passwordData.current_password,
        new_password: passwordData.new_password,
      });

      const resData = res?.data?.data || res?.data || res;
      const masked = resData?.maskedEmail || formData.email;
      setOtpMaskedEmail(masked);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpCooldown(30);
      setOtpModalOpen(true);
      toast.info(
        res?.data?.message ||
          res?.message ||
          `A 6-digit verification code has been sent to ${masked}`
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

  const handleSavePassword = async (e) => {
    e.preventDefault();

    if (!passwordData.current_password) {
      toast.warning('Please enter your current password.');
      return;
    }
    if (!passwordData.new_password) {
      toast.warning('Please enter a new password.');
      return;
    }
    if (passwordData.new_password.length < 6) {
      toast.warning('New password must be at least 6 characters long.');
      return;
    }
    if (passwordData.new_password !== passwordData.confirm_password) {
      toast.error('New password and confirm password do not match.');
      return;
    }

    await triggerParentOtpRequest();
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

  const handleConfirmParentOtp = async (e) => {
    if (e) e.preventDefault();
    const otpValue = otpDigits.join('');
    if (otpValue.length !== 6) {
      setOtpError('Please enter the complete 6-digit verification code.');
      return;
    }

    try {
      setSaving(true);
      setOtpError('');

      await updateParentProfileApi({
        current_password: passwordData.current_password,
        new_password: passwordData.new_password,
        otp: otpValue,
      });
      toast.success('Password updated successfully!');
      setPasswordData({
        current_password: '',
        new_password: '',
        confirm_password: '',
      });
      setOtpModalOpen(false);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to verify OTP and change password.';
      setOtpError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const fullName = `${formData.first_name} ${formData.last_name}`.trim() || 'Parent';

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 border-bottom pb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">My Profile</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/parent/dashboard">Parent Portal</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Account Settings
              </li>
            </ol>
          </nav>
        </Col>
      </Row>

      {loading ? (
        <Card className="shadow-sm text-center py-5">
          <Card.Body className="text-muted">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span>Loading profile settings...</span>
          </Card.Body>
        </Card>
      ) : (
        <Row className="align-items-start g-4">
          {/* Left Column: Compact Profile Card */}
          <Col xl={4} lg={5}>
            <Card className="shadow-sm mb-0">
              <Card.Body className="text-center p-4">
                <div
                  className="position-relative d-inline-block mb-2"
                  style={{ width: '90px', height: '90px' }}
                >
                  <Avatar
                    src={formData.picture}
                    name={fullName}
                    size={90}
                    rounded={true}
                    className="rounded-circle"
                    style={{ border: '2px solid #e2e8f0' }}
                  />

                  <label
                    htmlFor="parent_photo_upload"
                    className="btn btn-primary btn-sm rounded-circle position-absolute bottom-0 end-0 p-0 d-inline-flex align-items-center justify-content-center"
                    style={{
                      width: '28px',
                      height: '28px',
                      cursor: 'pointer',
                      border: '2px solid #ffffff',
                    }}
                    title="Upload Photo"
                  >
                    {uploadingPhoto ? (
                      <Spinner
                        animation="border"
                        size="sm"
                        className="text-white"
                        style={{ width: '12px', height: '12px' }}
                      />
                    ) : (
                      <i className="ti ti-camera small"></i>
                    )}
                  </label>
                  <input
                    type="file"
                    id="parent_photo_upload"
                    className="d-none"
                    accept="image/png, image/jpeg, image/jpg"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                  />
                </div>

                <h5 className="mb-1 fw-bold text-dark">{fullName}</h5>
                <Badge bg="primary-subtle" text="primary-emphasis" className="mb-2">
                  Parent Account
                </Badge>
                <p className="text-muted small mb-3">
                  {activeChild?.branch_name ||
                    activeChild?.branchName ||
                    parent?.branchName ||
                    parent?.branch_name ||
                    activeSchool?.schoolName ||
                    activeSchool?.school_name ||
                    parent?.schoolName ||
                    parent?.school_name ||
                    ''}
                </p>

                <div className="w-100 border-top pt-2 text-start small">
                  <div className="d-flex justify-content-between py-1">
                    <span className="text-muted">Relation:</span>
                    <strong className="text-dark">{parent?.relation || '—'}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="text-muted">Occupation:</span>
                    <strong className="text-dark">{formData.occupation || '-'}</strong>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="text-muted">Phone:</span>
                    <span className="text-dark">{formData.phone || '-'}</span>
                  </div>
                  <div className="d-flex justify-content-between py-1">
                    <span className="text-muted">Email:</span>
                    <span className="text-dark text-break text-end">{formData.email || '-'}</span>
                  </div>
                </div>
              </Card.Body>
            </Card>
          </Col>

          {/* Right Column: Edit Profile & Password Form */}
          <Col xl={8} lg={7}>
            {emailMissingWarning && (
              <Alert variant="warning" className="d-flex align-items-center mb-3">
                <i className="ti ti-alert-triangle fs-5 me-2"></i>
                <div>{emailMissingWarning}</div>
              </Alert>
            )}

            <Tabs
              id="parent-profile-tabs"
              activeKey={activeTab}
              onSelect={(k) => k && setActiveTab(k)}
              className="mb-3"
            >
              <Tab
                eventKey="profile"
                title="Personal Info"
              >
                <Card className="shadow-sm">
                  <Card.Body className="p-4">
                    <Form onSubmit={handleSaveProfile}>
                      <h6 className="fw-bold text-dark mb-3">
                        Basic Profile
                      </h6>
                      <Row className="g-3 mb-3">
                        <Col md={6}>
                          <Form.Group controlId="parentFirstName">
                            <Form.Label className="fw-semibold">
                              First Name <strong className="text-danger">*</strong>
                            </Form.Label>
                            <Form.Control
                              type="text"
                              name="first_name"
                              value={formData.first_name}
                              onChange={handleInputChange}
                              required
                            />
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="parentLastName">
                            <Form.Label className="fw-semibold">Last Name</Form.Label>
                            <Form.Control
                              type="text"
                              name="last_name"
                              value={formData.last_name}
                              onChange={handleInputChange}
                            />
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="parentPhone">
                            <Form.Label className="fw-semibold">Contact Phone</Form.Label>
                            <Form.Control
                              type="tel"
                              className="bg-light"
                              name="phone"
                              value={formData.phone}
                              readOnly
                              disabled
                            />
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="parentEmail">
                            <Form.Label className="fw-semibold">Email Address</Form.Label>
                            <Form.Control
                              type="email"
                              className="bg-light"
                              name="email"
                              value={formData.email}
                              readOnly
                              disabled
                            />
                          </Form.Group>
                        </Col>

                        <Col md={12}>
                          <Form.Group controlId="parentOccupation">
                            <Form.Label className="fw-semibold">Occupation</Form.Label>
                            <Form.Control
                              type="text"
                              name="occupation"
                              value={formData.occupation}
                              onChange={handleInputChange}
                              placeholder="e.g. Software Engineer, Business Owner"
                            />
                          </Form.Group>
                        </Col>
                      </Row>

                      <hr className="my-4 text-muted" />

                      <h6 className="fw-bold text-dark mb-3">
                        Address Details
                      </h6>

                      <Row className="g-3">
                        <Col md={6}>
                          <Form.Group controlId="parentAddress1">
                            <Form.Label className="fw-semibold">Address Line 1</Form.Label>
                            <Form.Control
                              type="text"
                              name="address1"
                              value={formData.address1}
                              onChange={handleInputChange}
                            />
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="parentAddress2">
                            <Form.Label className="fw-semibold">Address Line 2</Form.Label>
                            <Form.Control
                              type="text"
                              name="address2"
                              value={formData.address2}
                              onChange={handleInputChange}
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="parentCountry">
                            <Form.Label className="fw-semibold">Country</Form.Label>
                            <AppSelect
                              id="parent-country-select"
                              options={countryOptions}
                              value={
                                countryOptions.find(
                                  (opt) => opt.value === String(formData.country)
                                ) || null
                              }
                              onChange={(opt) => handleCountryChange(opt ? opt.value : '')}
                              placeholder="Select Country"
                              isClearable
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="parentState">
                            <Form.Label className="fw-semibold">
                              State{' '}
                              {loadingStates && (
                                <Spinner animation="border" size="sm" className="ms-1" />
                              )}
                            </Form.Label>
                            <AppSelect
                              id="parent-state-select"
                              options={stateOptions}
                              value={
                                stateOptions.find(
                                  (opt) => opt.value === String(formData.state)
                                ) || null
                              }
                              onChange={(opt) => handleStateChange(opt ? opt.value : '')}
                              placeholder={
                                formData.country ? 'Select State' : 'Select Country first'
                              }
                              isLoading={loadingStates}
                              isDisabled={!formData.country || loadingStates}
                              isClearable
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="parentCity">
                            <Form.Label className="fw-semibold">
                              City{' '}
                              {loadingCities && (
                                <Spinner animation="border" size="sm" className="ms-1" />
                              )}
                            </Form.Label>
                            <AppSelect
                              id="parent-city-select"
                              options={cityOptions}
                              value={
                                cityOptions.find((opt) => opt.value === String(formData.city)) ||
                                null
                              }
                              onChange={(opt) =>
                                setFormData((prev) => ({
                                  ...prev,
                                  city: opt ? opt.value : '',
                                }))
                              }
                              placeholder={formData.state ? 'Select City' : 'Select State first'}
                              isLoading={loadingCities}
                              isDisabled={!formData.state || loadingCities}
                              isClearable
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="parentPostalCode">
                            <Form.Label className="fw-semibold">Postal Code</Form.Label>
                            <Form.Control
                              type="text"
                              name="postal_code"
                              value={formData.postal_code}
                              onChange={handleInputChange}
                            />
                          </Form.Group>
                        </Col>
                      </Row>

                      <div className="text-end border-top pt-3 mt-4">
                        <Button type="submit" variant="primary" className="px-4" disabled={saving}>
                          {saving ? (
                            <>
                              <Spinner animation="border" size="sm" className="me-2" />
                              Saving...
                            </>
                          ) : (
                            'Save Changes'
                          )}
                        </Button>
                      </div>
                    </Form>
                  </Card.Body>
                </Card>
              </Tab>

              <Tab
                eventKey="password"
                title="Change Password"
              >
                <Card className="shadow-sm">
                  <Card.Body className="p-4">
                    <Form onSubmit={handleSavePassword}>
                      <Row className="g-3">
                        <Col md={12}>
                          <Form.Group controlId="parentCurrentPassword">
                            <Form.Label className="fw-semibold">
                              Current Password <strong className="text-danger">*</strong>
                            </Form.Label>
                            <InputGroup>
                              <Form.Control
                                type={showCurrentPassword ? 'text' : 'password'}
                                name="current_password"
                                value={passwordData.current_password}
                                onChange={handlePasswordChange}
                                required
                                placeholder="Enter current password"
                              />
                              <Button
                                type="button"
                                variant="outline-secondary"
                                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                              >
                                <i
                                  className={showCurrentPassword ? 'ti ti-eye' : 'ti ti-eye-off'}
                                ></i>
                              </Button>
                            </InputGroup>
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="parentNewPassword">
                            <Form.Label className="fw-semibold">
                              New Password <strong className="text-danger">*</strong>
                            </Form.Label>
                            <InputGroup>
                              <Form.Control
                                type={showNewPassword ? 'text' : 'password'}
                                name="new_password"
                                value={passwordData.new_password}
                                onChange={handlePasswordChange}
                                required
                                placeholder="Min. 6 characters"
                              />
                              <Button
                                type="button"
                                variant="outline-secondary"
                                onClick={() => setShowNewPassword(!showNewPassword)}
                              >
                                <i className={showNewPassword ? 'ti ti-eye' : 'ti ti-eye-off'}></i>
                              </Button>
                            </InputGroup>
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="parentConfirmPassword">
                            <Form.Label className="fw-semibold">
                              Confirm New Password <strong className="text-danger">*</strong>
                            </Form.Label>
                            <InputGroup>
                              <Form.Control
                                type={showConfirmPassword ? 'text' : 'password'}
                                name="confirm_password"
                                value={passwordData.confirm_password}
                                onChange={handlePasswordChange}
                                required
                                placeholder="Confirm new password"
                              />
                              <Button
                                type="button"
                                variant="outline-secondary"
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                              >
                                <i
                                  className={showConfirmPassword ? 'ti ti-eye' : 'ti ti-eye-off'}
                                ></i>
                              </Button>
                            </InputGroup>
                          </Form.Group>
                        </Col>
                      </Row>

                      <div className="text-end border-top pt-3 mt-4">
                        <Button
                          type="submit"
                          variant="primary"
                          className="px-4"
                          disabled={requestingOtp || saving}
                        >
                          {requestingOtp ? (
                            <>
                              <Spinner animation="border" size="sm" className="me-2" />
                              Sending OTP...
                            </>
                          ) : (
                            'Update Password'
                          )}
                        </Button>
                      </div>
                    </Form>
                  </Card.Body>
                </Card>
              </Tab>
            </Tabs>
          </Col>
        </Row>
      )}

      {/* 6-Digit Email OTP Confirmation Modal (Password Change) */}
      <Modal
        show={otpModalOpen}
        onHide={() => !saving && setOtpModalOpen(false)}
        centered
        backdrop={saving ? 'static' : true}
      >
        <Modal.Header closeButton={!saving}>
          <Modal.Title as="h5" className="fw-bold">
            Confirm Password Change
          </Modal.Title>
        </Modal.Header>

        <Form onSubmit={handleConfirmParentOtp}>
          <Modal.Body className="p-4">
            <p className="text-muted small mb-3">
              Enter the 6-digit verification code sent to{' '}
              <strong className="text-dark">{otpMaskedEmail}</strong> to confirm changing your
              password.
            </p>

            {otpError && (
              <Alert variant="danger" className="py-2 px-3 small mb-3">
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
                  className="text-center fw-bold fs-5"
                  style={{ height: '48px' }}
                  disabled={saving}
                />
              ))}
            </div>

            <div className="d-flex align-items-center justify-content-between small">
              <span className="text-muted">Didn&apos;t receive the code?</span>
              <Button
                type="button"
                variant="link"
                className="p-0 text-primary fw-semibold text-decoration-none"
                disabled={otpCooldown > 0 || requestingOtp || saving}
                onClick={triggerParentOtpRequest}
              >
                {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend OTP'}
              </Button>
            </div>
          </Modal.Body>

          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              disabled={saving}
              onClick={() => setOtpModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="d-inline-flex align-items-center"
              disabled={saving || otpDigits.join('').length !== 6}
            >
              {saving ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Verifying &amp; Updating...
                </>
              ) : (
                'Confirm & Update'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default ParentProfile;
