import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { toast } from 'react-toastify';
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
  Table,
  Tabs,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  getAdminFullProfileApi,
  requestAdminProfileOtpApi,
  requestAdminEmailChangeOtpApi,
  verifyAdminEmailChangeOtpApi,
  updateAdminProfileApi,
} from '../../../api/adminAuth.api';
import {
  fetchStaffOptionsApi,
  fetchStaffStatesApi,
  fetchStaffCitiesApi,
  fetchStaffRoomsApi,
  checkStaffEmailApi,
  checkStaffPhoneApi,
} from '../../../api/adminStaff.api';
import apiClient from '../../../api/axios.config';
import { updateUserState } from '../../../store/slices/authSlice';
import { resolveImageUrl } from '../../../utils/url.util';
import Avatar from '../../../components/common/Avatar';

const EditAdminProfile = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const fileInputRef = useRef(null);
  const docFileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('personal');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [errors, setErrors] = useState({});

  // Master Options
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [bloodGroups, setBloodGroups] = useState([]);
  const [genders, setGenders] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [hostels, setHostels] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [documentTypes, setDocumentTypes] = useState([]);

  const stateRequestRef = useRef(0);
  const cityRequestRef = useRef(0);
  const roomRequestRef = useRef(0);

  // Picture upload state
  const [pictureFile, setPictureFile] = useState(null);
  const [picturePreview, setPicturePreview] = useState('');

  // Profile Info
  const [personalInfo, setPersonalInfo] = useState({
    id: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    gender: '',
    blood_group: '',
    country_id: '',
    state_id: '',
    city: '',
    role_name: '',
    admin_type: '',
    branch_name: '',
    school_name: '',
    picture: '',
  });

  const [bankInfo, setBankInfo] = useState({
    account_name: '',
    account_number: '',
    bank_name: '',
    ifsc_code: '',
    branch_name: '',
  });

  const [transportInfo, setTransportInfo] = useState({
    route: '',
    vehicle_number: '',
    pickup_point: '',
    drop_point: '',
  });

  const [hostelInfo, setHostelInfo] = useState({
    hostel_name: '',
    room_no: '',
  });

  // Documents state
  const [documents, setDocuments] = useState([]);
  const [deletedDocuments, setDeletedDocuments] = useState([]);
  const [selectedDocType, setSelectedDocType] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Password state
  const [passwordData, setPasswordData] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [showPasswords, setShowPasswords] = useState({
    current: false,
    new: false,
    confirm: false,
  });

  // OTP Verification Modal state (Password Change)
  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpError, setOtpError] = useState('');
  const otpInputRefs = useRef([]);

  // Email Change OTP Verification state
  const [originalEmail, setOriginalEmail] = useState('');
  const [verifiedNewEmail, setVerifiedNewEmail] = useState('');
  const [emailChangeToken, setEmailChangeToken] = useState('');
  const [emailOtpModalOpen, setEmailOtpModalOpen] = useState(false);
  const [emailOtpDigits, setEmailOtpDigits] = useState(['', '', '', '', '', '']);
  const [emailOtpMasked, setEmailOtpMasked] = useState('');
  const [emailOtpCooldown, setEmailOtpCooldown] = useState(0);
  const [emailOtpError, setEmailOtpError] = useState('');
  const [requestingEmailOtp, setRequestingEmailOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [pendingSaveAfterEmailVerify, setPendingSaveAfterEmailVerify] = useState(false);
  const emailOtpInputRefs = useRef([]);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  useEffect(() => {
    if (emailOtpCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setEmailOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emailOtpCooldown]);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [optRes, profRes] = await Promise.all([
          fetchStaffOptionsApi().catch(() => null),
          getAdminFullProfileApi(),
        ]);

        const optSource = optRes?.data || optRes?.options || optRes || {};
        const countryList = Array.isArray(optSource.countries) ? optSource.countries : [];
        const bloodGroupList = Array.isArray(optSource.bloodGroups) ? optSource.bloodGroups : [];
        const genderList = Array.isArray(optSource.genders) ? optSource.genders : [];
        const routeList = Array.isArray(optSource.routes) ? optSource.routes : [];
        const vehicleList = Array.isArray(optSource.vehicles) ? optSource.vehicles : [];
        const hostelList = Array.isArray(optSource.hostels) ? optSource.hostels : [];
        const docTypeList = Array.isArray(optSource.documentTypes) ? optSource.documentTypes : [];

        setCountries(countryList);
        setBloodGroups(bloodGroupList);
        setGenders(genderList);
        setRoutes(routeList);
        setVehicles(vehicleList);
        setHostels(hostelList);
        setDocumentTypes(docTypeList);

        const u = profRes?.data?.profile || profRes?.profile || profRes?.data || null;
        if (!u) {
          toast.error('Failed to load profile details.');
          navigate('/admin/profile');
          return;
        }

        const initialCountryId = u.country_id ? String(u.country_id) : '';
        let initialStateId = u.state_id ? String(u.state_id) : '';
        let initialCityId = u.city ? String(u.city) : '';
        let loadedStates = [];
        let loadedCities = [];

        if (initialCountryId) {
          try {
            const sRes = await fetchStaffStatesApi(initialCountryId);
            const rawStates = Array.isArray(sRes?.data?.states)
              ? sRes.data.states
              : Array.isArray(sRes?.states)
              ? sRes.states
              : [];
            loadedStates = rawStates.filter(
              (s) => String(s.country_id) === String(initialCountryId)
            );
          } catch {
            loadedStates = [];
          }

          const stateBelongsToCountry = loadedStates.some(
            (s) => String(s.id) === String(initialStateId)
          );
          if (!stateBelongsToCountry) {
            initialStateId = '';
            initialCityId = '';
          }
        } else {
          initialStateId = '';
          initialCityId = '';
        }

        if (initialStateId) {
          try {
            const cRes = await fetchStaffCitiesApi(initialStateId);
            const rawCities = Array.isArray(cRes?.data?.cities)
              ? cRes.data.cities
              : Array.isArray(cRes?.cities)
              ? cRes.cities
              : [];
            loadedCities = rawCities.filter(
              (c) => String(c.state_id) === String(initialStateId)
            );
          } catch {
            loadedCities = [];
          }

          const cityBelongsToState = loadedCities.some(
            (c) => String(c.id) === String(initialCityId)
          );
          if (!cityBelongsToState) {
            initialCityId = '';
          }
        }

        setStates(loadedStates);
        setCities(loadedCities);

        setPersonalInfo({
          id: u.id || '',
          first_name: u.first_name || '',
          last_name: u.last_name || '',
          email: u.email || '',
          phone: u.phone || '',
          gender: u.gender !== undefined && u.gender !== null ? String(u.gender) : '',
          blood_group: u.blood_group ? String(u.blood_group) : '',
          country_id: initialCountryId,
          state_id: initialStateId,
          city: initialCityId,
          role_name: u.role_name || (Number(u.admin_type) === 1 ? 'Super Admin' : 'Administrator'),
          admin_type: u.admin_type,
          branch_name: u.branch_name || 'Main Campus',
          school_name: u.school_name || '',
          picture: u.picture || '',
        });
        setOriginalEmail(String(u.email || '').trim());
        setVerifiedNewEmail('');
        setEmailChangeToken('');

        if (u.picture) {
          setPicturePreview(resolveImageUrl(u.picture, ''));
        }

        if (u.bank_details) {
          const b = u.bank_details;
          setBankInfo({
            account_name: b.account_name || '',
            account_number: b.account_number || '',
            bank_name: b.bank_name || '',
            ifsc_code: b.ifsc_code || '',
            branch_name: b.branch_name || '',
          });
        }

        if (u.transport_details) {
          const t = u.transport_details;
          setTransportInfo({
            route: t.route ? String(t.route) : '',
            vehicle_number: t.vehicle_number ? String(t.vehicle_number) : '',
            pickup_point: t.pickup_point || '',
            drop_point: t.drop_point || '',
          });
        }

        if (u.hostel_details) {
          const h = u.hostel_details;
          const initialHostelId = h.hostel_name ? String(h.hostel_name) : '';
          const initialRoomId = h.room_number ? String(h.room_number) : (h.room_no ? String(h.room_no) : '');
          setHostelInfo({
            hostel_name: initialHostelId,
            room_no: initialRoomId,
          });

          if (initialHostelId) {
            try {
              const rRes = await fetchStaffRoomsApi(initialHostelId);
              const rawRooms = Array.isArray(rRes?.data?.rooms)
                ? rRes.data.rooms
                : Array.isArray(rRes?.rooms)
                ? rRes.rooms
                : Array.isArray(rRes?.data)
                ? rRes.data
                : [];
              setRooms(rawRooms);
            } catch {
              setRooms([]);
            }
          }
        }

        if (Array.isArray(u.documents)) {
          setDocuments(
            u.documents.map((doc) => ({
              id: doc.id,
              document_type: doc.document_type ? String(doc.document_type) : '',
              document_type_name: doc.document_type_name || 'Document',
              attachments: doc.attachments || doc.file_url || doc.file_name || '',
              file_name:
                String(doc.attachments || doc.file_name || '')
                  .split('/')
                  .pop() || 'Attached Document',
            }))
          );
        }
      } catch (err) {
        console.error('Error loading admin profile for edit:', err);
        toast.error('Failed to load profile data.');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [navigate]);

  const handlePersonalChange = (e) => {
    const { name, value } = e.target;
    setPersonalInfo((prev) => ({ ...prev, [name]: value }));
    if (name === 'email') {
      const cleanVal = String(value || '').trim().toLowerCase();
      if (verifiedNewEmail && cleanVal !== verifiedNewEmail.toLowerCase()) {
        setVerifiedNewEmail('');
        setEmailChangeToken('');
      }
    }
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handleEmailBlur = async () => {
    const emailVal = String(personalInfo.email || '').trim();
    if (!emailVal || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) return;
    try {
      const res = await checkStaffEmailApi(emailVal, personalInfo.id || null);
      const exists = Boolean(res?.data?.exists ?? res?.exists);
      if (exists) {
        setErrors((prev) => ({
          ...prev,
          email: 'A staff member with this email address already exists.',
        }));
      }
    } catch {
      // Ignore network check error on blur
    }
  };

  const handlePhoneBlur = async () => {
    const phoneVal = String(personalInfo.phone || '').trim();
    if (!phoneVal) return;
    try {
      const res = await checkStaffPhoneApi(phoneVal, personalInfo.id || null);
      const exists = Boolean(res?.data?.exists ?? res?.exists);
      if (exists) {
        setErrors((prev) => ({
          ...prev,
          phone: 'A staff member with this mobile number already exists.',
        }));
      }
    } catch {
      // Ignore network check error on blur
    }
  };

  const handleCountryChange = async (e) => {
    const countryId = e.target.value;
    const reqId = ++stateRequestRef.current;
    cityRequestRef.current++;

    setPersonalInfo((prev) => ({ ...prev, country_id: countryId, state_id: '', city: '' }));
    setStates([]);
    setCities([]);
    setLoadingCities(false);

    if (countryId) {
      try {
        setLoadingStates(true);
        const res = await fetchStaffStatesApi(countryId);
        if (stateRequestRef.current !== reqId) return;
        const rawStates = Array.isArray(res?.data?.states)
          ? res.data.states
          : Array.isArray(res?.states)
          ? res.states
          : [];
        setStates(rawStates.filter((s) => String(s.country_id) === String(countryId)));
      } catch {
        if (stateRequestRef.current === reqId) {
          setStates([]);
        }
      } finally {
        if (stateRequestRef.current === reqId) {
          setLoadingStates(false);
        }
      }
    } else {
      setLoadingStates(false);
    }
  };

  const handleStateChange = async (e) => {
    const stateId = e.target.value;
    const reqId = ++cityRequestRef.current;

    setPersonalInfo((prev) => ({ ...prev, state_id: stateId, city: '' }));
    setCities([]);

    if (stateId) {
      try {
        setLoadingCities(true);
        const res = await fetchStaffCitiesApi(stateId);
        if (cityRequestRef.current !== reqId) return;
        const rawCities = Array.isArray(res?.data?.cities)
          ? res.data.cities
          : Array.isArray(res?.cities)
          ? res.cities
          : [];
        setCities(rawCities.filter((c) => String(c.state_id) === String(stateId)));
      } catch {
        if (cityRequestRef.current === reqId) {
          setCities([]);
        }
      } finally {
        if (cityRequestRef.current === reqId) {
          setLoadingCities(false);
        }
      }
    } else {
      setLoadingCities(false);
    }
  };

  const handleBankChange = (e) => {
    const { name, value } = e.target;
    setBankInfo((prev) => ({ ...prev, [name]: value }));
  };

  const handleTransportChange = (e) => {
    const { name, value } = e.target;
    setTransportInfo((prev) => ({ ...prev, [name]: value }));
  };

  const handleHostelChange = async (e) => {
    const hostelId = e.target.value;
    const reqId = ++roomRequestRef.current;
    setHostelInfo({ hostel_name: hostelId, room_no: '' });
    setRooms([]);

    if (hostelId) {
      try {
        setLoadingRooms(true);
        const res = await fetchStaffRoomsApi(hostelId);
        if (roomRequestRef.current !== reqId) return;
        const rawRooms = Array.isArray(res?.data?.rooms)
          ? res.data.rooms
          : Array.isArray(res?.rooms)
          ? res.rooms
          : Array.isArray(res?.data)
          ? res.data
          : [];
        setRooms(rawRooms);
      } catch {
        if (roomRequestRef.current === reqId) {
          setRooms([]);
        }
      } finally {
        if (roomRequestRef.current === reqId) {
          setLoadingRooms(false);
        }
      }
    } else {
      setLoadingRooms(false);
    }
  };

  const handleRoomChange = (e) => {
    setHostelInfo((prev) => ({ ...prev, room_no: e.target.value }));
  };

  const handleDocUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!selectedDocType) {
      toast.warning('Please select a document type before uploading a file.');
      if (docFileInputRef.current) docFileInputRef.current.value = '';
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      toast.error('Document size must be less than 4MB.');
      if (docFileInputRef.current) docFileInputRef.current.value = '';
      return;
    }

    try {
      setUploadingDoc(true);
      const formData = new FormData();
      formData.append('folder', 'staff');
      formData.append('file', file);
      const res = await apiClient.post('/upload/single?folder=staff', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const uploadedPath = res.data?.data?.file_path;
      if (!uploadedPath) {
        throw new Error('File path was not returned by server.');
      }

      const matchedType = documentTypes.find((dt) => String(dt.id) === String(selectedDocType));
      setDocuments((prev) => [
        ...prev,
        {
          id: null,
          document_type: String(selectedDocType),
          document_type_name: matchedType?.document_type_name || 'Document',
          attachments: uploadedPath,
          file_name: file.name,
        },
      ]);
      setSelectedDocType('');
      toast.success('Document attached. Click Save Changes to finalize.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload document.');
    } finally {
      setUploadingDoc(false);
      if (docFileInputRef.current) docFileInputRef.current.value = '';
    }
  };

  const handleRemoveDocument = (index) => {
    const targetDoc = documents[index];
    if (targetDoc?.id) {
      setDeletedDocuments((prev) => [...prev, targetDoc.id]);
    }
    setDocuments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handlePasswordInput = (e) => {
    const { name, value } = e.target;
    setPasswordData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const handlePictureChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      toast.error('Profile image must be less than 4MB.');
      return;
    }
    setPictureFile(file);
    setPicturePreview(URL.createObjectURL(file));
  };

  const handleRemovePicture = () => {
    setPictureFile(null);
    setPicturePreview('');
    setPersonalInfo((prev) => ({ ...prev, picture: '' }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!String(personalInfo.first_name || '').trim()) {
      newErrors.first_name = 'First name is required.';
    }
    if (!String(personalInfo.last_name || '').trim()) {
      newErrors.last_name = 'Last name is required.';
    }
    if (!personalInfo.gender) {
      newErrors.gender = 'Gender is required.';
    }
    if (!String(personalInfo.email || '').trim()) {
      newErrors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(personalInfo.email).trim())) {
      newErrors.email = 'Please enter a valid email address.';
    }
    if (errors.email) {
      newErrors.email = errors.email;
    }
    if (errors.phone) {
      newErrors.phone = errors.phone;
    }

    if (passwordData.new_password || passwordData.confirm_password || passwordData.current_password) {
      if (!passwordData.current_password) {
        newErrors.current_password = 'Current password is required to set a new password.';
      }
      if (!passwordData.new_password) {
        newErrors.new_password = 'New password is required.';
      } else if (passwordData.new_password.length < 6) {
        newErrors.new_password = 'New password must be at least 6 characters.';
      }
      if (passwordData.new_password !== passwordData.confirm_password) {
        newErrors.confirm_password = 'New password and confirm password do not match.';
      }
    }

    setErrors(newErrors);
    return {
      isValid: Object.keys(newErrors).length === 0,
      newErrors,
    };
  };

  const trimmedCurrentInputEmail = String(personalInfo.email || '').trim();
  const isEmailChanged = Boolean(
    trimmedCurrentInputEmail &&
      trimmedCurrentInputEmail.toLowerCase() !== String(originalEmail || '').trim().toLowerCase()
  );
  const isNewEmailVerified = Boolean(
    isEmailChanged &&
      emailChangeToken &&
      verifiedNewEmail &&
      verifiedNewEmail.toLowerCase() === trimmedCurrentInputEmail.toLowerCase()
  );

  const saveProfilePayload = async ({ otpValue = undefined, emailChangeTokenOverride = undefined } = {}) => {
    try {
      setSubmitting(true);
      setOtpError('');

      let uploadedPicPath = personalInfo.picture;
      if (pictureFile) {
        const formData = new FormData();
        formData.append('folder', 'staff');
        formData.append('file', pictureFile);
        const imgRes = await apiClient.post('/upload/single?folder=staff', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        uploadedPicPath = imgRes.data?.data?.file_path || personalInfo.picture;
      }

      const newDocumentsToInsert = documents
        .filter((d) => !d.id)
        .map((d) => ({
          document_type: Number(d.document_type) || null,
          attachments: d.attachments,
          file_name: d.file_name,
        }));

      const activeEmailToken = emailChangeTokenOverride || emailChangeToken;

      const payload = {
        first_name: String(personalInfo.first_name || '').trim(),
        last_name: String(personalInfo.last_name || '').trim(),
        email: String(personalInfo.email || '').trim(),
        phone: String(personalInfo.phone || '').trim(),
        gender: personalInfo.gender ? Number(personalInfo.gender) : null,
        blood_group: personalInfo.blood_group ? Number(personalInfo.blood_group) : null,
        country_id: personalInfo.country_id ? Number(personalInfo.country_id) : null,
        state_id: personalInfo.state_id ? Number(personalInfo.state_id) : null,
        city: personalInfo.city ? Number(personalInfo.city) : null,
        picture: uploadedPicPath,
        account_name: String(bankInfo.account_name || '').trim(),
        account_number: String(bankInfo.account_number || '').trim(),
        bank_name: String(bankInfo.bank_name || '').trim(),
        ifsc_code: String(bankInfo.ifsc_code || '').trim(),
        branch_name: String(bankInfo.branch_name || '').trim(),
        route: transportInfo.route ? Number(transportInfo.route) : null,
        vehicle_number: transportInfo.vehicle_number ? Number(transportInfo.vehicle_number) : null,
        pickup_point: String(transportInfo.pickup_point || '').trim(),
        drop_point: String(transportInfo.drop_point || '').trim(),
        hostel_name: hostelInfo.hostel_name ? Number(hostelInfo.hostel_name) : null,
        room_no: hostelInfo.room_no ? Number(hostelInfo.room_no) : null,
        documents: newDocumentsToInsert,
        deleted_documents: deletedDocuments,
      };

      if (isEmailChanged && activeEmailToken) {
        payload.email_change_token = activeEmailToken;
      }

      if (passwordData.new_password) {
        payload.current_password = passwordData.current_password;
        payload.new_password = passwordData.new_password;
        payload.otp = otpValue;
      }

      const res = await updateAdminProfileApi(payload);
      const updatedUser = res?.data?.user || res?.user;
      if (updatedUser) {
        dispatch(updateUserState(updatedUser));
        if (updatedUser.email) {
          setOriginalEmail(String(updatedUser.email).trim());
        }
      }

      setVerifiedNewEmail('');
      setEmailChangeToken('');
      setOtpModalOpen(false);
      toast.success('Profile updated successfully!');
      navigate('/admin/profile');
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update profile.';
      if (otpValue) {
        setOtpError(msg);
      }
      if (err.response?.data?.errors?.emailVerificationRequired) {
        setVerifiedNewEmail('');
        setEmailChangeToken('');
      }
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const triggerEmailChangeOtpRequest = async (saveAfterVerify = false) => {
    const newEmail = String(personalInfo.email || '').trim();
    if (!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      setErrors((prev) => ({ ...prev, email: 'Please enter a valid new email address.' }));
      setActiveTab('personal');
      return;
    }
    if (newEmail.toLowerCase() === String(originalEmail || '').trim().toLowerCase()) {
      toast.info('Email address has not changed.');
      return;
    }

    try {
      setRequestingEmailOtp(true);
      setEmailOtpError('');
      setPendingSaveAfterEmailVerify(Boolean(saveAfterVerify));

      const res = await requestAdminEmailChangeOtpApi(newEmail);
      const masked = res?.data?.maskedEmail || res?.maskedEmail || newEmail;
      setEmailOtpMasked(masked);
      setEmailOtpDigits(['', '', '', '', '', '']);
      setEmailOtpCooldown(30);
      setEmailOtpModalOpen(true);
      toast.info(res?.message || `Verification OTP sent to ${masked}`);
      setTimeout(() => emailOtpInputRefs.current[0]?.focus(), 100);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to send verification OTP to the new email address.';
      if (err.response?.status === 409) {
        setErrors((prev) => ({ ...prev, email: msg }));
        setActiveTab('personal');
      }
      toast.error(msg);
    } finally {
      setRequestingEmailOtp(false);
    }
  };

  const handleEmailOtpDigitChange = (index, value) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const updated = [...emailOtpDigits];
    updated[index] = digit;
    setEmailOtpDigits(updated);
    if (emailOtpError) setEmailOtpError('');
    if (digit && index < 5) {
      emailOtpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleEmailOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !emailOtpDigits[index] && index > 0) {
      emailOtpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleEmailOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const updated = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      updated[i] = pasted[i];
    }
    setEmailOtpDigits(updated);
    if (emailOtpError) setEmailOtpError('');
    const nextIdx = Math.min(pasted.length, 5);
    emailOtpInputRefs.current[nextIdx]?.focus();
  };

  const handleVerifyEmailChangeOtp = async (e) => {
    if (e) e.preventDefault();
    const otpValue = emailOtpDigits.join('');
    if (otpValue.length !== 6) {
      setEmailOtpError('Please enter the complete 6-digit verification code.');
      return;
    }

    const newEmail = String(personalInfo.email || '').trim();
    try {
      setVerifyingEmailOtp(true);
      setEmailOtpError('');

      const res = await verifyAdminEmailChangeOtpApi(newEmail, otpValue);
      const token = res?.data?.emailChangeToken || res?.emailChangeToken;
      if (!token) {
        throw new Error('Verification token missing from server response.');
      }

      setVerifiedNewEmail(newEmail);
      setEmailChangeToken(token);
      setEmailOtpModalOpen(false);
      toast.success('New email address verified successfully!');

      if (pendingSaveAfterEmailVerify) {
        setPendingSaveAfterEmailVerify(false);
        const isPasswordChange = Boolean(passwordData.new_password && passwordData.new_password.trim());
        if (isPasswordChange) {
          await triggerOtpRequest();
        } else {
          await saveProfilePayload({ emailChangeTokenOverride: token });
        }
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Invalid or expired verification code.';
      setEmailOtpError(msg);
      toast.error(msg);
    } finally {
      setVerifyingEmailOtp(false);
    }
  };

  const triggerOtpRequest = async () => {
    try {
      setRequestingOtp(true);
      setOtpError('');
      const res = await requestAdminProfileOtpApi({
        action: 'change_password',
        current_password: passwordData.current_password,
        new_password: passwordData.new_password,
      });

      const masked = res?.data?.maskedEmail || res?.maskedEmail || originalEmail || personalInfo.email;
      setOtpMaskedEmail(masked);
      setOtpDigits(['', '', '', '', '', '']);
      setOtpCooldown(30);
      setOtpModalOpen(true);
      toast.info(res?.message || `Verification code sent to ${masked}`);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 100);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to send verification OTP.';
      toast.error(msg);
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    const { isValid, newErrors } = validateForm();
    if (!isValid) {
      if (newErrors.current_password || newErrors.new_password || newErrors.confirm_password) {
        setActiveTab('security');
      } else {
        setActiveTab('personal');
      }
      return;
    }

    // Require OTP verification on the new email address before saving email changes
    if (isEmailChanged && !isNewEmailVerified) {
      await triggerEmailChangeOtpRequest(true);
      return;
    }

    const isPasswordChange = Boolean(passwordData.new_password && passwordData.new_password.trim());
    if (isPasswordChange) {
      await triggerOtpRequest();
    } else {
      await saveProfilePayload();
    }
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
    const nextIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[nextIdx]?.focus();
  };

  const handleConfirmUpdateWithOtp = async (e) => {
    if (e) e.preventDefault();
    const otpValue = otpDigits.join('');
    if (otpValue.length !== 6) {
      setOtpError('Please enter the complete 6-digit verification code.');
      return;
    }
    await saveProfilePayload({ otpValue });
  };

  const genderOptions = useMemo(
    () => (genders || []).map((g) => ({ value: String(g.id), label: g.gender || g.name || '' })),
    [genders]
  );

  const bloodGroupOptions = useMemo(
    () =>
      (bloodGroups || []).map((bg) => ({
        value: String(bg.id),
        label: bg.blood_group || bg.name || '',
      })),
    [bloodGroups]
  );

  const countryOptions = useMemo(
    () =>
      (countries || []).map((c) => ({
        value: String(c.id),
        label: c.name || c.country_name || '',
      })),
    [countries]
  );

  const stateOptions = useMemo(
    () =>
      (states || []).map((s) => ({
        value: String(s.id),
        label: s.name || s.state || '',
      })),
    [states]
  );

  const cityOptions = useMemo(
    () => (cities || []).map((c) => ({ value: String(c.id), label: c.name || '' })),
    [cities]
  );

  const routeOptions = useMemo(
    () =>
      (routes || []).map((r) => ({
        value: String(r.id),
        label: r.transport_route || r.route_name || r.name || '',
      })),
    [routes]
  );

  const vehicleOptions = useMemo(
    () =>
      (vehicles || []).map((v) => ({
        value: String(v.id),
        label: v.vehicle_number || v.name || '',
      })),
    [vehicles]
  );

  const hostelOptions = useMemo(
    () =>
      (hostels || []).map((h) => ({
        value: String(h.id),
        label: h.hostel_name || h.name || '',
      })),
    [hostels]
  );

  const roomOptions = useMemo(
    () =>
      (rooms || []).map((rm) => ({
        value: String(rm.id),
        label: rm.room_number || rm.room_no || rm.name || '',
      })),
    [rooms]
  );

  const docTypeOptions = useMemo(
    () =>
      (documentTypes || []).map((dt) => ({
        value: String(dt.id),
        label: dt.document_type_name || dt.name || '',
      })),
    [documentTypes]
  );

  if (loading) {
    return (
      <div className="content py-5 text-center">
        <Spinner animation="border" variant="primary" />
        <p className="mt-2 text-muted">Loading profile details...</p>
      </div>
    );
  }

  const fullName = `${personalInfo.first_name || ''} ${personalInfo.last_name || ''}`.trim() || 'Admin';

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Edit Profile</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/profile">My Profile</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Edit Profile
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap">
          <Button
            as={Link}
            to="/admin/profile"
            variant="outline-secondary"
            className="d-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to Profile
          </Button>
        </Col>
      </Row>
      {/* /Page Header */}

      <Form onSubmit={handleFormSubmit}>
        <Row>
          {/* Left Column: Profile Photo & Summary */}
          <Col xxl={3} xl={4} className="mb-4">
            <Card className="border-0 shadow-sm">
              <Card.Body className="text-center p-4">
                <div className="d-inline-block position-relative mb-3">
                  {picturePreview ? (
                    <img
                      src={picturePreview}
                      alt={fullName}
                      className="border shadow-sm"
                      style={{
                        width: '104px',
                        height: '104px',
                        borderRadius: '16px',
                        objectFit: 'cover',
                      }}
                    />
                  ) : (
                    <Avatar
                      src={personalInfo.picture}
                      name={fullName}
                      size={104}
                      rounded={false}
                      className="border shadow-sm"
                      style={{ borderRadius: '16px' }}
                    />
                  )}
                </div>

                <h5 className="mb-1 fw-bold text-dark">{fullName}</h5>
                <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle fw-semibold mb-3">
                  {personalInfo.role_name}
                </Badge>

                <div className="d-flex justify-content-center gap-2 mt-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handlePictureChange}
                    accept="image/jpeg,image/png,image/webp,image/svg+xml"
                    className="d-none"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <i className="ti ti-upload me-1"></i>Change Photo
                  </Button>
                  {(picturePreview || personalInfo.picture) && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline-danger"
                      onClick={handleRemovePicture}
                    >
                      <i className="ti ti-trash"></i>
                    </Button>
                  )}
                </div>
                <p className="text-muted small mt-2 mb-0">
                  Allowed JPG, PNG or WEBP. Max size of 4MB.
                </p>
              </Card.Body>
            </Card>
          </Col>

          {/* Right Column: Tabs & Form Inputs */}
          <Col xxl={9} xl={8} className="mb-4">
            <Tabs
              id="edit-admin-profile-tabs"
              activeKey={activeTab}
              onSelect={(k) => k && setActiveTab(k)}
              className="mb-3"
            >
              {/* Tab 1: Personal Information */}
              <Tab
                eventKey="personal"
                title={
                  <span>
                    <i className="ti ti-user-edit me-2"></i>Personal Information
                  </span>
                }
              >
                <Card className="border-0 shadow-sm mb-4">
                  <Card.Header className="bg-white border-bottom py-3">
                    <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                      <i className="ti ti-id-badge-2 text-primary me-2"></i>Personal Information
                    </Card.Title>
                  </Card.Header>
                  <Card.Body>
                    <Row className="g-3">
                      <Col md={6}>
                        <Form.Group controlId="editProfileFirstName">
                          <Form.Label className="fw-medium">
                            First Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            name="first_name"
                            value={personalInfo.first_name}
                            onChange={handlePersonalChange}
                            isInvalid={Boolean(errors.first_name)}
                            placeholder="Enter first name"
                          />
                          <Form.Control.Feedback type="invalid">
                            {errors.first_name}
                          </Form.Control.Feedback>
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileLastName">
                          <Form.Label className="fw-medium">
                            Last Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            name="last_name"
                            value={personalInfo.last_name}
                            onChange={handlePersonalChange}
                            isInvalid={Boolean(errors.last_name)}
                            placeholder="Enter last name"
                          />
                          <Form.Control.Feedback type="invalid">
                            {errors.last_name}
                          </Form.Control.Feedback>
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileEmail">
                          <div className="d-flex align-items-center justify-content-between mb-1">
                            <Form.Label className="fw-medium mb-0">
                              Email Address <span className="text-danger">*</span>
                            </Form.Label>
                            {isNewEmailVerified && (
                              <Badge bg="success-subtle" text="success" className="border border-success-subtle">
                                <i className="ti ti-circle-check me-1"></i>
                                Verified
                              </Badge>
                            )}
                            {isEmailChanged && !isNewEmailVerified && (
                              <Badge bg="warning-subtle" text="warning" className="border border-warning-subtle">
                                <i className="ti ti-shield-lock me-1"></i>
                                OTP Required
                              </Badge>
                            )}
                          </div>
                          <InputGroup hasValidation>
                            <Form.Control
                              type="email"
                              name="email"
                              value={personalInfo.email}
                              onChange={handlePersonalChange}
                              onBlur={handleEmailBlur}
                              isInvalid={Boolean(errors.email)}
                              placeholder="Enter email address"
                            />
                            {isEmailChanged && !isNewEmailVerified && (
                              <Button
                                type="button"
                                variant="outline-primary"
                                disabled={requestingEmailOtp || submitting || Boolean(errors.email)}
                                onClick={() => triggerEmailChangeOtpRequest(false)}
                              >
                                {requestingEmailOtp ? (
                                  <>
                                    <Spinner animation="border" size="sm" className="me-1" />
                                    Sending...
                                  </>
                                ) : (
                                  'Verify Email'
                                )}
                              </Button>
                            )}
                            <Form.Control.Feedback type="invalid">
                              {errors.email}
                            </Form.Control.Feedback>
                          </InputGroup>
                          {isEmailChanged && !isNewEmailVerified && !errors.email && (
                            <Form.Text className="text-muted">
                              A 6-digit OTP will be sent to this new email address to verify before saving.
                            </Form.Text>
                          )}
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfilePhone">
                          <Form.Label className="fw-medium">Mobile Phone</Form.Label>
                          <Form.Control
                            type="text"
                            name="phone"
                            value={personalInfo.phone}
                            onChange={handlePersonalChange}
                            onBlur={handlePhoneBlur}
                            isInvalid={Boolean(errors.phone)}
                            placeholder="Enter mobile number"
                          />
                          <Form.Control.Feedback type="invalid">
                            {errors.phone}
                          </Form.Control.Feedback>
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileGender">
                          <Form.Label className="fw-medium">
                            Gender <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            inputId="editProfileGender"
                            options={genderOptions}
                            value={
                              genderOptions.find((o) => String(o.value) === String(personalInfo.gender)) ||
                              null
                            }
                            placeholder="Select Gender"
                            isInvalid={Boolean(errors.gender)}
                            onChange={(opt) =>
                              handlePersonalChange({
                                target: { name: 'gender', value: opt ? String(opt.value) : '' },
                              })
                            }
                          />
                          {errors.gender && (
                            <div className="invalid-feedback d-block">{errors.gender}</div>
                          )}
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileBloodGroup">
                          <Form.Label className="fw-medium">Blood Group</Form.Label>
                          <AppSelect
                            inputId="editProfileBloodGroup"
                            options={bloodGroupOptions}
                            value={
                              bloodGroupOptions.find(
                                (o) => String(o.value) === String(personalInfo.blood_group)
                              ) || null
                            }
                            placeholder="Select Blood Group"
                            onChange={(opt) =>
                              handlePersonalChange({
                                target: { name: 'blood_group', value: opt ? String(opt.value) : '' },
                              })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="editProfileCountry">
                          <Form.Label className="fw-medium">Country</Form.Label>
                          <AppSelect
                            inputId="editProfileCountry"
                            options={countryOptions}
                            value={
                              countryOptions.find(
                                (o) => String(o.value) === String(personalInfo.country_id)
                              ) || null
                            }
                            placeholder="Select Country"
                            onChange={(opt) =>
                              handleCountryChange({
                                target: { value: opt ? String(opt.value) : '' },
                              })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="editProfileState">
                          <Form.Label className="fw-medium">State / Province</Form.Label>
                          <AppSelect
                            inputId="editProfileState"
                            options={stateOptions}
                            value={
                              stateOptions.find(
                                (o) => String(o.value) === String(personalInfo.state_id)
                              ) || null
                            }
                            placeholder="Select State"
                            isLoading={loadingStates}
                            isDisabled={!personalInfo.country_id || loadingStates}
                            onChange={(opt) =>
                              handleStateChange({
                                target: { value: opt ? String(opt.value) : '' },
                              })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="editProfileCity">
                          <Form.Label className="fw-medium">City</Form.Label>
                          <AppSelect
                            inputId="editProfileCity"
                            options={cityOptions}
                            value={
                              cityOptions.find((o) => String(o.value) === String(personalInfo.city)) ||
                              null
                            }
                            placeholder="Select City"
                            isLoading={loadingCities}
                            isDisabled={!personalInfo.state_id || loadingCities}
                            onChange={(opt) =>
                              handlePersonalChange({
                                target: { name: 'city', value: opt ? String(opt.value) : '' },
                              })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileRole">
                          <Form.Label className="fw-medium">Role</Form.Label>
                          <Form.Control
                            type="text"
                            value={personalInfo.role_name}
                            className="bg-light"
                            disabled
                          />
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileBranch">
                          <Form.Label className="fw-medium">Campus / Branch</Form.Label>
                          <Form.Control
                            type="text"
                            value={personalInfo.branch_name}
                            className="bg-light"
                            disabled
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  </Card.Body>
                </Card>
              </Tab>

              {/* Tab 2: Bank Account */}
              <Tab
                eventKey="bank"
                title={
                  <span>
                    <i className="ti ti-building-bank me-2"></i>Bank Account
                  </span>
                }
              >
                <Card className="border-0 shadow-sm mb-4">
                  <Card.Header className="bg-white border-bottom py-3">
                    <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                      <i className="ti ti-building-bank text-primary me-2"></i>Bank Account Details
                    </Card.Title>
                  </Card.Header>
                  <Card.Body>
                    <Row className="g-3">
                      <Col md={6}>
                        <Form.Group controlId="editProfileAccountName">
                          <Form.Label className="fw-medium">Account Holder Name</Form.Label>
                          <Form.Control
                            type="text"
                            name="account_name"
                            value={bankInfo.account_name}
                            onChange={handleBankChange}
                            placeholder="Enter account holder name"
                          />
                        </Form.Group>
                      </Col>
                      <Col md={6}>
                        <Form.Group controlId="editProfileAccountNumber">
                          <Form.Label className="fw-medium">Account Number</Form.Label>
                          <Form.Control
                            type="text"
                            name="account_number"
                            value={bankInfo.account_number}
                            onChange={handleBankChange}
                            placeholder="Enter account number"
                          />
                        </Form.Group>
                      </Col>
                      <Col md={4}>
                        <Form.Group controlId="editProfileBankName">
                          <Form.Label className="fw-medium">Bank Name</Form.Label>
                          <Form.Control
                            type="text"
                            name="bank_name"
                            value={bankInfo.bank_name}
                            onChange={handleBankChange}
                            placeholder="Enter bank name"
                          />
                        </Form.Group>
                      </Col>
                      <Col md={4}>
                        <Form.Group controlId="editProfileIfsc">
                          <Form.Label className="fw-medium">IFSC Code</Form.Label>
                          <Form.Control
                            type="text"
                            name="ifsc_code"
                            value={bankInfo.ifsc_code}
                            onChange={handleBankChange}
                            placeholder="Enter IFSC code"
                          />
                        </Form.Group>
                      </Col>
                      <Col md={4}>
                        <Form.Group controlId="editProfileBankBranch">
                          <Form.Label className="fw-medium">Branch Name</Form.Label>
                          <Form.Control
                            type="text"
                            name="branch_name"
                            value={bankInfo.branch_name}
                            onChange={handleBankChange}
                            placeholder="Enter bank branch name"
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  </Card.Body>
                </Card>
              </Tab>

              {/* Tab 3: Transport Information */}
              <Tab
                eventKey="transport"
                title={
                  <span>
                    <i className="ti ti-bus me-2"></i>Transport Information
                  </span>
                }
              >
                <Card className="border-0 shadow-sm mb-4">
                  <Card.Header className="bg-white border-bottom py-3">
                    <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                      <i className="ti ti-bus text-primary me-2"></i>Transport Information
                    </Card.Title>
                  </Card.Header>
                  <Card.Body>
                    <Row className="g-3">
                      <Col md={6}>
                        <Form.Group controlId="editProfileRoute">
                          <Form.Label className="fw-medium">Route</Form.Label>
                          <AppSelect
                            inputId="editProfileRoute"
                            options={routeOptions}
                            value={
                              routeOptions.find((o) => String(o.value) === String(transportInfo.route)) ||
                              null
                            }
                            placeholder="Select Route"
                            onChange={(opt) =>
                              handleTransportChange({
                                target: { name: 'route', value: opt ? String(opt.value) : '' },
                              })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileVehicle">
                          <Form.Label className="fw-medium">Vehicle Number</Form.Label>
                          <AppSelect
                            inputId="editProfileVehicle"
                            options={vehicleOptions}
                            value={
                              vehicleOptions.find(
                                (o) => String(o.value) === String(transportInfo.vehicle_number)
                              ) || null
                            }
                            placeholder="Select Vehicle"
                            onChange={(opt) =>
                              handleTransportChange({
                                target: {
                                  name: 'vehicle_number',
                                  value: opt ? String(opt.value) : '',
                                },
                              })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfilePickup">
                          <Form.Label className="fw-medium">Pickup Point</Form.Label>
                          <Form.Control
                            type="text"
                            name="pickup_point"
                            value={transportInfo.pickup_point}
                            onChange={handleTransportChange}
                            placeholder="Enter pickup point"
                          />
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileDrop">
                          <Form.Label className="fw-medium">Drop Point</Form.Label>
                          <Form.Control
                            type="text"
                            name="drop_point"
                            value={transportInfo.drop_point}
                            onChange={handleTransportChange}
                            placeholder="Enter drop point"
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  </Card.Body>
                </Card>
              </Tab>

              {/* Tab 4: Hostel Information */}
              <Tab
                eventKey="hostel"
                title={
                  <span>
                    <i className="ti ti-building-community me-2"></i>Hostel Information
                  </span>
                }
              >
                <Card className="border-0 shadow-sm mb-4">
                  <Card.Header className="bg-white border-bottom py-3">
                    <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                      <i className="ti ti-building-community text-primary me-2"></i>Hostel Information
                    </Card.Title>
                  </Card.Header>
                  <Card.Body>
                    <Row className="g-3">
                      <Col md={6}>
                        <Form.Group controlId="editProfileHostel">
                          <Form.Label className="fw-medium">Hostel Name</Form.Label>
                          <AppSelect
                            inputId="editProfileHostel"
                            options={hostelOptions}
                            value={
                              hostelOptions.find(
                                (o) => String(o.value) === String(hostelInfo.hostel_name)
                              ) || null
                            }
                            placeholder="Select Hostel"
                            onChange={(opt) =>
                              handleHostelChange({
                                target: { value: opt ? String(opt.value) : '' },
                              })
                            }
                          />
                        </Form.Group>
                      </Col>

                      <Col md={6}>
                        <Form.Group controlId="editProfileRoom">
                          <Form.Label className="fw-medium">Room Number</Form.Label>
                          <AppSelect
                            inputId="editProfileRoom"
                            options={roomOptions}
                            value={
                              roomOptions.find(
                                (o) => String(o.value) === String(hostelInfo.room_no)
                              ) || null
                            }
                            placeholder="Select Room Number"
                            isLoading={loadingRooms}
                            isDisabled={!hostelInfo.hostel_name || loadingRooms}
                            onChange={(opt) =>
                              handleRoomChange({
                                target: { value: opt ? String(opt.value) : '' },
                              })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  </Card.Body>
                </Card>
              </Tab>

              {/* Tab 5: Documents */}
              <Tab
                eventKey="documents"
                title={
                  <span>
                    <i className="ti ti-files me-2"></i>Documents
                  </span>
                }
              >
                <Card className="border-0 shadow-sm mb-4">
                  <Card.Header className="bg-white border-bottom py-3">
                    <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                      <i className="ti ti-files text-primary me-2"></i>Documents
                    </Card.Title>
                  </Card.Header>
                  <Card.Body>
                    <Row className="g-3 align-items-end mb-4">
                      <Col md={5}>
                        <Form.Group controlId="editProfileDocType">
                          <Form.Label className="fw-medium">Document Type</Form.Label>
                          <AppSelect
                            inputId="editProfileDocType"
                            options={docTypeOptions}
                            value={
                              docTypeOptions.find((o) => String(o.value) === String(selectedDocType)) ||
                              null
                            }
                            placeholder="Select Document Type"
                            onChange={(opt) => setSelectedDocType(opt ? String(opt.value) : '')}
                          />
                        </Form.Group>
                      </Col>

                      <Col md={7}>
                        <Form.Group controlId="editProfileDocFile">
                          <Form.Label className="fw-medium">
                            Upload Document (PDF / Image, Max 4MB)
                          </Form.Label>
                          <div className="d-flex gap-2">
                            <Form.Control
                              type="file"
                              ref={docFileInputRef}
                              onChange={handleDocUpload}
                              accept=".pdf,image/jpeg,image/png,image/webp"
                              disabled={uploadingDoc}
                            />
                            {uploadingDoc && (
                              <Button variant="light" className="border d-flex align-items-center" disabled>
                                <Spinner animation="border" size="sm" className="me-1" />
                                Uploading...
                              </Button>
                            )}
                          </div>
                        </Form.Group>
                      </Col>
                    </Row>

                    {documents.length > 0 ? (
                      <Table striped bordered hover responsive className="align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Document Type</th>
                            <th>File</th>
                            <th className="text-end" style={{ width: '140px' }}>
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {documents.map((doc, idx) => {
                            const fileUrl = resolveImageUrl(doc.attachments, '#');
                            return (
                              <tr key={doc.id || `new-${idx}`}>
                                <td className="fw-semibold text-dark">
                                  {doc.document_type_name || 'Document'}
                                  {!doc.id && (
                                    <Badge bg="info-subtle" text="info-emphasis" className="border border-info-subtle ms-2">
                                      New
                                    </Badge>
                                  )}
                                </td>
                                <td className="text-muted small">{doc.file_name}</td>
                                <td className="text-end">
                                  <div className="d-inline-flex gap-1">
                                    {fileUrl !== '#' && (
                                      <Button
                                        as="a"
                                        href={fileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        size="sm"
                                        variant="light"
                                        className="border"
                                        title="View Document"
                                      >
                                        <i className="ti ti-eye"></i>
                                      </Button>
                                    )}
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline-danger"
                                      onClick={() => handleRemoveDocument(idx)}
                                      title="Remove Document"
                                    >
                                      <i className="ti ti-trash"></i>
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </Table>
                    ) : (
                      <div className="text-center py-4 bg-light rounded border">
                        <i className="ti ti-files fs-2 text-muted d-block mb-1"></i>
                        <p className="text-muted mb-0 small">No documents attached yet.</p>
                      </div>
                    )}
                  </Card.Body>
                </Card>
              </Tab>

              {/* Tab 6: Security / Change Password */}
              <Tab
                eventKey="security"
                title={
                  <span>
                    <i className="ti ti-lock me-2"></i>Change Password
                  </span>
                }
              >
                <Card className="border-0 shadow-sm mb-4">
                  <Card.Header className="bg-white border-bottom py-3">
                    <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                      <i className="ti ti-lock text-primary me-2"></i>Change Password
                    </Card.Title>
                  </Card.Header>
                  <Card.Body>
                    <Row className="g-3">
                      <Col md={4}>
                        <Form.Group controlId="editProfileCurrentPassword">
                          <Form.Label className="fw-medium">Current Password</Form.Label>
                          <InputGroup hasValidation>
                            <Form.Control
                              type={showPasswords.current ? 'text' : 'password'}
                              name="current_password"
                              value={passwordData.current_password}
                              onChange={handlePasswordInput}
                              isInvalid={Boolean(errors.current_password)}
                              placeholder="Enter current password"
                            />
                            <Button
                              type="button"
                              variant="outline-secondary"
                              onClick={() =>
                                setShowPasswords((p) => ({ ...p, current: !p.current }))
                              }
                            >
                              <i className={`ti ${showPasswords.current ? 'ti-eye' : 'ti-eye-off'}`}></i>
                            </Button>
                            <Form.Control.Feedback type="invalid">
                              {errors.current_password}
                            </Form.Control.Feedback>
                          </InputGroup>
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="editProfileNewPassword">
                          <Form.Label className="fw-medium">New Password</Form.Label>
                          <InputGroup hasValidation>
                            <Form.Control
                              type={showPasswords.new ? 'text' : 'password'}
                              name="new_password"
                              value={passwordData.new_password}
                              onChange={handlePasswordInput}
                              isInvalid={Boolean(errors.new_password)}
                              placeholder="Min. 6 characters"
                            />
                            <Button
                              type="button"
                              variant="outline-secondary"
                              onClick={() => setShowPasswords((p) => ({ ...p, new: !p.new }))}
                            >
                              <i className={`ti ${showPasswords.new ? 'ti-eye' : 'ti-eye-off'}`}></i>
                            </Button>
                            <Form.Control.Feedback type="invalid">
                              {errors.new_password}
                            </Form.Control.Feedback>
                          </InputGroup>
                        </Form.Group>
                      </Col>

                      <Col md={4}>
                        <Form.Group controlId="editProfileConfirmPassword">
                          <Form.Label className="fw-medium">Confirm New Password</Form.Label>
                          <InputGroup hasValidation>
                            <Form.Control
                              type={showPasswords.confirm ? 'text' : 'password'}
                              name="confirm_password"
                              value={passwordData.confirm_password}
                              onChange={handlePasswordInput}
                              isInvalid={Boolean(errors.confirm_password)}
                              placeholder="Confirm new password"
                            />
                            <Button
                              type="button"
                              variant="outline-secondary"
                              onClick={() =>
                                setShowPasswords((p) => ({ ...p, confirm: !p.confirm }))
                              }
                            >
                              <i className={`ti ${showPasswords.confirm ? 'ti-eye' : 'ti-eye-off'}`}></i>
                            </Button>
                            <Form.Control.Feedback type="invalid">
                              {errors.confirm_password}
                            </Form.Control.Feedback>
                          </InputGroup>
                        </Form.Group>
                      </Col>
                    </Row>
                  </Card.Body>
                </Card>
              </Tab>
            </Tabs>

            {/* Save / Cancel Footer */}
            <div className="d-flex align-items-center justify-content-end gap-2">
              <Button as={Link} to="/admin/profile" variant="outline-secondary">
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={requestingOtp || requestingEmailOtp || verifyingEmailOtp || submitting}
                className="d-flex align-items-center"
              >
                {requestingOtp || requestingEmailOtp ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Sending OTP...
                  </>
                ) : submitting && !otpModalOpen && !emailOtpModalOpen ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Saving Changes...
                  </>
                ) : (
                  <>
                    <i className="ti ti-device-floppy me-1"></i>
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </Col>
        </Row>
      </Form>

      {/* 6-Digit Email Change OTP Verification Modal */}
      <Modal
        show={emailOtpModalOpen}
        onHide={() => {
          if (!verifyingEmailOtp && !submitting) {
            setEmailOtpModalOpen(false);
            setPendingSaveAfterEmailVerify(false);
          }
        }}
        centered
      >
        <Modal.Header closeButton={!verifyingEmailOtp && !submitting} className="border-bottom py-3">
          <Modal.Title as="h5" className="fw-bold d-flex align-items-center">
            <i className="ti ti-mail-check text-primary fs-5 me-2"></i>
            Verify New Email Address
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleVerifyEmailChangeOtp}>
          <Modal.Body className="p-4">
            <p className="text-muted small mb-3">
              Enter the 6-digit verification code sent to your new email address{' '}
              <strong className="text-dark">{emailOtpMasked}</strong>. Your email will not be updated
              until verification succeeds.
            </p>

            {emailOtpError && (
              <Alert variant="danger" className="py-2 px-3 small mb-3">
                <i className="ti ti-alert-circle me-1"></i>
                {emailOtpError}
              </Alert>
            )}

            <div
              className="d-flex justify-content-between gap-2 mb-3"
              onPaste={handleEmailOtpPaste}
            >
              {emailOtpDigits.map((digit, idx) => (
                <Form.Control
                  key={idx}
                  ref={(el) => {
                    emailOtpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleEmailOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleEmailOtpKeyDown(idx, e)}
                  className="text-center fw-bold fs-5"
                  style={{ height: '48px' }}
                  disabled={verifyingEmailOtp || submitting}
                />
              ))}
            </div>

            <div className="d-flex align-items-center justify-content-between small">
              <span className="text-muted">Didn&apos;t receive the code?</span>
              <Button
                type="button"
                variant="link"
                className="p-0 text-primary fw-semibold text-decoration-none"
                disabled={emailOtpCooldown > 0 || requestingEmailOtp || verifyingEmailOtp || submitting}
                onClick={() => triggerEmailChangeOtpRequest(pendingSaveAfterEmailVerify)}
              >
                {emailOtpCooldown > 0 ? `Resend in ${emailOtpCooldown}s` : 'Resend OTP'}
              </Button>
            </div>
          </Modal.Body>
          <Modal.Footer className="border-top py-3 px-4">
            <Button
              type="button"
              variant="outline-secondary"
              disabled={verifyingEmailOtp || submitting}
              onClick={() => {
                setEmailOtpModalOpen(false);
                setPendingSaveAfterEmailVerify(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="d-flex align-items-center"
              disabled={verifyingEmailOtp || submitting || emailOtpDigits.join('').length !== 6}
            >
              {verifyingEmailOtp || submitting ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  {pendingSaveAfterEmailVerify ? 'Verifying & Saving...' : 'Verifying...'}
                </>
              ) : pendingSaveAfterEmailVerify ? (
                'Verify & Save'
              ) : (
                'Verify OTP'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* 6-Digit Email OTP Confirmation Modal (for Password Change) */}
      <Modal
        show={otpModalOpen}
        onHide={() => {
          if (!submitting) setOtpModalOpen(false);
        }}
        centered
      >
        <Modal.Header closeButton={!submitting} className="border-bottom py-3">
          <Modal.Title as="h5" className="fw-bold d-flex align-items-center">
            <i className="ti ti-shield-lock text-primary fs-5 me-2"></i>
            Confirm Password Change
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleConfirmUpdateWithOtp}>
          <Modal.Body className="p-4">
            <p className="text-muted small mb-3">
              Enter the 6-digit verification code sent to{' '}
              <strong className="text-dark">{otpMaskedEmail}</strong> to confirm your changes.
            </p>

            {otpError && (
              <Alert variant="danger" className="py-2 px-3 small mb-3">
                <i className="ti ti-alert-circle me-1"></i>
                {otpError}
              </Alert>
            )}

            <div
              className="d-flex justify-content-between gap-2 mb-3"
              onPaste={handleOtpPaste}
            >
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
                  disabled={submitting}
                />
              ))}
            </div>

            <div className="d-flex align-items-center justify-content-between small">
              <span className="text-muted">Didn&apos;t receive the code?</span>
              <Button
                type="button"
                variant="link"
                className="p-0 text-primary fw-semibold text-decoration-none"
                disabled={otpCooldown > 0 || requestingOtp || submitting}
                onClick={triggerOtpRequest}
              >
                {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend OTP'}
              </Button>
            </div>
          </Modal.Body>
          <Modal.Footer className="border-top py-3 px-4">
            <Button
              type="button"
              variant="outline-secondary"
              disabled={submitting}
              onClick={() => setOtpModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="d-flex align-items-center"
              disabled={submitting || otpDigits.join('').length !== 6}
            >
              {submitting ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Verifying &amp; Saving...
                </>
              ) : (
                'Confirm & Save'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default EditAdminProfile;
