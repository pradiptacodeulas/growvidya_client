import { resolveImageUrl } from '../../../utils/url.util';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Breadcrumb,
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
  fetchStaffByIdApi,
  createStaffApi,
  updateStaffApi,
  fetchStaffOptionsApi,
  fetchStaffStatesApi,
  fetchStaffCitiesApi,
  fetchStaffRoomsApi,
  checkStaffEmailApi,
  checkStaffPhoneApi,
  checkStaffDuplicateApi,
} from '../../../api/adminStaff.api';
import apiClient from '../../../api/axios.config';
import { decodeParam } from '../../../utils/idHelper';
import { useBranch } from '../../../context/BranchContext';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';

const AddUser = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();
  const isEditMode = Boolean(id);
  const fileInputRef = useRef(null);
  const { user } = useSelector((state) => state.auth || {});
  const {
    branches: contextBranches,
    activeBranchId,
    isMultiBranch,
    isSuperAdmin,
  } = useBranch();

  const resolvedActiveBranchId = useMemo(() => {
    const parsed =
      parsePositiveBranchId(activeBranchId) ||
      parsePositiveBranchId(
        typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null
      ) ||
      parsePositiveBranchId(user?.branch_id ?? user?.branchId);
    return parsed ? String(parsed) : '';
  }, [activeBranchId, user?.branch_id, user?.branchId]);

  const [activeTab, setActiveTab] = useState('PersonalInformationTab');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Master Options
  const [roles, setRoles] = useState([]);
  const [isSuperAdminUser, setIsSuperAdminUser] = useState(false);
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [hostels, setHostels] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [documentTypes, setDocumentTypes] = useState([]);
  const [bloodGroups, setBloodGroups] = useState([]);
  const [genders, setGenders] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Form State
  const effectiveBranches = useMemo(
    () => (branches.length > 0 ? branches : Array.isArray(contextBranches) ? contextBranches : []),
    [branches, contextBranches]
  );
  const showBranchSelector = Boolean(isSuperAdmin && isMultiBranch && effectiveBranches.length > 0);

  const [pictureFile, setPictureFile] = useState(null);
  const [picturePreview, setPicturePreview] = useState('');

  const [personalInfo, setPersonalInfo] = useState({
    branch_id: resolvedActiveBranchId,
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    gender: '',
    blood_group: '',
    country_id: '',
    state_id: '',
    city: '',
    role: '',
    status: '1',
    picture: '',
  });

  const [passwordInfo, setPasswordInfo] = useState({
    password: '',
    confirm_password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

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
  const [currentDocType, setCurrentDocType] = useState('');
  const [currentDocFile, setCurrentDocFile] = useState(null);
  const [currentDocFileName, setCurrentDocFileName] = useState('');
  const [documentsList, setDocumentsList] = useState([]);
  const [deletedDocumentIds, setDeletedDocumentIds] = useState([]);

  // Delete Document Modal State
  const [deleteDocModal, setDeleteDocModal] = useState({ show: false, index: null, docId: null });

  const tabList = [
    { id: 'PersonalInformationTab', title: 'Personal Information' },
    { id: 'BankAccountTab', title: 'Bank Account Detail' },
    { id: 'TransportInformationTab', title: 'Transport Information' },
    { id: 'HostelInformationTab', title: 'Hostel Information' },
    { id: 'DocumentsTab', title: 'Documents' },
    { id: 'PasswordTab', title: 'Password' },
  ];

  const loadStaffOptions = async (branchIdParam = '') => {
    const parsedBranch = parsePositiveBranchId(branchIdParam);
    const res = await fetchStaffOptionsApi(parsedBranch ? { branch_id: parsedBranch } : {});
    if (res?.data) {
      const data = res.data;
      setRoles(data.roles || []);
      setCountries(data.countries || []);
      setRoutes(data.routes || []);
      setVehicles(data.vehicles || []);
      setHostels(data.hostels || []);
      setDocumentTypes(data.documentTypes || []);
      setBloodGroups(Array.isArray(data.bloodGroups) ? data.bloodGroups : []);
      setGenders(Array.isArray(data.genders) ? data.genders : []);

      if (data.documentTypes?.length > 0) {
        setCurrentDocType((prev) => prev || String(data.documentTypes[0].id));
      }
    }
    return res?.data || {};
  };

  // Load Master Options
  const prevActiveBranchRef = useRef(resolvedActiveBranchId);
  useEffect(() => {
    const loadMasterData = async () => {
      try {
        const activeBranchChanged = prevActiveBranchRef.current !== resolvedActiveBranchId;
        prevActiveBranchRef.current = resolvedActiveBranchId;
        let initialBranch = resolvedActiveBranchId;

        if (isSuperAdmin && isMultiBranch) {
          try {
            const bRes = await apiClient.get('/admin/branches', { params: { status: 1 } });
            if (bRes?.data?.data) {
              const rawList = Array.isArray(bRes.data.data) ? bRes.data.data : [];
              const list = rawList.filter((b) => b && Number(b.status ?? 1) === 1);
              setBranches(list);

              if (!isEditMode && list.length > 0) {
                const isCurrentValid = list.some((b) => String(b.id) === String(initialBranch));
                if (activeBranchChanged && isCurrentValid) {
                  setPersonalInfo((prev) => ({ ...prev, branch_id: initialBranch }));
                } else if (!isCurrentValid) {
                  const mainBranch = list.find((b) => Number(b.is_main_branch) === 1) || list[0];
                  initialBranch = mainBranch ? String(mainBranch.id) : '';
                  setPersonalInfo((prev) => ({ ...prev, branch_id: initialBranch }));
                }
              }
            }
          } catch (bErr) {
            console.warn('Failed to load branches:', bErr);
          }
        }

        await loadStaffOptions(initialBranch);
        if (!isEditMode && (!isSuperAdmin || !isMultiBranch) && initialBranch) {
          setPersonalInfo((prev) => ({ ...prev, branch_id: initialBranch }));
        }
      } catch (err) {
        console.error('Error loading master options:', err);
      }
    };

    loadMasterData();
  }, [isEditMode, resolvedActiveBranchId, isSuperAdmin, isMultiBranch]);

  // Load User Details if in Edit Mode
  useEffect(() => {
    if (isEditMode && id) {
      const loadUserDetails = async () => {
        try {
          setLoading(true);
          const res = await fetchStaffByIdApi(id);
          if (res?.data?.staff) {
            const u = res.data.staff;
            const isTargetSuperAdmin =
              Number(u.admin_type) === 1 ||
              String(u.role_name || '').toLowerCase().trim() === 'super admin';
            setIsSuperAdminUser(isTargetSuperAdmin);

            const existingBranchId = parsePositiveBranchId(u.branch_id);
            const fallbackBranchId =
              prevActiveBranchRef.current ||
              (parsePositiveBranchId(
                typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null
              )
                ? String(
                    parsePositiveBranchId(
                      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null
                    )
                  )
                : '');
            const resolvedEditBranchId = existingBranchId
              ? String(existingBranchId)
              : !isTargetSuperAdmin
                ? fallbackBranchId
                : '';

            if (resolvedEditBranchId) {
              await loadStaffOptions(resolvedEditBranchId).catch(() => {});
            }

            setPersonalInfo({
              branch_id: resolvedEditBranchId,
              first_name: u.first_name || '',
              last_name: u.last_name || '',
              email: u.email || '',
              phone: u.phone || '',
              gender: u.gender !== undefined && u.gender !== null ? String(u.gender) : '',
              blood_group: u.blood_group ? String(u.blood_group) : '',
              country_id: u.country_id ? String(u.country_id) : '',
              state_id: u.state_id ? String(u.state_id) : '',
              city: u.city ? String(u.city) : '',
              role: u.role_id ? String(u.role_id) : u.role ? String(u.role) : '',
              status: u.status !== undefined ? String(u.status) : '1',
              picture: u.picture || '',
            });

            if (u.picture) {
              setPicturePreview(resolveImageUrl(u.picture, ''));
            }

            if (u.country_id) {
              fetchStaffStatesApi(u.country_id).then((sRes) => {
                setStates(sRes?.data?.states || []);
              });
            }
            if (u.state_id) {
              fetchStaffCitiesApi(u.state_id).then((cRes) => {
                setCities(cRes?.data?.cities || []);
              });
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
              setHostelInfo({
                hostel_name: h.hostel_name ? String(h.hostel_name) : '',
                room_no: h.room_number ? String(h.room_number) : '',
              });
              if (h.hostel_name) {
                fetchStaffRoomsApi(h.hostel_name).then((rRes) => {
                  setRooms(rRes?.data?.rooms || []);
                });
              }
            }

            if (Array.isArray(u.documents)) {
              setDocumentsList(
                u.documents.map((d) => ({
                  id: d.id,
                  document_type: d.document_type,
                  document_type_name: d.document_type_name || 'Document',
                  file_name: d.attachments || 'attachment.pdf',
                  attachments: d.attachments,
                }))
              );
            }
          }
        } catch (err) {
          console.error('Failed to load user:', err);
          toast.error('Failed to load user details.');
        } finally {
          setLoading(false);
        }
      };

      loadUserDetails();
    }
  }, [isEditMode, id]);

  const handleBranchChange = async (selectedOption) => {
    const nextBranchId = selectedOption ? String(selectedOption.value) : '';
    if (!nextBranchId || String(nextBranchId) === String(personalInfo.branch_id || '')) {
      return;
    }

    if (errors.branch_id) {
      setErrors((prev) => ({ ...prev, branch_id: null }));
    }

    setPersonalInfo((prev) => ({
      ...prev,
      branch_id: nextBranchId,
    }));
    setTransportInfo({
      route: '',
      vehicle_number: '',
      pickup_point: '',
      drop_point: '',
    });
    setHostelInfo({
      hostel_name: '',
      room_no: '',
    });
    setRooms([]);

    try {
      await loadStaffOptions(nextBranchId);
    } catch (err) {
      console.error('Error reloading staff options for branch:', err);
    }
  };

  const handleCountryChange = async (selectedOption) => {
    const countryId = selectedOption ? selectedOption.value : '';
    setPersonalInfo((prev) => ({
      ...prev,
      country_id: countryId,
      state_id: '',
      city: '',
    }));
    setStates([]);
    setCities([]);

    if (countryId) {
      try {
        setLoadingStates(true);
        const res = await fetchStaffStatesApi(countryId);
        setStates(res?.data?.states || []);
      } catch (err) {
        console.error('Error fetching states:', err);
      } finally {
        setLoadingStates(false);
      }
    }
  };

  const handleStateChange = async (selectedOption) => {
    const stateId = selectedOption ? selectedOption.value : '';
    setPersonalInfo((prev) => ({
      ...prev,
      state_id: stateId,
      city: '',
    }));
    setCities([]);

    if (stateId) {
      try {
        setLoadingCities(true);
        const res = await fetchStaffCitiesApi(stateId);
        setCities(res?.data?.cities || []);
      } catch (err) {
        console.error('Error fetching cities:', err);
      } finally {
        setLoadingCities(false);
      }
    }
  };

  const handleHostelChange = async (selectedOption) => {
    const hostelId = selectedOption ? selectedOption.value : '';
    setHostelInfo((prev) => ({
      ...prev,
      hostel_name: hostelId,
      room_no: '',
    }));
    setRooms([]);

    if (hostelId) {
      try {
        setLoadingRooms(true);
        const res = await fetchStaffRoomsApi(hostelId);
        setRooms(res?.data?.rooms || []);
      } catch (err) {
        console.error('Error fetching rooms:', err);
      } finally {
        setLoadingRooms(false);
      }
    }
  };

  const branchOptions = useMemo(
    () =>
      effectiveBranches.map((b) => ({
        value: String(b.id),
        label: `${b.branch_name}${b.is_main_branch ? ' (Main Campus)' : ''}`,
      })),
    [effectiveBranches]
  );

  const roleOptions = useMemo(
    () =>
      roles.map((r) => ({
        value: String(r.id),
        label: r.role_name,
      })),
    [roles]
  );

  const countryOptions = useMemo(
    () =>
      countries.map((c) => ({
        value: String(c.id),
        label: c.name || c.country || c.country_name,
      })),
    [countries]
  );

  const stateOptions = useMemo(
    () =>
      states.map((s) => ({
        value: String(s.id),
        label: s.name,
      })),
    [states]
  );

  const cityOptions = useMemo(
    () =>
      cities.map((c) => ({
        value: String(c.id),
        label: c.name,
      })),
    [cities]
  );

  const routeOptions = useMemo(
    () =>
      routes.map((r) => ({
        value: String(r.id),
        label: r.transport_route,
      })),
    [routes]
  );

  const vehicleOptions = useMemo(
    () =>
      vehicles.map((v) => ({
        value: String(v.id),
        label: v.vehicle_number,
      })),
    [vehicles]
  );

  const hostelOptions = useMemo(
    () =>
      hostels.map((h) => ({
        value: String(h.id),
        label: h.hostel_name,
      })),
    [hostels]
  );

  const roomOptions = useMemo(
    () =>
      rooms.map((r) => ({
        value: String(r.id),
        label: r.room_number,
      })),
    [rooms]
  );

  const documentTypeOptions = useMemo(
    () =>
      documentTypes.map((dt) => ({
        value: String(dt.id),
        label: dt.document_type_name,
      })),
    [documentTypes]
  );

  const genderOptions = useMemo(
    () =>
      genders.map((g) => ({
        value: String(g.id),
        label: g.gender || g.name,
      })),
    [genders]
  );

  const bloodGroupOptions = useMemo(
    () =>
      bloodGroups.map((bg) => ({
        value: String(bg.id),
        label: bg.blood_group || bg.name,
      })),
    [bloodGroups]
  );

  const statusOptions = useMemo(
    () => [
      { value: '1', label: 'Active' },
      { value: '2', label: 'Inactive' },
    ],
    []
  );

  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.warning('Please select a valid image file.');
      return;
    }

    setPictureFile(file);
    const reader = new FileReader();
    reader.onload = (revent) => {
      setPicturePreview(revent.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setPictureFile(null);
    setPicturePreview('');
    setPersonalInfo((prev) => ({ ...prev, picture: '' }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDocFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setCurrentDocFile(file);
    setCurrentDocFileName(file.name);
  };

  const handleAddDocument = async () => {
    if (!currentDocType) {
      toast.warning('Please select document type.');
      return;
    }
    if (!currentDocFile) {
      toast.warning('Please select a file to upload.');
      return;
    }

    try {
      const formData = new FormData();
      formData.append('folder', 'staff');
      formData.append('file', currentDocFile);

      const res = await apiClient.post('/upload/single?folder=staff', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const uploadedPath = res.data?.data?.file_path || currentDocFile.name;
      const typeObj = documentTypes.find((d) => String(d.id) === String(currentDocType));

      setDocumentsList((prev) => [
        ...prev,
        {
          document_type: currentDocType,
          document_type_name: typeObj ? typeObj.document_type_name : 'Document',
          file_name: currentDocFileName,
          attachments: uploadedPath,
        },
      ]);

      setCurrentDocFile(null);
      setCurrentDocFileName('');
      const fileInput = document.getElementById('docFileInput');
      if (fileInput) fileInput.value = '';

      toast.success('Document added successfully.');
    } catch (err) {
      console.error('Document upload failed:', err);
      toast.error('Failed to upload document file.');
    }
  };

  const handleDeleteDocClick = (index, docId) => {
    setDeleteDocModal({ show: true, index, docId });
  };

  const confirmDeleteDoc = () => {
    if (deleteDocModal.docId) {
      setDeletedDocumentIds((prev) => [...prev, deleteDocModal.docId]);
    }
    if (deleteDocModal.index !== null) {
      setDocumentsList((prev) => prev.filter((_, idx) => idx !== deleteDocModal.index));
    }
    setDeleteDocModal({ show: false, index: null, docId: null });
  };

  const handleEmailBlur = async (email) => {
    const trimmed = String(email || '').trim();
    if (!trimmed || !trimmed.includes('@')) return;
    try {
      const res = await checkStaffEmailApi(trimmed, isEditMode ? id : null);
      if (res?.data?.exists) {
        setErrors((prev) => ({ ...prev, email: 'Email address already registered.' }));
      } else {
        setErrors((prev) => {
          const next = { ...prev };
          if (next.email === 'Email address already registered.') {
            delete next.email;
          }
          return next;
        });
      }
    } catch {
      // Ignore network errors on blur
    }
  };

  const handlePhoneBlur = async (phone) => {
    const trimmed = String(phone || '').trim();
    if (!trimmed) return;
    try {
      const res = await checkStaffPhoneApi(trimmed, isEditMode ? id : null);
      if (res?.data?.exists) {
        setErrors((prev) => ({ ...prev, phone: 'Mobile number already registered.' }));
      } else {
        setErrors((prev) => {
          const next = { ...prev };
          if (next.phone === 'Mobile number already registered.') {
            delete next.phone;
          }
          return next;
        });
      }
    } catch {
      // Ignore network errors on blur
    }
  };

  const validateTab = (tabId) => {
    const newErrors = {};

    if (tabId === 'PersonalInformationTab') {
      if (showBranchSelector && !isSuperAdminUser && !parsePositiveBranchId(personalInfo.branch_id)) {
        newErrors.branch_id = 'Campus / Branch is required.';
      }
      if (!String(personalInfo.first_name || '').trim()) {
        newErrors.first_name = 'First Name is required.';
      }
      if (!String(personalInfo.last_name || '').trim()) {
        newErrors.last_name = 'Last Name is required.';
      }
      if (!String(personalInfo.email || '').trim()) {
        newErrors.email = 'Email is required.';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(personalInfo.email || '').trim())) {
        newErrors.email = 'Please enter a valid email address.';
      } else if (errors.email) {
        newErrors.email = errors.email;
      }
      if (!String(personalInfo.phone || '').trim()) {
        newErrors.phone = 'Phone is required.';
      } else if (errors.phone) {
        newErrors.phone = errors.phone;
      }
      if (!isSuperAdminUser && !personalInfo.role) {
        newErrors.role = 'Role is required.';
      }
      if (!personalInfo.gender) {
        newErrors.gender = 'Gender is required.';
      }
      if (!personalInfo.status) {
        newErrors.status = 'Status is required.';
      }
    }

    if (tabId === 'PasswordTab') {
      const pwd = String(passwordInfo.password || '').trim();
      const confirmPwd = String(passwordInfo.confirm_password || '').trim();

      if (!isEditMode && !pwd) {
        newErrors.password = 'Password is required.';
      }
      if (!isEditMode && !confirmPwd) {
        newErrors.confirm_password = 'Confirm Password is required.';
      }
      if ((pwd || confirmPwd) && pwd !== confirmPwd) {
        newErrors.confirm_password = 'Passwords do not match.';
      }
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      setTimeout(() => {
        const firstInvalid = document.querySelector('.is-invalid, select.is-invalid, input.is-invalid');
        if (firstInvalid) {
          firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          firstInvalid.focus?.();
        }
      }, 100);
      return false;
    }

    return true;
  };

  const handleTabClick = (targetTabId) => {
    const currentIndex = tabList.findIndex((t) => t.id === activeTab);
    const targetIndex = tabList.findIndex((t) => t.id === targetTabId);

    if (targetIndex === currentIndex) return;

    if (targetIndex > currentIndex) {
      if (!validateTab(activeTab)) {
        return;
      }
    }

    setActiveTab(targetTabId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNext = () => {
    const currentIndex = tabList.findIndex((t) => t.id === activeTab);
    if (!validateTab(activeTab)) {
      return;
    }

    if (currentIndex < tabList.length - 1) {
      const nextTab = tabList[currentIndex + 1].id;
      setActiveTab(nextTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrev = () => {
    const currentIndex = tabList.findIndex((t) => t.id === activeTab);
    if (currentIndex > 0) {
      const prevTab = tabList[currentIndex - 1].id;
      setActiveTab(prevTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    if (!validateTab('PersonalInformationTab')) {
      setActiveTab('PersonalInformationTab');
      return;
    }

    if (!validateTab('PasswordTab')) {
      setActiveTab('PasswordTab');
      return;
    }

    try {
      setSubmitting(true);

      try {
        const dupRes = await checkStaffDuplicateApi(
          {
            email: String(personalInfo.email || '').trim(),
            phone: String(personalInfo.phone || '').trim(),
          },
          isEditMode ? id : null
        );

        if (dupRes?.data?.isEmailDuplicate || dupRes?.data?.isPhoneDuplicate) {
          const dupErrors = {};
          if (dupRes.data.isEmailDuplicate) {
            dupErrors.email = 'Email address already registered.';
          }
          if (dupRes.data.isPhoneDuplicate) {
            dupErrors.phone = 'Mobile number already registered.';
          }
          setErrors((prev) => ({ ...prev, ...dupErrors }));
          setActiveTab('PersonalInformationTab');
          toast.error(dupRes.data.message || 'Duplicate email or mobile number detected.');
          setSubmitting(false);
          return;
        }
      } catch (checkErr) {
        console.warn('Pre-submit staff duplicate check warning:', checkErr);
      }

      let uploadedPicPath = '';
      if (pictureFile) {
        const formData = new FormData();
        formData.append('folder', 'staff');
        formData.append('file', pictureFile);
        const imgRes = await apiClient.post('/upload/single?folder=staff', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        uploadedPicPath = imgRes.data?.data?.file_path || '';
      }

      const trimmedPassword = String(passwordInfo.password || '').trim();
      const resolvedSubmitBranchId = showBranchSelector
        ? parsePositiveBranchId(personalInfo.branch_id) ||
          (!isSuperAdminUser ? parsePositiveBranchId(resolvedActiveBranchId) : null)
        : isEditMode
          ? parsePositiveBranchId(personalInfo.branch_id) ||
            parsePositiveBranchId(resolvedActiveBranchId)
          : parsePositiveBranchId(resolvedActiveBranchId) ||
            parsePositiveBranchId(personalInfo.branch_id);

      const payload = {
        branch_id: resolvedSubmitBranchId || null,
        first_name: String(personalInfo.first_name || '').trim(),
        last_name: String(personalInfo.last_name || '').trim(),
        email: String(personalInfo.email || '').trim(),
        phone: String(personalInfo.phone || '').trim(),
        gender: personalInfo.gender ? Number(personalInfo.gender) : null,
        blood_group: personalInfo.blood_group ? Number(personalInfo.blood_group) : null,
        password: trimmedPassword ? trimmedPassword : undefined,
        country_id: personalInfo.country_id || null,
        state_id: personalInfo.state_id || null,
        city: personalInfo.city || null,
        role: personalInfo.role ? Number(personalInfo.role) : null,
        status: Number(personalInfo.status) || 1,
        picture: uploadedPicPath || personalInfo.picture || null,

        // Bank Details
        account_name: String(bankInfo.account_name || '').trim(),
        account_number: String(bankInfo.account_number || '').trim(),
        bank_name: String(bankInfo.bank_name || '').trim(),
        ifsc_code: String(bankInfo.ifsc_code || '').trim(),
        branch_name: String(bankInfo.branch_name || '').trim(),

        // Transport
        route: transportInfo.route || null,
        vehicle_number: transportInfo.vehicle_number || null,
        pickup_point: String(transportInfo.pickup_point || '').trim(),
        drop_point: String(transportInfo.drop_point || '').trim(),

        // Hostel
        hostel_name: hostelInfo.hostel_name || null,
        room_no: hostelInfo.room_no || null,

        // Documents
        documents: documentsList,
        deleted_documents: deletedDocumentIds,
      };

      if (isEditMode) {
        await updateStaffApi(id, payload);
        toast.success('User updated successfully!');
      } else {
        await createStaffApi(payload);
        toast.success('User created successfully!');
      }

      navigate('/admin/users');
    } catch (err) {
      console.error('Submission error:', err);
      const serverMsg = err.response?.data?.message || err.message || 'Failed to save user.';
      const msgLower = serverMsg.toLowerCase();
      if (msgLower.includes('email')) {
        setErrors((prev) => ({ ...prev, email: serverMsg }));
        setActiveTab('PersonalInformationTab');
      } else if (msgLower.includes('mobile') || msgLower.includes('phone')) {
        setErrors((prev) => ({ ...prev, phone: serverMsg }));
        setActiveTab('PersonalInformationTab');
      }
      toast.error(serverMsg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="content py-5 text-center">
        <Spinner animation="border" variant="primary" role="status" />
        <p className="mt-2 text-muted">Loading user information...</p>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEditMode ? 'Edit User' : 'Add User'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/users' }}>
              Users
            </Breadcrumb.Item>
            <Breadcrumb.Item active>{isEditMode ? 'Edit User' : 'Add User'}</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            as={Link}
            to="/admin/users"
            variant="outline-secondary"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to Users
          </Button>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row>
        <Col md={12}>
          {/* Tabs Navigation & Content */}
          <Tabs
            id="add-user-tabs"
            activeKey={activeTab}
            onSelect={(k) => k && handleTabClick(k)}
            className="mb-3"
            unmountOnExit
          >
            {/* TAB 1: Personal Information */}
            <Tab
              eventKey="PersonalInformationTab"
              title="Personal Information"
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Personal Information
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  {/* Profile Picture Uploader */}
                  <div className="d-flex align-items-center flex-wrap gap-3 mb-4">
                    <div
                      style={{ width: 88, height: 88, borderStyle: 'dashed' }}
                      className="d-flex align-items-center justify-content-center border rounded-3 flex-shrink-0 text-dark bg-light position-relative overflow-hidden"
                    >
                      {picturePreview ? (
                        <img
                          src={picturePreview}
                          alt="Profile Preview"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <i className="ti ti-photo-plus fs-3 text-muted"></i>
                      )}
                    </div>
                    <div>
                      <div className="d-flex align-items-center flex-wrap gap-2">
                        <label
                          className="btn btn-outline-primary btn-sm d-inline-flex align-items-center mb-0"
                          style={{ cursor: 'pointer' }}
                        >
                          <i className="ti ti-upload me-1"></i>Upload Photo
                          <input
                            ref={fileInputRef}
                            type="file"
                            name="personal-image"
                            className="d-none"
                            accept="image/*"
                            onChange={handleImageChange}
                          />
                        </label>
                        {picturePreview && (
                          <Button
                            type="button"
                            variant="outline-danger"
                            size="sm"
                            onClick={handleRemoveImage}
                          >
                            <i className="ti ti-trash me-1"></i>Remove
                          </Button>
                        )}
                      </div>
                      <p className="small text-muted mt-2 mb-0">
                        Formats: JPG, PNG, WEBP
                      </p>
                    </div>
                  </div>

                  {/* Form Inputs */}
                  <Row className="g-3">
                    {showBranchSelector && (
                      <Col lg={4} md={6}>
                        <Form.Group controlId="staffBranch">
                          <Form.Label className="fw-semibold">
                            Campus / Branch <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            inputId="staffBranch"
                            options={branchOptions}
                            value={
                              branchOptions.find(
                                (o) => o.value === String(personalInfo.branch_id || '')
                              ) || null
                            }
                            onChange={handleBranchChange}
                            placeholder="Select Campus / Branch"
                            isClearable={false}
                            isInvalid={Boolean(errors.branch_id)}
                            className={errors.branch_id ? 'is-invalid' : ''}
                          />
                          {errors.branch_id && (
                            <Form.Control.Feedback type="invalid" className="d-block">
                              {errors.branch_id}
                            </Form.Control.Feedback>
                          )}
                        </Form.Group>
                      </Col>
                    )}

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffFirstName">
                        <Form.Label className="fw-semibold">
                          First Name <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="first_name"
                          placeholder="Enter first name"
                          isInvalid={Boolean(errors.first_name)}
                          value={personalInfo.first_name}
                          onChange={(e) => {
                            setPersonalInfo({ ...personalInfo, first_name: e.target.value });
                            if (errors.first_name) setErrors({ ...errors, first_name: null });
                          }}
                        />
                        {errors.first_name && (
                          <Form.Control.Feedback type="invalid" className="d-block">
                            {errors.first_name}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffLastName">
                        <Form.Label className="fw-semibold">
                          Last Name <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="last_name"
                          placeholder="Enter last name"
                          isInvalid={Boolean(errors.last_name)}
                          value={personalInfo.last_name}
                          onChange={(e) => {
                            setPersonalInfo({ ...personalInfo, last_name: e.target.value });
                            if (errors.last_name) setErrors({ ...errors, last_name: null });
                          }}
                        />
                        {errors.last_name && (
                          <Form.Control.Feedback type="invalid" className="d-block">
                            {errors.last_name}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffEmail">
                        <Form.Label className="fw-semibold">
                          Email <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="email"
                          name="email"
                          placeholder="Enter email address"
                          isInvalid={Boolean(errors.email)}
                          value={personalInfo.email}
                          onChange={(e) => {
                            setPersonalInfo({ ...personalInfo, email: e.target.value });
                            if (errors.email) setErrors({ ...errors, email: null });
                          }}
                          onBlur={(e) => handleEmailBlur(e.target.value)}
                        />
                        {errors.email && (
                          <Form.Control.Feedback type="invalid" className="d-block">
                            {errors.email}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffPhone">
                        <Form.Label className="fw-semibold">
                          Phone <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="tel"
                          name="phone"
                          placeholder="Enter phone number"
                          isInvalid={Boolean(errors.phone)}
                          value={personalInfo.phone}
                          onChange={(e) => {
                            setPersonalInfo({ ...personalInfo, phone: e.target.value });
                            if (errors.phone) setErrors({ ...errors, phone: null });
                          }}
                          onBlur={(e) => handlePhoneBlur(e.target.value)}
                        />
                        {errors.phone && (
                          <Form.Control.Feedback type="invalid" className="d-block">
                            {errors.phone}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffRole">
                        <Form.Label className="fw-semibold">
                          Role <span className="text-danger">*</span>
                        </Form.Label>
                        {isSuperAdminUser ? (
                          <InputGroup>
                            <InputGroup.Text className="bg-light text-muted">
                              <i className="ti ti-lock"></i>
                            </InputGroup.Text>
                            <Form.Control
                              type="text"
                              className="bg-light text-dark fw-medium"
                              value="Super Admin (System Protected)"
                              disabled
                              readOnly
                            />
                          </InputGroup>
                        ) : (
                          <>
                            <AppSelect
                              inputId="staffRole"
                              options={roleOptions}
                              value={
                                roleOptions.find(
                                  (o) => o.value === String(personalInfo.role || '')
                                ) || null
                              }
                              onChange={(opt) => {
                                setPersonalInfo({
                                  ...personalInfo,
                                  role: opt ? opt.value : '',
                                });
                                if (errors.role) setErrors({ ...errors, role: null });
                              }}
                              placeholder="Select Role"
                              isInvalid={Boolean(errors.role)}
                              className={errors.role ? 'is-invalid' : ''}
                            />
                            {errors.role && (
                              <Form.Control.Feedback type="invalid" className="d-block">
                                {errors.role}
                              </Form.Control.Feedback>
                            )}
                          </>
                        )}
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffGender">
                        <Form.Label className="fw-semibold">
                          Gender <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="staffGender"
                          name="gender"
                          options={genderOptions}
                          value={
                            genderOptions.find(
                              (o) => o.value === String(personalInfo.gender || '')
                            ) || null
                          }
                          onChange={(opt) => {
                            setPersonalInfo({ ...personalInfo, gender: opt ? opt.value : '' });
                            if (errors.gender) setErrors({ ...errors, gender: null });
                          }}
                          placeholder="Select Gender"
                          isSearchable={false}
                          isInvalid={Boolean(errors.gender)}
                          className={errors.gender ? 'is-invalid' : ''}
                        />
                        {errors.gender && (
                          <Form.Control.Feedback type="invalid" className="d-block">
                            {errors.gender}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffBloodGroup">
                        <Form.Label className="fw-semibold">Blood Group</Form.Label>
                        <AppSelect
                          inputId="staffBloodGroup"
                          name="blood_group"
                          options={bloodGroupOptions}
                          value={
                            bloodGroupOptions.find(
                              (o) => o.value === String(personalInfo.blood_group || '')
                            ) || null
                          }
                          onChange={(opt) =>
                            setPersonalInfo({
                              ...personalInfo,
                              blood_group: opt ? opt.value : '',
                            })
                          }
                          placeholder="Select Blood Group"
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffStatus">
                        <Form.Label className="fw-semibold">
                          Status <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="staffStatus"
                          name="status"
                          options={statusOptions}
                          value={
                            statusOptions.find(
                              (o) => o.value === String(personalInfo.status || '1')
                            ) || null
                          }
                          onChange={(opt) =>
                            setPersonalInfo({
                              ...personalInfo,
                              status: opt ? opt.value : '1',
                            })
                          }
                          isSearchable={false}
                          isClearable={false}
                          isInvalid={Boolean(errors.status)}
                          className={errors.status ? 'is-invalid' : ''}
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffCountry">
                        <Form.Label className="fw-semibold">Country</Form.Label>
                        <AppSelect
                          inputId="staffCountry"
                          options={countryOptions}
                          value={
                            countryOptions.find(
                              (o) => o.value === String(personalInfo.country_id || '')
                            ) || null
                          }
                          onChange={handleCountryChange}
                          placeholder="Select Country"
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffState">
                        <Form.Label className="fw-semibold">State</Form.Label>
                        <AppSelect
                          inputId="staffState"
                          options={stateOptions}
                          value={
                            stateOptions.find(
                              (o) => o.value === String(personalInfo.state_id || '')
                            ) || null
                          }
                          onChange={handleStateChange}
                          placeholder="Select State"
                          isDisabled={!personalInfo.country_id}
                          isLoading={loadingStates}
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={4} md={6}>
                      <Form.Group controlId="staffCity">
                        <Form.Label className="fw-semibold">City</Form.Label>
                        <AppSelect
                          inputId="staffCity"
                          options={cityOptions}
                          value={
                            cityOptions.find(
                              (o) => o.value === String(personalInfo.city || '')
                            ) || null
                          }
                          onChange={(opt) =>
                            setPersonalInfo({
                              ...personalInfo,
                              city: opt ? opt.value : '',
                            })
                          }
                          placeholder="Select City"
                          isDisabled={!personalInfo.state_id}
                          isLoading={loadingCities}
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </Card.Body>

                {/* Tab 1 Navigation */}
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="primary" onClick={handleNext}>
                    Next <i className="ti ti-arrow-right ms-1"></i>
                  </Button>
                </Card.Footer>
              </Card>
            </Tab>

            {/* TAB 2: Bank Account Detail */}
            <Tab
              eventKey="BankAccountTab"
              title="Bank Account Detail"
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Bank Account Detail
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    <Col lg={4} md={6}>
                      <Form.Group controlId="bankAccountName">
                        <Form.Label className="fw-semibold">Bank Account Holder Name</Form.Label>
                        <Form.Control
                          type="text"
                          name="account_name"
                          placeholder="Enter account holder name"
                          value={bankInfo.account_name}
                          onChange={(e) =>
                            setBankInfo({ ...bankInfo, account_name: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                    <Col lg={4} md={6}>
                      <Form.Group controlId="bankAccountNumber">
                        <Form.Label className="fw-semibold">Bank Account Number</Form.Label>
                        <Form.Control
                          type="text"
                          name="account_number"
                          placeholder="Enter account number"
                          value={bankInfo.account_number}
                          onChange={(e) =>
                            setBankInfo({ ...bankInfo, account_number: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                    <Col lg={4} md={6}>
                      <Form.Group controlId="bankName">
                        <Form.Label className="fw-semibold">Bank Name</Form.Label>
                        <Form.Control
                          type="text"
                          name="bank_name"
                          placeholder="Enter bank name"
                          value={bankInfo.bank_name}
                          onChange={(e) => setBankInfo({ ...bankInfo, bank_name: e.target.value })}
                        />
                      </Form.Group>
                    </Col>
                    <Col lg={4} md={6}>
                      <Form.Group controlId="bankIfsc">
                        <Form.Label className="fw-semibold">IFSC Code</Form.Label>
                        <Form.Control
                          type="text"
                          name="ifsc_code"
                          placeholder="Enter IFSC code"
                          value={bankInfo.ifsc_code}
                          onChange={(e) => setBankInfo({ ...bankInfo, ifsc_code: e.target.value })}
                        />
                      </Form.Group>
                    </Col>
                    <Col lg={4} md={6}>
                      <Form.Group controlId="bankBranchName">
                        <Form.Label className="fw-semibold">Branch Name</Form.Label>
                        <Form.Control
                          type="text"
                          name="branch_name"
                          placeholder="Enter bank branch name"
                          value={bankInfo.branch_name}
                          onChange={(e) =>
                            setBankInfo({ ...bankInfo, branch_name: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </Card.Body>

                {/* Tab 2 Navigation */}
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                    <i className="ti ti-arrow-left me-1"></i>Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNext}>
                    Next <i className="ti ti-arrow-right ms-1"></i>
                  </Button>
                </Card.Footer>
              </Card>
            </Tab>

            {/* TAB 3: Transport Information */}
            <Tab
              eventKey="TransportInformationTab"
              title="Transport Information"
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Transport Information
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    <Col lg={3} md={6}>
                      <Form.Group controlId="transportRoute">
                        <Form.Label className="fw-semibold">Route</Form.Label>
                        <AppSelect
                          inputId="transportRoute"
                          options={routeOptions}
                          value={
                            routeOptions.find(
                              (o) => o.value === String(transportInfo.route || '')
                            ) || null
                          }
                          onChange={(opt) =>
                            setTransportInfo({
                              ...transportInfo,
                              route: opt ? opt.value : '',
                            })
                          }
                          placeholder="Select Route"
                        />
                      </Form.Group>
                    </Col>
                    <Col lg={3} md={6}>
                      <Form.Group controlId="transportVehicle">
                        <Form.Label className="fw-semibold">Vehicle Number</Form.Label>
                        <AppSelect
                          inputId="transportVehicle"
                          options={vehicleOptions}
                          value={
                            vehicleOptions.find(
                              (o) => o.value === String(transportInfo.vehicle_number || '')
                            ) || null
                          }
                          onChange={(opt) =>
                            setTransportInfo({
                              ...transportInfo,
                              vehicle_number: opt ? opt.value : '',
                            })
                          }
                          placeholder="Select Vehicle"
                        />
                      </Form.Group>
                    </Col>
                    <Col lg={3} md={6}>
                      <Form.Group controlId="transportPickup">
                        <Form.Label className="fw-semibold">Pickup Point</Form.Label>
                        <Form.Control
                          type="text"
                          name="pickup_point"
                          placeholder="Enter pickup point"
                          value={transportInfo.pickup_point}
                          onChange={(e) =>
                            setTransportInfo({ ...transportInfo, pickup_point: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                    <Col lg={3} md={6}>
                      <Form.Group controlId="transportDrop">
                        <Form.Label className="fw-semibold">Drop Point</Form.Label>
                        <Form.Control
                          type="text"
                          name="drop_point"
                          placeholder="Enter drop point"
                          value={transportInfo.drop_point}
                          onChange={(e) =>
                            setTransportInfo({ ...transportInfo, drop_point: e.target.value })
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </Card.Body>

                {/* Tab 3 Navigation */}
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                    <i className="ti ti-arrow-left me-1"></i>Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNext}>
                    Next <i className="ti ti-arrow-right ms-1"></i>
                  </Button>
                </Card.Footer>
              </Card>
            </Tab>

            {/* TAB 4: Hostel Information */}
            <Tab
              eventKey="HostelInformationTab"
              title="Hostel Information"
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Hostel Information
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="hostelName">
                        <Form.Label className="fw-semibold">Hostel</Form.Label>
                        <AppSelect
                          inputId="hostelName"
                          options={hostelOptions}
                          value={
                            hostelOptions.find(
                              (o) => o.value === String(hostelInfo.hostel_name || '')
                            ) || null
                          }
                          onChange={handleHostelChange}
                          placeholder="Select Hostel"
                        />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="hostelRoom">
                        <Form.Label className="fw-semibold">Room No</Form.Label>
                        <AppSelect
                          inputId="hostelRoom"
                          options={roomOptions}
                          value={
                            roomOptions.find(
                              (o) => o.value === String(hostelInfo.room_no || '')
                            ) || null
                          }
                          onChange={(opt) =>
                            setHostelInfo({
                              ...hostelInfo,
                              room_no: opt ? opt.value : '',
                            })
                          }
                          placeholder="Select Room"
                          isDisabled={!hostelInfo.hostel_name}
                          isLoading={loadingRooms}
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </Card.Body>

                {/* Tab 4 Navigation */}
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                    <i className="ti ti-arrow-left me-1"></i>Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNext}>
                    Next <i className="ti ti-arrow-right ms-1"></i>
                  </Button>
                </Card.Footer>
              </Card>
            </Tab>

            {/* TAB 5: Documents */}
            <Tab
              eventKey="DocumentsTab"
              title="Documents"
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Documents
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3 align-items-end">
                    <Col lg={4} md={6}>
                      <Form.Group controlId="document_type">
                        <Form.Label className="fw-semibold">Document Type</Form.Label>
                        <AppSelect
                          inputId="document_type"
                          options={documentTypeOptions}
                          value={
                            documentTypeOptions.find(
                              (o) => o.value === String(currentDocType || '')
                            ) || null
                          }
                          onChange={(opt) => setCurrentDocType(opt ? opt.value : '')}
                          placeholder="Select Document Type"
                          isClearable={false}
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={5} md={6}>
                      <Form.Label className="d-block fw-semibold">
                        Attachment
                      </Form.Label>
                      <div className="d-flex align-items-center gap-2">
                        <label
                          className="btn btn-outline-primary btn-sm d-inline-flex align-items-center mb-0 flex-shrink-0"
                          style={{ cursor: 'pointer' }}
                        >
                          <i className="ti ti-file-upload me-1"></i>
                          {currentDocFileName ? 'Change File' : 'Choose File'}
                          <input
                            id="docFileInput"
                            type="file"
                            className="d-none"
                            onChange={handleDocFileChange}
                          />
                        </label>
                        <span className="text-muted small text-truncate">
                          {currentDocFileName || 'No file chosen'}
                        </span>
                      </div>
                    </Col>

                    <Col lg={3} md={12}>
                      <Button
                        type="button"
                        variant="primary"
                        className="d-inline-flex align-items-center"
                        onClick={handleAddDocument}
                      >
                        <i className="ti ti-plus me-1"></i>Add Document
                      </Button>
                    </Col>
                  </Row>

                  {/* Document Table */}
                  {documentsList.length > 0 && (
                    <div className="mt-4">
                      <Table striped bordered hover responsive className="align-middle mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Document Type</th>
                            <th>File</th>
                            <th style={{ width: '90px' }} className="text-center">
                              Action
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {documentsList.map((doc, idx) => (
                            <tr key={doc.id || idx}>
                              <td>{doc.document_type_name}</td>
                              <td>
                                <i className="ti ti-file-type-pdf me-1 text-danger"></i>
                                {doc.file_name || doc.attachments}
                              </td>
                              <td className="text-center">
                                <Button
                                  type="button"
                                  variant="outline-danger"
                                  size="sm"
                                  onClick={() => handleDeleteDocClick(idx, doc.id)}
                                >
                                  <i className="ti ti-trash"></i>
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    </div>
                  )}
                </Card.Body>

                {/* Tab 5 Navigation */}
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                    <i className="ti ti-arrow-left me-1"></i>Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNext}>
                    Next <i className="ti ti-arrow-right ms-1"></i>
                  </Button>
                </Card.Footer>
              </Card>
            </Tab>

            {/* TAB 6: Password */}
            <Tab
              eventKey="PasswordTab"
              title="Password"
            >
              <Card className="shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    {isEditMode ? 'Change Password' : 'Set Login Password'}
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="staffPassword">
                        <Form.Label className="fw-semibold">
                          {isEditMode ? 'New Password' : 'Password'}{' '}
                          {!isEditMode && <span className="text-danger">*</span>}
                        </Form.Label>
                        <InputGroup hasValidation>
                          <Form.Control
                            type={showPassword ? 'text' : 'password'}
                            isInvalid={Boolean(errors.password)}
                            placeholder={
                              isEditMode
                                ? 'Leave blank to keep existing password'
                                : 'Enter login password'
                            }
                            value={passwordInfo.password}
                            onChange={(e) => {
                              setPasswordInfo({ ...passwordInfo, password: e.target.value });
                              if (errors.password) setErrors({ ...errors, password: null });
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline-secondary"
                            onClick={() => setShowPassword((prev) => !prev)}
                            tabIndex={-1}
                          >
                            <i className={`ti ${showPassword ? 'ti-eye-off' : 'ti-eye'}`}></i>
                          </Button>
                          {errors.password && (
                            <Form.Control.Feedback type="invalid" className="d-block">
                              {errors.password}
                            </Form.Control.Feedback>
                          )}
                        </InputGroup>
                        {isEditMode && !errors.password && (
                          <Form.Text className="text-muted">
                            Leave blank if you do not want to change the user&apos;s current password.
                          </Form.Text>
                        )}
                      </Form.Group>
                    </Col>

                    <Col md={6}>
                      <Form.Group controlId="staffConfirmPassword">
                        <Form.Label className="fw-semibold">
                          Confirm Password {!isEditMode && <span className="text-danger">*</span>}
                        </Form.Label>
                        <InputGroup hasValidation>
                          <Form.Control
                            type={showConfirmPassword ? 'text' : 'password'}
                            isInvalid={Boolean(errors.confirm_password)}
                            placeholder="Confirm password"
                            value={passwordInfo.confirm_password}
                            onChange={(e) => {
                              setPasswordInfo({
                                ...passwordInfo,
                                confirm_password: e.target.value,
                              });
                              if (errors.confirm_password) {
                                setErrors({ ...errors, confirm_password: null });
                              }
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline-secondary"
                            onClick={() => setShowConfirmPassword((prev) => !prev)}
                            tabIndex={-1}
                          >
                            <i className={`ti ${showConfirmPassword ? 'ti-eye-off' : 'ti-eye'}`}></i>
                          </Button>
                          {errors.confirm_password && (
                            <Form.Control.Feedback type="invalid" className="d-block">
                              {errors.confirm_password}
                            </Form.Control.Feedback>
                          )}
                        </InputGroup>
                      </Form.Group>
                    </Col>
                  </Row>
                </Card.Body>

                {/* Tab 6 Navigation */}
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                    <i className="ti ti-arrow-left me-1"></i>Prev
                  </Button>
                  <Button
                    type="submit"
                    variant="success"
                    disabled={submitting}
                    onClick={handleSubmit}
                  >
                    {submitting ? (
                      <Spinner animation="border" size="sm" className="me-1" />
                    ) : (
                      <i className="ti ti-device-floppy me-1"></i>
                    )}
                    {submitting
                      ? isEditMode
                        ? 'Updating...'
                        : 'Submitting...'
                      : isEditMode
                      ? 'Update User'
                      : 'Create User'}
                  </Button>
                </Card.Footer>
              </Card>
            </Tab>
          </Tabs>
        </Col>
      </Row>

      {/* Delete Document Confirmation Modal */}
      <Modal
        show={deleteDocModal.show}
        onHide={() => setDeleteDocModal({ show: false, index: null, docId: null })}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5">Remove Document</Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-4">
          <div className="text-danger mb-3">
            <i className="ti ti-trash-x fs-1"></i>
          </div>
          <h5 className="mb-2">Remove Document</h5>
          <p className="text-muted mb-0">
            Are you sure you want to remove this document from the user profile?
          </p>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setDeleteDocModal({ show: false, index: null, docId: null })}
          >
            Cancel
          </Button>
          <Button type="button" variant="danger" onClick={confirmDeleteDoc}>
            Remove
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default AddUser;
