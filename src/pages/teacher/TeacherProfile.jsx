import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { toast } from 'react-toastify';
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
  getTeacherProfileApi,
  requestTeacherProfileOtpApi,
  updateTeacherProfileApi,
} from '../../api/teacherAuth.api';
import { uploadFileApi } from '../../api/upload.api';
import { updateTeacherState } from '../../store/slices/teacherAuthSlice';
import { resolveImageUrl, maleUserDefault } from '../../utils/url.util';
import AppSelect from '../../components/common/AppSelect';

const GENDER_OPTIONS = [
  { value: '1', label: 'Male' },
  { value: '2', label: 'Female' },
  { value: '3', label: 'Others' },
];

const TeacherProfile = () => {
  const dispatch = useDispatch();
  const teacherRedux = useSelector((state) => state.teacherAuth?.teacher || state.teacherAuth?.user);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'password'
  const [emailMissingWarning, setEmailMissingWarning] = useState('');

  // OTP Modal state
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpAction, setOtpAction] = useState('profile'); // 'profile' | 'password'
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
  const [bloodGroups, setBloodGroups] = useState([]);
  const [maritalStatuses, setMaritalStatuses] = useState([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    primary_contact_number: '',
    email_address: '',
    gender: '1',
    date_of_birth: '',
    blood_group: '',
    marital_status: '',
    qualification: '',
    work_experience: '',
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

  // Read-only meta info
  const [metaInfo, setMetaInfo] = useState({
    teacherId: '',
    schoolName: '',
    className: '',
    sectionName: '',
    subjectName: '',
    classAssignments: [],
    dateOfJoining: '',
  });

  // Memoized AppSelect options
  const bloodGroupOptions = useMemo(() => {
    const opts = bloodGroups.map((bg) => ({
      value: String(bg.id),
      label: bg.blood_group || bg.name || `Blood Group ${bg.id}`,
    }));
    if (
      formData.blood_group &&
      !opts.some((o) => String(o.value) === String(formData.blood_group))
    ) {
      opts.push({
        value: String(formData.blood_group),
        label: String(formData.blood_group),
      });
    }
    return opts;
  }, [bloodGroups, formData.blood_group]);

  const maritalStatusOptions = useMemo(() => {
    const opts = maritalStatuses.map((ms) => ({
      value: String(ms.id),
      label: ms.marital_status || ms.name || `Status ${ms.id}`,
    }));
    if (
      formData.marital_status &&
      !opts.some((o) => String(o.value) === String(formData.marital_status))
    ) {
      opts.push({
        value: String(formData.marital_status),
        label: String(formData.marital_status),
      });
    }
    return opts;
  }, [maritalStatuses, formData.marital_status]);

  const countryOptions = useMemo(
    () =>
      countries.map((c) => ({
        value: String(c.id),
        label: c.name || c.country || c.country_name || `Country ${c.id}`,
      })),
    [countries]
  );

  const stateOptions = useMemo(
    () =>
      states.map((s) => ({
        value: String(s.id),
        label: s.name || s.state || s.state_name || `State ${s.id}`,
      })),
    [states]
  );

  const cityOptions = useMemo(
    () =>
      cities.map((c) => ({
        value: String(c.id),
        label: c.name || c.city || c.city_name || `City ${c.id}`,
      })),
    [cities]
  );

  // Fetch Lookups from DB
  const fetchLookups = async () => {
    try {
      const [countryRes, bloodRes, maritalRes] = await Promise.allSettled([
        apiClient.get('/admin/academics/countries'),
        apiClient.get('/admin/academics/blood-groups'),
        apiClient.get('/admin/academics/marital-statuses'),
      ]);

      const cList =
        countryRes.status === 'fulfilled'
          ? Array.isArray(countryRes.value.data?.data)
            ? countryRes.value.data.data
            : Array.isArray(countryRes.value.data)
            ? countryRes.value.data
            : []
          : [];
      setCountries(cList);

      const bgList =
        bloodRes.status === 'fulfilled'
          ? Array.isArray(bloodRes.value.data?.data)
            ? bloodRes.value.data.data
            : Array.isArray(bloodRes.value.data)
            ? bloodRes.value.data
            : []
          : [];
      setBloodGroups(bgList);

      const msList =
        maritalRes.status === 'fulfilled'
          ? Array.isArray(maritalRes.value.data?.data)
            ? maritalRes.value.data.data
            : Array.isArray(maritalRes.value.data)
            ? maritalRes.value.data
            : []
          : [];
      setMaritalStatuses(msList);

      return { cList, bgList, msList };
    } catch (e) {
      console.error('Failed to load lookups:', e);
      return { cList: [], bgList: [], msList: [] };
    }
  };

  // Fetch States by Country ID from DB
  const fetchStatesByCountry = async (countryId) => {
    if (!countryId) {
      setStates([]);
      setCities([]);
      return [];
    }
    try {
      setLoadingStates(true);
      const res = await apiClient.get(`/admin/academics/states?country_id=${countryId}`);
      const list = Array.isArray(res.data?.data) ? res.data.data : Array.isArray(res.data) ? res.data : [];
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

  // Fetch Cities by State ID from DB
  const fetchCitiesByState = async (stateId) => {
    if (!stateId) {
      setCities([]);
      return [];
    }
    try {
      setLoadingCities(true);
      const res = await apiClient.get(`/admin/academics/cities?state_id=${stateId}`);
      const list = Array.isArray(res.data?.data) ? res.data.data : Array.isArray(res.data) ? res.data : [];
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

  // Initial Load: Fetch Profile & Match Dropdown Values
  const loadProfileAndLocations = useCallback(async () => {
    try {
      setLoading(true);
      const [{ cList, bgList, msList }, profileRes] = await Promise.all([
        fetchLookups(),
        getTeacherProfileApi().catch(() => null),
      ]);

      const t = profileRes?.data?.teacher || teacherRedux || {};

      let initialCountry = t.country ? String(t.country) : '';
      let initialState = t.state ? String(t.state) : '';
      let initialCity = t.city ? String(t.city) : '';

      // Default country to India (101) if not set
      if (!initialCountry && cList && cList.length > 0) {
        const india = cList.find((c) => String(c.name).toLowerCase() === 'india' || c.id === 101);
        if (india) initialCountry = String(india.id);
      }

      // Robust Match for Blood Group (by numeric ID, string code, or resolved name)
      const rawBg = t.bloodGroup || t.blood_group || t.bloodGroupName || '';
      let initialBloodGroup = '';
      if (rawBg && bgList && bgList.length > 0) {
        const matched = bgList.find(
          (bg) =>
            String(bg.id) === String(rawBg) ||
            String(bg.blood_group || bg.name || '').toLowerCase() === String(rawBg).toLowerCase() ||
            String(bg.blood_group || bg.name || '').toLowerCase() === String(t.bloodGroupName || '').toLowerCase()
        );
        if (matched) {
          initialBloodGroup = String(matched.id);
        } else {
          initialBloodGroup = String(rawBg);
        }
      } else if (rawBg) {
        initialBloodGroup = String(rawBg);
      }

      // Robust Match for Marital Status (by numeric ID, string name, or resolved status)
      const rawMs = t.maritalStatus || t.marital_status || t.maritalStatusName || '';
      let initialMaritalStatus = '';
      if (rawMs && msList && msList.length > 0) {
        const matched = msList.find(
          (ms) =>
            String(ms.id) === String(rawMs) ||
            String(ms.marital_status || ms.name || '').toLowerCase() === String(rawMs).toLowerCase() ||
            String(ms.marital_status || ms.name || '').toLowerCase() === String(t.maritalStatusName || '').toLowerCase()
        );
        if (matched) {
          initialMaritalStatus = String(matched.id);
        } else if (String(rawMs).toLowerCase() === 'single') {
          initialMaritalStatus = '1';
        } else if (String(rawMs).toLowerCase() === 'married') {
          initialMaritalStatus = '2';
        } else if (String(rawMs).toLowerCase() === 'divorced') {
          initialMaritalStatus = '3';
        } else if (String(rawMs).toLowerCase() === 'widowed') {
          initialMaritalStatus = '4';
        } else {
          initialMaritalStatus = String(rawMs);
        }
      } else if (rawMs) {
        initialMaritalStatus = String(rawMs);
      }

      // Work Experience string
      const initialWorkExperience =
        t.workExperience !== undefined && t.workExperience !== null
          ? String(t.workExperience)
          : t.work_experience !== undefined && t.work_experience !== null
          ? String(t.work_experience)
          : '';

      setFormData({
        first_name: t.firstName || t.first_name || '',
        last_name: t.lastName || t.last_name || '',
        primary_contact_number: t.phone || t.primary_contact_number || '',
        email_address: t.email || t.email_address || '',
        gender: String(t.gender || '1'),
        date_of_birth: t.dateOfBirth ? String(t.dateOfBirth).slice(0, 10) : t.date_of_birth ? String(t.date_of_birth).slice(0, 10) : '',
        blood_group: initialBloodGroup,
        marital_status: initialMaritalStatus,
        qualification: t.qualification || '',
        work_experience: initialWorkExperience,
        address1: t.address1 || t.address || '',
        address2: t.address2 || '',
        country: initialCountry,
        state: initialState,
        city: initialCity,
        postal_code: t.postalCode || t.postal_code || '',
        picture: t.picture || '',
      });

      const rawAssignments = t.classAssignments || t.class_assignments || [];
      const seenAssignments = new Set();
      const assignments = rawAssignments.filter((a) => {
        const key = `${a.class_id || a.class_name}-${a.subject_id || a.subject_name || 0}`;
        if (seenAssignments.has(key)) return false;
        seenAssignments.add(key);
        return true;
      });
      const classNames =
        (assignments.length > 0
          ? assignments
              .map((a) => a.class_name)
              .filter(Boolean)
              .filter((v, i, a) => a.indexOf(v) === i)
              .join(', ')
          : null) ||
        t.className ||
        t.class_name ||
        '';

      const subjectNames =
        (assignments.length > 0
          ? assignments
              .map((a) => a.subject_name)
              .filter(Boolean)
              .filter((v, i, a) => a.indexOf(v) === i)
              .join(', ')
          : null) ||
        t.subjectName ||
        t.subject_name ||
        '';

      setMetaInfo({
        teacherId: t.teacherId || t.teacher_id || '',
        schoolName: t.schoolName || t.school_name || '',
        className: classNames,
        sectionName: t.sectionName || t.section_name || '',
        subjectName: subjectNames,
        classAssignments: assignments,
        dateOfJoining: t.dateOfJoining ? String(t.dateOfJoining).slice(0, 10) : t.date_of_joining ? String(t.date_of_joining).slice(0, 10) : '',
      });

      // Cascading load of states and cities for existing profile address
      if (initialCountry) {
        const loadedStates = await fetchStatesByCountry(initialCountry);
        if (initialState && loadedStates.length > 0) {
          const matchedState = loadedStates.find(
            (s) => String(s.id) === String(initialState) || String(s.name || s.state).toLowerCase() === String(t.stateName || initialState).toLowerCase()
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
              (c) => String(c.id) === String(initialCity) || String(c.name || c.city).toLowerCase() === String(t.cityName || initialCity).toLowerCase()
            );
            if (matchedCity) {
              initialCity = String(matchedCity.id);
              setFormData((prev) => ({ ...prev, city: initialCity }));
            }
          }
        }
      }
    } catch (err) {
      console.error('Failed to load teacher profile and locations:', err);
      toast.error('Failed to load profile details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfileAndLocations();
  }, [loadProfileAndLocations]);

  // Country Change Handler
  const handleCountryChange = async (selectedCountryVal) => {
    const selectedCountry =
      typeof selectedCountryVal === 'object' && selectedCountryVal !== null
        ? selectedCountryVal?.target?.value ?? selectedCountryVal?.value ?? ''
        : String(selectedCountryVal || '');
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

  // State Change Handler
  const handleStateChange = async (selectedStateVal) => {
    const selectedState =
      typeof selectedStateVal === 'object' && selectedStateVal !== null
        ? selectedStateVal?.target?.value ?? selectedStateVal?.value ?? ''
        : String(selectedStateVal || '');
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

  // Photo Upload Handler (Clean static container)
  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be less than 5MB.');
      return;
    }

    try {
      setUploadingPhoto(true);
      const uploadRes = await uploadFileApi(file, 'teacher/profile');
      const uploadedPath =
        uploadRes?.data?.file_path || uploadRes?.data?.url || uploadRes?.file_path;

      if (uploadedPath) {
        setFormData((prev) => ({ ...prev, picture: uploadedPath }));
        const updateRes = await updateTeacherProfileApi({ picture: uploadedPath });
        if (updateRes?.data?.teacher) {
          dispatch(updateTeacherState(updateRes.data.teacher));
        }
        toast.success('Profile picture updated successfully!');
      }
    } catch (err) {
      console.error('Photo upload failed:', err);
      toast.error(err.response?.data?.message || 'Failed to upload profile picture.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Save Profile Details Handler (Direct save, no OTP)
  const handleSaveProfile = async (e) => {
    e.preventDefault();

    if (!formData.first_name.trim()) {
      toast.warning('First name is required.');
      return;
    }

    try {
      setSaving(true);
      const res = await updateTeacherProfileApi(formData);
      if (res?.data?.teacher) {
        const updated = res.data.teacher;
        dispatch(updateTeacherState(updated));
        if (updated.className || updated.class_name) {
          setMetaInfo((prev) => ({
            ...prev,
            className: updated.className || updated.class_name || prev.className,
            sectionName: updated.sectionName || updated.section_name || prev.sectionName,
            subjectName: updated.subjectName || updated.subject_name || prev.subjectName,
          }));
        }
      }
      toast.success('Profile details saved successfully!');
    } catch (err) {
      console.error('Profile update failed:', err);
      toast.error(err.response?.data?.message || 'Failed to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const triggerTeacherOtpRequest = async () => {
    try {
      setRequestingOtp(true);
      setOtpError('');
      setEmailMissingWarning('');

      const res = await requestTeacherProfileOtpApi({
        action: 'change_password',
        email_address: formData.email_address,
        current_password: passwordData.current_password,
        new_password: passwordData.new_password,
      });

      const masked = res?.data?.maskedEmail || res?.maskedEmail || formData.email_address;
      setOtpMaskedEmail(masked);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpCooldown(30);
      setOtpAction('password');
      setOtpModalOpen(true);
      toast.info(res?.message || `A 6-digit verification code has been sent to ${masked}`);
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

  // Change Password Handler (Step 1: Request OTP)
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

    await triggerTeacherOtpRequest();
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

  const handleConfirmTeacherOtp = async (e) => {
    if (e) e.preventDefault();
    const otpValue = otpDigits.join('');
    if (otpValue.length !== 6) {
      setOtpError('Please enter the complete 6-digit verification code.');
      return;
    }

    try {
      setSaving(true);
      setOtpError('');

      await updateTeacherProfileApi({
        current_password: passwordData.current_password,
        new_password: passwordData.new_password,
        otp: otpValue,
      });
      toast.success('Password changed successfully!');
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

  const fullName = `${formData.first_name} ${formData.last_name}`.trim() || 'Teacher';

  const selectedBloodGroupOption = useMemo(
    () =>
      bloodGroupOptions.find((opt) => String(opt.value) === String(formData.blood_group)) || null,
    [bloodGroupOptions, formData.blood_group]
  );

  const selectedMaritalStatusOption = useMemo(
    () =>
      maritalStatusOptions.find(
        (opt) => String(opt.value) === String(formData.marital_status)
      ) || null,
    [maritalStatusOptions, formData.marital_status]
  );

  const selectedCountryOption = useMemo(
    () => countryOptions.find((opt) => String(opt.value) === String(formData.country)) || null,
    [countryOptions, formData.country]
  );

  const selectedStateOption = useMemo(
    () => stateOptions.find((opt) => String(opt.value) === String(formData.state)) || null,
    [stateOptions, formData.state]
  );

  const selectedCityOption = useMemo(
    () => cityOptions.find((opt) => String(opt.value) === String(formData.city)) || null,
    [cityOptions, formData.city]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 border-bottom pb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">My Profile</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Profile Settings
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5">
            <Spinner animation="border" variant="primary" size="sm" className="me-2" />
            <span className="text-muted">Loading profile details...</span>
          </Card.Body>
        </Card>
      ) : (
        <Row className="align-items-start g-4">
          {/* Left Column: Clean Compact Static Profile Card */}
          <Col xl={4} lg={5} className="align-self-start">
            <Card className="shadow-sm border-0 mb-0">
              <Card.Body className="text-center p-3">
                {/* Compact Static Photo Container */}
                <div
                  className="position-relative d-inline-block mb-2"
                  style={{ width: '90px', height: '90px' }}
                >
                  <div
                    style={{
                      width: '90px',
                      height: '90px',
                      borderRadius: '50%',
                      overflow: 'hidden',
                      border: '2px solid #e2e8f0',
                      backgroundColor: '#f8fafc',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <img
                      src={resolveImageUrl(formData.picture, maleUserDefault)}
                      alt={fullName}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = maleUserDefault;
                      }}
                    />
                  </div>

                  <label
                    htmlFor="teacher_photo_upload"
                    className="btn btn-primary btn-sm rounded-circle position-absolute bottom-0 end-0 p-0 d-flex align-items-center justify-content-center"
                    style={{
                      width: '28px',
                      height: '28px',
                      cursor: 'pointer',
                      border: '2px solid #ffffff',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
                    }}
                    title="Upload Profile Picture"
                  >
                    {uploadingPhoto ? (
                      <Spinner
                        animation="border"
                        size="sm"
                        variant="light"
                        style={{ width: '12px', height: '12px' }}
                      />
                    ) : (
                      <i className="ti ti-camera small"></i>
                    )}
                  </label>
                  <input
                    type="file"
                    id="teacher_photo_upload"
                    className="d-none"
                    accept="image/png, image/jpeg, image/jpg"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                  />
                </div>

                <h5 className="mb-0 fw-bold text-dark">{fullName}</h5>
                <div className="d-flex align-items-center justify-content-center gap-2 mt-1 mb-1">
                  {metaInfo.teacherId && (
                    <Badge bg="primary-subtle" text="primary">
                      #{metaInfo.teacherId}
                    </Badge>
                  )}
                </div>
                <p className="text-muted small mb-3">{metaInfo.schoolName}</p>

                {/* Compact Details Box */}
                <div className="w-100 border-top pt-2 text-start small">
                  <div className="d-flex justify-content-between align-items-center py-1">
                    <span className="text-muted flex-shrink-0">Class:</span>
                    <span className="fw-semibold text-dark text-end ms-2">
                      {metaInfo.className} {metaInfo.sectionName ? `(${metaInfo.sectionName})` : ''}
                    </span>
                  </div>
                  <div className="d-flex justify-content-between align-items-center py-1">
                    <span className="text-muted flex-shrink-0">Subject(s):</span>
                    <span className="fw-semibold text-dark text-end ms-2">{metaInfo.subjectName}</span>
                  </div>

                  {Array.isArray(metaInfo.classAssignments) && metaInfo.classAssignments.length > 1 && (
                    <div className="mt-2 pt-2 border-top">
                      <span className="text-muted d-block mb-1 fw-semibold">Assigned Breakdown:</span>
                      <div className="d-flex flex-wrap gap-1">
                        {metaInfo.classAssignments.map((ca, idx) => (
                          <Badge key={ca.id || idx} bg="light" text="dark" className="border py-1 px-2">
                            {ca.class_name || ''} {ca.subject_name ? `• ${ca.subject_name}` : ''}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {metaInfo.dateOfJoining && (
                    <div className="d-flex justify-content-between align-items-center py-1 mt-1 border-top pt-1">
                      <span className="text-muted">Joined Date:</span>
                      <span className="fw-medium text-dark">{metaInfo.dateOfJoining}</span>
                    </div>
                  )}
                </div>
              </Card.Body>
            </Card>
          </Col>

          {/* Right Column: Profile Edit Form & Security */}
          <Col xl={8} lg={7}>
            <Card className="shadow-sm border-0">
              <Card.Body className="p-4">
                {emailMissingWarning && (
                  <Alert variant="warning" className="d-flex align-items-center mb-3">
                    <i className="ti ti-alert-triangle fs-5 me-2"></i>
                    <div>{emailMissingWarning}</div>
                  </Alert>
                )}

                <Tabs
                  id="teacher-profile-tabs"
                  activeKey={activeTab}
                  onSelect={(k) => k && setActiveTab(k)}
                  className="mb-3"
                >
                  <Tab
                    eventKey="profile"
                    title={
                      <span>
                        <i className="ti ti-user me-2"></i>Personal Information
                      </span>
                    }
                  >
                    <Form onSubmit={handleSaveProfile} className="pt-2">
                      <h6 className="fw-bold text-dark mb-3">
                        <i className="ti ti-id me-2 text-primary"></i>Basic Information
                      </h6>
                      <Row className="g-3 mb-3">
                        <Col md={6}>
                          <Form.Group controlId="teacherFirstName">
                            <Form.Label>
                              First Name <strong className="text-danger">*</strong>
                            </Form.Label>
                            <Form.Control
                              type="text"
                              name="first_name"
                              value={formData.first_name}
                              onChange={handleInputChange}
                              required
                              placeholder="Enter first name"
                            />
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="teacherLastName">
                            <Form.Label>Last Name</Form.Label>
                            <Form.Control
                              type="text"
                              name="last_name"
                              value={formData.last_name}
                              onChange={handleInputChange}
                              placeholder="Enter last name"
                            />
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="teacherPhone">
                            <Form.Label>Contact Phone</Form.Label>
                            <Form.Control
                              type="tel"
                              name="primary_contact_number"
                              value={formData.primary_contact_number}
                              onChange={handleInputChange}
                              placeholder="Enter phone number"
                            />
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="teacherEmail">
                            <Form.Label>Email Address</Form.Label>
                            <Form.Control
                              type="email"
                              name="email_address"
                              value={formData.email_address}
                              onChange={handleInputChange}
                              placeholder="Enter email address"
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="teacherGender">
                            <Form.Label>Gender</Form.Label>
                            <AppSelect
                              id="teacherGender"
                              name="gender"
                              options={GENDER_OPTIONS}
                              value={
                                GENDER_OPTIONS.find(
                                  (opt) => String(opt.value) === String(formData.gender)
                                ) || null
                              }
                              onChange={(opt) =>
                                handleInputChange({
                                  target: { name: 'gender', value: opt ? opt.value : '' },
                                })
                              }
                              isSearchable={false}
                              isClearable={false}
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="teacherDob">
                            <Form.Label>Date of Birth</Form.Label>
                            <Form.Control
                              type="date"
                              name="date_of_birth"
                              value={formData.date_of_birth}
                              onChange={handleInputChange}
                            />
                          </Form.Group>
                        </Col>

                        {/* Dynamic Blood Group Dropdown from DB */}
                        <Col md={4}>
                          <Form.Group controlId="teacherBloodGroup">
                            <Form.Label>Blood Group</Form.Label>
                            <AppSelect
                              id="teacherBloodGroup"
                              options={bloodGroupOptions}
                              value={selectedBloodGroupOption}
                              onChange={(opt) =>
                                setFormData((prev) => ({
                                  ...prev,
                                  blood_group: opt ? String(opt.value) : '',
                                }))
                              }
                              placeholder="Select Blood Group"
                              isClearable
                            />
                          </Form.Group>
                        </Col>

                        {/* Dynamic Marital Status Dropdown from DB */}
                        <Col md={4}>
                          <Form.Group controlId="teacherMaritalStatus">
                            <Form.Label>Marital Status</Form.Label>
                            <AppSelect
                              id="teacherMaritalStatus"
                              options={maritalStatusOptions}
                              value={selectedMaritalStatusOption}
                              onChange={(opt) =>
                                setFormData((prev) => ({
                                  ...prev,
                                  marital_status: opt ? String(opt.value) : '',
                                }))
                              }
                              placeholder="Select Marital Status"
                              isClearable
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="teacherQualification">
                            <Form.Label>Qualification</Form.Label>
                            <Form.Control
                              type="text"
                              name="qualification"
                              value={formData.qualification}
                              onChange={handleInputChange}
                              placeholder="e.g. B.Ed, M.Sc Mathematics"
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="teacherWorkExperience">
                            <Form.Label>Work Experience</Form.Label>
                            <Form.Control
                              type="text"
                              name="work_experience"
                              value={formData.work_experience}
                              onChange={handleInputChange}
                              placeholder="e.g. 5 Years"
                            />
                          </Form.Group>
                        </Col>
                      </Row>

                      <hr className="my-4 text-muted" />

                      <h6 className="fw-bold text-dark mb-3">
                        <i className="ti ti-map-pin me-2 text-primary"></i>Address Details
                      </h6>

                      <Row className="g-3">
                        <Col md={6}>
                          <Form.Group controlId="teacherAddress1">
                            <Form.Label>Address Line 1</Form.Label>
                            <Form.Control
                              type="text"
                              name="address1"
                              value={formData.address1}
                              onChange={handleInputChange}
                              placeholder="Street address, building, house no."
                            />
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="teacherAddress2">
                            <Form.Label>Address Line 2</Form.Label>
                            <Form.Control
                              type="text"
                              name="address2"
                              value={formData.address2}
                              onChange={handleInputChange}
                              placeholder="Apartment, suite, landmark"
                            />
                          </Form.Group>
                        </Col>

                        {/* Dynamic Country Dropdown from DB */}
                        <Col md={4}>
                          <Form.Group controlId="teacherCountry">
                            <Form.Label>Country</Form.Label>
                            <AppSelect
                              id="teacherCountry"
                              options={countryOptions}
                              value={selectedCountryOption}
                              onChange={(opt) => handleCountryChange(opt ? String(opt.value) : '')}
                              placeholder="Select Country"
                              isClearable
                            />
                          </Form.Group>
                        </Col>

                        {/* Dynamic State Dropdown from DB based on Country */}
                        <Col md={4}>
                          <Form.Group controlId="teacherState">
                            <Form.Label>
                              State{' '}
                              {loadingStates && (
                                <Spinner animation="border" size="sm" className="ms-1" />
                              )}
                            </Form.Label>
                            <AppSelect
                              id="teacherState"
                              options={stateOptions}
                              value={selectedStateOption}
                              onChange={(opt) => handleStateChange(opt ? String(opt.value) : '')}
                              placeholder={
                                formData.country ? 'Select State' : 'Select Country first'
                              }
                              isDisabled={!formData.country || loadingStates}
                              isLoading={loadingStates}
                              isClearable
                            />
                          </Form.Group>
                        </Col>

                        {/* Dynamic City Dropdown from DB based on State */}
                        <Col md={4}>
                          <Form.Group controlId="teacherCity">
                            <Form.Label>
                              City{' '}
                              {loadingCities && (
                                <Spinner animation="border" size="sm" className="ms-1" />
                              )}
                            </Form.Label>
                            <AppSelect
                              id="teacherCity"
                              options={cityOptions}
                              value={selectedCityOption}
                              onChange={(opt) =>
                                setFormData((prev) => ({
                                  ...prev,
                                  city: opt ? String(opt.value) : '',
                                }))
                              }
                              placeholder={formData.state ? 'Select City' : 'Select State first'}
                              isDisabled={!formData.state || loadingCities}
                              isLoading={loadingCities}
                              isClearable
                            />
                          </Form.Group>
                        </Col>

                        <Col md={4}>
                          <Form.Group controlId="teacherPostalCode">
                            <Form.Label>Postal / PIN Code</Form.Label>
                            <Form.Control
                              type="text"
                              name="postal_code"
                              value={formData.postal_code}
                              onChange={handleInputChange}
                              placeholder="Enter PIN code"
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
                  </Tab>

                  <Tab
                    eventKey="password"
                    title={
                      <span>
                        <i className="ti ti-lock me-2"></i>Change Password
                      </span>
                    }
                  >
                    <Form onSubmit={handleSavePassword} className="pt-2">
                      <Row className="g-3">
                        <Col md={12}>
                          <Form.Group controlId="teacherCurrentPassword">
                            <Form.Label>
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
                                <i className={showCurrentPassword ? 'ti ti-eye' : 'ti ti-eye-off'}></i>
                              </Button>
                            </InputGroup>
                          </Form.Group>
                        </Col>

                        <Col md={6}>
                          <Form.Group controlId="teacherNewPassword">
                            <Form.Label>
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
                          <Form.Group controlId="teacherConfirmPassword">
                            <Form.Label>
                              Confirm New Password <strong className="text-danger">*</strong>
                            </Form.Label>
                            <InputGroup>
                              <Form.Control
                                type={showConfirmPassword ? 'text' : 'password'}
                                name="confirm_password"
                                value={passwordData.confirm_password}
                                onChange={handlePasswordChange}
                                required
                                placeholder="Re-enter new password"
                              />
                              <Button
                                type="button"
                                variant="outline-secondary"
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                              >
                                <i className={showConfirmPassword ? 'ti ti-eye' : 'ti ti-eye-off'}></i>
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
                  </Tab>
                </Tabs>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* 6-Digit Email OTP Confirmation Modal (Password Change) */}
      <Modal
        show={otpModalOpen}
        onHide={() => !saving && setOtpModalOpen(false)}
        centered
        backdrop={saving ? 'static' : true}
        data-otp-action={otpAction}
      >
        <Modal.Header closeButton={!saving}>
          <Modal.Title as="h5" className="fw-bold d-flex align-items-center">
            <i className="ti ti-shield-lock text-primary fs-5 me-2"></i>
            Confirm Password Change
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleConfirmTeacherOtp}>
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
                className="p-0 text-primary fw-semibold text-decoration-none small"
                disabled={otpCooldown > 0 || requestingOtp || saving}
                onClick={triggerTeacherOtpRequest}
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

export default TeacherProfile;
