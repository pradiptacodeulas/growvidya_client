import { getServerBaseUrl, resolveImageUrl } from '../../../utils/url.util';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Modal,
  Nav,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import apiClient from '../../../api/axios.config';
import {
  createTeacherApi,
  updateTeacherApi,
  fetchTeacherByIdApi,
  fetchTeacherOptionsApi,
  checkTeacherEmailApi,
  checkTeacherPhoneApi,
  checkTeacherDuplicateApi,
} from '../../../api/adminTeacher.api';
import { decodeParam } from '../../../utils/idHelper';

const SERVER_BASE_URL = getServerBaseUrl();

const formatImageUrl = (pic) => {
  if (!pic) return '';
  if (pic.startsWith('blob:')) return pic;
  const clean = String(pic).trim().replace(/^\//, '');
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:') ||
    clean.startsWith('upload/') ||
    clean.startsWith('vidya_assets/') ||
    clean.startsWith('teacher/')
  ) {
    return resolveImageUrl(clean, '');
  }
  return resolveImageUrl(`upload/teacher/${clean}`, '');
};

const AddTeacher = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEditMode = Boolean(id);

  // Tabs List matching AddStudent structure
  const tabList = [
    { id: 'personal', label: 'Personal Information', icon: 'ti-user' },
    { id: 'address', label: 'Address', icon: 'ti-map-pin' },
    { id: 'class_assign', label: 'Class Assign', icon: 'ti-chalkboard' },
    { id: 'payroll', label: 'Payroll', icon: 'ti-receipt' },
    { id: 'bank', label: 'Bank Account Detail', icon: 'ti-building-bank' },
    { id: 'transport', label: 'Transport Information', icon: 'ti-bus' },
    { id: 'hostel', label: 'Hostel Information', icon: 'ti-building-community' },
    { id: 'social', label: 'Social Media Links', icon: 'ti-brand-share' },
    { id: 'documents', label: 'Documents', icon: 'ti-file-text' },
    { id: 'password', label: 'Password', icon: 'ti-key' },
  ];

  const [activeTab, setActiveTab] = useState('personal');
  const [completedStepIndex, setCompletedStepIndex] = useState(0);

  // Loading & Submission
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  const clearError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const updated = { ...prev };
      delete updated[field];
      return updated;
    });
  };

  // Dropdowns Options
  const [branches, setBranches] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [genders, setGenders] = useState([]);
  const [bloodGroups, setBloodGroups] = useState([]);
  const [maritalStatuses, setMaritalStatuses] = useState([]);
  const [contractTypes, setContractTypes] = useState([]);
  const [workShifts, setWorkShifts] = useState([]);
  const [transportRoutes, setTransportRoutes] = useState([]);
  const [hostels, setHostels] = useState([]);
  const [hostelRooms, setHostelRooms] = useState([]);
  const [documentTypes, setDocumentTypes] = useState([]);
  const [countries, setCountries] = useState([]);

  // Sections for Class Teacher
  const [classTeacherSections, setClassTeacherSections] = useState([]);

  // Dependent Address Dropdowns
  const [currentStates, setCurrentStates] = useState([]);
  const [currentCities, setCurrentCities] = useState([]);
  const [permanentStates, setPermanentStates] = useState([]);
  const [permanentCities, setPermanentCities] = useState([]);

  // TAB 1: Personal Information State
  const activeBranchId = localStorage.getItem('active_branch_id');
  const defaultBranchId = (activeBranchId && activeBranchId !== 'all' && activeBranchId !== '0') ? activeBranchId : '';

  const [personalImgPreview, setPersonalImgPreview] = useState('');
  const [personalImgFile, setPersonalImgFile] = useState(null);
  const [personalInfo, setPersonalInfo] = useState({
    branch_id: defaultBranchId,
    academic_year: '',
    teacher_id: '',
    first_name: '',
    last_name: '',
    class: '',
    section_student: '',
    gender: '',
    primary_contact_number: '',
    email_address: '',
    blood_group: '',
    date_of_joining: '',
    father_name: '',
    mother_name: '',
    date_of_birth: '',
    marital_status: '',
    language_known: '',
    qualification: '',
    work_experience: '',
    previous_school_name: '',
    previous_school_address: '',
    previous_school_phone: '',
    pan_number: '',
    status: '1',
    notes: '',
    take_attendance: '2',
  });

  // TAB 2: Address State
  const [currentAddress, setCurrentAddress] = useState({
    country: '',
    state: '',
    city: '',
    postal_code: '',
    address1: '',
    address2: '',
  });
  const [samePermanent, setSamePermanent] = useState(true);
  const [permanentAddress, setPermanentAddress] = useState({
    country: '',
    state: '',
    city: '',
    postal_code: '',
    address1: '',
    address2: '',
  });

  // TAB 3: Class Assign State (supports multiple subjects per class)
  const initialClassAssignsRef = useRef([]);
  const [classAssignRows, setClassAssignRows] = useState([
    { id: 1, class_id: '', subject_ids: [], availableSubjects: [], loadingSubjects: false },
  ]);

  // TAB 4: Payroll State
  const [payrollInfo, setPayrollInfo] = useState({
    epf_no: '',
    basic_salary: '',
    contract_type: '',
    work_shift: '',
    work_location: '',
    date_of_leaving: '',
  });

  // TAB 5: Bank Account State
  const [bankInfo, setBankInfo] = useState({
    account_name: '',
    account_number: '',
    bank_name: '',
    ifsc_code: '',
    branch_name: '',
  });

  // TAB 6: Transport State
  const [transportInfo, setTransportInfo] = useState({
    route: '',
    pickup_point: '',
    drop_point: '',
  });

  // TAB 7: Hostel State
  const [hostelInfo, setHostelInfo] = useState({
    hostel_name: '',
    room_no: '',
  });

  // TAB 8: Social Links State
  const [socialInfo, setSocialInfo] = useState({
    facebook_link: '',
    instagram_link: '',
    linkedin_link: '',
    youtube_link: '',
    twitter_link: '',
  });

  // TAB 9: Documents State
  const [docTypeInput, setDocTypeInput] = useState('');
  const [docFileInput, setDocFileInput] = useState(null);
  const [docFileName, setDocFileName] = useState('No file chosen');
  const [documentsList, setDocumentsList] = useState([]);

  // TAB 10: Password State
  const [passwordInfo, setPasswordInfo] = useState({
    password: '',
    confirm_password: '',
  });

  // Warning Popup Modal State (for class assign and routine conflicts)
  const [warningModal, setWarningModal] = useState({
    show: false,
    title: '',
    message: '',
    details: '',
    confirmText: 'Proceed',
    cancelText: 'Cancel',
    onConfirm: null,
  });

  const showWarningConfirm = ({ title, message, details, confirmText = 'Proceed', onConfirm }) => {
    setWarningModal({
      show: true,
      title: title || 'Warning: Active Timetable Schedule',
      message,
      details,
      confirmText,
      cancelText: 'Cancel',
      onConfirm: () => {
        setWarningModal((prev) => ({ ...prev, show: false }));
        onConfirm?.();
      },
    });
  };

  const getEffectiveBranchId = (overrideBranchId = undefined) => {
    const candidate = overrideBranchId !== undefined ? overrideBranchId : personalInfo.branch_id;
    if (candidate && candidate !== 'all' && candidate !== '0') return String(candidate);
    const stored = localStorage.getItem('active_branch_id');
    if (stored && stored !== 'all' && stored !== '0') return String(stored);
    return '';
  };

  const loadOptionsForBranch = async (branchIdParam = '') => {
    const cleanBranch = branchIdParam && branchIdParam !== 'all' && branchIdParam !== '0' ? branchIdParam : '';
    const optRes = await fetchTeacherOptionsApi(cleanBranch ? { branch_id: cleanBranch } : {});
    const opts = optRes?.data || {};

    setAcademicYears(opts.academic_years || []);
    setClasses(opts.classes || []);
    setGenders(opts.genders || []);
    setBloodGroups(opts.blood_groups || []);
    setMaritalStatuses(opts.marital_statuses || []);
    setContractTypes(opts.contract_types || []);
    setWorkShifts(opts.work_shifts || []);
    setTransportRoutes(opts.transport_routes || []);
    setHostels(opts.hostels || []);
    setDocumentTypes(opts.document_types || []);
    setCountries(opts.countries || []);
    return opts;
  };

  const handleFormBranchChange = async (newBranchId) => {
    setPersonalInfo((prev) => ({
      ...prev,
      branch_id: newBranchId,
      class: '',
      section_student: '',
    }));
    setClassTeacherSections([]);
    setClassAssignRows([
      { id: Date.now(), class_id: '', subject_ids: [], availableSubjects: [], loadingSubjects: false },
    ]);
    setPayrollInfo((prev) => ({ ...prev, work_shift: '' }));
    setTransportInfo((prev) => ({ ...prev, route: '' }));
    setHostelInfo({ hostel_name: '', room_no: '' });
    setHostelRooms([]);

    try {
      const opts = await loadOptionsForBranch(newBranchId);
      if (!isEditMode && opts.academic_years?.length > 0) {
        const cur = opts.academic_years.find((y) => y.is_current === 1) || opts.academic_years[0];
        setPersonalInfo((prev) => ({ ...prev, branch_id: newBranchId, academic_year: String(cur.id) }));
      }
      if (personalInfo.email_address && personalInfo.email_address.includes('@')) {
        handleEmailBlur(personalInfo.email_address, newBranchId);
      }
      if (personalInfo.primary_contact_number && String(personalInfo.primary_contact_number).trim()) {
        handlePhoneBlur(personalInfo.primary_contact_number, newBranchId);
      }
    } catch (err) {
      console.error('Error reloading branch options:', err);
    }
  };

  // Fetch initial master dropdowns
  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const currentActiveBranch = localStorage.getItem('active_branch_id');
        const initialBranch =
          currentActiveBranch && currentActiveBranch !== 'all' && currentActiveBranch !== '0'
            ? currentActiveBranch
            : '';

        let loadedBranches = [];
        try {
          const bRes = await apiClient.get('/admin/branches');
          if (bRes?.data?.data) {
            loadedBranches = Array.isArray(bRes.data.data) ? bRes.data.data : [];
            setBranches(loadedBranches);
          }
        } catch (bErr) {
          console.warn('Failed to load branches:', bErr);
        }

        const effectiveInitBranch =
          initialBranch ||
          (loadedBranches.length === 1 ? String(loadedBranches[0].id) : '');

        const opts = await loadOptionsForBranch(effectiveInitBranch);

        if (!isEditMode) {
          const curAy = opts.academic_years?.length > 0
            ? (opts.academic_years.find((y) => y.is_current === 1) || opts.academic_years[0])
            : null;
          setPersonalInfo((prev) => ({
            ...prev,
            branch_id: effectiveInitBranch || prev.branch_id || '',
            academic_year: curAy ? String(curAy.id) : prev.academic_year,
          }));
        }

        if (isEditMode && id) {
          setCompletedStepIndex(tabList.length - 1);
          await loadTeacherForEdit(id, opts);
        }
      } catch (err) {
        console.error('Error loading master data:', err);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id, isEditMode]);

  // Listen for navbar branch switcher changes
  useEffect(() => {
    const onNavbarBranchChange = async (e) => {
      const switchedBranch = e?.detail !== undefined ? e.detail : localStorage.getItem('active_branch_id');
      const cleanSwitched =
        switchedBranch && switchedBranch !== 'all' && switchedBranch !== '0'
          ? String(switchedBranch)
          : '';

      if (isEditMode && id) {
        await loadTeacherForEdit(id);
      } else {
        await handleFormBranchChange(cleanSwitched);
      }
    };

    window.addEventListener('branch_changed', onNavbarBranchChange);
    return () => window.removeEventListener('branch_changed', onNavbarBranchChange);
  }, [id, isEditMode]);

  // Load teacher details for edit mode
  const loadTeacherForEdit = async (teacherId) => {
    try {
      const res = await fetchTeacherByIdApi(teacherId);
      const t = res?.data?.teacher || res?.data || null;
      if (!t) {
        toast.error('Teacher not found in the selected branch.');
        navigate('/admin/teachers');
        return;
      }

      const teacherBranchStr = t.branch_id ? String(t.branch_id) : '';
      if (teacherBranchStr) {
        await loadOptionsForBranch(teacherBranchStr);
      }

      setPersonalInfo({
        branch_id: teacherBranchStr,
        academic_year: t.academic_year ? String(t.academic_year) : '',
        teacher_id: t.teacher_id || '',
        first_name: t.first_name || '',
        last_name: t.last_name || '',
        class: t.class ? String(t.class) : '',
        section_student: t.section ? String(t.section) : '',
        gender: t.gender ? String(t.gender) : '',
        primary_contact_number: t.primary_contact_number || '',
        email_address: t.email_address || '',
        blood_group: t.blood_group ? String(t.blood_group) : '',
        date_of_joining: t.date_of_joining ? t.date_of_joining.slice(0, 10) : '',
        father_name: t.father_name || '',
        mother_name: t.mother_name || '',
        date_of_birth: t.date_of_birth ? t.date_of_birth.slice(0, 10) : '',
        marital_status: t.marital_status ? String(t.marital_status) : '',
        language_known: t.language_known || '',
        qualification: t.qualification || '',
        work_experience: t.work_experience || '',
        previous_school_name: t.previous_school_name || '',
        previous_school_address: t.previous_school_address || '',
        previous_school_phone: t.previous_school_phone || '',
        pan_number: t.pan_number || '',
        status: String(t.status !== undefined && t.status !== null ? t.status : '1'),
        notes: t.notes || '',
        take_attendance: String(t.take_attendance ?? '2'),
      });

      if (t.picture) {
        setPersonalImgPreview(formatImageUrl(t.picture));
      }

      if (t.class) {
        try {
          const secRes = await apiClient.get(
            `/admin/academics/sections?classId=${t.class}${teacherBranchStr ? `&branch_id=${teacherBranchStr}` : ''}`
          );
          setClassTeacherSections(secRes.data?.data || []);
        } catch {}
      }

      // Address
      const addr = t.address_info || {};
      const curCountry = addr.country ? String(addr.country) : '';
      const curState = addr.state ? String(addr.state) : '';
      const curCity = addr.city ? String(addr.city) : '';

      setCurrentAddress({
        country: curCountry,
        state: curState,
        city: curCity,
        postal_code: addr.postal_code || '',
        address1: addr.address1 || '',
        address2: addr.address2 || '',
      });
      setSamePermanent(Boolean(addr.same_permanent ?? 1));

      if (curCountry) {
        try {
          const stRes = await apiClient.get(`/admin/academics/states?country_id=${curCountry}`);
          setCurrentStates(stRes.data?.data || []);
        } catch {}
      }
      if (curState) {
        try {
          const ctRes = await apiClient.get(`/admin/academics/cities?state_id=${curState}`);
          setCurrentCities(ctRes.data?.data || []);
        } catch {}
      }

      // Payroll
      const pay = t.payroll_info || {};
      setPayrollInfo({
        epf_no: pay.epf_no || '',
        basic_salary: pay.basic_salary ? String(pay.basic_salary) : '',
        contract_type: pay.contract_type ? String(pay.contract_type) : '',
        work_shift: pay.work_shift ? String(pay.work_shift) : '',
        work_location: pay.work_location || '',
        date_of_leaving: pay.date_of_leaving ? pay.date_of_leaving.slice(0, 10) : '',
      });

      // Bank
      const b = t.bank_info || {};
      setBankInfo({
        account_name: b.account_name || '',
        account_number: b.account_number || '',
        bank_name: b.bank_name || '',
        ifsc_code: b.ifsc_code || '',
        branch_name: b.branch_name || '',
      });

      // Transport
      const tr = t.transport_info || {};
      setTransportInfo({
        route: tr.route ? String(tr.route) : '',
        pickup_point: tr.pickup_point || '',
        drop_point: tr.drop_point || '',
      });

      // Hostel
      const h = t.hostel_info || {};
      setHostelInfo({
        hostel_name: h.hostel_name ? String(h.hostel_name) : '',
        room_no: h.room_number ? String(h.room_number) : '',
      });
      if (h.hostel_name) {
        try {
          const rRes = await apiClient.get(
            `/admin/academics/hostel-rooms?hostel_id=${h.hostel_name}${teacherBranchStr ? `&branch_id=${teacherBranchStr}` : ''}`
          );
          setHostelRooms(rRes.data?.data || []);
        } catch {}
      }

      // Social
      const s = t.social_info || {};
      setSocialInfo({
        facebook_link: s.facebook_link || '',
        instagram_link: s.instagram_link || '',
        linkedin_link: s.linkedin_link || '',
        youtube_link: s.youtube_link || '',
        twitter_link: s.twitter_link || '',
      });

      // Documents
      if (t.documents && t.documents.length > 0) {
        setDocumentsList(
          t.documents.map((d) => ({
            id: d.id,
            document_type: d.document_type || 1,
            document_type_name: d.document_type_name || 'Document',
            file_name: d.file_name || 'Document.pdf',
            attachments: d.attachments || '',
            file_url: d.file_url || '',
          }))
        );
      }

      // Class Assignments (group multiple subjects under each class row)
      const groupedSource = [];
      const classGroupMap = new Map();

      if (Array.isArray(t.class_subject_assignments) && t.class_subject_assignments.length > 0) {
        t.class_subject_assignments.forEach((grp) => {
          const cid = grp.class_id ? String(grp.class_id) : '';
          if (!cid) return;
          const subIds = (grp.subject_ids || [])
            .map((sid) => String(sid))
            .filter((sid) => sid && sid !== '0');
          const fallbackSubjects = (grp.subjects || []).map((s) => ({
            id: Number(s.subject_id || s.id),
            subject_name: s.subject_name || '',
          }));
          if (!classGroupMap.has(cid)) {
            const entry = {
              class_id: cid,
              subject_ids: [...new Set(subIds)],
              fallbackSubjects,
            };
            classGroupMap.set(cid, entry);
            groupedSource.push(entry);
          }
        });
      } else if (Array.isArray(t.class_assignments) && t.class_assignments.length > 0) {
        t.class_assignments.forEach((ca) => {
          const cid = ca.class_id ? String(ca.class_id) : '';
          if (!cid) return;
          if (!classGroupMap.has(cid)) {
            const entry = { class_id: cid, subject_ids: [], fallbackSubjects: [] };
            classGroupMap.set(cid, entry);
            groupedSource.push(entry);
          }
          const sid = ca.subject_id ? String(ca.subject_id) : '';
          if (sid && sid !== '0') {
            const entry = classGroupMap.get(cid);
            if (!entry.subject_ids.includes(sid)) {
              entry.subject_ids.push(sid);
              entry.fallbackSubjects.push({
                id: Number(sid),
                subject_name: ca.subject_name || `Subject ${sid}`,
              });
            }
          }
        });
      }

      if (groupedSource.length > 0) {
        const loadedRows = await Promise.all(
          groupedSource.map(async (grp, idx) => {
            let availableSubjects = [];
            if (grp.class_id) {
              try {
                const subRes = await apiClient.get(
                  `/admin/academics/subjects?classId=${grp.class_id}&activeOnly=true${teacherBranchStr ? `&branch_id=${teacherBranchStr}` : ''}`
                );
                availableSubjects = subRes.data?.data || [];
              } catch {}
            }
            // Preserve any assigned subject not returned by activeOnly so it stays visible during edit
            const existingSubIds = new Set(availableSubjects.map((s) => String(s.id)));
            (grp.fallbackSubjects || []).forEach((fs) => {
              if (fs.id && !existingSubIds.has(String(fs.id))) {
                availableSubjects.push({ id: fs.id, subject_name: fs.subject_name || `Subject ${fs.id}` });
                existingSubIds.add(String(fs.id));
              }
            });
            return {
              id: `class-${grp.class_id}-${idx + 1}`,
              class_id: grp.class_id,
              subject_ids: grp.subject_ids,
              availableSubjects,
              loadingSubjects: false,
            };
          })
        );
        setClassAssignRows(loadedRows);
        initialClassAssignsRef.current = loadedRows.flatMap((r) =>
          r.subject_ids.length > 0
            ? r.subject_ids.map((sid) => ({ class_id: String(r.class_id), subject_id: String(sid) }))
            : [{ class_id: String(r.class_id), subject_id: '0' }]
        );
      }
    } catch (err) {
      console.error('Error loading teacher for edit:', err);
      toast.error(err.response?.data?.message || 'Teacher record not found in the selected branch.');
      navigate('/admin/teachers');
    }
  };

  // Image Upload Handler
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const allowed = ['jpg', 'jpeg', 'png'];
    const ext = file.name.split('.').pop().toLowerCase();
    if (!allowed.includes(ext)) {
      setErrors((prev) => ({ ...prev, picture: 'Please select a JPG, JPEG, or PNG image.' }));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, picture: 'Maximum image size is 4MB.' }));
      return;
    }
    clearError('picture');
    setPersonalImgFile(file);
    const reader = new FileReader();
    reader.onload = (rev) => {
      setPersonalImgPreview(rev.target.result);
    };
    reader.readAsDataURL(file);
  };

  const removeImage = () => {
    setPersonalImgFile(null);
    setPersonalImgPreview('');
    clearError('picture');
  };

  // Class Teacher change -> fetch sections
  const handleClassTeacherChange = async (classId) => {
    setPersonalInfo((prev) => ({ ...prev, class: classId, section_student: '' }));
    clearError('class');
    if (!classId) {
      setClassTeacherSections([]);
      return;
    }
    try {
      const effBranch = getEffectiveBranchId();
      const res = await apiClient.get(
        `/admin/academics/sections?classId=${classId}${effBranch ? `&branch_id=${effBranch}` : ''}`
      );
      setClassTeacherSections(res.data?.data || []);
    } catch {
      setClassTeacherSections([]);
    }
  };

  // Live Email Check
  const handleEmailBlur = async (email, branchOverride = undefined) => {
    if (!email || !email.includes('@')) {
      return;
    }
    try {
      const effBranch = getEffectiveBranchId(branchOverride);
      const res = await checkTeacherEmailApi(email, isEditMode ? id : null, effBranch || null);
      if (res?.data?.exists) {
        setErrors((prev) => ({ ...prev, email_address: 'Email address already registered in this branch.' }));
      } else {
        clearError('email_address');
      }
    } catch {
      clearError('email_address');
    }
  };

  // Live Phone Check
  const handlePhoneBlur = async (phone, branchOverride = undefined) => {
    if (!phone || !String(phone).trim()) {
      return;
    }
    try {
      const effBranch = getEffectiveBranchId(branchOverride);
      const res = await checkTeacherPhoneApi(phone, isEditMode ? id : null, effBranch || null);
      if (res?.data?.exists) {
        setErrors((prev) => ({ ...prev, primary_contact_number: 'Mobile number already registered in this branch.' }));
      } else {
        clearError('primary_contact_number');
      }
    } catch {
      clearError('primary_contact_number');
    }
  };

  // Address Country -> States
  const handleCurrentCountryChange = async (countryId) => {
    setCurrentAddress((prev) => ({ ...prev, country: countryId, state: '', city: '' }));
    clearError('current_country');
    setCurrentStates([]);
    setCurrentCities([]);
    if (!countryId) return;
    try {
      const res = await apiClient.get(`/admin/academics/states?country_id=${countryId}`);
      setCurrentStates(res.data?.data || []);
    } catch {}
  };

  // Address State -> Cities
  const handleCurrentStateChange = async (stateId) => {
    setCurrentAddress((prev) => ({ ...prev, state: stateId, city: '' }));
    clearError('current_state');
    setCurrentCities([]);
    if (!stateId) return;
    try {
      const res = await apiClient.get(`/admin/academics/cities?state_id=${stateId}`);
      setCurrentCities(res.data?.data || []);
    } catch {}
  };

  // Permanent Country -> States
  const handlePermanentCountryChange = async (countryId) => {
    setPermanentAddress((prev) => ({ ...prev, country: countryId, state: '', city: '' }));
    clearError('permanent_country');
    setPermanentStates([]);
    setPermanentCities([]);
    if (!countryId) return;
    try {
      const res = await apiClient.get(`/admin/academics/states?country_id=${countryId}`);
      setPermanentStates(res.data?.data || []);
    } catch {}
  };

  // Permanent State -> Cities
  const handlePermanentStateChange = async (stateId) => {
    setPermanentAddress((prev) => ({ ...prev, state: stateId, city: '' }));
    clearError('permanent_state');
    setPermanentCities([]);
    if (!stateId) return;
    try {
      const res = await apiClient.get(`/admin/academics/cities?state_id=${stateId}`);
      setPermanentCities(res.data?.data || []);
    } catch {}
  };

  // Class Assign Dynamic Rows (multiple subjects per class)
  const applyClassAssignClassChange = async (rowIndex, classId) => {
    const targetRowId = classAssignRows[rowIndex]?.id;
    clearError(`class_assign_${rowIndex}`);

    setClassAssignRows((prev) =>
      prev.map((row, idx) =>
        idx === rowIndex
          ? {
              ...row,
              class_id: classId,
              subject_ids: [],
              availableSubjects: [],
              loadingSubjects: Boolean(classId),
            }
          : row
      )
    );

    if (classId) {
      let fetchedSubjects = [];
      try {
        const effBranch = getEffectiveBranchId();
        const bQuery = effBranch ? `&branch_id=${effBranch}` : '';
        const res = await apiClient.get(
          `/admin/academics/subjects?classId=${classId}&activeOnly=true${bQuery}`
        );
        fetchedSubjects = res.data?.data || [];
      } catch {
        fetchedSubjects = [];
      }
      setClassAssignRows((prev) =>
        prev.map((row) =>
          row.id === targetRowId && String(row.class_id) === String(classId)
            ? { ...row, availableSubjects: fetchedSubjects, loadingSubjects: false }
            : row
        )
      );
    }
  };

  const handleClassAssignClassChange = async (rowIndex, classId) => {
    const prevRow = classAssignRows[rowIndex];

    // Prevent selecting a class that is already configured in another row
    if (
      classId &&
      classAssignRows.some(
        (r, idx) => idx !== rowIndex && String(r.class_id) === String(classId)
      )
    ) {
      toast.warning('This class is already added. Assign multiple subjects directly under that class row.');
      return;
    }

    // If editing and changing an already assigned class that has active routines, warn admin
    if (
      isEditMode &&
      prevRow?.class_id &&
      String(prevRow.class_id) !== String(classId)
    ) {
      try {
        const effBranch = getEffectiveBranchId();
        const bQuery = effBranch ? `&branch_id=${effBranch}` : '';
        const res = await apiClient.get(
          `/admin/academics/routines?teacher_id=${id}&class_id=${prevRow.class_id}${bQuery}`
        );
        const routines = res.data?.data || [];
        if (routines.length > 0) {
          const oldClassName =
            classes.find((c) => String(c.id) === String(prevRow.class_id))?.class_name ||
            'the current class';
          const teacherName =
            `${personalInfo.first_name || ''} ${personalInfo.last_name || ''}`.trim() ||
            'This teacher';

          showWarningConfirm({
            title: 'Change Assigned Class?',
            message: `${teacherName} is currently scheduled for ${routines.length} timetable period(s) in ${oldClassName}.`,
            details: `Changing this assigned class will unassign ${teacherName} from those routine periods.`,
            confirmText: 'Change Class',
            onConfirm: () => {
              applyClassAssignClassChange(rowIndex, classId);
            },
          });
          return;
        }
      } catch (err) {
        console.warn('Could not check routine conflicts:', err);
      }
    }

    applyClassAssignClassChange(rowIndex, classId);
  };

  const handleClassAssignSubjectsChange = (rowIndex, selectedOptions) => {
    const nextSubjectIds = Array.isArray(selectedOptions)
      ? [...new Set(selectedOptions.map((opt) => String(opt.value)).filter(Boolean))]
      : [];
    setClassAssignRows((prev) =>
      prev.map((row, idx) =>
        idx === rowIndex ? { ...row, subject_ids: nextSubjectIds } : row
      )
    );
  };

  const handleSelectAllSubjectsForRow = (rowIndex) => {
    setClassAssignRows((prev) =>
      prev.map((row, idx) =>
        idx === rowIndex
          ? {
              ...row,
              subject_ids: (row.availableSubjects || []).map((sub) => String(sub.id)),
            }
          : row
      )
    );
  };

  const handleClearSubjectsForRow = (rowIndex) => {
    setClassAssignRows((prev) =>
      prev.map((row, idx) =>
        idx === rowIndex ? { ...row, subject_ids: [] } : row
      )
    );
  };

  const addClassAssignRow = () => {
    setClassAssignRows((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        class_id: '',
        subject_ids: [],
        availableSubjects: [],
        loadingSubjects: false,
      },
    ]);
  };

  const executeRemoveClassAssignRow = (rowIndex) => {
    if (classAssignRows.length === 1) {
      setClassAssignRows([
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          class_id: '',
          subject_ids: [],
          availableSubjects: [],
          loadingSubjects: false,
        },
      ]);
      clearError(`class_assign_${rowIndex}`);
      return;
    }
    setClassAssignRows((prev) => prev.filter((_, idx) => idx !== rowIndex));
    clearError(`class_assign_${rowIndex}`);
  };

  const removeClassAssignRow = async (rowIndex) => {
    const targetRow = classAssignRows[rowIndex];

    // If editing and this row has an assigned class, check for active routine entries
    if (isEditMode && targetRow?.class_id) {
      try {
        const effBranch = getEffectiveBranchId();
        const bQuery = effBranch ? `&branch_id=${effBranch}` : '';
        const res = await apiClient.get(
          `/admin/academics/routines?teacher_id=${id}&class_id=${targetRow.class_id}${bQuery}`
        );
        const routines = res.data?.data || [];
        if (routines.length > 0) {
          const className =
            classes.find((c) => String(c.id) === String(targetRow.class_id))?.class_name ||
            'this class';
          const teacherName =
            `${personalInfo.first_name || ''} ${personalInfo.last_name || ''}`.trim() ||
            'This teacher';

          showWarningConfirm({
            title: 'Remove Assigned Class?',
            message: `${teacherName} is currently scheduled for ${routines.length} timetable period(s) in ${className}.`,
            details: `Removing this assigned class will unassign ${teacherName} from those routine periods (they will be marked as "No Teacher / Unassigned" so the class timetable remains intact).`,
            confirmText: 'Remove Class',
            onConfirm: () => {
              executeRemoveClassAssignRow(rowIndex);
            },
          });
          return;
        }
      } catch (err) {
        console.warn('Could not check routine conflicts:', err);
      }
    }

    executeRemoveClassAssignRow(rowIndex);
  };

  // Hostel -> Rooms
  const handleHostelChange = async (hostelId) => {
    setHostelInfo((prev) => ({ ...prev, hostel_name: hostelId, room_no: '' }));
    clearError('hostel_name');
    setHostelRooms([]);
    if (!hostelId) return;
    try {
      const effBranch = getEffectiveBranchId();
      const bQuery = effBranch ? `&branch_id=${effBranch}` : '';
      const res = await apiClient.get(`/admin/academics/hostel-rooms?hostel_id=${hostelId}${bQuery}`);
      setHostelRooms(res.data?.data || []);
    } catch {}
  };

  // Documents Upload & Table
  const handleDocFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setErrors((prev) => ({ ...prev, doc_file: 'Only PDF files are allowed.' }));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, doc_file: 'Maximum file size is 4MB.' }));
      return;
    }
    clearError('doc_file');
    setDocFileInput(file);
    setDocFileName(file.name);
  };

  const addDocumentRow = async () => {
    const docErrors = {};
    if (!docTypeInput) {
      docErrors.doc_type = 'Please select a document type.';
    }
    if (!docFileInput) {
      docErrors.doc_file = 'Please select a PDF file.';
    }

    if (Object.keys(docErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...docErrors }));
      return;
    }

    try {
      const formData = new FormData();
      formData.append('folder', 'teacher/attachment');
      formData.append('file', docFileInput);
      const uploadRes = await apiClient.post('/upload/single?folder=teacher/attachment', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const docTypeObj = documentTypes.find((d) => String(d.id) === String(docTypeInput));
      const newDoc = {
        id: Date.now(),
        document_type: docTypeInput,
        document_type_name: docTypeObj?.document_type_name || 'Document',
        file_name: docFileInput.name,
        attachments: uploadRes.data?.data?.file_path || '',
        file_url: uploadRes.data?.data?.url || '',
      };

      setDocumentsList((prev) => [...prev, newDoc]);
      setDocTypeInput('');
      setDocFileInput(null);
      setDocFileName('No file chosen');
      clearError('doc_type');
      clearError('doc_file');
    } catch (err) {
      console.error('Document upload error:', err);
      setErrors((prev) => ({ ...prev, doc_file: 'Failed to upload document file.' }));
    }
  };

  const removeDocumentRow = (docId) => {
    setDocumentsList((prev) => prev.filter((d) => d.id !== docId));
  };

  // Step Validation (Inline highlighting)
  const validateStep = (tabId) => {
    const newErrors = {};

    if (tabId === 'personal') {
      if (!personalInfo.academic_year) newErrors.academic_year = 'Academic year is required.';
      if (!String(personalInfo.teacher_id || '').trim()) newErrors.teacher_id = 'Teacher ID is required.';
      if (!String(personalInfo.first_name || '').trim()) newErrors.first_name = 'First name is required.';
      if (!String(personalInfo.last_name || '').trim()) newErrors.last_name = 'Last name is required.';
      if (!personalInfo.gender) newErrors.gender = 'Gender is required.';
      if (!String(personalInfo.primary_contact_number || '').trim()) {
        newErrors.primary_contact_number = 'Primary contact number is required.';
      }
      if (!String(personalInfo.email_address || '').trim()) {
        newErrors.email_address = 'Email address is required.';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(personalInfo.email_address || '').trim())) {
        newErrors.email_address = 'Please enter a valid email address.';
      }
      if (!personalInfo.marital_status) newErrors.marital_status = 'Marital status is required.';
      if (!String(personalInfo.language_known || '').trim()) newErrors.language_known = 'Language known is required.';
      if (!String(personalInfo.qualification || '').trim()) newErrors.qualification = 'Qualification is required.';

      if (!newErrors.primary_contact_number && errors.primary_contact_number) {
        newErrors.primary_contact_number = errors.primary_contact_number;
      }
      if (!newErrors.email_address && errors.email_address) {
        newErrors.email_address = errors.email_address;
      }
    }

    if (tabId === 'address') {
      if (!currentAddress.country) newErrors.current_country = 'Country is required.';
      if (!currentAddress.state) newErrors.current_state = 'State is required.';
      if (!currentAddress.city) newErrors.current_city = 'City is required.';
      if (!String(currentAddress.postal_code || '').trim()) newErrors.current_postal_code = 'Postal code is required.';
      if (!String(currentAddress.address1 || '').trim()) newErrors.current_address1 = 'Address 1 is required.';

      if (!samePermanent) {
        if (!permanentAddress.country) newErrors.permanent_country = 'Permanent country is required.';
        if (!permanentAddress.state) newErrors.permanent_state = 'Permanent state is required.';
        if (!permanentAddress.city) newErrors.permanent_city = 'Permanent city is required.';
        if (!String(permanentAddress.postal_code || '').trim()) newErrors.permanent_postal_code = 'Permanent postal code is required.';
        if (!String(permanentAddress.address1 || '').trim()) newErrors.permanent_address1 = 'Permanent address 1 is required.';
      }
    }

    if (tabId === 'class_assign') {
      const seenClasses = new Set();
      classAssignRows.forEach((row, idx) => {
        if (!row.class_id) {
          newErrors[`class_assign_${idx}`] = 'Please select a class.';
        } else if (seenClasses.has(String(row.class_id))) {
          newErrors[`class_assign_${idx}`] = 'Duplicate class selected. Assign all subjects under one class row.';
        } else {
          seenClasses.add(String(row.class_id));
        }
      });
    }

    if (tabId === 'payroll') {
      if (!String(payrollInfo.epf_no || '').trim()) newErrors.epf_no = 'EPF number is required.';
      if (!payrollInfo.basic_salary) newErrors.basic_salary = 'Basic salary is required.';
      if (!payrollInfo.contract_type) newErrors.contract_type = 'Contract type is required.';
      if (!payrollInfo.work_shift) newErrors.work_shift = 'Work shift is required.';
    }

    if (tabId === 'password') {
      if (!isEditMode && !passwordInfo.password) {
        newErrors.password = 'Password is required.';
      }
      if (!isEditMode && !passwordInfo.confirm_password) {
        newErrors.confirm_password = 'Confirm password is required.';
      }
      if (passwordInfo.password && passwordInfo.password !== passwordInfo.confirm_password) {
        newErrors.confirm_password = 'Passwords do not match.';
      }
    }

    setErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      setTimeout(() => {
        const firstInvalid = document.querySelector('.is-invalid, .border-danger');
        if (firstInvalid) {
          firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          firstInvalid.focus?.();
        }
      }, 50);
      return false;
    }

    return true;
  };

  const handleNext = () => {
    const currentIndex = tabList.findIndex((t) => t.id === activeTab);
    if (!validateStep(activeTab)) return;

    if (currentIndex < tabList.length - 1) {
      const nextTab = tabList[currentIndex + 1].id;
      setCompletedStepIndex((prev) => Math.max(prev, currentIndex + 1));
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

  // Final Form Submission
  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    if (!validateStep('password')) {
      return;
    }

    try {
      setSubmitting(true);

      const effBranch = getEffectiveBranchId();

      // Duplicate verification before submission
      try {
        const dupRes = await checkTeacherDuplicateApi(
          {
            email: String(personalInfo.email_address || '').trim(),
            phone: String(personalInfo.primary_contact_number || '').trim(),
          },
          isEditMode ? id : null,
          effBranch || null
        );

        if (dupRes?.data?.isEmailDuplicate || dupRes?.data?.isPhoneDuplicate) {
          const dupErrors = {};
          if (dupRes.data.isEmailDuplicate) {
            dupErrors.email_address = 'Email address already registered.';
          }
          if (dupRes.data.isPhoneDuplicate) {
            dupErrors.primary_contact_number = 'Mobile number already registered.';
          }
          setErrors((prev) => ({ ...prev, ...dupErrors }));
          setActiveTab('personal');
          toast.error(dupRes.data.message || 'Email address or mobile number already registered.');
          setSubmitting(false);
          return;
        }
      } catch (checkErr) {
        console.warn('Pre-submit duplicate check warning:', checkErr);
      }

      let uploadedPicPath = '';
      if (personalImgFile) {
        const formData = new FormData();
        formData.append('folder', 'teacher');
        formData.append('file', personalImgFile);
        const imgRes = await apiClient.post('/upload/single?folder=teacher', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        uploadedPicPath = imgRes.data?.data?.file_path || '';
      }

      const payload = {
        branch_id: effBranch ? Number(effBranch) : null,
        picture: uploadedPicPath || personalInfo.picture || null,
        academic_year: personalInfo.academic_year || null,
        teacher_id: String(personalInfo.teacher_id || '').trim(),
        first_name: String(personalInfo.first_name || '').trim(),
        last_name: String(personalInfo.last_name || '').trim(),
        class_id: personalInfo.class || null,
        section_id: personalInfo.section_student || null,
        gender: Number(personalInfo.gender) || 1,
        primary_contact_number: String(personalInfo.primary_contact_number || '').trim(),
        email_address: String(personalInfo.email_address || '').trim(),
        blood_group: personalInfo.blood_group || null,
        date_of_joining: personalInfo.date_of_joining || null,
        father_name: String(personalInfo.father_name || '').trim(),
        mother_name: String(personalInfo.mother_name || '').trim(),
        date_of_birth: personalInfo.date_of_birth || null,
        marital_status: personalInfo.marital_status || null,
        language_known: String(personalInfo.language_known || '').trim(),
        qualification: String(personalInfo.qualification || '').trim(),
        work_experience: String(personalInfo.work_experience || '').trim(),
        previous_school_name: String(personalInfo.previous_school_name || '').trim(),
        previous_school_address: String(personalInfo.previous_school_address || '').trim(),
        previous_school_phone: String(personalInfo.previous_school_phone || '').trim(),
        pan_number: String(personalInfo.pan_number || '').trim(),
        status: Number(personalInfo.status),
        notes: String(personalInfo.notes || '').trim(),
        take_attendance: Number(personalInfo.take_attendance),
        password: passwordInfo.password ? passwordInfo.password : undefined,

        // Address
        current_address: {
          country: currentAddress.country || null,
          state: currentAddress.state || null,
          city: currentAddress.city || null,
          postal_code: String(currentAddress.postal_code || '').trim(),
          address1: String(currentAddress.address1 || '').trim(),
          address2: String(currentAddress.address2 || '').trim(),
        },
        same_permanent: samePermanent ? 1 : 0,
        permanent_address: samePermanent
          ? null
          : {
              country: permanentAddress.country || null,
              state: permanentAddress.state || null,
              city: permanentAddress.city || null,
              postal_code: String(permanentAddress.postal_code || '').trim(),
              address1: String(permanentAddress.address1 || '').trim(),
              address2: String(permanentAddress.address2 || '').trim(),
            },

        // Class Assignments (multi-subject per class — send both flattened & grouped payloads)
        ...(() => {
          const flatList = [];
          const groupedList = [];
          const seenPairs = new Set();
          const seenClassIds = new Set();

          classAssignRows.forEach((r) => {
            if (!r.class_id) return;
            const cid = Number(r.class_id);
            if (!cid || seenClassIds.has(cid)) return;
            seenClassIds.add(cid);

            const subIds = [...new Set((r.subject_ids || []).map((sid) => Number(sid)).filter((sid) => sid > 0))];
            groupedList.push({
              class_id: cid,
              subject_ids: subIds,
            });

            if (subIds.length > 0) {
              subIds.forEach((sid) => {
                const key = `${cid}-${sid}`;
                if (!seenPairs.has(key)) {
                  seenPairs.add(key);
                  flatList.push({ class_id: cid, subject_id: sid });
                }
              });
            } else {
              const key = `${cid}-0`;
              if (!seenPairs.has(key)) {
                seenPairs.add(key);
                flatList.push({ class_id: cid, subject_id: 0 });
              }
            }
          });

          return {
            class_assignments: flatList,
            class_subject_assignments: groupedList,
          };
        })(),

        // Payroll
        payroll: {
          epf_no: String(payrollInfo.epf_no || '').trim(),
          basic_salary: Number(payrollInfo.basic_salary) || 0,
          contract_type: payrollInfo.contract_type || null,
          work_shift: payrollInfo.work_shift || null,
          work_location: String(payrollInfo.work_location || '').trim(),
          date_of_leaving: payrollInfo.date_of_leaving || null,
        },

        // Bank
        bank: {
          account_name: String(bankInfo.account_name || '').trim(),
          account_number: String(bankInfo.account_number || '').trim(),
          bank_name: String(bankInfo.bank_name || '').trim(),
          ifsc_code: String(bankInfo.ifsc_code || '').trim(),
          branch_name: String(bankInfo.branch_name || '').trim(),
        },

        // Transport
        transport: {
          route: transportInfo.route || null,
          pickup_point: String(transportInfo.pickup_point || '').trim(),
          drop_point: String(transportInfo.drop_point || '').trim(),
        },

        // Hostel
        hostel: {
          hostel_name: hostelInfo.hostel_name || null,
          room_number: hostelInfo.room_no || null,
        },

        // Social
        social: {
          facebook_link: String(socialInfo.facebook_link || '').trim(),
          instagram_link: String(socialInfo.instagram_link || '').trim(),
          linkedin_link: String(socialInfo.linkedin_link || '').trim(),
          youtube_link: String(socialInfo.youtube_link || '').trim(),
          twitter_link: String(socialInfo.twitter_link || '').trim(),
        },

        // Documents
        documents: documentsList.map((d) => ({
          document_type: d.document_type,
          file_name: d.file_name,
          attachments: d.attachments,
        })),
      };

      if (isEditMode) {
        const executeTeacherSubmit = async () => {
          try {
            setSubmitting(true);
            await updateTeacherApi(id, payload);
            toast.success('Teacher updated successfully!');
            navigate('/admin/teachers');
          } catch (submitErr) {
            console.error('Submission error:', submitErr);
            toast.error(submitErr.response?.data?.message || 'Failed to update teacher.');
          } finally {
            setSubmitting(false);
          }
        };

        // Safety check: verify if any removed assigned class or subject has active routine slots
        if (initialClassAssignsRef.current.length > 0) {
          const submittedClassIds = new Set(
            (payload.class_assignments || []).map((c) => String(c.class_id))
          );
          const submittedPairKeys = new Set(
            (payload.class_assignments || []).map((c) => `${c.class_id}-${c.subject_id || 0}`)
          );
          const removedClassIds = [
            ...new Set(
              initialClassAssignsRef.current
                .map((c) => String(c.class_id))
                .filter((cId) => Boolean(cId) && !submittedClassIds.has(cId))
            ),
          ];
          const removedSubjectPairs = initialClassAssignsRef.current.filter((c) => {
            const cId = String(c.class_id || '');
            const sId = String(c.subject_id || '0');
            return (
              Boolean(cId) &&
              sId !== '0' &&
              submittedClassIds.has(cId) &&
              !submittedPairKeys.has(`${cId}-${sId}`)
            );
          });

          const conflictingItems = [];
          const bQuery = effBranch ? `&branch_id=${effBranch}` : '';

          for (const remClassId of removedClassIds) {
            try {
              const res = await apiClient.get(
                `/admin/academics/routines?teacher_id=${id}&class_id=${remClassId}${bQuery}`
              );
              const routines = res.data?.data || [];
              if (routines.length > 0) {
                const className =
                  classes.find((c) => String(c.id) === String(remClassId))?.class_name ||
                  `Class ${remClassId}`;
                conflictingItems.push(`${className} (${routines.length} period(s))`);
              }
            } catch (checkErr) {
              console.warn('Routine check error:', checkErr);
            }
          }

          for (const pair of removedSubjectPairs) {
            try {
              const res = await apiClient.get(
                `/admin/academics/routines?teacher_id=${id}&class_id=${pair.class_id}&subject_id=${pair.subject_id}${bQuery}`
              );
              const routines = res.data?.data || [];
              if (routines.length > 0) {
                const className =
                  classes.find((c) => String(c.id) === String(pair.class_id))?.class_name ||
                  `Class ${pair.class_id}`;
                const matchedRow = classAssignRows.find((r) => String(r.class_id) === String(pair.class_id));
                const subjectName =
                  matchedRow?.availableSubjects?.find((s) => String(s.id) === String(pair.subject_id))
                    ?.subject_name || `Subject ${pair.subject_id}`;
                conflictingItems.push(`${className} - ${subjectName} (${routines.length} period(s))`);
              }
            } catch (checkErr) {
              console.warn('Routine subject check error:', checkErr);
            }
          }

          if (conflictingItems.length > 0) {
            const teacherName =
              `${personalInfo.first_name || ''} ${personalInfo.last_name || ''}`.trim() ||
              'This teacher';
            const classSummary = conflictingItems.join(', ');

            setSubmitting(false);
            showWarningConfirm({
              title: 'Confirm Save & Unassign Routine?',
              message: `${teacherName} is currently scheduled in: ${classSummary}.`,
              details: `Saving will unassign ${teacherName} from those routine periods (they will be marked as "No Teacher / Unassigned" so the class timetable remains intact).`,
              confirmText: 'Save & Update',
              onConfirm: () => {
                executeTeacherSubmit();
              },
            });
            return;
          }
        }

        await executeTeacherSubmit();
        return;
      } else {
        await createTeacherApi(payload);
        toast.success('Teacher registered successfully!');
        navigate('/admin/teachers');
      }
    } catch (err) {
      console.error('Submission error:', err);
      const serverMsg = err.response?.data?.message || 'Failed to save teacher information.';
      const msgLower = serverMsg.toLowerCase();
      if (msgLower.includes('email')) {
        setErrors((prev) => ({ ...prev, email_address: serverMsg, formSubmit: serverMsg }));
        setActiveTab('personal');
      } else if (msgLower.includes('mobile') || msgLower.includes('phone') || msgLower.includes('contact')) {
        setErrors((prev) => ({ ...prev, primary_contact_number: serverMsg, formSubmit: serverMsg }));
        setActiveTab('personal');
      } else {
        setErrors((prev) => ({ ...prev, formSubmit: serverMsg }));
      }
      toast.error(serverMsg);
    } finally {
      setSubmitting(false);
    }
  };

  // Memoized AppSelect option lists
  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: String(b.id),
        label: `${b.branch_name || ''}${b.is_main_branch ? ' (Main Campus)' : ''}`,
      })),
    [branches]
  );

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label:
          ay.start_date && ay.end_date
            ? `${new Date(ay.start_date).toLocaleString('default', {
                month: 'long',
              })} ${new Date(ay.start_date).getFullYear()} - ${new Date(
                ay.end_date
              ).toLocaleString('default', { month: 'long' })} ${new Date(
                ay.end_date
              ).getFullYear()}`
            : `Academic Year ${ay.id}`,
      })),
    [academicYears]
  );

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: String(c.class_name ?? ''),
      })),
    [classes]
  );

  const classTeacherSectionOptions = useMemo(
    () =>
      classTeacherSections.map((s) => ({
        value: String(s.id),
        label: String(s.section_name ?? ''),
      })),
    [classTeacherSections]
  );

  const countryOptions = useMemo(
    () =>
      countries.map((c) => ({
        value: String(c.id),
        label: String(c.name || c.country || c.country_name || ''),
      })),
    [countries]
  );

  const currentStateOptions = useMemo(
    () =>
      currentStates.map((st) => ({
        value: String(st.id_state || st.id),
        label: String(st.state || st.name || ''),
      })),
    [currentStates]
  );

  const currentCityOptions = useMemo(
    () =>
      currentCities.map((ct) => ({
        value: String(ct.id),
        label: String(ct.name ?? ''),
      })),
    [currentCities]
  );

  const permanentStateOptions = useMemo(
    () =>
      permanentStates.map((st) => ({
        value: String(st.id_state || st.id),
        label: String(st.state || st.name || ''),
      })),
    [permanentStates]
  );

  const permanentCityOptions = useMemo(
    () =>
      permanentCities.map((ct) => ({
        value: String(ct.id),
        label: String(ct.name ?? ''),
      })),
    [permanentCities]
  );

  const transportRouteOptions = useMemo(
    () =>
      transportRoutes.map((tr) => ({
        value: String(tr.id),
        label: String(tr.transport_route ?? ''),
      })),
    [transportRoutes]
  );

  const hostelOptions = useMemo(
    () =>
      hostels.map((h) => ({
        value: String(h.id),
        label: String(h.hostel_name ?? ''),
      })),
    [hostels]
  );

  const hostelRoomOptions = useMemo(
    () =>
      hostelRooms.map((r) => ({
        value: String(r.id),
        label: String(r.room_number ?? ''),
      })),
    [hostelRooms]
  );

  const documentTypeOptions = useMemo(
    () =>
      documentTypes.map((dt) => ({
        value: String(dt.id),
        label: String(dt.document_type_name ?? ''),
      })),
    [documentTypes]
  );

  const genderOptions = useMemo(
    () =>
      genders.map((g) => ({
        value: String(g.id),
        label: String(g.gender || g.name || ''),
      })),
    [genders]
  );

  const bloodGroupOptions = useMemo(
    () =>
      bloodGroups.map((bg) => ({
        value: String(bg.id),
        label: String(bg.blood_group || bg.name || ''),
      })),
    [bloodGroups]
  );

  const maritalStatusOptions = useMemo(
    () =>
      maritalStatuses.map((m) => ({
        value: String(m.id),
        label: String(m.marital_status || ''),
      })),
    [maritalStatuses]
  );

  const statusOptions = useMemo(
    () => [
      { value: '1', label: 'Active' },
      { value: '2', label: 'Inactive' },
    ],
    []
  );

  const contractTypeOptions = useMemo(
    () =>
      contractTypes.map((ct) => ({
        value: String(ct.id),
        label: String(ct.contract_type || ''),
      })),
    [contractTypes]
  );

  const workShiftOptions = useMemo(
    () =>
      workShifts.map((ws) => ({
        value: String(ws.id),
        label: String(ws.shift_name || ''),
      })),
    [workShifts]
  );

  if (loading) {
    return (
      <div className="content py-5 text-center">
        <Spinner animation="border" variant="primary" className="mb-3" />
        <p className="text-muted mb-0">Loading teacher form options...</p>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEditMode ? 'Edit Teacher' : 'Add Teacher'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/teachers' }}>
              Teachers
            </Breadcrumb.Item>
            <Breadcrumb.Item active>
              {isEditMode ? 'Edit Teacher' : 'Add Teacher'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      {errors.formSubmit && (
        <Alert variant="danger" className="mb-3 d-flex align-items-center">
          <i className="ti ti-alert-circle fs-5 me-2"></i>
          <span>{errors.formSubmit}</span>
        </Alert>
      )}

      <Form id="teacher_add_form" onSubmit={handleSubmit}>
        {/* Step Navigation Tabs */}
        <Nav
          variant="tabs"
          activeKey={activeTab}
          onSelect={(key) => {
            if (!key) return;
            const idx = tabList.findIndex((t) => t.id === key);
            if (idx <= completedStepIndex) {
              setActiveTab(key);
            } else {
              validateStep(activeTab);
            }
          }}
          className="mb-3 flex-wrap"
        >
          {tabList.map((t, idx) => {
            const isUnlocked = idx <= completedStepIndex;
            return (
              <Nav.Item key={t.id}>
                <Nav.Link
                  eventKey={t.id}
                  disabled={!isUnlocked}
                  className={!isUnlocked ? 'opacity-50' : ''}
                >
                  <i className={`ti ${t.icon} me-2`}></i>
                  {t.label}
                </Nav.Link>
              </Nav.Item>
            );
          })}
        </Nav>

        {/* TAB 1: PERSONAL INFORMATION */}
        {activeTab === 'personal' && (
          <Card className="shadow-sm mb-4" id="personal">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Personal Information
              </Card.Title>
            </Card.Header>
            <Card.Body>
              {/* Photo Uploader */}
              <div className="d-flex align-items-center flex-wrap gap-3 mb-4">
                <div
                  className="d-flex align-items-center justify-content-center border rounded overflow-hidden bg-light text-muted flex-shrink-0"
                  style={{
                    width: 80,
                    height: 80,
                    '--bs-border-style': 'dashed',
                    borderStyle: 'dashed',
                  }}
                >
                  {personalImgPreview ? (
                    <img
                      src={personalImgPreview}
                      alt="Teacher"
                      className="w-100 h-100 object-fit-cover"
                    />
                  ) : (
                    <i className="ti ti-photo-plus fs-3"></i>
                  )}
                </div>
                <div>
                  <Stack direction="horizontal" gap={2} className="mb-2">
                    <label
                      className="btn btn-outline-primary btn-sm mb-0"
                      style={{ cursor: 'pointer' }}
                    >
                      <i className="ti ti-upload me-1"></i>
                      Upload
                      <input
                        type="file"
                        className="d-none"
                        accept="image/jpeg,image/png,image/jpg"
                        onChange={handleImageChange}
                      />
                    </label>
                    <Button
                      type="button"
                      variant="outline-secondary"
                      size="sm"
                      onClick={removeImage}
                    >
                      Remove
                    </Button>
                  </Stack>
                  <p className="small text-muted mb-0">
                    Upload image size 4MB, Format JPG, PNG, JPEG
                  </p>
                  {errors.picture && (
                    <div className="text-danger small mt-1">{errors.picture}</div>
                  )}
                </div>
              </div>

              {/* Fields Grid */}
              <Row className="g-3">
                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherBranch">
                    <Form.Label className="fw-semibold">Campus / Branch</Form.Label>
                    <AppSelect
                      inputId="teacherBranch"
                      options={branchOptions}
                      value={
                        branchOptions.find(
                          (o) => String(o.value) === String(personalInfo.branch_id || '')
                        ) || null
                      }
                      onChange={(opt) => handleFormBranchChange(opt ? opt.value : '')}
                      placeholder="Default / Main Campus"
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherAcademicYear">
                    <Form.Label className="fw-semibold">
                      Academic Year <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="teacherAcademicYear"
                      options={academicYearOptions}
                      value={
                        academicYearOptions.find(
                          (o) => String(o.value) === String(personalInfo.academic_year || '')
                        ) || null
                      }
                      onChange={(opt) => {
                        setPersonalInfo({
                          ...personalInfo,
                          academic_year: opt ? opt.value : '',
                        });
                        clearError('academic_year');
                      }}
                      placeholder="Select Academic Year"
                      isInvalid={Boolean(errors.academic_year)}
                      className={errors.academic_year ? 'is-invalid' : ''}
                    />
                    {errors.academic_year && (
                      <div className="invalid-feedback d-block">{errors.academic_year}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherId">
                    <Form.Label className="fw-semibold">
                      Teacher ID <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Teacher ID"
                      isInvalid={Boolean(errors.teacher_id)}
                      value={personalInfo.teacher_id}
                      onChange={(e) => {
                        setPersonalInfo({ ...personalInfo, teacher_id: e.target.value });
                        clearError('teacher_id');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.teacher_id}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherFirstName">
                    <Form.Label className="fw-semibold">
                      First Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="First Name"
                      isInvalid={Boolean(errors.first_name)}
                      value={personalInfo.first_name}
                      onChange={(e) => {
                        setPersonalInfo({ ...personalInfo, first_name: e.target.value });
                        clearError('first_name');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.first_name}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherLastName">
                    <Form.Label className="fw-semibold">
                      Last Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Last Name"
                      isInvalid={Boolean(errors.last_name)}
                      value={personalInfo.last_name}
                      onChange={(e) => {
                        setPersonalInfo({ ...personalInfo, last_name: e.target.value });
                        clearError('last_name');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.last_name}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherClassTeacher">
                    <Form.Label className="fw-semibold">Class Teacher</Form.Label>
                    <AppSelect
                      inputId="teacherClassTeacher"
                      options={classOptions}
                      value={
                        classOptions.find(
                          (o) => String(o.value) === String(personalInfo.class || '')
                        ) || null
                      }
                      onChange={(opt) => handleClassTeacherChange(opt ? opt.value : '')}
                      placeholder="Select Class"
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherSection">
                    <Form.Label className="fw-semibold">Section</Form.Label>
                    <AppSelect
                      inputId="teacherSection"
                      options={classTeacherSectionOptions}
                      value={
                        classTeacherSectionOptions.find(
                          (o) => String(o.value) === String(personalInfo.section_student || '')
                        ) || null
                      }
                      onChange={(opt) =>
                        setPersonalInfo({
                          ...personalInfo,
                          section_student: opt ? opt.value : '',
                        })
                      }
                      placeholder="Select Section"
                      isDisabled={!personalInfo.class}
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherGender">
                    <Form.Label className="fw-semibold">
                      Gender <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="teacherGender"
                      options={genderOptions}
                      value={
                        genderOptions.find(
                          (o) => String(o.value) === String(personalInfo.gender || '')
                        ) || null
                      }
                      onChange={(opt) => {
                        setPersonalInfo({ ...personalInfo, gender: opt ? opt.value : '' });
                        clearError('gender');
                      }}
                      placeholder="Select Gender"
                      isSearchable={false}
                      isInvalid={Boolean(errors.gender)}
                      className={errors.gender ? 'is-invalid' : ''}
                    />
                    {errors.gender && (
                      <div className="invalid-feedback d-block">{errors.gender}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherPrimaryContact">
                    <Form.Label className="fw-semibold">
                      Primary Contact Number <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="number"
                      min="0"
                      placeholder="Phone Number"
                      isInvalid={Boolean(errors.primary_contact_number)}
                      value={personalInfo.primary_contact_number}
                      onChange={(e) => {
                        setPersonalInfo({
                          ...personalInfo,
                          primary_contact_number: e.target.value,
                        });
                        clearError('primary_contact_number');
                      }}
                      onBlur={(e) => handlePhoneBlur(e.target.value)}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.primary_contact_number}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherEmail">
                    <Form.Label className="fw-semibold">
                      Email Address <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="email"
                      placeholder="email@example.com"
                      isInvalid={Boolean(errors.email_address)}
                      value={personalInfo.email_address}
                      onChange={(e) => {
                        setPersonalInfo({ ...personalInfo, email_address: e.target.value });
                        clearError('email_address');
                      }}
                      onBlur={(e) => handleEmailBlur(e.target.value)}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.email_address}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherBloodGroup">
                    <Form.Label className="fw-semibold">Blood Group</Form.Label>
                    <AppSelect
                      inputId="teacherBloodGroup"
                      options={bloodGroupOptions}
                      value={
                        bloodGroupOptions.find(
                          (o) => String(o.value) === String(personalInfo.blood_group || '')
                        ) || null
                      }
                      onChange={(opt) =>
                        setPersonalInfo({ ...personalInfo, blood_group: opt ? opt.value : '' })
                      }
                      placeholder="Select Blood Group"
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherDateOfJoining">
                    <Form.Label className="fw-semibold">Date of Joining</Form.Label>
                    <Form.Control
                      type="date"
                      value={personalInfo.date_of_joining}
                      onChange={(e) =>
                        setPersonalInfo({ ...personalInfo, date_of_joining: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherFatherName">
                    <Form.Label className="fw-semibold">Father’s Name</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Father's Name"
                      value={personalInfo.father_name}
                      onChange={(e) =>
                        setPersonalInfo({ ...personalInfo, father_name: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherMotherName">
                    <Form.Label className="fw-semibold">Mother’s Name</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Mother's Name"
                      value={personalInfo.mother_name}
                      onChange={(e) =>
                        setPersonalInfo({ ...personalInfo, mother_name: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherDateOfBirth">
                    <Form.Label className="fw-semibold">Date of Birth</Form.Label>
                    <Form.Control
                      type="date"
                      value={personalInfo.date_of_birth}
                      onChange={(e) =>
                        setPersonalInfo({ ...personalInfo, date_of_birth: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherMaritalStatus">
                    <Form.Label className="fw-semibold">
                      Marital Status <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="teacherMaritalStatus"
                      options={maritalStatusOptions}
                      value={
                        maritalStatusOptions.find(
                          (o) => String(o.value) === String(personalInfo.marital_status || '')
                        ) || null
                      }
                      onChange={(opt) => {
                        setPersonalInfo({
                          ...personalInfo,
                          marital_status: opt ? opt.value : '',
                        });
                        clearError('marital_status');
                      }}
                      placeholder="Select Marital Status"
                      isSearchable={false}
                      isInvalid={Boolean(errors.marital_status)}
                      className={errors.marital_status ? 'is-invalid' : ''}
                    />
                    {errors.marital_status && (
                      <div className="invalid-feedback d-block">{errors.marital_status}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherLanguageKnown">
                    <Form.Label className="fw-semibold">
                      Language Known <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="eg: English, Spanish"
                      isInvalid={Boolean(errors.language_known)}
                      value={personalInfo.language_known}
                      onChange={(e) => {
                        setPersonalInfo({ ...personalInfo, language_known: e.target.value });
                        clearError('language_known');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.language_known}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherQualification">
                    <Form.Label className="fw-semibold">
                      Qualification <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Qualification"
                      isInvalid={Boolean(errors.qualification)}
                      value={personalInfo.qualification}
                      onChange={(e) => {
                        setPersonalInfo({ ...personalInfo, qualification: e.target.value });
                        clearError('qualification');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.qualification}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherWorkExperience">
                    <Form.Label className="fw-semibold">Work Experience</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Work Experience"
                      value={personalInfo.work_experience}
                      onChange={(e) =>
                        setPersonalInfo({ ...personalInfo, work_experience: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherPrevSchoolName">
                    <Form.Label className="fw-semibold">Previous School if Any</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Previous School Name"
                      value={personalInfo.previous_school_name}
                      onChange={(e) =>
                        setPersonalInfo({
                          ...personalInfo,
                          previous_school_name: e.target.value,
                        })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherPrevSchoolAddress">
                    <Form.Label className="fw-semibold">Previous School Address</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Previous School Address"
                      value={personalInfo.previous_school_address}
                      onChange={(e) =>
                        setPersonalInfo({
                          ...personalInfo,
                          previous_school_address: e.target.value,
                        })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherPrevSchoolPhone">
                    <Form.Label className="fw-semibold">Previous School Phone No</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Previous School Phone No"
                      value={personalInfo.previous_school_phone}
                      onChange={(e) =>
                        setPersonalInfo({
                          ...personalInfo,
                          previous_school_phone: e.target.value,
                        })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherPanNumber">
                    <Form.Label className="fw-semibold">PAN Number / ID Number</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="PAN / National ID"
                      value={personalInfo.pan_number}
                      onChange={(e) =>
                        setPersonalInfo({ ...personalInfo, pan_number: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="teacherStatus">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <AppSelect
                      inputId="teacherStatus"
                      options={statusOptions}
                      value={
                        statusOptions.find(
                          (o) => String(o.value) === String(personalInfo.status || '1')
                        ) || null
                      }
                      onChange={(opt) =>
                        setPersonalInfo({ ...personalInfo, status: opt ? opt.value : '1' })
                      }
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Form.Group>
                </Col>

                <Col xs={12}>
                  <Form.Group controlId="teacherNotes">
                    <Form.Label className="fw-semibold">Notes</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={3}
                      placeholder="Notes"
                      value={personalInfo.notes}
                      onChange={(e) =>
                        setPersonalInfo({ ...personalInfo, notes: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 2: ADDRESS */}
        {activeTab === 'address' && (
          <Card className="shadow-sm mb-4" id="address">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Current Address
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col xl={3} md={6}>
                  <Form.Group controlId="currentCountry">
                    <Form.Label className="fw-semibold">
                      Country <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="currentCountry"
                      options={countryOptions}
                      value={
                        countryOptions.find(
                          (o) => String(o.value) === String(currentAddress.country || '')
                        ) || null
                      }
                      onChange={(opt) => handleCurrentCountryChange(opt ? opt.value : '')}
                      placeholder="Select Country"
                      isInvalid={Boolean(errors.current_country)}
                      className={errors.current_country ? 'is-invalid' : ''}
                    />
                    {errors.current_country && (
                      <div className="invalid-feedback d-block">{errors.current_country}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="currentState">
                    <Form.Label className="fw-semibold">
                      State <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="currentState"
                      options={currentStateOptions}
                      value={
                        currentStateOptions.find(
                          (o) => String(o.value) === String(currentAddress.state || '')
                        ) || null
                      }
                      onChange={(opt) => handleCurrentStateChange(opt ? opt.value : '')}
                      placeholder="Select State"
                      isDisabled={!currentAddress.country}
                      isInvalid={Boolean(errors.current_state)}
                      className={errors.current_state ? 'is-invalid' : ''}
                    />
                    {errors.current_state && (
                      <div className="invalid-feedback d-block">{errors.current_state}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="currentCity">
                    <Form.Label className="fw-semibold">
                      City <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="currentCity"
                      options={currentCityOptions}
                      value={
                        currentCityOptions.find(
                          (o) => String(o.value) === String(currentAddress.city || '')
                        ) || null
                      }
                      onChange={(opt) => {
                        setCurrentAddress({
                          ...currentAddress,
                          city: opt ? opt.value : '',
                        });
                        clearError('current_city');
                      }}
                      placeholder="Select City"
                      isDisabled={!currentAddress.state}
                      isInvalid={Boolean(errors.current_city)}
                      className={errors.current_city ? 'is-invalid' : ''}
                    />
                    {errors.current_city && (
                      <div className="invalid-feedback d-block">{errors.current_city}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="currentPostalCode">
                    <Form.Label className="fw-semibold">
                      Postal Code <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="number"
                      min="0"
                      placeholder="Postal Code"
                      isInvalid={Boolean(errors.current_postal_code)}
                      value={currentAddress.postal_code}
                      onChange={(e) => {
                        setCurrentAddress({ ...currentAddress, postal_code: e.target.value });
                        clearError('current_postal_code');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.current_postal_code}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="currentAddress1">
                    <Form.Label className="fw-semibold">
                      Address 1 <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Street Address, House No."
                      isInvalid={Boolean(errors.current_address1)}
                      value={currentAddress.address1}
                      onChange={(e) => {
                        setCurrentAddress({ ...currentAddress, address1: e.target.value });
                        clearError('current_address1');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.current_address1}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="currentAddress2">
                    <Form.Label className="fw-semibold">Address 2 (Optional)</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Apartment, Suite, Landmark"
                      value={currentAddress.address2}
                      onChange={(e) =>
                        setCurrentAddress({ ...currentAddress, address2: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xs={12}>
                  <Form.Label className="fw-semibold d-block mb-2">
                    Is Permanent Address same as Current Address?
                  </Form.Label>
                  <Stack direction="horizontal" gap={4}>
                    <Form.Check
                      type="radio"
                      id="same_yes"
                      name="same_permanent"
                      label="Yes"
                      checked={samePermanent}
                      onChange={() => setSamePermanent(true)}
                    />
                    <Form.Check
                      type="radio"
                      id="same_no"
                      name="same_permanent"
                      label="No"
                      checked={!samePermanent}
                      onChange={() => setSamePermanent(false)}
                    />
                  </Stack>
                </Col>
              </Row>

              {/* Permanent Address */}
              {!samePermanent && (
                <div className="mt-4 pt-4 border-top">
                  <h5 className="fw-bold mb-3">Permanent Address</h5>
                  <Row className="g-3">
                    <Col xl={3} md={6}>
                      <Form.Group controlId="permanentCountry">
                        <Form.Label className="fw-semibold">
                          Country <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="permanentCountry"
                          options={countryOptions}
                          value={
                            countryOptions.find(
                              (o) => String(o.value) === String(permanentAddress.country || '')
                            ) || null
                          }
                          onChange={(opt) => handlePermanentCountryChange(opt ? opt.value : '')}
                          placeholder="Select Country"
                          isInvalid={Boolean(errors.permanent_country)}
                          className={errors.permanent_country ? 'is-invalid' : ''}
                        />
                        {errors.permanent_country && (
                          <div className="invalid-feedback d-block">
                            {errors.permanent_country}
                          </div>
                        )}
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group controlId="permanentState">
                        <Form.Label className="fw-semibold">
                          State <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="permanentState"
                          options={permanentStateOptions}
                          value={
                            permanentStateOptions.find(
                              (o) => String(o.value) === String(permanentAddress.state || '')
                            ) || null
                          }
                          onChange={(opt) => handlePermanentStateChange(opt ? opt.value : '')}
                          placeholder="Select State"
                          isDisabled={!permanentAddress.country}
                          isInvalid={Boolean(errors.permanent_state)}
                          className={errors.permanent_state ? 'is-invalid' : ''}
                        />
                        {errors.permanent_state && (
                          <div className="invalid-feedback d-block">
                            {errors.permanent_state}
                          </div>
                        )}
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group controlId="permanentCity">
                        <Form.Label className="fw-semibold">
                          City <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="permanentCity"
                          options={permanentCityOptions}
                          value={
                            permanentCityOptions.find(
                              (o) => String(o.value) === String(permanentAddress.city || '')
                            ) || null
                          }
                          onChange={(opt) => {
                            setPermanentAddress({
                              ...permanentAddress,
                              city: opt ? opt.value : '',
                            });
                            clearError('permanent_city');
                          }}
                          placeholder="Select City"
                          isDisabled={!permanentAddress.state}
                          isInvalid={Boolean(errors.permanent_city)}
                          className={errors.permanent_city ? 'is-invalid' : ''}
                        />
                        {errors.permanent_city && (
                          <div className="invalid-feedback d-block">
                            {errors.permanent_city}
                          </div>
                        )}
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group controlId="permanentPostalCode">
                        <Form.Label className="fw-semibold">
                          Postal Code <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="number"
                          min="0"
                          placeholder="Postal Code"
                          isInvalid={Boolean(errors.permanent_postal_code)}
                          value={permanentAddress.postal_code}
                          onChange={(e) => {
                            setPermanentAddress({
                              ...permanentAddress,
                              postal_code: e.target.value,
                            });
                            clearError('permanent_postal_code');
                          }}
                        />
                        <Form.Control.Feedback type="invalid">
                          {errors.permanent_postal_code}
                        </Form.Control.Feedback>
                      </Form.Group>
                    </Col>

                    <Col md={6}>
                      <Form.Group controlId="permanentAddress1">
                        <Form.Label className="fw-semibold">
                          Address 1 <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="Street Address, House No."
                          isInvalid={Boolean(errors.permanent_address1)}
                          value={permanentAddress.address1}
                          onChange={(e) => {
                            setPermanentAddress({
                              ...permanentAddress,
                              address1: e.target.value,
                            });
                            clearError('permanent_address1');
                          }}
                        />
                        <Form.Control.Feedback type="invalid">
                          {errors.permanent_address1}
                        </Form.Control.Feedback>
                      </Form.Group>
                    </Col>

                    <Col md={6}>
                      <Form.Group controlId="permanentAddress2">
                        <Form.Label className="fw-semibold">Address 2 (Optional)</Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="Apartment, Suite, Landmark"
                          value={permanentAddress.address2}
                          onChange={(e) =>
                            setPermanentAddress({
                              ...permanentAddress,
                              address2: e.target.value,
                            })
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </div>
              )}
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 3: CLASS ASSIGN */}
        {activeTab === 'class_assign' && (
          <Card className="shadow-sm mb-4" id="class_assign">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between">
              <div>
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Class Assign
                </Card.Title>
                <small className="text-muted">
                  Select a class and assign one or more subjects linked to that class.
                </small>
              </div>
            </Card.Header>
            <Card.Body>
              {classAssignRows.map((row, idx) => {
                const otherSelectedClassIds = new Set(
                  classAssignRows
                    .filter((_, rIdx) => rIdx !== idx)
                    .map((r) => String(r.class_id || ''))
                    .filter(Boolean)
                );
                const rowClassOptions = classOptions.filter(
                  (opt) =>
                    String(opt.value) === String(row.class_id || '') ||
                    !otherSelectedClassIds.has(String(opt.value))
                );
                const subjectOptions = (row.availableSubjects || []).map((sub) => ({
                  value: String(sub.id),
                  label: String(sub.subject_name ?? ''),
                }));
                const selectedSubjectOptions = subjectOptions.filter((opt) =>
                  (row.subject_ids || []).includes(String(opt.value))
                );
                const allSubjectsSelected =
                  subjectOptions.length > 0 &&
                  selectedSubjectOptions.length === subjectOptions.length;

                return (
                  <Row key={row.id || idx} className="g-3 align-items-start mb-3 pb-3 border-bottom">
                    <Col md={4}>
                      <Form.Group controlId={`classAssignClass_${idx}`}>
                        <Form.Label className="fw-semibold">
                          Class <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId={`classAssignClass_${idx}`}
                          options={rowClassOptions}
                          value={
                            rowClassOptions.find(
                              (o) => String(o.value) === String(row.class_id || '')
                            ) || null
                          }
                          onChange={(opt) =>
                            handleClassAssignClassChange(idx, opt ? opt.value : '')
                          }
                          placeholder="Select Class"
                          isInvalid={Boolean(errors[`class_assign_${idx}`])}
                          className={errors[`class_assign_${idx}`] ? 'is-invalid' : ''}
                        />
                        {errors[`class_assign_${idx}`] && (
                          <div className="invalid-feedback d-block">
                            {errors[`class_assign_${idx}`]}
                          </div>
                        )}
                      </Form.Group>
                    </Col>

                    <Col md={7}>
                      <Form.Group controlId={`classAssignSubject_${idx}`}>
                        <div className="d-flex align-items-center justify-content-between mb-1">
                          <Form.Label className="fw-semibold mb-0">
                            Subjects
                            {selectedSubjectOptions.length > 0 && (
                              <span className="badge bg-primary-subtle text-primary ms-2 fw-medium">
                                {selectedSubjectOptions.length} selected
                              </span>
                            )}
                          </Form.Label>
                          {row.class_id && subjectOptions.length > 0 && !row.loadingSubjects && (
                            <div className="d-flex align-items-center gap-2">
                              {!allSubjectsSelected && (
                                <Button
                                  type="button"
                                  variant="link"
                                  size="sm"
                                  className="p-0 text-decoration-none small"
                                  onClick={() => handleSelectAllSubjectsForRow(idx)}
                                >
                                  Select All
                                </Button>
                              )}
                              {selectedSubjectOptions.length > 0 && (
                                <Button
                                  type="button"
                                  variant="link"
                                  size="sm"
                                  className="p-0 text-danger text-decoration-none small"
                                  onClick={() => handleClearSubjectsForRow(idx)}
                                >
                                  Clear
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                        <AppSelect
                          inputId={`classAssignSubject_${idx}`}
                          isMulti={true}
                          options={subjectOptions}
                          value={selectedSubjectOptions}
                          onChange={(opts) => handleClassAssignSubjectsChange(idx, opts)}
                          placeholder={
                            !row.class_id
                              ? 'Select a class first'
                              : row.loadingSubjects
                              ? 'Loading subjects...'
                              : subjectOptions.length === 0
                              ? 'No subjects available for this class'
                              : 'Select one or more subjects'
                          }
                          noOptionsMessage="No subjects found for this class"
                          isLoading={Boolean(row.loadingSubjects)}
                          isDisabled={!row.class_id || Boolean(row.loadingSubjects)}
                        />
                      </Form.Group>
                    </Col>

                    <Col md={1} className="d-flex flex-column align-items-md-end">
                      <Form.Label className="d-none d-md-block">&nbsp;</Form.Label>
                      {(classAssignRows.length > 1 || Boolean(row.class_id)) && (
                        <div>
                          <Button
                            type="button"
                            variant="outline-danger"
                            onClick={() => removeClassAssignRow(idx)}
                            title="Remove Class Assignment"
                          >
                            <i className="ti ti-trash"></i>
                          </Button>
                        </div>
                      )}
                    </Col>
                  </Row>
                );
              })}

              <div className="mt-2">
                <Button
                  type="button"
                  variant="outline-primary"
                  onClick={addClassAssignRow}
                  disabled={
                    classOptions.length > 0 &&
                    classAssignRows.filter((r) => Boolean(r.class_id)).length >= classOptions.length
                  }
                >
                  <i className="ti ti-circle-plus me-2"></i>
                  Add Another Class
                </Button>
              </div>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 4: PAYROLL */}
        {activeTab === 'payroll' && (
          <Card className="shadow-sm mb-4" id="payroll">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Payroll Details
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col xl={3} md={6}>
                  <Form.Group controlId="payrollEpfNo">
                    <Form.Label className="fw-semibold">
                      EPF No <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="EPF Number"
                      isInvalid={Boolean(errors.epf_no)}
                      value={payrollInfo.epf_no}
                      onChange={(e) => {
                        setPayrollInfo({ ...payrollInfo, epf_no: e.target.value });
                        clearError('epf_no');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.epf_no}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="payrollBasicSalary">
                    <Form.Label className="fw-semibold">
                      Basic Salary <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="number"
                      min="0"
                      placeholder="5000"
                      isInvalid={Boolean(errors.basic_salary)}
                      value={payrollInfo.basic_salary}
                      onChange={(e) => {
                        setPayrollInfo({ ...payrollInfo, basic_salary: e.target.value });
                        clearError('basic_salary');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.basic_salary}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="payrollContractType">
                    <Form.Label className="fw-semibold">
                      Contract Type <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="payrollContractType"
                      options={contractTypeOptions}
                      value={
                        contractTypeOptions.find(
                          (o) => String(o.value) === String(payrollInfo.contract_type || '')
                        ) || null
                      }
                      onChange={(opt) => {
                        setPayrollInfo({ ...payrollInfo, contract_type: opt ? opt.value : '' });
                        clearError('contract_type');
                      }}
                      placeholder="Select Contract Type"
                      isSearchable={false}
                      isInvalid={Boolean(errors.contract_type)}
                      className={errors.contract_type ? 'is-invalid' : ''}
                    />
                    {errors.contract_type && (
                      <div className="invalid-feedback d-block">{errors.contract_type}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="payrollWorkShift">
                    <Form.Label className="fw-semibold">
                      Work Shift <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="payrollWorkShift"
                      options={workShiftOptions}
                      value={
                        workShiftOptions.find(
                          (o) => String(o.value) === String(payrollInfo.work_shift || '')
                        ) || null
                      }
                      onChange={(opt) => {
                        setPayrollInfo({ ...payrollInfo, work_shift: opt ? opt.value : '' });
                        clearError('work_shift');
                      }}
                      placeholder="Select Work Shift"
                      isSearchable={false}
                      isInvalid={Boolean(errors.work_shift)}
                      className={errors.work_shift ? 'is-invalid' : ''}
                    />
                    {errors.work_shift && (
                      <div className="invalid-feedback d-block">{errors.work_shift}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="payrollWorkLocation">
                    <Form.Label className="fw-semibold">Work Location</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Work Location"
                      value={payrollInfo.work_location}
                      onChange={(e) =>
                        setPayrollInfo({ ...payrollInfo, work_location: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="payrollDateOfLeaving">
                    <Form.Label className="fw-semibold">Date of Leaving</Form.Label>
                    <Form.Control
                      type="date"
                      value={payrollInfo.date_of_leaving}
                      onChange={(e) =>
                        setPayrollInfo({ ...payrollInfo, date_of_leaving: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 5: BANK ACCOUNT */}
        {activeTab === 'bank' && (
          <Card className="shadow-sm mb-4" id="bank">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Bank Account Detail
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col xl={4} md={6}>
                  <Form.Group controlId="bankAccountName">
                    <Form.Label className="fw-semibold">Bank Account Holder Name</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Account Holder Name"
                      value={bankInfo.account_name}
                      onChange={(e) => setBankInfo({ ...bankInfo, account_name: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col xl={4} md={6}>
                  <Form.Group controlId="bankAccountNumber">
                    <Form.Label className="fw-semibold">Bank Account Number</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Account Number"
                      value={bankInfo.account_number}
                      onChange={(e) =>
                        setBankInfo({ ...bankInfo, account_number: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={4} md={6}>
                  <Form.Group controlId="bankName">
                    <Form.Label className="fw-semibold">Bank Name</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Bank Name"
                      value={bankInfo.bank_name}
                      onChange={(e) => setBankInfo({ ...bankInfo, bank_name: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col xl={4} md={6}>
                  <Form.Group controlId="bankIfscCode">
                    <Form.Label className="fw-semibold">IFSC Code</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="IFSC Code"
                      value={bankInfo.ifsc_code}
                      onChange={(e) => setBankInfo({ ...bankInfo, ifsc_code: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col xl={4} md={6}>
                  <Form.Group controlId="bankBranchName">
                    <Form.Label className="fw-semibold">Branch Name</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Branch Name"
                      value={bankInfo.branch_name}
                      onChange={(e) => setBankInfo({ ...bankInfo, branch_name: e.target.value })}
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 6: TRANSPORT */}
        {activeTab === 'transport' && (
          <Card className="shadow-sm mb-4" id="transport">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Transport Information
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col lg={4} md={6}>
                  <Form.Group controlId="transportRoute">
                    <Form.Label className="fw-semibold">Route</Form.Label>
                    <AppSelect
                      inputId="transportRoute"
                      options={transportRouteOptions}
                      value={
                        transportRouteOptions.find(
                          (o) => String(o.value) === String(transportInfo.route || '')
                        ) || null
                      }
                      onChange={(opt) =>
                        setTransportInfo({ ...transportInfo, route: opt ? opt.value : '' })
                      }
                      placeholder="Select Route"
                    />
                  </Form.Group>
                </Col>

                <Col lg={4} md={6}>
                  <Form.Group controlId="transportPickupPoint">
                    <Form.Label className="fw-semibold">Pickup Point</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Pickup Point"
                      value={transportInfo.pickup_point}
                      onChange={(e) =>
                        setTransportInfo({ ...transportInfo, pickup_point: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col lg={4} md={6}>
                  <Form.Group controlId="transportDropPoint">
                    <Form.Label className="fw-semibold">Drop Point</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Drop Point"
                      value={transportInfo.drop_point}
                      onChange={(e) =>
                        setTransportInfo({ ...transportInfo, drop_point: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 7: HOSTEL */}
        {activeTab === 'hostel' && (
          <Card className="shadow-sm mb-4" id="hostel">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Hostel Information
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group controlId="teacherHostel">
                    <Form.Label className="fw-semibold">Hostel</Form.Label>
                    <AppSelect
                      inputId="teacherHostel"
                      options={hostelOptions}
                      value={
                        hostelOptions.find(
                          (o) => String(o.value) === String(hostelInfo.hostel_name || '')
                        ) || null
                      }
                      onChange={(opt) => handleHostelChange(opt ? opt.value : '')}
                      placeholder="Select Hostel"
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="teacherHostelRoom">
                    <Form.Label className="fw-semibold">Room No</Form.Label>
                    <AppSelect
                      inputId="teacherHostelRoom"
                      options={hostelRoomOptions}
                      value={
                        hostelRoomOptions.find(
                          (o) => String(o.value) === String(hostelInfo.room_no || '')
                        ) || null
                      }
                      onChange={(opt) =>
                        setHostelInfo({ ...hostelInfo, room_no: opt ? opt.value : '' })
                      }
                      placeholder="Select Room"
                      isDisabled={!hostelInfo.hostel_name}
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 8: SOCIAL MEDIA */}
        {activeTab === 'social' && (
          <Card className="shadow-sm mb-4" id="social">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Social Media Links
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col xl={3} md={6}>
                  <Form.Group controlId="socialFacebook">
                    <Form.Label className="fw-semibold">Facebook</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="https://facebook.com/..."
                      value={socialInfo.facebook_link}
                      onChange={(e) =>
                        setSocialInfo({ ...socialInfo, facebook_link: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="socialInstagram">
                    <Form.Label className="fw-semibold">Instagram</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="https://instagram.com/..."
                      value={socialInfo.instagram_link}
                      onChange={(e) =>
                        setSocialInfo({ ...socialInfo, instagram_link: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="socialLinkedin">
                    <Form.Label className="fw-semibold">Linked In</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="https://linkedin.com/in/..."
                      value={socialInfo.linkedin_link}
                      onChange={(e) =>
                        setSocialInfo({ ...socialInfo, linkedin_link: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="socialYoutube">
                    <Form.Label className="fw-semibold">Youtube</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="https://youtube.com/..."
                      value={socialInfo.youtube_link}
                      onChange={(e) =>
                        setSocialInfo({ ...socialInfo, youtube_link: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xl={3} md={6}>
                  <Form.Group controlId="socialTwitter">
                    <Form.Label className="fw-semibold">Twitter URL</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="https://twitter.com/..."
                      value={socialInfo.twitter_link}
                      onChange={(e) =>
                        setSocialInfo({ ...socialInfo, twitter_link: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 9: DOCUMENTS */}
        {activeTab === 'documents' && (
          <Card className="shadow-sm mb-4" id="documents">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Documents
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3 align-items-start mb-4">
                <Col lg={4} md={6}>
                  <Form.Group controlId="teacherDocType">
                    <Form.Label className="fw-semibold">Document Type</Form.Label>
                    <AppSelect
                      inputId="teacherDocType"
                      options={documentTypeOptions}
                      value={
                        documentTypeOptions.find(
                          (o) => String(o.value) === String(docTypeInput || '')
                        ) || null
                      }
                      onChange={(opt) => {
                        setDocTypeInput(opt ? opt.value : '');
                        clearError('doc_type');
                      }}
                      placeholder="Select Document Type"
                      isInvalid={Boolean(errors.doc_type)}
                      className={errors.doc_type ? 'is-invalid' : ''}
                    />
                    {errors.doc_type && (
                      <div className="invalid-feedback d-block">{errors.doc_type}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col lg={6} md={6}>
                  <Form.Group controlId="teacherDocFile">
                    <Form.Label className="fw-semibold d-block">
                      Attachment (PDF only, max 4MB)
                    </Form.Label>
                    <div
                      className={`d-flex align-items-center flex-wrap gap-2 border rounded px-2 py-1 ${
                        errors.doc_file ? 'border-danger' : ''
                      }`}
                      style={{
                        minHeight: 38,
                        '--bs-border-style': 'dashed',
                        borderStyle: 'dashed',
                      }}
                    >
                      <label
                        className={`btn ${
                          errors.doc_file ? 'btn-outline-danger' : 'btn-outline-primary'
                        } btn-sm mb-0`}
                        style={{ cursor: 'pointer' }}
                      >
                        <i className="ti ti-file-upload me-1"></i>
                        Choose File
                        <input
                          type="file"
                          className="d-none"
                          accept="application/pdf"
                          onChange={handleDocFileChange}
                        />
                      </label>
                      <span className="text-muted small">{docFileName}</span>
                    </div>
                    {errors.doc_file && (
                      <div className="text-danger small mt-1">{errors.doc_file}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col lg={2} md={12}>
                  <Form.Label className="d-none d-lg-block">&nbsp;</Form.Label>
                  <Button
                    type="button"
                    variant="primary"
                    className="w-100"
                    onClick={addDocumentRow}
                  >
                    <i className="ti ti-circle-plus me-1"></i> Add
                  </Button>
                </Col>
              </Row>

              {/* Documents Table */}
              {documentsList.length > 0 && (
                <Table striped bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Document Type</th>
                      <th>File Name</th>
                      <th style={{ width: '100px' }} className="text-center">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {documentsList.map((doc) => (
                      <tr key={doc.id}>
                        <td className="fw-semibold">{doc.document_type_name}</td>
                        <td>
                          <i className="ti ti-file-text text-danger me-1"></i> {doc.file_name}
                        </td>
                        <td className="text-center">
                          <Button
                            type="button"
                            variant="outline-danger"
                            size="sm"
                            onClick={() => removeDocumentRow(doc.id)}
                            title="Remove Document"
                          >
                            <i className="ti ti-trash"></i>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="button" variant="primary" onClick={handleNext}>
                Next
              </Button>
            </Card.Footer>
          </Card>
        )}

        {/* TAB 10: PASSWORD & SUBMIT */}
        {activeTab === 'password' && (
          <Card className="shadow-sm mb-4" id="password">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Password &amp; Security
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group controlId="teacherPassword">
                    <Form.Label className="fw-semibold">
                      Password {!isEditMode && <span className="text-danger">*</span>}
                    </Form.Label>
                    <Form.Control
                      type="password"
                      placeholder="Enter password"
                      isInvalid={Boolean(errors.password)}
                      value={passwordInfo.password}
                      onChange={(e) => {
                        setPasswordInfo({ ...passwordInfo, password: e.target.value });
                        clearError('password');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.password}
                    </Form.Control.Feedback>
                    {isEditMode && !errors.password && (
                      <Form.Text className="text-muted">
                        Leave blank to keep existing password.
                      </Form.Text>
                    )}
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="teacherConfirmPassword">
                    <Form.Label className="fw-semibold">
                      Confirm Password {!isEditMode && <span className="text-danger">*</span>}
                    </Form.Label>
                    <Form.Control
                      type="password"
                      placeholder="Confirm password"
                      isInvalid={Boolean(errors.confirm_password)}
                      value={passwordInfo.confirm_password}
                      onChange={(e) => {
                        setPasswordInfo({ ...passwordInfo, confirm_password: e.target.value });
                        clearError('confirm_password');
                      }}
                    />
                    <Form.Control.Feedback type="invalid">
                      {errors.confirm_password}
                    </Form.Control.Feedback>
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button type="button" variant="outline-secondary" onClick={handlePrev}>
                Prev
              </Button>
              <Button type="submit" variant="success" disabled={submitting}>
                {submitting ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    {isEditMode ? 'Updating...' : 'Submitting...'}
                  </>
                ) : isEditMode ? (
                  'Update Teacher'
                ) : (
                  'Submit'
                )}
              </Button>
            </Card.Footer>
          </Card>
        )}
      </Form>

      {/* Warning Confirmation Modal */}
      <Modal
        show={warningModal.show}
        onHide={() => setWarningModal((prev) => ({ ...prev, show: false }))}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="d-flex align-items-center gap-2 fw-bold">
            <i className="ti ti-alert-triangle text-warning fs-4"></i>
            {warningModal.title}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="fw-medium mb-2">{warningModal.message}</p>
          {warningModal.details && (
            <Alert
              variant="light"
              className="border small text-muted mb-0 d-flex align-items-start gap-2"
            >
              <i className="ti ti-info-circle text-primary mt-1"></i>
              <span>{warningModal.details}</span>
            </Alert>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setWarningModal((prev) => ({ ...prev, show: false }))}
          >
            {warningModal.cancelText || 'Cancel'}
          </Button>
          <Button
            type="button"
            variant="warning"
            className="fw-semibold"
            onClick={() => warningModal.onConfirm?.()}
          >
            {warningModal.confirmText || 'Proceed'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default AddTeacher;
