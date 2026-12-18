import { getServerBaseUrl, resolveImageUrl } from '../../../utils/url.util';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Alert,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Nav,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import apiClient from '../../../api/axios.config';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { useSubscription } from '../../../context/SubscriptionContext';

const SERVER_BASE_URL = getServerBaseUrl();

const formatImageUrl = (pic) => resolveImageUrl(pic) || '';

const getLocalTodayDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const validateCalendarDate = (
  rawVal,
  { fieldLabel = 'Date', allowFuture = true, minYear = 1900, maxDateYMD = null } = {}
) => {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
    return { valid: false, isEmpty: true, value: '', error: `${fieldLabel} is required.` };
  }

  const str = String(rawVal).trim();
  if (/^0{4}[-/]0{1,2}[-/]0{1,2}/.test(str)) {
    return {
      valid: false,
      isEmpty: false,
      value: '',
      error: `Please enter a valid ${fieldLabel}.`,
    };
  }

  let year = null;
  let month = null;
  let day = null;

  const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  const dmyMatch = !ymdMatch ? str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s].*)?$/) : null;

  if (ymdMatch) {
    year = Number(ymdMatch[1]);
    month = Number(ymdMatch[2]);
    day = Number(ymdMatch[3]);
  } else if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else {
    return {
      valid: false,
      isEmpty: false,
      value: '',
      error: `Invalid ${fieldLabel}. Please enter a valid calendar date.`,
    };
  }

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < minYear ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1
  ) {
    return {
      valid: false,
      isEmpty: false,
      value: '',
      error: `Invalid ${fieldLabel}. Please enter a valid calendar date.`,
    };
  }

  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonths = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const maxDays = daysInMonths[month - 1];

  if (day > maxDays) {
    return {
      valid: false,
      isEmpty: false,
      value: '',
      error: `Invalid ${fieldLabel}. Day ${day} is not valid for month ${month} of ${year}.`,
    };
  }

  const utcCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    isNaN(utcCheck.getTime()) ||
    utcCheck.getUTCFullYear() !== year ||
    utcCheck.getUTCMonth() !== month - 1 ||
    utcCheck.getUTCDate() !== day
  ) {
    return {
      valid: false,
      isEmpty: false,
      value: '',
      error: `Invalid ${fieldLabel}. Please enter a valid calendar date.`,
    };
  }

  const normalizedYMD = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  if (!allowFuture) {
    const todayYMD = getLocalTodayDate();
    if (normalizedYMD > todayYMD) {
      return {
        valid: false,
        isEmpty: false,
        value: normalizedYMD,
        error: `${fieldLabel} cannot be a future date.`,
      };
    }
  }

  if (maxDateYMD && normalizedYMD > maxDateYMD) {
    return {
      valid: false,
      isEmpty: false,
      value: normalizedYMD,
      error: `${fieldLabel} cannot be after Admission Date.`,
    };
  }

  return { valid: true, isEmpty: false, value: normalizedYMD, error: '' };
};

const validateRollNumberFormat = (rollVal) => {
  if (rollVal === undefined || rollVal === null || String(rollVal).trim() === '') {
    return { valid: false, isEmpty: true, value: '', error: 'Roll number is required.' };
  }
  const trimmed = String(rollVal).trim();
  if (!/^[1-9]\d{0,19}$/.test(trimmed)) {
    return {
      valid: false,
      isEmpty: false,
      value: trimmed,
      error: 'Roll number must be a positive whole number (e.g. 1, 2, 101).',
    };
  }
  return { valid: true, isEmpty: false, value: trimmed, error: '' };
};

const AddStudent = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEditMode = Boolean(id);
  const { subscription, refreshSubscription } = useSubscription();

  const maxStudentSeats = Number(subscription?.max_students) || 0;
  const currentEnrolledStudents = Number(subscription?.active_student_count) || 0;
  const isStudentSeatQuotaFull =
    !isEditMode && maxStudentSeats > 0 && currentEnrolledStudents >= maxStudentSeats;

  // Tab State
  const tabList = [
    { id: 'personal', label: 'Personal Information' },
    { id: 'parents', label: 'Parents & Guardian Information' },
    { id: 'siblings', label: 'Siblings' },
    { id: 'address', label: 'Address' },
    { id: 'transport', label: 'Transport Information' },
    { id: 'hostel', label: 'Hostel Information' },
    { id: 'documents', label: 'Documents' },
    { id: 'medical', label: 'Medical History' },
    { id: 'previous', label: 'Previous School Details' },
  ];

  const [activeTab, setActiveTab] = useState('personal');
  const [completedStepIndex, setCompletedStepIndex] = useState(0);

  // Master Data Dropdowns
  const [branches, setBranches] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [siblingSectionsMap, setSiblingSectionsMap] = useState({});
  const [genders, setGenders] = useState([]);
  const [bloodGroups, setBloodGroups] = useState([]);
  const [houses, setHouses] = useState([]);
  const [religions, setReligions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [motherTongues, setMotherTongues] = useState([]);
  const [countries, setCountries] = useState([]);
  
  const [fatherStates, setFatherStates] = useState([]);
  const [fatherCities, setFatherCities] = useState([]);
  const [motherStates, setMotherStates] = useState([]);
  const [motherCities, setMotherCities] = useState([]);
  const [otherGuardianStates, setOtherGuardianStates] = useState([]);
  const [otherGuardianCities, setOtherGuardianCities] = useState([]);
  const [currentStates, setCurrentStates] = useState([]);
  const [currentCities, setCurrentCities] = useState([]);
  const [permanentStates, setPermanentStates] = useState([]);
  const [permanentCities, setPermanentCities] = useState([]);
  const [prevSchoolStates, setPrevSchoolStates] = useState([]);
  const [prevSchoolCities, setPrevSchoolCities] = useState([]);

  const [transportRoutes, setTransportRoutes] = useState([]);
  const [hostels, setHostels] = useState([]);
  const [hostelRooms, setHostelRooms] = useState([]);
  const [documentTypes, setDocumentTypes] = useState([]);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [archivedMeta, setArchivedMeta] = useState(null);
  const isArchivedStudent = Boolean(isEditMode && archivedMeta);

  const clearError = (field) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const updated = { ...prev };
      delete updated[field];
      return updated;
    });
  };

  // Duplicate Email, Admission Number, Roll Number & Date Validation State
  const [emailError, setEmailError] = useState('');
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const emailCheckTimerRef = useRef(null);

  const [admissionNumberError, setAdmissionNumberError] = useState('');
  const [isCheckingAdmissionNumber, setIsCheckingAdmissionNumber] = useState(false);
  const admissionNumberCheckTimerRef = useRef(null);

  const [rollNumberError, setRollNumberError] = useState('');
  const [isCheckingRollNumber, setIsCheckingRollNumber] = useState(false);
  const rollNumberCheckTimerRef = useRef(null);

  const [dateOfBirthError, setDateOfBirthError] = useState('');
  const [dobBadInput, setDobBadInput] = useState(false);
  const [admissionDateError, setAdmissionDateError] = useState('');
  const [admDateBadInput, setAdmDateBadInput] = useState(false);

  // Tab 1: Personal Info State
  const activeBranchId = localStorage.getItem('active_branch_id');
  const defaultBranchId = (activeBranchId && activeBranchId !== 'all' && activeBranchId !== '0') ? activeBranchId : '';

  const [personalImgPreview, setPersonalImgPreview] = useState('');
  const [personalImgFile, setPersonalImgFile] = useState(null);
  const [personalInfo, setPersonalInfo] = useState({
    branch_id: defaultBranchId,
    academic_year: '',
    admission_number: '',
    admission_date: getLocalTodayDate(),
    date_of_birth: '',
    status: '1',
    first_name: '',
    last_name: '',
    class_student: '',
    section_student: '',
    roll_number: '',
    gender: '',
    blood_group: '',
    house: '',
    religion: '',
    category: '',
    primary_contact_number: '',
    email_address: '',
    caste: '',
    mother_tongue: '',
    language_known: '',
  });

  // Tab 2: Parents & Guardian State
  const [parentSearchText, setParentSearchText] = useState('');
  const [parentSearchResults, setParentSearchResults] = useState([]);
  const [isSearchingParent, setIsSearchingParent] = useState(false);
  const [isParentLoaded, setIsParentLoaded] = useState(false);
  const [loadedParentSummary, setLoadedParentSummary] = useState('');
  const [loadedParentIds, setLoadedParentIds] = useState({ father_id: null, mother_id: null });

  const [fatherImgPreview, setFatherImgPreview] = useState('');
  const [fatherImgFile, setFatherImgFile] = useState(null);
  const [fatherInfo, setFatherInfo] = useState({
    father_first_name: '',
    father_last_name: '',
    father_phone: '',
    father_email: '',
    father_occupation: '',
    father_country: '',
    father_state: '',
    father_city: '',
    father_postal_code: '',
    father_address_1: '',
    father_address_2: '',
  });

  const [motherImgPreview, setMotherImgPreview] = useState('');
  const [motherImgFile, setMotherImgFile] = useState(null);
  const [motherInfo, setMotherInfo] = useState({
    mother_first_name: '',
    mother_last_name: '',
    mother_phone: '',
    mother_email: '',
    mother_occupation: '',
    mother_country: '',
    mother_state: '',
    mother_city: '',
    mother_postal_code: '',
    mother_address_1: '',
    mother_address_2: '',
  });

  const [guardianRelation, setGuardianRelation] = useState('1'); // 1=Father, 2=Mother, 3=Others
  const [otherGuardianImgPreview, setOtherGuardianImgPreview] = useState('');
  const [otherGuardianImgFile, setOtherGuardianImgFile] = useState(null);
  const [otherGuardianInfo, setOtherGuardianInfo] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
    occupation: '',
    relation: '',
    country: '',
    state: '',
    city: '',
    postal_code: '',
    address_1: '',
    address_2: '',
  });

  // Tab 3: Siblings State
  const [hasSibling, setHasSibling] = useState('0'); // 0=No, 1=Yes
  const [siblings, setSiblings] = useState([]);
  const [siblingSearchText, setSiblingSearchText] = useState('');
  const [siblingSearchResults, setSiblingSearchResults] = useState([]);
  const [isSearchingSibling, setIsSearchingSibling] = useState(false);
  const [hasSearchedSibling, setHasSearchedSibling] = useState(false);

  // Tab 4: Address State
  const [currentAddress, setCurrentAddress] = useState({
    current_country: '',
    current_state: '',
    current_city: '',
    current_postal_code: '',
    current_address_1: '',
    current_address_2: '',
  });

  const [samePermanent, setSamePermanent] = useState(true);
  const [permanentAddress, setPermanentAddress] = useState({
    permanent_country: '',
    permanent_state: '',
    permanent_city: '',
    permanent_postal_code: '',
    permanent_address_1: '',
    permanent_address_2: '',
  });

  // Tab 5: Transport State
  const [transportRequired, setTransportRequired] = useState('0'); // 0=No, 1=Yes
  const [transportInfo, setTransportInfo] = useState({
    route: '',
    pickup_point: '',
    drop_point: '',
  });

  // Tab 6: Hostel State
  const [hostelRequired, setHostelRequired] = useState('0'); // 0=No, 1=Yes
  const [hostelInfo, setHostelInfo] = useState({
    hostel_name: '',
    hostel_room: '',
  });

  // Tab 7: Documents State
  const [docTypeInput, setDocTypeInput] = useState('');
  const [docFile, setDocFile] = useState(null);
  const [docFileName, setDocFileName] = useState('No file chosen');
  const [documentsList, setDocumentsList] = useState([]);

  // Tab 8: Medical History State
  const [medicalForm, setMedicalForm] = useState({
    medical_condition: '1', // 1=Good, 2=Bad, 3=Others
    medical_time: getLocalTodayDate(),
    is_informed: false,
    description: '',
  });
  const [medicalHistoryList, setMedicalHistoryList] = useState([]);

  // Tab 9: Previous School Details State
  const [prevSchoolInfo, setPrevSchoolInfo] = useState({
    previous_school_name: '',
    prev_school_country: '',
    prev_school_state: '',
    prev_school_city: '',
    prev_school_postal_code: '',
    prev_school_address_1: '',
    prev_school_address_2: '',
  });

  const formatDateDMY = (dateStr) => {
    if (!dateStr) return '';
    const str = String(dateStr).trim();
    if (/^\d{2}-\d{2}-\d{4}$/.test(str)) return str;
    const match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[3]}-${match[2]}-${match[1]}`;
    }
    try {
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        return `${day}-${month}-${year}`;
      }
    } catch (e) {
      // fallback
    }
    return str;
  };

  const resolveId = (list, val, nameKey) => {
    if (val === undefined || val === null || val === '') return '';
    if (!list || list.length === 0) return String(val);
    const byId = list.find((item) => String(item.id) === String(val));
    if (byId) return String(byId.id);
    if (nameKey) {
      const byName = list.find(
        (item) => String(item[nameKey] || '').toLowerCase() === String(val).toLowerCase()
      );
      if (byName) return String(byName.id);
    }
    return String(val);
  };

  // Fetch initial master dropdowns & student data if edit mode
  useEffect(() => {
    const init = async () => {
      const masters = await fetchInitialMasters();
      if (isEditMode && id) {
        setCompletedStepIndex(tabList.length - 1);
        await fetchStudentDetails(id, masters);
      }
    };
    init();
  }, [id, isEditMode]);

  const fetchStudentDetails = async (studentId, masters = {}) => {
    try {
      setLoading(true);
      const res = await apiClient.get(`/admin/students/${studentId}`);
      const s = res.data?.data?.student;
      if (!s) return;

      const academicYearId = resolveId(masters.academicYears || academicYears, s.academic_year_id ?? s.academic_year, 'academic_year');
      const classId = resolveId(masters.classes || classes, s.class_id ?? s.class, 'class_name');
      const genderId = resolveId(masters.genders || genders, s.gender_id ?? s.gender, 'gender');
      const bloodGroupId = resolveId(masters.bloodGroups || bloodGroups, s.blood_group_id ?? s.blood_group, 'blood_group');
      const houseId = resolveId(masters.houses || houses, s.house_id ?? s.house, 'house_name');
      const religionId = resolveId(masters.religions || religions, s.religion_id ?? s.religion, 'religion');
      const categoryId = resolveId(masters.categories || categories, s.category_id ?? s.category, 'category');
      const motherTongueId = resolveId(masters.motherTongues || motherTongues, s.mother_tongue_id ?? s.mother_tongue, 'mother_tongue');

      const studentStatusCode = Number(s.status);
      if (studentStatusCode === 3 || studentStatusCode === 5) {
        setArchivedMeta({
          status: studentStatusCode,
          promotedToStudentId: s.promoted_to_student_id || null,
          promotedToClassName: s.promoted_to_class_name || null,
          promotedToAcademicYear: s.promoted_to_academic_year || null,
        });
      } else {
        setArchivedMeta(null);
      }

      setPersonalInfo({
        branch_id: s.branch_id ? String(s.branch_id) : '',
        academic_year: academicYearId,
        admission_number: s.admission_number || '',
        admission_date: s.admission_date ? s.admission_date.slice(0, 10) : '',
        date_of_birth: s.date_of_birth ? s.date_of_birth.slice(0, 10) : '',
        status: [1, 2, 3, 5].includes(studentStatusCode) ? String(studentStatusCode) : '1',
        first_name: s.first_name || '',
        last_name: s.last_name || '',
        class_student: classId,
        section_student: s.section_id ? String(s.section_id) : (s.section ? String(s.section) : ''),
        roll_number: s.roll_number ? String(s.roll_number) : '',
        gender: genderId,
        blood_group: bloodGroupId,
        house: houseId,
        religion: religionId,
        category: categoryId,
        primary_contact_number: s.primary_contact_number || '',
        email_address: s.email_address || '',
        caste: s.caste || '',
        mother_tongue: motherTongueId,
        language_known: s.language_known || '',
      });

      if (s.picture) {
        setPersonalImgPreview(formatImageUrl(s.picture));
      }

      if (s.father_picture) {
        setFatherImgPreview(formatImageUrl(s.father_picture));
      }

      if (s.mother_picture) {
        setMotherImgPreview(formatImageUrl(s.mother_picture));
      }

      // Preload sections for class
      const targetClass = classId || s.class_id || s.class;
      if (targetClass) {
        try {
          const secRes = await apiClient.get('/admin/academics/sections', {
            params: {
              classId: targetClass,
              branch_id: s.branch_id || undefined,
            },
          });
          const secData = secRes.data?.data || [];
          setSections(secData);
          if (s.section_id || s.section || s.section_name) {
            let secId = resolveId(secData, s.section_id ?? s.section, 'section_name');
            if (
              (!secId || !secData.some((item) => String(item.id) === String(secId))) &&
              s.section_name
            ) {
              secId = resolveId(secData, s.section_name, 'section_name');
            }
            setPersonalInfo((prev) => ({ ...prev, section_student: secId }));
          }
        } catch (secErr) {}
      }

      // Siblings (hybrid: linked enrolled students + manual text entries)
      if (Array.isArray(s.siblings) && s.siblings.length > 0) {
        setHasSibling('1');
        const mappedSiblings = s.siblings.map((sib, idx) => {
          const linkedId = sib.is_linked && (sib.sibling_student_id || sib.id)
            ? Number(sib.sibling_student_id || sib.id)
            : null;
          if (linkedId) {
            return {
              id: `linked_${linkedId}`,
              record_id: sib.record_id || null,
              is_linked: true,
              sibling_student_id: linkedId,
              student_name: sib.full_name || sib.student_name || `${sib.first_name || ''} ${sib.last_name || ''}`.trim(),
              admission_number: sib.admission_number || '',
              class_id: sib.class_id ? String(sib.class_id) : '',
              class_name: sib.class_name || '',
              section_id: sib.section_id ? String(sib.section_id) : '',
              section_name: sib.section_name || '',
              roll_number: sib.roll_number ? String(sib.roll_number) : '',
              picture: sib.picture || null,
            };
          }
          return {
            id: sib.record_id ? `manual_${sib.record_id}` : `manual_${Date.now()}_${idx}`,
            record_id: sib.record_id || null,
            is_linked: false,
            sibling_student_id: null,
            student_name: sib.student_name || sib.full_name || sib.name || '',
            class_id: sib.class_id ? String(sib.class_id) : (sib.class ? String(sib.class) : ''),
            section_id: sib.section_id ? String(sib.section_id) : (sib.section ? String(sib.section) : ''),
            roll_number: sib.roll_number ? String(sib.roll_number) : '',
          };
        });
        setSiblings(mappedSiblings);
        for (const sib of mappedSiblings) {
          if (!sib.is_linked && sib.class_id) {
            try {
              const sibSecRes = await apiClient.get('/admin/academics/sections', {
                params: {
                  classId: sib.class_id,
                  branch_id: s.branch_id || undefined,
                },
              });
              setSiblingSectionsMap((prev) => ({
                ...prev,
                [sib.id]: sibSecRes.data?.data || [],
              }));
            } catch (_) {}
          }
        }
      } else {
        setHasSibling('0');
        setSiblings([]);
      }

      // Parents & Guardian Info
      const fInfo = s.father_info || {};
      const fFirst = s.father_first_name || fInfo.father_first_name || (s.father_name ? s.father_name.split(' ')[0] : '');
      const fLast = s.father_last_name || fInfo.father_last_name || (s.father_name ? s.father_name.split(' ').slice(1).join(' ') : '');
      const fPhone = s.father_phone || fInfo.father_phone || '';
      const fEmail = s.father_email || fInfo.father_email || '';
      const fOcc = s.father_occupation || fInfo.father_occupation || '';
      const fPic = s.father_picture || fInfo.father_picture || '';
      const fCountry = s.father_country ? String(s.father_country) : (fInfo.father_country ? String(fInfo.father_country) : '');
      const fState = s.father_state ? String(s.father_state) : (fInfo.father_state ? String(fInfo.father_state) : '');
      const fCity = s.father_city ? String(s.father_city) : (fInfo.father_city ? String(fInfo.father_city) : '');
      const fPostal = s.father_postal_code || fInfo.father_postal_code || '';
      const fAddr1 = s.father_address_1 || fInfo.father_address_1 || '';
      const fAddr2 = s.father_address_2 || fInfo.father_address_2 || '';

      setFatherInfo({
        father_first_name: fFirst,
        father_last_name: fLast,
        father_phone: fPhone,
        father_email: fEmail,
        father_occupation: fOcc,
        father_country: fCountry,
        father_state: fState,
        father_city: fCity,
        father_postal_code: fPostal,
        father_address_1: fAddr1,
        father_address_2: fAddr2,
      });

      if (fPic) {
        setFatherImgPreview(formatImageUrl(fPic));
      }

      if (fCountry) {
        try {
          const fStatesRes = await apiClient.get(`/admin/academics/states?country_id=${fCountry}`);
          const fStatesList = fStatesRes.data?.data || [];
          setFatherStates(fStatesList);
          const resolvedFState = resolveId(fStatesList, fState, 'state');
          if (resolvedFState) {
            setFatherInfo((prev) => ({ ...prev, father_state: resolvedFState }));
            const fCitiesRes = await apiClient.get(`/admin/academics/cities?state_id=${resolvedFState}`);
            const fCitiesList = fCitiesRes.data?.data || [];
            setFatherCities(fCitiesList);
            const resolvedFCity = resolveId(fCitiesList, fCity, 'name') || resolveId(fCitiesList, fCity, 'city');
            if (resolvedFCity) {
              setFatherInfo((prev) => ({ ...prev, father_city: resolvedFCity }));
            }
          }
        } catch (e) {}
      }

      const mInfo = s.mother_info || {};
      const mFirst = s.mother_first_name || mInfo.mother_first_name || (s.mother_name ? s.mother_name.split(' ')[0] : '');
      const mLast = s.mother_last_name || mInfo.mother_last_name || (s.mother_name ? s.mother_name.split(' ').slice(1).join(' ') : '');
      const mPhone = s.mother_phone || mInfo.mother_phone || '';
      const mEmail = s.mother_email || mInfo.mother_email || '';
      const mOcc = s.mother_occupation || mInfo.mother_occupation || '';
      const mPic = s.mother_picture || mInfo.mother_picture || '';
      const mCountry = s.mother_country ? String(s.mother_country) : (mInfo.mother_country ? String(mInfo.mother_country) : '');
      const mState = s.mother_state ? String(s.mother_state) : (mInfo.mother_state ? String(mInfo.mother_state) : '');
      const mCity = s.mother_city ? String(s.mother_city) : (mInfo.mother_city ? String(mInfo.mother_city) : '');
      const mPostal = s.mother_postal_code || mInfo.mother_postal_code || '';
      const mAddr1 = s.mother_address_1 || mInfo.mother_address_1 || '';
      const mAddr2 = s.mother_address_2 || mInfo.mother_address_2 || '';

      setMotherInfo({
        mother_first_name: mFirst,
        mother_last_name: mLast,
        mother_phone: mPhone,
        mother_email: mEmail,
        mother_occupation: mOcc,
        mother_country: mCountry,
        mother_state: mState,
        mother_city: mCity,
        mother_postal_code: mPostal,
        mother_address_1: mAddr1,
        mother_address_2: mAddr2,
      });

      if (mPic) {
        setMotherImgPreview(formatImageUrl(mPic));
      }

      if (mCountry) {
        try {
          const mStatesRes = await apiClient.get(`/admin/academics/states?country_id=${mCountry}`);
          const mStatesList = mStatesRes.data?.data || [];
          setMotherStates(mStatesList);
          const resolvedMState = resolveId(mStatesList, mState, 'state');
          if (resolvedMState) {
            setMotherInfo((prev) => ({ ...prev, mother_state: resolvedMState }));
            const mCitiesRes = await apiClient.get(`/admin/academics/cities?state_id=${resolvedMState}`);
            const mCitiesList = mCitiesRes.data?.data || [];
            setMotherCities(mCitiesList);
            const resolvedMCity = resolveId(mCitiesList, mCity, 'name') || resolveId(mCitiesList, mCity, 'city');
            if (resolvedMCity) {
              setMotherInfo((prev) => ({ ...prev, mother_city: resolvedMCity }));
            }
          }
        } catch (e) {}
      }

      // Guardian Info
      const gRel = String(s.guardian_relation || '1');
      setGuardianRelation(gRel);

      const ogInfo = s.other_guardian_info || {};
      const ogFirst = s.other_guardian_first_name || ogInfo.first_name || '';
      const ogLast = s.other_guardian_last_name || ogInfo.last_name || '';
      const ogPhone = s.other_guardian_phone || ogInfo.phone || '';
      const ogEmail = s.other_guardian_email || ogInfo.email || '';
      const ogOcc = s.other_guardian_occupation || ogInfo.occupation || '';
      const ogRelation = s.other_guardian_relation || ogInfo.relation || '';
      const ogPic = s.other_guardian_picture || ogInfo.picture || '';
      const ogCountry = s.other_guardian_country
        ? String(s.other_guardian_country)
        : ogInfo.country
        ? String(ogInfo.country)
        : '';
      const ogState = s.other_guardian_state
        ? String(s.other_guardian_state)
        : ogInfo.state
        ? String(ogInfo.state)
        : '';
      const ogCity = s.other_guardian_city
        ? String(s.other_guardian_city)
        : ogInfo.city
        ? String(ogInfo.city)
        : '';
      const ogPostal = s.other_guardian_postal_code || ogInfo.postal_code || '';
      const ogAddr1 = s.other_guardian_address_1 || ogInfo.address_1 || '';
      const ogAddr2 = s.other_guardian_address_2 || ogInfo.address_2 || '';

      setOtherGuardianInfo({
        first_name: ogFirst,
        last_name: ogLast,
        phone: ogPhone,
        email: ogEmail,
        occupation: ogOcc,
        relation: ogRelation,
        country: ogCountry,
        state: ogState,
        city: ogCity,
        postal_code: ogPostal,
        address_1: ogAddr1,
        address_2: ogAddr2,
      });

      if (ogPic) {
        setOtherGuardianImgPreview(formatImageUrl(ogPic));
      } else {
        setOtherGuardianImgPreview('');
      }

      if (ogCountry) {
        try {
          const ogStatesRes = await apiClient.get(`/admin/academics/states?country_id=${ogCountry}`);
          const ogStatesList = ogStatesRes.data?.data || [];
          setOtherGuardianStates(ogStatesList);
          const resolvedOgState = resolveId(ogStatesList, ogState, 'state');
          if (resolvedOgState) {
            setOtherGuardianInfo((prev) => ({ ...prev, state: resolvedOgState }));
            const ogCitiesRes = await apiClient.get(`/admin/academics/cities?state_id=${resolvedOgState}`);
            const ogCitiesList = ogCitiesRes.data?.data || [];
            setOtherGuardianCities(ogCitiesList);
            const resolvedOgCity =
              resolveId(ogCitiesList, ogCity, 'name') || resolveId(ogCitiesList, ogCity, 'city');
            if (resolvedOgCity) {
              setOtherGuardianInfo((prev) => ({ ...prev, city: resolvedOgCity }));
            }
          }
        } catch (e) {}
      }

      // Addresses
      if (s.current_address) {
        const cCountry = s.current_address.country ? String(s.current_address.country) : '';
        const cState = s.current_address.state ? String(s.current_address.state) : '';
        const cCity = s.current_address.city ? String(s.current_address.city) : '';

        setCurrentAddress({
          current_country: cCountry,
          current_state: cState,
          current_city: cCity,
          current_postal_code: s.current_address.postal_code || '',
          current_address_1: s.current_address.address1 || '',
          current_address_2: s.current_address.address2 || '',
        });

        if (cCountry) {
          try {
            const cStatesRes = await apiClient.get(`/admin/academics/states?country_id=${cCountry}`);
            const cStatesList = cStatesRes.data?.data || [];
            setCurrentStates(cStatesList);
            const resolvedCState = resolveId(cStatesList, cState, 'state');
            if (resolvedCState) {
              setCurrentAddress((prev) => ({ ...prev, current_state: resolvedCState }));
              const cCitiesRes = await apiClient.get(`/admin/academics/cities?state_id=${resolvedCState}`);
              const cCitiesList = cCitiesRes.data?.data || [];
              setCurrentCities(cCitiesList);
              const resolvedCCity = resolveId(cCitiesList, cCity, 'name') || resolveId(cCitiesList, cCity, 'city');
              if (resolvedCCity) {
                setCurrentAddress((prev) => ({ ...prev, current_city: resolvedCCity }));
              }
            }
          } catch (e) {}
        }
      }

      if (s.permanent_address) {
        const pCountry = s.permanent_address.country ? String(s.permanent_address.country) : '';
        const pState = s.permanent_address.state ? String(s.permanent_address.state) : '';
        const pCity = s.permanent_address.city ? String(s.permanent_address.city) : '';

        setPermanentAddress({
          permanent_country: pCountry,
          permanent_state: pState,
          permanent_city: pCity,
          permanent_postal_code: s.permanent_address.postal_code || '',
          permanent_address_1: s.permanent_address.address1 || '',
          permanent_address_2: s.permanent_address.address2 || '',
        });

        if (pCountry) {
          try {
            const pStatesRes = await apiClient.get(`/admin/academics/states?country_id=${pCountry}`);
            const pStatesList = pStatesRes.data?.data || [];
            setPermanentStates(pStatesList);
            const resolvedPState = resolveId(pStatesList, pState, 'state');
            if (resolvedPState) {
              setPermanentAddress((prev) => ({ ...prev, permanent_state: resolvedPState }));
              const pCitiesRes = await apiClient.get(`/admin/academics/cities?state_id=${resolvedPState}`);
              const pCitiesList = pCitiesRes.data?.data || [];
              setPermanentCities(pCitiesList);
              const resolvedPCity = resolveId(pCitiesList, pCity, 'name') || resolveId(pCitiesList, pCity, 'city');
              if (resolvedPCity) {
                setPermanentAddress((prev) => ({ ...prev, permanent_city: resolvedPCity }));
              }
            }
          } catch (e) {}
        }
      }

      if (s.same_permanent !== undefined) {
        setSamePermanent(Boolean(s.same_permanent));
      }

      // Transport
      const hasTrans = s.transport_required === 1 || s.transport_required === '1' || s.route || s.route_id;
      if (hasTrans) {
        setTransportRequired('1');
        const routeVal = s.route_id ? String(s.route_id) : (s.route ? String(s.route) : '');
        setTransportInfo({
          route: resolveId(masters.transportRoutes || transportRoutes, routeVal, 'transport_route'),
          pickup_point: s.pickup_point || '',
          drop_point: s.drop_point || '',
        });
      }

      // Hostel
      const hasHostel = s.hostel_required === 1 || s.hostel_required === '1' || s.hostel_name_id || s.hostel_name;
      if (hasHostel) {
        setHostelRequired('1');
        const hostelVal = s.hostel_name_id ? String(s.hostel_name_id) : (s.hostel_name ? String(s.hostel_name) : '');
        const resolvedHostelId = resolveId(masters.hostels || hostels, hostelVal, 'hostel_name');
        setHostelInfo({
          hostel_name: resolvedHostelId,
          hostel_room: s.room_number_id ? String(s.room_number_id) : (s.room_number ? String(s.room_number) : ''),
        });
        if (resolvedHostelId) {
          try {
            const roomRes = await apiClient.get(`/admin/academics/hostel-rooms?hostel_id=${resolvedHostelId}`);
            setHostelRooms(roomRes.data?.data || []);
          } catch (rErr) {}
        }
      }

      // Documents
      if (s.documents && Array.isArray(s.documents)) {
        setDocumentsList(s.documents);
      }

      // Medical
      if (s.medical_history && Array.isArray(s.medical_history)) {
        setMedicalHistoryList(s.medical_history);
      }

      // Previous School Details
      const ps = s.previous_school_info || s.previous_school;
      if (ps) {
        const psCountry = ps.prev_school_country ? String(ps.prev_school_country) : (ps.country ? String(ps.country) : '');
        const psState = ps.prev_school_state ? String(ps.prev_school_state) : (ps.state ? String(ps.state) : '');
        const psCity = ps.prev_school_city ? String(ps.prev_school_city) : (ps.city ? String(ps.city) : '');

        setPrevSchoolInfo({
          previous_school_name: ps.previous_school_name || ps.school_name || '',
          prev_school_country: psCountry,
          prev_school_state: psState,
          prev_school_city: psCity,
          prev_school_postal_code: ps.prev_school_postal_code || ps.postal_code || '',
          prev_school_address_1: ps.prev_school_address_1 || ps.address1 || '',
          prev_school_address_2: ps.prev_school_address_2 || ps.address2 || '',
        });

        if (psCountry) {
          try {
            const stRes = await apiClient.get(`/admin/academics/states?country_id=${psCountry}`);
            const psStatesList = stRes.data?.data || [];
            setPrevSchoolStates(psStatesList);
            const resolvedPsState = resolveId(psStatesList, psState, 'state');
            if (resolvedPsState) {
              setPrevSchoolInfo((prev) => ({ ...prev, prev_school_state: resolvedPsState }));
              const ctRes = await apiClient.get(`/admin/academics/cities?state_id=${resolvedPsState}`);
              const psCitiesList = ctRes.data?.data || [];
              setPrevSchoolCities(psCitiesList);
              const resolvedPsCity = resolveId(psCitiesList, psCity, 'name') || resolveId(psCitiesList, psCity, 'city');
              if (resolvedPsCity) {
                setPrevSchoolInfo((prev) => ({ ...prev, prev_school_city: resolvedPsCity }));
              }
            }
          } catch (e) {}
        }
      }
    } catch (err) {
      console.error('Failed to load student for edit:', err);
      toast.error('Failed to load student details for editing.');
    } finally {
      setLoading(false);
    }
  };

  const fetchInitialMasters = async (branchIdOverride) => {
    try {
      setLoading(true);
      const branchParam = branchIdOverride !== undefined ? branchIdOverride : personalInfo.branch_id;
      const res = await apiClient.get('/admin/academics/student-masters', {
        params: branchParam ? { branch_id: branchParam } : {},
      });
      const data = res.data?.data || {};

      const loadedYears = data.academicYears || [];
      const loadedClasses = data.classes || [];
      const loadedSections = data.sections || [];
      const loadedGenders = data.genders || [];
      const loadedBloodGroups = data.bloodGroups || [];
      const loadedHouses = data.houses ? data.houses.filter((h) => h.status !== 4 && h.status !== '4') : [];
      const loadedReligions = data.religions ? data.religions.filter((r) => r.status !== 4 && r.status !== '4') : [];
      const loadedCategories = data.categories ? data.categories.filter((c) => c.status !== 4 && c.status !== '4') : [];
      const loadedMotherTongues = data.motherTongues ? data.motherTongues.filter((m) => m.status !== 4 && m.status !== '4') : [];
      const loadedCountries = data.countries || [];
      const loadedTransportRoutes = data.transportRoutes ? data.transportRoutes.filter((r) => r.status !== 4 && r.status !== '4') : [];
      const loadedHostels = data.hostels ? data.hostels.filter((h) => h.status !== 4 && h.status !== '4') : [];
      const loadedDocTypes = data.documentTypes || [];

      setAcademicYears(loadedYears);
      if (loadedYears.length > 0 && !personalInfo.academic_year && !isEditMode) {
        const currentYear = loadedYears.find((y) => y.is_current === 1 || y.is_current === '1') || loadedYears[0];
        setPersonalInfo((prev) => ({ ...prev, academic_year: String(currentYear.id) }));
      }

      setClasses(loadedClasses);
      setGenders(loadedGenders);
      setBloodGroups(loadedBloodGroups);
      setHouses(loadedHouses);
      setReligions(loadedReligions);
      setCategories(loadedCategories);
      setMotherTongues(loadedMotherTongues);
      setCountries(loadedCountries);
      setTransportRoutes(loadedTransportRoutes);
      setHostels(loadedHostels);
      setDocumentTypes(loadedDocTypes);

      try {
        const bRes = await apiClient.get('/admin/branches');
        if (bRes?.data?.data) {
          const loadedBranches = Array.isArray(bRes.data.data) ? bRes.data.data : [];
          setBranches(loadedBranches);
          if (loadedBranches.length > 0 && !personalInfo.branch_id && !isEditMode) {
            const mainBranch = loadedBranches.find((b) => b.is_main_branch === 1 || b.is_main_branch === '1') || loadedBranches[0];
            if (mainBranch?.id) {
              setPersonalInfo((prev) => ({ ...prev, branch_id: prev.branch_id || String(mainBranch.id) }));
            }
          }
        }
      } catch (bErr) {
        console.warn('Failed to load branches:', bErr);
      }

      return {
        academicYears: loadedYears,
        classes: loadedClasses,
        sections: loadedSections,
        genders: loadedGenders,
        bloodGroups: loadedBloodGroups,
        houses: loadedHouses,
        religions: loadedReligions,
        categories: loadedCategories,
        motherTongues: loadedMotherTongues,
        countries: loadedCountries,
        transportRoutes: loadedTransportRoutes,
        hostels: loadedHostels,
        documentTypes: loadedDocTypes,
      };
    } catch (err) {
      console.error('Failed to load student masters:', err);
      toast.error('Failed to load master dropdown data.');
      return {};
    } finally {
      setLoading(false);
    }
  };

  // Helper to format academic year display (e.g. 'January 2026 - November 2026')
  const formatAcademicYearLabel = (y) => {
    if (!y) return '';
    if (y.start_date && y.end_date) {
      const parseMonthYear = (dateStr) => {
        if (!dateStr) return '';
        const match = String(dateStr).match(/^(\d{4})-(\d{1,2})/);
        if (match) {
          const year = match[1];
          const monthNum = parseInt(match[2], 10) - 1;
          const monthNames = [
            'January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'
          ];
          if (monthNum >= 0 && monthNum < 12) {
            return `${monthNames[monthNum]} ${year}`;
          }
        }
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
          return `${d.toLocaleString('en-US', { month: 'long' })} ${d.getFullYear()}`;
        }
        return dateStr;
      };

      const startFormatted = parseMonthYear(y.start_date);
      const endFormatted = parseMonthYear(y.end_date);
      if (startFormatted && endFormatted) {
        return `${startFormatted} - ${endFormatted}`;
      }
    }
    return y.name || y.academic_year || y.year_name || y.title || (y.id ? `Year ${y.id}` : '');
  };

  // Class Change -> Fetch Sections & Reset Roll Number
  const handleClassChange = async (classId) => {
    setPersonalInfo((prev) => ({ ...prev, class_student: classId, section_student: '', roll_number: '' }));
    setRollNumberError('');
    clearError('section_student');
    clearError('roll_number');
    setSections([]);
    if (!classId) return;

    try {
      const res = await apiClient.get('/admin/academics/sections', {
        params: {
          classId,
          branch_id: personalInfo.branch_id || undefined,
        },
      });
      if (res.data?.success) {
        setSections(res.data.data || []);
      }
    } catch (e) {
      console.error('Error fetching sections for class:', e);
    }
  };

  // Section Change -> Auto Generate Next Roll Number from backend
  const handleSectionChange = async (secId) => {
    setPersonalInfo((prev) => ({ ...prev, section_student: secId }));
    setRollNumberError('');
    clearError('section_student');
    clearError('roll_number');
    if (!personalInfo.class_student || !secId) {
      setPersonalInfo((prev) => ({ ...prev, section_student: secId, roll_number: '' }));
      return;
    }

    try {
      const res = await apiClient.get('/admin/academics/roll-number', {
        params: {
          class_id: personalInfo.class_student,
          section_id: secId,
          academic_year: personalInfo.academic_year || undefined,
          branch_id: personalInfo.branch_id || undefined,
        },
      });
      if (res.data?.success && res.data.data?.roll_number !== undefined && res.data.data?.roll_number !== null) {
        setPersonalInfo((prev) => ({ ...prev, roll_number: String(res.data.data.roll_number) }));
      }
    } catch (e) {
      console.error('Error generating next roll number:', e);
    }
  };

  // Live Roll Number Validation & Duplicate Check
  const checkDuplicateRollNumber = async (rollVal, overrides = {}) => {
    const targetRoll = rollVal !== undefined ? rollVal : personalInfo.roll_number;
    const targetClass = overrides.class_student !== undefined ? overrides.class_student : personalInfo.class_student;
    const targetSection = overrides.section_student !== undefined ? overrides.section_student : personalInfo.section_student;
    const targetYear = overrides.academic_year !== undefined ? overrides.academic_year : personalInfo.academic_year;
    const targetBranch = overrides.branch_id !== undefined ? overrides.branch_id : personalInfo.branch_id;

    const formatCheck = validateRollNumberFormat(targetRoll);
    if (!formatCheck.valid) {
      if (!formatCheck.isEmpty) {
        setRollNumberError(formatCheck.error);
      } else {
        setRollNumberError('');
      }
      return !formatCheck.isEmpty;
    }

    if (!targetClass) {
      setRollNumberError('');
      return false;
    }

    try {
      setIsCheckingRollNumber(true);
      const res = await apiClient.get('/admin/students/check-roll-number', {
        params: {
          roll_number: formatCheck.value,
          class_id: targetClass,
          section_id: targetSection || undefined,
          academic_year: targetYear || undefined,
          branch_id: targetBranch || undefined,
          studentId: isEditMode && id ? id : undefined,
        },
      });

      if (res.data?.data?.isInvalidFormat) {
        const msg = res.data?.message || 'Roll number must be a positive whole number.';
        setRollNumberError(msg);
        return true;
      }

      if (res.data?.data?.isDuplicate) {
        setRollNumberError(
          'This roll number is already assigned to another student in the selected class and section.'
        );
        return true;
      } else {
        setRollNumberError('');
        return false;
      }
    } catch (err) {
      console.error('Error checking duplicate roll number:', err);
      return false;
    } finally {
      setIsCheckingRollNumber(false);
    }
  };

  const handleRollNumberChange = (e) => {
    const val = e.target.value;
    setPersonalInfo((prev) => ({ ...prev, roll_number: val }));
    clearError('roll_number');

    if (rollNumberCheckTimerRef.current) {
      clearTimeout(rollNumberCheckTimerRef.current);
    }

    const trimmed = String(val || '').trim();
    if (!trimmed) {
      setRollNumberError('');
      return;
    }

    const formatCheck = validateRollNumberFormat(trimmed);
    if (!formatCheck.valid) {
      setRollNumberError(formatCheck.error);
      return;
    }

    setRollNumberError('');
    rollNumberCheckTimerRef.current = setTimeout(() => {
      checkDuplicateRollNumber(trimmed);
    }, 400);
  };

  const handleRollNumberBlur = (e) => {
    const val = e.target.value;
    if (rollNumberCheckTimerRef.current) {
      clearTimeout(rollNumberCheckTimerRef.current);
    }
    const trimmed = String(val || '').trim();
    if (!trimmed) {
      setRollNumberError('');
      return;
    }
    checkDuplicateRollNumber(trimmed);
  };

  // Date of Birth & Admission Date Validation Handlers
  const handleAdmissionDateChange = (e) => {
    const val = e.target.value;
    const hasBadInput = Boolean(e.target.validity && e.target.validity.badInput);
    setAdmDateBadInput(hasBadInput);
    setPersonalInfo((prev) => ({ ...prev, admission_date: val }));
    clearError('admission_date');

    if (hasBadInput) {
      setAdmissionDateError('Invalid Admission Date. Please enter a valid calendar date.');
      return;
    }
    if (!val) {
      setAdmissionDateError('');
      return;
    }
    const check = validateCalendarDate(val, {
      fieldLabel: 'Admission Date',
      allowFuture: true,
      minYear: 1900,
    });
    if (!check.valid) {
      setAdmissionDateError(check.error);
    } else {
      setAdmissionDateError('');
      if (personalInfo.date_of_birth) {
        const dobCheck = validateCalendarDate(personalInfo.date_of_birth, {
          fieldLabel: 'Date of Birth',
          allowFuture: false,
          minYear: 1900,
          maxDateYMD: check.value,
        });
        setDateOfBirthError(dobCheck.valid ? '' : dobCheck.error);
      }
    }
  };

  const handleAdmissionDateBlur = (e) => {
    const val = e.target.value;
    const hasBadInput = Boolean(e.target.validity && e.target.validity.badInput);
    setAdmDateBadInput(hasBadInput);
    if (hasBadInput) {
      setAdmissionDateError('Invalid Admission Date. Please enter a valid calendar date.');
      setErrors((prev) => ({ ...prev, admission_date: true }));
      return;
    }
    if (!val) return;
    const check = validateCalendarDate(val, {
      fieldLabel: 'Admission Date',
      allowFuture: true,
      minYear: 1900,
    });
    if (!check.valid) {
      setAdmissionDateError(check.error);
      setErrors((prev) => ({ ...prev, admission_date: true }));
    } else {
      setAdmissionDateError('');
    }
  };

  const handleDateOfBirthChange = (e) => {
    const val = e.target.value;
    const hasBadInput = Boolean(e.target.validity && e.target.validity.badInput);
    setDobBadInput(hasBadInput);
    setPersonalInfo((prev) => ({ ...prev, date_of_birth: val }));
    clearError('date_of_birth');

    if (hasBadInput) {
      setDateOfBirthError('Invalid Date of Birth. Please enter a valid calendar date.');
      return;
    }
    if (!val) {
      setDateOfBirthError('');
      return;
    }
    const admCheck = personalInfo.admission_date
      ? validateCalendarDate(personalInfo.admission_date, { fieldLabel: 'Admission Date', allowFuture: true })
      : { valid: false };
    const check = validateCalendarDate(val, {
      fieldLabel: 'Date of Birth',
      allowFuture: false,
      minYear: 1900,
      maxDateYMD: admCheck.valid ? admCheck.value : null,
    });
    if (!check.valid) {
      setDateOfBirthError(check.error);
    } else {
      setDateOfBirthError('');
    }
  };

  const handleDateOfBirthBlur = (e) => {
    const val = e.target.value;
    const hasBadInput = Boolean(e.target.validity && e.target.validity.badInput);
    setDobBadInput(hasBadInput);
    if (hasBadInput) {
      setDateOfBirthError('Invalid Date of Birth. Please enter a valid calendar date.');
      setErrors((prev) => ({ ...prev, date_of_birth: true }));
      return;
    }
    if (!val) return;
    const admCheck = personalInfo.admission_date
      ? validateCalendarDate(personalInfo.admission_date, { fieldLabel: 'Admission Date', allowFuture: true })
      : { valid: false };
    const check = validateCalendarDate(val, {
      fieldLabel: 'Date of Birth',
      allowFuture: false,
      minYear: 1900,
      maxDateYMD: admCheck.valid ? admCheck.value : null,
    });
    if (!check.valid) {
      setDateOfBirthError(check.error);
      setErrors((prev) => ({ ...prev, date_of_birth: true }));
    } else {
      setDateOfBirthError('');
    }
  };

  // Country / State Handlers
  const fetchStates = async (countryId, setStatesFn) => {
    if (!countryId) {
      setStatesFn([]);
      return;
    }
    try {
      const res = await apiClient.get(`/admin/academics/states?country_id=${countryId}`);
      setStatesFn(res.data?.data || []);
    } catch (e) {
      setStatesFn([]);
    }
  };

  const fetchCities = async (stateId, setCitiesFn) => {
    if (!stateId) {
      setCitiesFn([]);
      return;
    }
    try {
      const res = await apiClient.get(`/admin/academics/cities?state_id=${stateId}`);
      setCitiesFn(res.data?.data || []);
    } catch (e) {
      setCitiesFn([]);
    }
  };

  const handleImageUpload = (e, setFileFn, setPreviewFn) => {
    const file = e.target.files[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error('Please select a valid image file.');
        e.target.value = '';
        return;
      }
      setFileFn(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        setPreviewFn(event.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const removeImage = (setFileFn, setPreviewFn) => {
    setFileFn(null);
    setPreviewFn('');
  };

  // Live Admission Number Duplicate Check
  const checkDuplicateAdmissionNumber = async (admVal, branchOverride) => {
    const trimmed = String(admVal || '').trim();
    if (!trimmed) {
      setAdmissionNumberError('');
      return false;
    }

    const targetBranch = branchOverride !== undefined ? branchOverride : personalInfo.branch_id;

    try {
      setIsCheckingAdmissionNumber(true);
      const res = await apiClient.get('/admin/students/check-admission-number', {
        params: {
          admission_number: trimmed,
          branch_id: targetBranch || undefined,
          studentId: isEditMode && id ? id : undefined,
        },
      });

      if (res.data?.data?.isDuplicate) {
        setAdmissionNumberError('This admission number is already assigned to another student in this branch.');
        return true;
      } else {
        setAdmissionNumberError('');
        return false;
      }
    } catch (err) {
      console.error('Error checking duplicate admission number:', err);
      return false;
    } finally {
      setIsCheckingAdmissionNumber(false);
    }
  };

  const handleAdmissionNumberChange = (e) => {
    const val = e.target.value;
    setPersonalInfo((prev) => ({ ...prev, admission_number: val }));
    clearError('admission_number');
    setAdmissionNumberError('');

    if (admissionNumberCheckTimerRef.current) {
      clearTimeout(admissionNumberCheckTimerRef.current);
    }

    admissionNumberCheckTimerRef.current = setTimeout(() => {
      checkDuplicateAdmissionNumber(val);
    }, 400);
  };

  const handleAdmissionNumberBlur = (e) => {
    const val = e.target.value;
    if (admissionNumberCheckTimerRef.current) {
      clearTimeout(admissionNumberCheckTimerRef.current);
    }
    checkDuplicateAdmissionNumber(val);
  };

  // Live Email Duplicate Check
  const checkDuplicateEmail = async (emailVal, branchOverride) => {
    const trimmed = String(emailVal || '').trim();
    if (!trimmed) {
      setEmailError('');
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setEmailError('');
      return false;
    }

    const targetBranch = branchOverride !== undefined ? branchOverride : personalInfo.branch_id;

    try {
      setIsCheckingEmail(true);
      const res = await apiClient.get('/admin/students/check-email', {
        params: {
          email: trimmed,
          branch_id: targetBranch || undefined,
          studentId: isEditMode && id ? id : undefined,
        },
      });

      if (res.data?.data?.isDuplicate) {
        setEmailError('This email is already registered to another student.');
        return true;
      } else {
        setEmailError('');
        return false;
      }
    } catch (err) {
      console.error('Error checking duplicate email:', err);
      return false;
    } finally {
      setIsCheckingEmail(false);
    }
  };

  const handleEmailChange = (e) => {
    const val = e.target.value;
    setPersonalInfo((prev) => ({ ...prev, email_address: val }));
    clearError('email_address');
    setEmailError('');

    if (emailCheckTimerRef.current) {
      clearTimeout(emailCheckTimerRef.current);
    }

    emailCheckTimerRef.current = setTimeout(() => {
      checkDuplicateEmail(val);
    }, 400);
  };

  const handleEmailBlur = (e) => {
    const val = e.target.value;
    if (emailCheckTimerRef.current) {
      clearTimeout(emailCheckTimerRef.current);
    }
    checkDuplicateEmail(val);
  };

  // Parent Search
  const handleParentSearch = async () => {
    if (!parentSearchText.trim()) return;
    try {
      setIsSearchingParent(true);
      const res = await apiClient.get('/admin/parents', { params: { search: parentSearchText } });
      if (res.data?.success) {
        setParentSearchResults(res.data.data?.parents || []);
        if ((res.data.data?.parents || []).length === 0) {
          toast.info('No matching parent records found.');
        }
      }
    } catch (e) {
      toast.error('Search parent failed.');
    } finally {
      setIsSearchingParent(false);
    }
  };

  const handleSelectParent = async (p) => {
    try {
      setIsSearchingParent(true);
      const res = await apiClient.get(`/admin/parents/${p.id}`);
      const parentData = res.data?.data?.parent || p;
      const father = parentData.father || (parentData.relation === 'Father' || parentData.parent_type === 1 ? parentData : null);
      const mother = parentData.mother || (parentData.relation === 'Mother' || parentData.parent_type === 2 ? parentData : null);

      let summaryParts = [];

      if (father) {
        setFatherInfo({
          father_first_name: father.first_name || '',
          father_last_name: father.last_name || '',
          father_phone: father.phone || '',
          father_email: father.email || '',
          father_occupation: father.occupation || '',
          father_country: father.country ? String(father.country) : '',
          father_state: father.state ? String(father.state) : '',
          father_city: father.city ? String(father.city) : '',
          father_postal_code: father.postal_code || '',
          father_address_1: father.address1 || father.address_1 || '',
          father_address_2: father.address2 || father.address_2 || '',
        });
        if (father.picture) {
          setFatherImgPreview(formatImageUrl(father.picture));
        } else {
          setFatherImgPreview('');
        }
        setFatherImgFile(null);

        if (father.country) {
          try {
            const fStatesRes = await apiClient.get(`/admin/academics/states?country_id=${father.country}`);
            const fStatesList = fStatesRes.data?.data || [];
            setFatherStates(fStatesList);
            const resolvedFState = resolveId(fStatesList, father.state, 'state');
            if (resolvedFState) {
              setFatherInfo((prev) => ({ ...prev, father_state: resolvedFState }));
              const fCitiesRes = await apiClient.get(`/admin/academics/cities?state_id=${resolvedFState}`);
              const fCitiesList = fCitiesRes.data?.data || [];
              setFatherCities(fCitiesList);
              const resolvedFCity = resolveId(fCitiesList, father.city, 'name') || resolveId(fCitiesList, father.city, 'city');
              if (resolvedFCity) {
                setFatherInfo((prev) => ({ ...prev, father_city: resolvedFCity }));
              }
            }
          } catch (e) {}
        }
        const fFullName = `${father.first_name || ''} ${father.last_name || ''}`.trim();
        if (fFullName) summaryParts.push(`Father: ${fFullName}`);
      }

      if (mother) {
        setMotherInfo({
          mother_first_name: mother.first_name || '',
          mother_last_name: mother.last_name || '',
          mother_phone: mother.phone || '',
          mother_email: mother.email || '',
          mother_occupation: mother.occupation || '',
          mother_country: mother.country ? String(mother.country) : '',
          mother_state: mother.state ? String(mother.state) : '',
          mother_city: mother.city ? String(mother.city) : '',
          mother_postal_code: mother.postal_code || '',
          mother_address_1: mother.address1 || mother.address_1 || '',
          mother_address_2: mother.address2 || mother.address_2 || '',
        });
        if (mother.picture) {
          setMotherImgPreview(formatImageUrl(mother.picture));
        } else {
          setMotherImgPreview('');
        }
        setMotherImgFile(null);

        if (mother.country) {
          try {
            const mStatesRes = await apiClient.get(`/admin/academics/states?country_id=${mother.country}`);
            const mStatesList = mStatesRes.data?.data || [];
            setMotherStates(mStatesList);
            const resolvedMState = resolveId(mStatesList, mother.state, 'state');
            if (resolvedMState) {
              setMotherInfo((prev) => ({ ...prev, mother_state: resolvedMState }));
              const mCitiesRes = await apiClient.get(`/admin/academics/cities?state_id=${resolvedMState}`);
              const mCitiesList = mCitiesRes.data?.data || [];
              setMotherCities(mCitiesList);
              const resolvedMCity = resolveId(mCitiesList, mother.city, 'name') || resolveId(mCitiesList, mother.city, 'city');
              if (resolvedMCity) {
                setMotherInfo((prev) => ({ ...prev, mother_city: resolvedMCity }));
              }
            }
          } catch (e) {}
        }
        const mFullName = `${mother.first_name || ''} ${mother.last_name || ''}`.trim();
        if (mFullName) summaryParts.push(`Mother: ${mFullName}`);
      }

      setIsParentLoaded(true);
      setLoadedParentSummary(summaryParts.join(' | ') || (p.full_name || p.first_name));
      setLoadedParentIds({
        father_id: father?.id || null,
        mother_id: mother?.id || null,
      });

      // Clear any parent validation errors
      setErrors((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (k.startsWith('father_') || k.startsWith('mother_')) {
            delete next[k];
          }
        });
        return next;
      });

      toast.success(`Loaded details for ${summaryParts.join(' & ')}`);
    } catch (e) {
      toast.error('Failed to load parent family details.');
    } finally {
      setIsSearchingParent(false);
    }
  };

  const handleClearLoadedParent = () => {
    setIsParentLoaded(false);
    setLoadedParentSummary('');
    setLoadedParentIds({ father_id: null, mother_id: null });
    setParentSearchText('');
    setParentSearchResults([]);
    setFatherInfo({
      father_first_name: '',
      father_last_name: '',
      father_phone: '',
      father_email: '',
      father_occupation: '',
      father_country: '',
      father_state: '',
      father_city: '',
      father_postal_code: '',
      father_address_1: '',
      father_address_2: '',
    });
    setMotherInfo({
      mother_first_name: '',
      mother_last_name: '',
      mother_phone: '',
      mother_email: '',
      mother_occupation: '',
      mother_country: '',
      mother_state: '',
      mother_city: '',
      mother_postal_code: '',
      mother_address_1: '',
      mother_address_2: '',
    });
    setFatherImgPreview('');
    setFatherImgFile(null);
    setMotherImgPreview('');
    setMotherImgFile(null);
    setFatherStates([]);
    setFatherCities([]);
    setMotherStates([]);
    setMotherCities([]);
    toast.info('Parent details cleared.');
  };

  // Sibling Search & Hybrid Rows Management
  const getEffectiveSiblingBranchId = () => {
    if (personalInfo.branch_id) return String(personalInfo.branch_id);
    const mainBranch = branches.find((b) => Number(b.is_main_branch) === 1);
    if (mainBranch) return String(mainBranch.id);
    return branches[0]?.id ? String(branches[0].id) : '';
  };

  const handleSearchSibling = async () => {
    try {
      setIsSearchingSibling(true);
      setHasSearchedSibling(true);
      const effectiveBranch = getEffectiveSiblingBranchId();
      const res = await apiClient.get('/admin/students/search-siblings', {
        params: {
          q: siblingSearchText.trim(),
          branch_id: effectiveBranch || undefined,
          exclude_student_id: isEditMode && id ? id : undefined,
          limit: 15,
        },
      });
      if (res.data?.success) {
        setSiblingSearchResults(res.data.data?.students || []);
      } else {
        setSiblingSearchResults([]);
      }
    } catch (e) {
      toast.error(e.response?.data?.message || 'Failed to search enrolled students.');
      setSiblingSearchResults([]);
    } finally {
      setIsSearchingSibling(false);
    }
  };

  const handleLinkSibling = (stu) => {
    const targetId = Number(stu.id);
    if (!targetId) return;
    const alreadyLinked = siblings.some(
      (s) => s.is_linked && Number(s.sibling_student_id) === targetId
    );
    if (alreadyLinked) {
      toast.info('This student is already linked as a sibling.');
      return;
    }
    const fullName =
      stu.full_name || `${stu.first_name || ''} ${stu.last_name || ''}`.trim() || 'Student';
    setSiblings((prev) => [
      ...prev,
      {
        id: `linked_${targetId}`,
        is_linked: true,
        sibling_student_id: targetId,
        student_name: fullName,
        admission_number: stu.admission_number || '',
        class_id: stu.class_id ? String(stu.class_id) : '',
        class_name: stu.class_name || '',
        section_id: stu.section_id ? String(stu.section_id) : '',
        section_name: stu.section_name || '',
        roll_number: stu.roll_number ? String(stu.roll_number) : '',
        picture: stu.picture || null,
      },
    ]);
    toast.success(`Linked ${fullName} as sibling.`);
  };

  const addSiblingRow = () => {
    setSiblings((prev) => [
      ...prev,
      {
        id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        is_linked: false,
        sibling_student_id: null,
        student_name: '',
        class_id: '',
        section_id: '',
        roll_number: '',
      },
    ]);
  };

  const removeSiblingRow = (rowId) => {
    setSiblings((prev) => prev.filter((s) => s.id !== rowId));
    clearError(`sibling_name_${rowId}`);
    setSiblingSectionsMap((prev) => {
      const next = { ...prev };
      delete next[rowId];
      return next;
    });
  };

  const updateSiblingRow = (rowId, field, value) => {
    setSiblings((prev) =>
      prev.map((s) => (s.id === rowId ? { ...s, [field]: value } : s))
    );
    if (field === 'student_name') {
      clearError(`sibling_name_${rowId}`);
    }
  };

  const handleSiblingClassChange = async (siblingId, classId) => {
    setSiblings((prev) =>
      prev.map((s) => (s.id === siblingId ? { ...s, class_id: classId, section_id: '' } : s))
    );
    setSiblingSectionsMap((prev) => ({ ...prev, [siblingId]: [] }));
    if (!classId) return;

    try {
      const res = await apiClient.get('/admin/academics/sections', {
        params: {
          classId,
          branch_id: personalInfo.branch_id || undefined,
        },
      });
      if (res.data?.success) {
        setSiblingSectionsMap((prev) => ({ ...prev, [siblingId]: res.data.data || [] }));
      }
    } catch (e) {
      console.error('Error fetching sections for sibling class:', e);
    }
  };

  // Hostel Rooms
  const handleHostelChange = async (hostelId) => {
    setHostelInfo((prev) => ({ ...prev, hostel_name: hostelId, hostel_room: '' }));
    setHostelRooms([]);
    if (!hostelId) return;

    try {
      const res = await apiClient.get(`/admin/academics/hostel-rooms?hostel_id=${hostelId}`);
      setHostelRooms(res.data?.data || []);
    } catch (e) {
      // fallback
    }
  };

  // Document Management
  const handleAddDocument = () => {
    const docErrors = {};
    if (!docTypeInput) docErrors.doc_type = true;
    if (!docFile) docErrors.doc_file = true;
    if (Object.keys(docErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...docErrors }));
      return;
    }

    const typeObj = documentTypes.find((d) => String(d.id) === String(docTypeInput));
    const capturedDocType = docTypeInput;
    const capturedDocFile = docFile;
    const reader = new FileReader();
    reader.onload = (event) => {
      setDocumentsList((prev) => [
        ...prev,
        {
          id: Date.now(),
          document_type: capturedDocType,
          document_type_name: typeObj ? typeObj.document_type_name : 'Document',
          file: capturedDocFile,
          file_name: capturedDocFile.name,
          attachments: event.target.result,
        },
      ]);
    };
    reader.readAsDataURL(capturedDocFile);

    setDocTypeInput('');
    setDocFile(null);
    setDocFileName('No file chosen');
    clearError('doc_type');
    clearError('doc_file');
  };

  const removeDocument = (id) => {
    setDocumentsList((prev) => prev.filter((d) => d.id !== id));
  };

  // Medical History Management
  const handleAddMedicalHistory = () => {
    if (!medicalForm.description.trim()) {
      setErrors((prev) => ({ ...prev, medical_description: true }));
      return;
    }

    const condMap = { '1': 'Good', '2': 'Bad', '3': 'Others' };
    const dateFormatted = formatDateDMY(medicalForm.medical_time);

    setMedicalHistoryList((prev) => [
      ...prev,
      {
        id: Date.now(),
        ...medicalForm,
        medical_time: dateFormatted,
        condition_name: condMap[medicalForm.medical_condition] || 'Good',
      },
    ]);

    setMedicalForm({
      medical_condition: '1',
      medical_time: getLocalTodayDate(),
      is_informed: false,
      description: '',
    });
    clearError('medical_description');
  };

  const removeMedicalHistory = (id) => {
    setMedicalHistoryList((prev) => prev.filter((m) => m.id !== id));
  };

  // Tab Navigation Validation (Inline Red Border Error Highlighting - No Toast)
  const validateCurrentTab = (tabToValidate = activeTab) => {
    const newErrors = {};

    if (tabToValidate === 'personal') {
      if (!personalInfo.academic_year) newErrors.academic_year = true;
      if (!personalInfo.admission_number?.trim()) {
        newErrors.admission_number = true;
      } else if (admissionNumberError) {
        newErrors.admission_number = true;
      }

      // Admission Date Validation
      let validAdmYMD = null;
      if (admDateBadInput) {
        newErrors.admission_date = true;
        setAdmissionDateError('Invalid Admission Date. Please enter a valid calendar date.');
      } else {
        const admCheck = validateCalendarDate(personalInfo.admission_date, {
          fieldLabel: 'Admission Date',
          allowFuture: true,
          minYear: 1900,
        });
        if (!admCheck.valid) {
          newErrors.admission_date = true;
          if (!admCheck.isEmpty) {
            setAdmissionDateError(admCheck.error);
          }
        } else {
          validAdmYMD = admCheck.value;
          setAdmissionDateError('');
        }
      }

      // Date of Birth Validation
      if (dobBadInput) {
        newErrors.date_of_birth = true;
        setDateOfBirthError('Invalid Date of Birth. Please enter a valid calendar date.');
      } else {
        const dobCheck = validateCalendarDate(personalInfo.date_of_birth, {
          fieldLabel: 'Date of Birth',
          allowFuture: false,
          minYear: 1900,
          maxDateYMD: validAdmYMD,
        });
        if (!dobCheck.valid) {
          newErrors.date_of_birth = true;
          if (!dobCheck.isEmpty) {
            setDateOfBirthError(dobCheck.error);
          }
        } else {
          setDateOfBirthError('');
        }
      }

      if (!personalInfo.first_name?.trim()) newErrors.first_name = true;
      if (!personalInfo.last_name?.trim()) newErrors.last_name = true;
      if (!personalInfo.class_student) newErrors.class_student = true;
      if (!personalInfo.section_student) newErrors.section_student = true;

      // Roll Number Validation
      const rollCheck = validateRollNumberFormat(personalInfo.roll_number);
      if (!rollCheck.valid) {
        newErrors.roll_number = true;
        if (!rollCheck.isEmpty) {
          setRollNumberError(rollCheck.error);
        }
      } else if (rollNumberError) {
        newErrors.roll_number = true;
      }

      if (!personalInfo.gender) newErrors.gender = true;
      if (!personalInfo.blood_group) newErrors.blood_group = true;
      if (!personalInfo.category) newErrors.category = true;
      if (!personalInfo.primary_contact_number) newErrors.primary_contact_number = true;
      const trimmedStudentEmail = personalInfo.email_address?.trim() || '';
      if (trimmedStudentEmail) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(trimmedStudentEmail)) {
          setEmailError('Please enter a valid email address.');
          newErrors.email_address = true;
        } else if (emailError) {
          newErrors.email_address = true;
        }
      }
      if (!personalInfo.mother_tongue) newErrors.mother_tongue = true;
    }

    if (tabToValidate === 'parents') {
      // Father Info Validation
      if (!fatherInfo.father_first_name?.trim()) newErrors.father_first_name = true;
      if (!fatherInfo.father_last_name?.trim()) newErrors.father_last_name = true;
      if (!fatherInfo.father_phone) newErrors.father_phone = true;
      if (!fatherInfo.father_email?.trim()) newErrors.father_email = true;
      if (!fatherInfo.father_occupation?.trim()) newErrors.father_occupation = true;
      if (!fatherInfo.father_country) newErrors.father_country = true;
      if (!fatherInfo.father_state) newErrors.father_state = true;
      if (!fatherInfo.father_city) newErrors.father_city = true;
      if (!fatherInfo.father_postal_code?.trim()) newErrors.father_postal_code = true;
      if (!fatherInfo.father_address_1?.trim()) newErrors.father_address_1 = true;

      // Mother Info Validation
      if (!motherInfo.mother_first_name?.trim()) newErrors.mother_first_name = true;
      if (!motherInfo.mother_last_name?.trim()) newErrors.mother_last_name = true;
      if (!motherInfo.mother_phone) newErrors.mother_phone = true;
      if (!motherInfo.mother_email?.trim()) newErrors.mother_email = true;
      if (!motherInfo.mother_occupation?.trim()) newErrors.mother_occupation = true;
      if (!motherInfo.mother_country) newErrors.mother_country = true;
      if (!motherInfo.mother_state) newErrors.mother_state = true;
      if (!motherInfo.mother_city) newErrors.mother_city = true;
      if (!motherInfo.mother_postal_code?.trim()) newErrors.mother_postal_code = true;
      if (!motherInfo.mother_address_1?.trim()) newErrors.mother_address_1 = true;

      if (guardianRelation === '3') {
        if (!otherGuardianInfo.first_name?.trim()) newErrors.other_guardian_first_name = true;
        if (!otherGuardianInfo.last_name?.trim()) newErrors.other_guardian_last_name = true;
        if (!otherGuardianInfo.phone) newErrors.other_guardian_phone = true;
        if (!otherGuardianInfo.email?.trim()) newErrors.other_guardian_email = true;
        if (!otherGuardianInfo.occupation?.trim()) newErrors.other_guardian_occupation = true;
        if (!otherGuardianInfo.country) newErrors.other_guardian_country = true;
        if (!otherGuardianInfo.state) newErrors.other_guardian_state = true;
        if (!otherGuardianInfo.city) newErrors.other_guardian_city = true;
        if (!otherGuardianInfo.postal_code?.trim()) newErrors.other_guardian_postal_code = true;
        if (!otherGuardianInfo.address_1?.trim()) newErrors.other_guardian_address_1 = true;
      }
    }

    if (tabToValidate === 'siblings' && hasSibling === '1') {
      siblings.forEach((s) => {
        if (!s.is_linked && !String(s.student_name || '').trim()) {
          newErrors[`sibling_name_${s.id}`] = true;
        }
      });
    }

    if (tabToValidate === 'address') {
      if (!currentAddress.current_country) newErrors.current_country = true;
      if (!currentAddress.current_state) newErrors.current_state = true;
      if (!currentAddress.current_city) newErrors.current_city = true;
      if (!currentAddress.current_postal_code?.trim()) newErrors.current_postal_code = true;
      if (!currentAddress.current_address_1?.trim()) newErrors.current_address_1 = true;

      if (!samePermanent) {
        if (!permanentAddress.permanent_country) newErrors.permanent_country = true;
        if (!permanentAddress.permanent_state) newErrors.permanent_state = true;
        if (!permanentAddress.permanent_city) newErrors.permanent_city = true;
        if (!permanentAddress.permanent_postal_code?.trim()) newErrors.permanent_postal_code = true;
        if (!permanentAddress.permanent_address_1?.trim()) newErrors.permanent_address_1 = true;
      }
    }

    if (tabToValidate === 'transport' && transportRequired === '1') {
      if (!transportInfo.route) newErrors.transport_route = true;
    }

    if (tabToValidate === 'hostel' && hostelRequired === '1') {
      if (!hostelInfo.hostel_name) newErrors.hostel_name = true;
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

  const handleNextTab = async () => {
    if (!validateCurrentTab()) return;

    if (activeTab === 'personal') {
      if (admissionNumberCheckTimerRef.current) {
        clearTimeout(admissionNumberCheckTimerRef.current);
      }
      const isDupAdm = await checkDuplicateAdmissionNumber(personalInfo.admission_number);
      if (isDupAdm) {
        setErrors((prev) => ({ ...prev, admission_number: true }));
        return;
      }
      if (rollNumberCheckTimerRef.current) {
        clearTimeout(rollNumberCheckTimerRef.current);
      }
      const isInvalidOrDupRoll = await checkDuplicateRollNumber(personalInfo.roll_number);
      if (isInvalidOrDupRoll) {
        setErrors((prev) => ({ ...prev, roll_number: true }));
        return;
      }
      if (emailCheckTimerRef.current) {
        clearTimeout(emailCheckTimerRef.current);
      }
      if (personalInfo.email_address?.trim()) {
        const isDupEmail = await checkDuplicateEmail(personalInfo.email_address);
        if (isDupEmail) {
          setErrors((prev) => ({ ...prev, email_address: true }));
          return;
        }
      }
    }

    const currentIndex = tabList.findIndex((t) => t.id === activeTab);
    if (currentIndex < tabList.length - 1) {
      const nextIndex = currentIndex + 1;
      setCompletedStepIndex((prev) => Math.max(prev, nextIndex));
      setActiveTab(tabList[nextIndex].id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevTab = () => {
    const currentIndex = tabList.findIndex((t) => t.id === activeTab);
    if (currentIndex > 0) {
      setActiveTab(tabList[currentIndex - 1].id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const validateAllTabs = () => {
    const tabsToCheck = ['personal', 'parents', 'siblings', 'address', 'transport', 'hostel'];
    for (const t of tabsToCheck) {
      if (!validateCurrentTab(t)) {
        setActiveTab(t);
        return false;
      }
    }
    return true;
  };

  // Final Submit Handler
  const handleSubmitAll = async (e) => {
    if (e) e.preventDefault();
    if (isArchivedStudent) {
      const label = archivedMeta?.status === 5 ? 'Graduated' : 'Promoted';
      toast.error(
        `This ${label.toLowerCase()} student record is archived and read-only. Please edit their active session record instead.`
      );
      return;
    }
    if (!validateAllTabs()) return;

    if (admissionNumberError) {
      toast.error(admissionNumberError);
      setActiveTab('personal');
      return;
    }

    if (rollNumberError) {
      toast.error(rollNumberError);
      setActiveTab('personal');
      return;
    }

    if (dateOfBirthError) {
      toast.error(dateOfBirthError);
      setActiveTab('personal');
      return;
    }

    if (admissionDateError) {
      toast.error(admissionDateError);
      setActiveTab('personal');
      return;
    }

    if (emailError) {
      toast.error(emailError);
      setActiveTab('personal');
      return;
    }

    const isInvalidOrDupRoll = await checkDuplicateRollNumber(personalInfo.roll_number);
    if (isInvalidOrDupRoll) {
      setErrors((prev) => ({ ...prev, roll_number: true }));
      setActiveTab('personal');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        ...personalInfo,
        email_address: personalInfo.email_address?.trim() || null,
        picture: personalImgPreview || personalInfo.picture || null,
        class_id: personalInfo.class_student,
        section_id: personalInfo.section_student,
        father_id: loadedParentIds.father_id || undefined,
        mother_id: loadedParentIds.mother_id || undefined,
        father_info: {
          ...fatherInfo,
          father_id: loadedParentIds.father_id || undefined,
          father_picture: fatherImgPreview || fatherInfo.father_picture || null,
        },
        mother_info: {
          ...motherInfo,
          mother_id: loadedParentIds.mother_id || undefined,
          mother_picture: motherImgPreview || motherInfo.mother_picture || null,
        },
        guardian_relation: guardianRelation,
        other_guardian_info:
          guardianRelation === '3'
            ? {
                ...otherGuardianInfo,
                picture: otherGuardianImgPreview || otherGuardianInfo.picture || null,
              }
            : null,
        has_sibling: hasSibling,
        siblings:
          hasSibling === '1'
            ? siblings.map((s) =>
                s.is_linked && s.sibling_student_id
                  ? {
                      is_linked: true,
                      sibling_student_id: Number(s.sibling_student_id),
                    }
                  : {
                      is_linked: false,
                      sibling_student_id: null,
                      student_name: String(s.student_name || '').trim(),
                      class_id: s.class_id || null,
                      section_id: s.section_id || null,
                      roll_number: String(s.roll_number || '').trim() || null,
                    }
              )
            : [],
        current_address: currentAddress,
        same_permanent: samePermanent,
        permanent_address: samePermanent ? currentAddress : permanentAddress,
        transport_required: transportRequired,
        transport_info: transportRequired === '1' ? transportInfo : null,
        hostel_required: hostelRequired,
        hostel_info: hostelRequired === '1' ? hostelInfo : null,
        documents: documentsList,
        medical_history: medicalHistoryList,
        previous_school_info: prevSchoolInfo,
      };

      if (isEditMode) {
        const res = await apiClient.put(`/admin/students/${id}`, payload);
        if (res.data?.success) {
          if (refreshSubscription) refreshSubscription();
          toast.success('Student updated successfully!');
          navigate(`/admin/students/${id}`);
        } else {
          toast.error(res.data?.message || 'Failed to update student');
        }
      } else {
        if (isStudentSeatQuotaFull) {
          toast.error(
            `Student enrollment limit reached (${currentEnrolledStudents}/${maxStudentSeats}) for your ${
              subscription?.plan_name || 'current plan'
            }. Please upgrade your subscription plan.`
          );
          setSubmitting(false);
          return;
        }
        const res = await apiClient.post('/admin/students', payload);
        if (res.data?.success) {
          if (refreshSubscription) refreshSubscription();
          toast.success('Student added successfully!');
          navigate('/admin/students');
        } else {
          toast.error(res.data?.message || 'Failed to add student');
        }
      }
    } catch (error) {
      const errMsg = error.response?.data?.message || 'Failed to submit student form.';
      const lowerMsg = errMsg.toLowerCase();
      if (lowerMsg.includes('admission date')) {
        setAdmissionDateError(errMsg);
        setErrors((prev) => ({ ...prev, admission_date: true }));
        setActiveTab('personal');
      } else if (lowerMsg.includes('date of birth') || lowerMsg.includes('dob')) {
        setDateOfBirthError(errMsg);
        setErrors((prev) => ({ ...prev, date_of_birth: true }));
        setActiveTab('personal');
      } else if (lowerMsg.includes('roll number') || lowerMsg.includes('roll_number')) {
        setRollNumberError(errMsg);
        setErrors((prev) => ({ ...prev, roll_number: true }));
        setActiveTab('personal');
      } else if (lowerMsg.includes('admission')) {
        setAdmissionNumberError(errMsg);
        setErrors((prev) => ({ ...prev, admission_number: true }));
        setActiveTab('personal');
      } else if (lowerMsg.includes('email')) {
        setEmailError(errMsg);
        setErrors((prev) => ({ ...prev, email_address: true }));
        setActiveTab('personal');
      }
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const findSelectedOption = (options, val) => {
    if (val === undefined || val === null || val === '') return null;
    return options.find((opt) => String(opt.value) === String(val)) || null;
  };

  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: String(b.id),
        label: `${b.branch_name}${b.is_main_branch ? ' (Main Campus)' : ''}`,
      })),
    [branches]
  );

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((y) => ({
        value: String(y.id),
        label: formatAcademicYearLabel(y),
      })),
    [academicYears]
  );

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: c.class_name,
      })),
    [classes]
  );

  const sectionOptions = useMemo(
    () =>
      sections.map((s) => ({
        value: String(s.id),
        label: s.section_name,
      })),
    [sections]
  );

  const houseOptions = useMemo(
    () =>
      houses.map((h) => ({
        value: String(h.id),
        label: h.house_name || h.name,
      })),
    [houses]
  );

  const religionOptions = useMemo(
    () =>
      religions.map((r) => ({
        value: String(r.id),
        label: r.religion || r.name,
      })),
    [religions]
  );

  const categoryOptions = useMemo(
    () =>
      categories.map((c) => ({
        value: String(c.id),
        label: c.category || c.name,
      })),
    [categories]
  );

  const motherTongueOptions = useMemo(
    () =>
      motherTongues.map((mt) => ({
        value: String(mt.id),
        label: mt.mother_tongue || mt.name,
      })),
    [motherTongues]
  );

  const countryOptions = useMemo(
    () =>
      countries.map((c) => ({
        value: String(c.id),
        label: c.name || c.country || c.country_name,
      })),
    [countries]
  );

  const fatherStateOptions = useMemo(
    () => fatherStates.map((s) => ({ value: String(s.id), label: s.state })),
    [fatherStates]
  );

  const fatherCityOptions = useMemo(
    () => fatherCities.map((ct) => ({ value: String(ct.id), label: ct.name || ct.city })),
    [fatherCities]
  );

  const motherStateOptions = useMemo(
    () => motherStates.map((s) => ({ value: String(s.id), label: s.state })),
    [motherStates]
  );

  const motherCityOptions = useMemo(
    () => motherCities.map((ct) => ({ value: String(ct.id), label: ct.name || ct.city })),
    [motherCities]
  );

  const otherGuardianStateOptions = useMemo(
    () => otherGuardianStates.map((s) => ({ value: String(s.id), label: s.state })),
    [otherGuardianStates]
  );

  const otherGuardianCityOptions = useMemo(
    () => otherGuardianCities.map((ct) => ({ value: String(ct.id), label: ct.name || ct.city })),
    [otherGuardianCities]
  );

  const currentStateOptions = useMemo(
    () => currentStates.map((s) => ({ value: String(s.id), label: s.state })),
    [currentStates]
  );

  const currentCityOptions = useMemo(
    () => currentCities.map((ct) => ({ value: String(ct.id), label: ct.name || ct.city })),
    [currentCities]
  );

  const permanentStateOptions = useMemo(
    () => permanentStates.map((s) => ({ value: String(s.id), label: s.state })),
    [permanentStates]
  );

  const permanentCityOptions = useMemo(
    () => permanentCities.map((ct) => ({ value: String(ct.id), label: ct.name || ct.city })),
    [permanentCities]
  );

  const prevSchoolStateOptions = useMemo(
    () => prevSchoolStates.map((s) => ({ value: String(s.id), label: s.state })),
    [prevSchoolStates]
  );

  const prevSchoolCityOptions = useMemo(
    () => prevSchoolCities.map((ct) => ({ value: String(ct.id), label: ct.name || ct.city })),
    [prevSchoolCities]
  );

  const transportRouteOptions = useMemo(
    () =>
      transportRoutes
        .filter((r) => r.status !== 4 && r.status !== '4')
        .map((r) => {
          const routeName =
            r.transport_route ||
            r.route_title ||
            r.route_name ||
            r.routes ||
            r.name ||
            r.route ||
            `Route ${r.id}`;
          const isInactive = r.status === 2 || r.status === '2';
          return {
            value: String(r.id),
            label: `${routeName}${isInactive ? ' (Inactive)' : ''}`,
            isDisabled: isInactive,
          };
        }),
    [transportRoutes]
  );

  const hostelOptions = useMemo(
    () =>
      hostels
        .filter((h) => h.status !== 4 && h.status !== '4')
        .map((h) => {
          const isInactive = h.status === 2 || h.status === '2';
          return {
            value: String(h.id),
            label: `${h.hostel_name}${isInactive ? ' (Inactive)' : ''}`,
            isDisabled: isInactive,
          };
        }),
    [hostels]
  );

  const hostelRoomOptions = useMemo(
    () =>
      hostelRooms
        .filter((rm) => rm.status !== 4 && rm.status !== '4')
        .map((rm) => {
          const isInactive = rm.status === 2 || rm.status === '2';
          return {
            value: String(rm.id),
            label: `Room ${rm.room_number}${isInactive ? ' (Inactive)' : ''}`,
            isDisabled: isInactive,
          };
        }),
    [hostelRooms]
  );

  const documentTypeOptions = useMemo(
    () =>
      documentTypes.map((dt) => ({
        value: String(dt.id),
        label: dt.document_type_name,
      })),
    [documentTypes]
  );

  const statusOptions = useMemo(() => {
    const base = [
      { value: '1', label: 'Active' },
      { value: '2', label: 'Inactive' },
    ];
    if (isArchivedStudent) {
      if (archivedMeta?.status === 3) {
        base.push({ value: '3', label: 'Promoted (Archived)' });
      } else if (archivedMeta?.status === 5) {
        base.push({ value: '5', label: 'Graduated (Archived)' });
      }
    }
    return base;
  }, [isArchivedStudent, archivedMeta]);

  const yesNoOptions = useMemo(
    () => [
      { value: '0', label: 'No' },
      { value: '1', label: 'Yes' },
    ],
    []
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

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">{isEditMode ? 'Edit Student' : 'Add Student'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/students' }}>
              Students
            </Breadcrumb.Item>
            <Breadcrumb.Item active>
              {isEditMode ? 'Edit Student' : 'Add Student'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      {isArchivedStudent && (
        <Alert
          variant="warning"
          className="border-warning d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 shadow-sm"
        >
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-lock fs-4 text-warning"></i>
            <div>
              <strong className="d-block">
                {archivedMeta?.status === 5
                  ? 'Graduated Student Record — Read-Only'
                  : 'Archived Promoted Student Record — Read-Only'}
              </strong>
              <span className="small">
                {archivedMeta?.status === 5
                  ? 'Graduated student records are archived to preserve academic history and cannot be edited or re-activated.'
                  : `This student was promoted${
                      archivedMeta?.promotedToClassName ? ` to ${archivedMeta.promotedToClassName}` : ''
                    }${
                      archivedMeta?.promotedToAcademicYear ? ` (${archivedMeta.promotedToAcademicYear})` : ''
                    }. Past session records cannot be edited or re-activated.`}
              </span>
            </div>
          </div>
          <div className="d-flex align-items-center gap-2">
            {archivedMeta?.promotedToStudentId && (
              <Button
                as={Link}
                to={`/admin/students/${encodeParam(archivedMeta.promotedToStudentId)}`}
                variant="primary"
                size="sm"
                className="fw-semibold"
              >
                <i className="ti ti-arrow-up-right me-1"></i>Open Active Profile
              </Button>
            )}
            <Button
              as={Link}
              to={`/admin/students/${encodeParam(id)}`}
              variant="outline-secondary"
              size="sm"
              className="fw-semibold bg-white"
            >
              Back to Profile
            </Button>
          </div>
        </Alert>
      )}

      {isStudentSeatQuotaFull && (
        <Alert
          variant="danger"
          className="border-danger d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4 shadow-sm"
        >
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-alert-triangle fs-4 text-danger"></i>
            <div>
              <strong className="d-block">
                Student Seat Quota Reached ({currentEnrolledStudents} / {maxStudentSeats} students)
              </strong>
              <small>
                Your active plan ({subscription?.plan_name || 'Subscription Plan'}) has no remaining student seats across all campuses. Upgrade your plan before enrolling new students.
              </small>
            </div>
          </div>
          <Button
            as={Link}
            to="/admin/subscription"
            variant="danger"
            size="sm"
            className="fw-semibold px-3"
          >
            <i className="ti ti-arrow-up-circle me-1"></i> Upgrade Plan
          </Button>
        </Alert>
      )}

      <Row>
        <Col md={12}>
          <Form id="student_add_form" onSubmit={handleSubmitAll}>
            {/* Nav Tabs */}
            <Nav
              variant="tabs"
              activeKey={activeTab}
              onSelect={(selectedKey) => {
                const idx = tabList.findIndex((item) => item.id === selectedKey);
                if (idx !== -1 && idx <= completedStepIndex) {
                  setActiveTab(selectedKey);
                } else {
                  validateCurrentTab();
                }
              }}
              className="mb-3"
            >
              {tabList.map((t, idx) => {
                const isUnlocked = idx <= completedStepIndex;
                return (
                  <Nav.Item key={t.id}>
                    <Nav.Link
                      as="button"
                      type="button"
                      eventKey={t.id}
                      disabled={!isUnlocked}
                      className={!isUnlocked ? 'opacity-50' : ''}
                    >
                      {t.label}
                    </Nav.Link>
                  </Nav.Item>
                );
              })}
            </Nav>

            {/* TAB 1: Personal Information */}
            {activeTab === 'personal' && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Personal Information
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <div className="d-flex align-items-center flex-wrap gap-3 mb-4">
                    <div
                      className="d-flex align-items-center justify-content-center rounded bg-light text-secondary flex-shrink-0 overflow-hidden"
                      style={{
                        width: 80,
                        height: 80,
                        borderWidth: 1,
                        borderStyle: 'dashed',
                        borderColor: '#ced4da',
                      }}
                    >
                      {personalImgPreview ? (
                        <img
                          src={personalImgPreview}
                          alt="Student"
                          className="w-100 h-100 object-fit-cover"
                        />
                      ) : (
                        <i className="ti ti-photo-plus fs-4"></i>
                      )}
                    </div>
                    <div>
                      <div className="d-flex align-items-center gap-2 mb-2">
                        <label
                          className="btn btn-outline-primary btn-sm mb-0"
                          style={{ cursor: 'pointer' }}
                        >
                          <i className="ti ti-upload me-1"></i>
                          Upload
                          <input
                            type="file"
                            name="personal-image"
                            className="d-none"
                            accept="image/*"
                            onChange={(e) =>
                              handleImageUpload(e, setPersonalImgFile, setPersonalImgPreview)
                            }
                          />
                        </label>
                        <Button
                          type="button"
                          variant="outline-secondary"
                          size="sm"
                          onClick={() => removeImage(setPersonalImgFile, setPersonalImgPreview)}
                        >
                          Remove
                        </Button>
                      </div>
                      <small className="text-muted d-block">
                        Format: JPG, PNG, WEBP
                      </small>
                    </div>
                  </div>

                  <Row className="g-3">
                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Campus / Branch</Form.Label>
                        <AppSelect
                          id="student-branch-select"
                          options={branchOptions}
                          value={findSelectedOption(branchOptions, personalInfo.branch_id)}
                          placeholder="Default / Main Campus"
                          isLoading={loading}
                          onChange={(opt) => {
                            const nextBranchId = opt?.value || '';
                            const prevBranchId = personalInfo.branch_id;
                            setPersonalInfo((prev) => ({ ...prev, branch_id: nextBranchId }));
                            fetchInitialMasters(nextBranchId);
                            if (String(nextBranchId) !== String(prevBranchId)) {
                              setSiblingSearchResults([]);
                              setHasSearchedSibling(false);
                              const hasLinkedSib = siblings.some((s) => s.is_linked);
                              if (hasLinkedSib) {
                                setSiblings((prev) => prev.filter((s) => !s.is_linked));
                                toast.info(
                                  'Linked enrolled siblings were cleared because the campus/branch changed. Siblings must be in the same branch.'
                                );
                              }
                            }
                            if (personalInfo.admission_number?.trim()) {
                              checkDuplicateAdmissionNumber(
                                personalInfo.admission_number,
                                nextBranchId
                              );
                            }
                            if (personalInfo.email_address?.trim()) {
                              checkDuplicateEmail(personalInfo.email_address, nextBranchId);
                            }
                            if (personalInfo.roll_number?.trim() && personalInfo.class_student) {
                              checkDuplicateRollNumber(personalInfo.roll_number, {
                                branch_id: nextBranchId,
                              });
                            }
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Academic Year <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="student-academic-year-select"
                          options={academicYearOptions}
                          value={findSelectedOption(academicYearOptions, personalInfo.academic_year)}
                          placeholder="Select Academic Year"
                          isLoading={loading}
                          isInvalid={Boolean(errors.academic_year)}
                          className={errors.academic_year ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            const nextYear = opt?.value || '';
                            setPersonalInfo((prev) => ({ ...prev, academic_year: nextYear }));
                            clearError('academic_year');
                            if (personalInfo.roll_number?.trim() && personalInfo.class_student) {
                              checkDuplicateRollNumber(personalInfo.roll_number, {
                                academic_year: nextYear,
                              });
                            }
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold d-flex justify-content-between align-items-center">
                          <span>
                            Admission Number <span className="text-danger">*</span>
                          </span>
                          {isCheckingAdmissionNumber && (
                            <small className="text-muted fw-normal d-inline-flex align-items-center gap-1">
                              <Spinner
                                animation="border"
                                size="sm"
                                style={{ width: '0.75rem', height: '0.75rem' }}
                              />
                              Checking...
                            </small>
                          )}
                        </Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="Enter Admission Number"
                          isInvalid={Boolean(errors.admission_number || admissionNumberError)}
                          value={personalInfo.admission_number}
                          onChange={handleAdmissionNumberChange}
                          onBlur={handleAdmissionNumberBlur}
                        />
                        {(admissionNumberError || errors.admission_number) && (
                          <Form.Control.Feedback type="invalid">
                            {admissionNumberError || 'Admission number is required.'}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Admission Date <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="date"
                          min="1900-01-01"
                          isInvalid={Boolean(errors.admission_date || admissionDateError)}
                          value={personalInfo.admission_date}
                          onChange={handleAdmissionDateChange}
                          onInput={handleAdmissionDateChange}
                          onBlur={handleAdmissionDateBlur}
                        />
                        {(admissionDateError || errors.admission_date) && (
                          <Form.Control.Feedback type="invalid">
                            {admissionDateError || 'Admission date is required.'}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Date of Birth <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="date"
                          min="1900-01-01"
                          max={
                            personalInfo.admission_date &&
                            validateCalendarDate(personalInfo.admission_date, { allowFuture: true })
                              .valid &&
                            personalInfo.admission_date < getLocalTodayDate()
                              ? personalInfo.admission_date
                              : getLocalTodayDate()
                          }
                          isInvalid={Boolean(errors.date_of_birth || dateOfBirthError)}
                          value={personalInfo.date_of_birth}
                          onChange={handleDateOfBirthChange}
                          onInput={handleDateOfBirthChange}
                          onBlur={handleDateOfBirthBlur}
                        />
                        {(dateOfBirthError || errors.date_of_birth) && (
                          <Form.Control.Feedback type="invalid">
                            {dateOfBirthError || 'Date of birth is required.'}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Status</Form.Label>
                        <AppSelect
                          id="student-status-select"
                          options={statusOptions}
                          value={findSelectedOption(statusOptions, personalInfo.status)}
                          isSearchable={false}
                          isClearable={false}
                          isDisabled={isArchivedStudent}
                          onChange={(opt) =>
                            setPersonalInfo((prev) => ({ ...prev, status: opt?.value || '1' }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          First Name <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          isInvalid={Boolean(errors.first_name)}
                          value={personalInfo.first_name}
                          onChange={(e) => {
                            setPersonalInfo((prev) => ({ ...prev, first_name: e.target.value }));
                            clearError('first_name');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Last Name <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          isInvalid={Boolean(errors.last_name)}
                          value={personalInfo.last_name}
                          onChange={(e) => {
                            setPersonalInfo((prev) => ({ ...prev, last_name: e.target.value }));
                            clearError('last_name');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Class <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="student-class-select"
                          options={classOptions}
                          value={findSelectedOption(classOptions, personalInfo.class_student)}
                          placeholder="Select Class"
                          isLoading={loading}
                          isInvalid={Boolean(errors.class_student)}
                          className={errors.class_student ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            handleClassChange(opt?.value || '');
                            clearError('class_student');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Section <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="student-section-select"
                          options={sectionOptions}
                          value={findSelectedOption(sectionOptions, personalInfo.section_student)}
                          placeholder={
                            personalInfo.class_student ? 'Select Section' : 'Select Class first'
                          }
                          isDisabled={!personalInfo.class_student}
                          isInvalid={Boolean(errors.section_student)}
                          className={errors.section_student ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            handleSectionChange(opt?.value || '');
                            clearError('section_student');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold d-flex justify-content-between align-items-center">
                          <span>
                            Roll Number <span className="text-danger">*</span>
                          </span>
                          {isCheckingRollNumber && (
                            <small className="text-muted fw-normal d-inline-flex align-items-center gap-1">
                              <Spinner
                                animation="border"
                                size="sm"
                                style={{ width: '0.75rem', height: '0.75rem' }}
                              />
                              Checking...
                            </small>
                          )}
                        </Form.Label>
                        <Form.Control
                          type="text"
                          inputMode="numeric"
                          placeholder="Enter Roll Number"
                          isInvalid={Boolean(errors.roll_number || rollNumberError)}
                          value={personalInfo.roll_number}
                          onChange={handleRollNumberChange}
                          onBlur={handleRollNumberBlur}
                        />
                        {(rollNumberError || errors.roll_number) && (
                          <Form.Control.Feedback type="invalid">
                            {rollNumberError || 'Roll number is required.'}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Gender <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="student-gender-select"
                          options={genderOptions}
                          value={findSelectedOption(genderOptions, personalInfo.gender)}
                          placeholder="Select Gender"
                          isSearchable={false}
                          isLoading={loading}
                          isInvalid={Boolean(errors.gender)}
                          className={errors.gender ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            setPersonalInfo((prev) => ({ ...prev, gender: opt?.value || '' }));
                            clearError('gender');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Blood Group <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="student-blood-group-select"
                          options={bloodGroupOptions}
                          value={findSelectedOption(bloodGroupOptions, personalInfo.blood_group)}
                          placeholder="Select Blood Group"
                          isLoading={loading}
                          isInvalid={Boolean(errors.blood_group)}
                          className={errors.blood_group ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            setPersonalInfo((prev) => ({ ...prev, blood_group: opt?.value || '' }));
                            clearError('blood_group');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">House</Form.Label>
                        <AppSelect
                          id="student-house-select"
                          options={houseOptions}
                          value={findSelectedOption(houseOptions, personalInfo.house)}
                          placeholder="Select House"
                          isLoading={loading}
                          onChange={(opt) =>
                            setPersonalInfo((prev) => ({ ...prev, house: opt?.value || '' }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Religion</Form.Label>
                        <AppSelect
                          id="student-religion-select"
                          options={religionOptions}
                          value={findSelectedOption(religionOptions, personalInfo.religion)}
                          placeholder="Select Religion"
                          isLoading={loading}
                          onChange={(opt) =>
                            setPersonalInfo((prev) => ({ ...prev, religion: opt?.value || '' }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Category <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="student-category-select"
                          options={categoryOptions}
                          value={findSelectedOption(categoryOptions, personalInfo.category)}
                          placeholder="Select Category"
                          isLoading={loading}
                          isInvalid={Boolean(errors.category)}
                          className={errors.category ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            setPersonalInfo((prev) => ({ ...prev, category: opt?.value || '' }));
                            clearError('category');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Primary Contact Number <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="number"
                          isInvalid={Boolean(errors.primary_contact_number)}
                          value={personalInfo.primary_contact_number}
                          onChange={(e) => {
                            setPersonalInfo((prev) => ({
                              ...prev,
                              primary_contact_number: e.target.value,
                            }));
                            clearError('primary_contact_number');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold d-flex justify-content-between align-items-center">
                          <span>Email Address</span>
                          {isCheckingEmail && (
                            <small className="text-muted fw-normal d-inline-flex align-items-center gap-1">
                              <Spinner
                                animation="border"
                                size="sm"
                                style={{ width: '0.75rem', height: '0.75rem' }}
                              />
                              Checking...
                            </small>
                          )}
                        </Form.Label>
                        <Form.Control
                          type="email"
                          isInvalid={Boolean(errors.email_address || emailError)}
                          value={personalInfo.email_address}
                          onChange={handleEmailChange}
                          onBlur={handleEmailBlur}
                          placeholder="e.g. student@example.com (Optional)"
                        />
                        {emailError && (
                          <Form.Control.Feedback type="invalid">
                            {emailError}
                          </Form.Control.Feedback>
                        )}
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Mother Tongue <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="student-mother-tongue-select"
                          options={motherTongueOptions}
                          value={findSelectedOption(
                            motherTongueOptions,
                            personalInfo.mother_tongue
                          )}
                          placeholder="Select Mother Tongue"
                          isLoading={loading}
                          isInvalid={Boolean(errors.mother_tongue)}
                          className={errors.mother_tongue ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            setPersonalInfo((prev) => ({
                              ...prev,
                              mother_tongue: opt?.value || '',
                            }));
                            clearError('mother_tongue');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Language Known</Form.Label>
                        <Form.Control
                          type="text"
                          placeholder="eg: English, Bengali"
                          value={personalInfo.language_known}
                          onChange={(e) =>
                            setPersonalInfo((prev) => ({
                              ...prev,
                              language_known: e.target.value,
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end py-3">
                  <Button type="button" variant="primary" onClick={handleNextTab}>
                    Next
                  </Button>
                </Card.Footer>
              </Card>
            )}

            {/* TAB 2: Parents & Guardian Information */}
            {activeTab === 'parents' && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Parents &amp; Guardian Information
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  {/* Search Parents */}
                  <div className="border-bottom pb-4 mb-4">
                    <Row className="g-2 align-items-end">
                      <Col lg={5} md={8}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">Parents Name or Email</Form.Label>
                          <InputGroup>
                            <Form.Control
                              type="text"
                              value={parentSearchText}
                              onChange={(e) => setParentSearchText(e.target.value)}
                              placeholder="Search parent..."
                            />
                            <Button
                              type="button"
                              variant="primary"
                              onClick={handleParentSearch}
                              disabled={isSearchingParent}
                            >
                              {isSearchingParent ? (
                                <>
                                  <Spinner animation="border" size="sm" className="me-1" />
                                  Searching...
                                </>
                              ) : (
                                'Search'
                              )}
                            </Button>
                          </InputGroup>
                        </Form.Group>
                      </Col>
                      {(isParentLoaded || parentSearchText || parentSearchResults.length > 0) && (
                        <Col xs="auto">
                          <Button
                            type="button"
                            variant="outline-danger"
                            onClick={handleClearLoadedParent}
                          >
                            <i className="ti ti-rotate-clockwise me-1"></i>
                            Clear
                          </Button>
                        </Col>
                      )}
                    </Row>

                    {parentSearchResults.length > 0 && (
                      <Table bordered hover responsive className="align-middle text-nowrap mt-3 mb-0">
                        <thead className="table-light">
                          <tr>
                            <th>Parent Name</th>
                            <th>Relation</th>
                            <th>Parent Email</th>
                            <th>Phone</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {parentSearchResults.map((p) => (
                            <tr key={p.id}>
                              <td>{p.full_name || `${p.first_name} ${p.last_name}`}</td>
                              <td>
                                <Badge bg="light" text="dark" className="border">
                                  {p.relation || (p.parent_type === 2 ? 'Mother' : 'Father')}
                                </Badge>
                              </td>
                              <td>{p.email}</td>
                              <td>{p.phone}</td>
                              <td>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="success"
                                  onClick={() => handleSelectParent(p)}
                                  disabled={isSearchingParent}
                                >
                                  {isSearchingParent ? 'Loading...' : 'Select'}
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    )}
                  </div>

                  {/* Father's Info */}
                  <div className="border-bottom mb-4 pb-4">
                    <h5 className="mb-3 fw-bold">Father&rsquo;s Info</h5>
                    <div className="d-flex align-items-center flex-wrap gap-3 mb-3">
                      <div
                        className="d-flex align-items-center justify-content-center rounded bg-light text-secondary flex-shrink-0 overflow-hidden"
                        style={{
                          width: 80,
                          height: 80,
                          borderWidth: 1,
                          borderStyle: 'dashed',
                          borderColor: '#ced4da',
                        }}
                      >
                        {fatherImgPreview ? (
                          <img
                            src={fatherImgPreview}
                            alt="Father"
                            className="w-100 h-100 object-fit-cover"
                          />
                        ) : (
                          <i className="ti ti-photo-plus fs-4"></i>
                        )}
                      </div>
                      <div>
                        <div className="d-flex align-items-center gap-2 mb-2">
                          <label
                            className={`btn btn-outline-primary btn-sm mb-0 ${
                              isParentLoaded ? 'disabled opacity-50 pe-none' : ''
                            }`}
                            style={{ cursor: isParentLoaded ? 'not-allowed' : 'pointer' }}
                          >
                            <i className="ti ti-upload me-1"></i>
                            Upload
                            <input
                              type="file"
                              className="d-none"
                              accept="image/*"
                              disabled={isParentLoaded}
                              onChange={(e) =>
                                handleImageUpload(e, setFatherImgFile, setFatherImgPreview)
                              }
                            />
                          </label>
                          <Button
                            type="button"
                            variant="outline-secondary"
                            size="sm"
                            onClick={() => removeImage(setFatherImgFile, setFatherImgPreview)}
                            disabled={isParentLoaded}
                          >
                            Remove
                          </Button>
                        </div>
                        <small className="text-muted d-block">
                          Format: JPG, PNG, WEBP
                        </small>
                      </div>
                    </div>

                    <Row className="g-3">
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            First Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.father_first_name)}
                            value={fatherInfo.father_first_name}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_first_name: e.target.value,
                              }));
                              clearError('father_first_name');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Last Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.father_last_name)}
                            value={fatherInfo.father_last_name}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_last_name: e.target.value,
                              }));
                              clearError('father_last_name');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Phone Number <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="number"
                            isInvalid={Boolean(errors.father_phone)}
                            value={fatherInfo.father_phone}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setFatherInfo((prev) => ({ ...prev, father_phone: e.target.value }));
                              clearError('father_phone');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Email <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="email"
                            isInvalid={Boolean(errors.father_email)}
                            value={fatherInfo.father_email}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setFatherInfo((prev) => ({ ...prev, father_email: e.target.value }));
                              clearError('father_email');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Occupation <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.father_occupation)}
                            value={fatherInfo.father_occupation}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_occupation: e.target.value,
                              }));
                              clearError('father_occupation');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Country <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="father-country-select"
                            options={countryOptions}
                            value={findSelectedOption(countryOptions, fatherInfo.father_country)}
                            placeholder="Select Country"
                            isDisabled={isParentLoaded}
                            isInvalid={Boolean(errors.father_country)}
                            className={errors.father_country ? 'is-invalid' : ''}
                            onChange={(opt) => {
                              const cid = opt?.value || '';
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_country: cid,
                                father_state: '',
                                father_city: '',
                              }));
                              setFatherCities([]);
                              clearError('father_country');
                              fetchStates(cid, setFatherStates);
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            State <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="father-state-select"
                            options={fatherStateOptions}
                            value={findSelectedOption(fatherStateOptions, fatherInfo.father_state)}
                            placeholder={
                              fatherInfo.father_country ? 'Select State' : 'Select Country first'
                            }
                            isDisabled={isParentLoaded || !fatherInfo.father_country}
                            isInvalid={Boolean(errors.father_state)}
                            className={errors.father_state ? 'is-invalid' : ''}
                            onChange={(opt) => {
                              const sid = opt?.value || '';
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_state: sid,
                                father_city: '',
                              }));
                              clearError('father_state');
                              fetchCities(sid, setFatherCities);
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            City <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="father-city-select"
                            options={fatherCityOptions}
                            value={findSelectedOption(fatherCityOptions, fatherInfo.father_city)}
                            placeholder={
                              fatherInfo.father_state ? 'Select City' : 'Select State first'
                            }
                            isDisabled={isParentLoaded || !fatherInfo.father_state}
                            isInvalid={Boolean(errors.father_city)}
                            className={errors.father_city ? 'is-invalid' : ''}
                            onChange={(opt) => {
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_city: opt?.value || '',
                              }));
                              clearError('father_city');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Postal Code <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.father_postal_code)}
                            value={fatherInfo.father_postal_code}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_postal_code: e.target.value,
                              }));
                              clearError('father_postal_code');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Address 1 <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.father_address_1)}
                            value={fatherInfo.father_address_1}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_address_1: e.target.value,
                              }));
                              clearError('father_address_1');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">Address 2 (Optional)</Form.Label>
                          <Form.Control
                            type="text"
                            value={fatherInfo.father_address_2}
                            disabled={isParentLoaded}
                            onChange={(e) =>
                              setFatherInfo((prev) => ({
                                ...prev,
                                father_address_2: e.target.value,
                              }))
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  </div>

                  {/* Mother's Info */}
                  <div className="border-bottom mb-4 pb-4">
                    <h5 className="mb-3 fw-bold">Mother&rsquo;s Info</h5>
                    <div className="d-flex align-items-center flex-wrap gap-3 mb-3">
                      <div
                        className="d-flex align-items-center justify-content-center rounded bg-light text-secondary flex-shrink-0 overflow-hidden"
                        style={{
                          width: 80,
                          height: 80,
                          borderWidth: 1,
                          borderStyle: 'dashed',
                          borderColor: '#ced4da',
                        }}
                      >
                        {motherImgPreview ? (
                          <img
                            src={motherImgPreview}
                            alt="Mother"
                            className="w-100 h-100 object-fit-cover"
                          />
                        ) : (
                          <i className="ti ti-photo-plus fs-4"></i>
                        )}
                      </div>
                      <div>
                        <div className="d-flex align-items-center gap-2 mb-2">
                          <label
                            className={`btn btn-outline-primary btn-sm mb-0 ${
                              isParentLoaded ? 'disabled opacity-50 pe-none' : ''
                            }`}
                            style={{ cursor: isParentLoaded ? 'not-allowed' : 'pointer' }}
                          >
                            <i className="ti ti-upload me-1"></i>
                            Upload
                            <input
                              type="file"
                              className="d-none"
                              accept="image/*"
                              disabled={isParentLoaded}
                              onChange={(e) =>
                                handleImageUpload(e, setMotherImgFile, setMotherImgPreview)
                              }
                            />
                          </label>
                          <Button
                            type="button"
                            variant="outline-secondary"
                            size="sm"
                            onClick={() => removeImage(setMotherImgFile, setMotherImgPreview)}
                            disabled={isParentLoaded}
                          >
                            Remove
                          </Button>
                        </div>
                        <small className="text-muted d-block">
                          Format: JPG, PNG, WEBP
                        </small>
                      </div>
                    </div>

                    <Row className="g-3">
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            First Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.mother_first_name)}
                            value={motherInfo.mother_first_name}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_first_name: e.target.value,
                              }));
                              clearError('mother_first_name');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Last Name <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.mother_last_name)}
                            value={motherInfo.mother_last_name}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_last_name: e.target.value,
                              }));
                              clearError('mother_last_name');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Phone Number <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="number"
                            isInvalid={Boolean(errors.mother_phone)}
                            value={motherInfo.mother_phone}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setMotherInfo((prev) => ({ ...prev, mother_phone: e.target.value }));
                              clearError('mother_phone');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Email <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="email"
                            isInvalid={Boolean(errors.mother_email)}
                            value={motherInfo.mother_email}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setMotherInfo((prev) => ({ ...prev, mother_email: e.target.value }));
                              clearError('mother_email');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Occupation <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.mother_occupation)}
                            value={motherInfo.mother_occupation}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_occupation: e.target.value,
                              }));
                              clearError('mother_occupation');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Country <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="mother-country-select"
                            options={countryOptions}
                            value={findSelectedOption(countryOptions, motherInfo.mother_country)}
                            placeholder="Select Country"
                            isDisabled={isParentLoaded}
                            isInvalid={Boolean(errors.mother_country)}
                            className={errors.mother_country ? 'is-invalid' : ''}
                            onChange={(opt) => {
                              const cid = opt?.value || '';
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_country: cid,
                                mother_state: '',
                                mother_city: '',
                              }));
                              setMotherCities([]);
                              clearError('mother_country');
                              fetchStates(cid, setMotherStates);
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            State <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="mother-state-select"
                            options={motherStateOptions}
                            value={findSelectedOption(motherStateOptions, motherInfo.mother_state)}
                            placeholder={
                              motherInfo.mother_country ? 'Select State' : 'Select Country first'
                            }
                            isDisabled={isParentLoaded || !motherInfo.mother_country}
                            isInvalid={Boolean(errors.mother_state)}
                            className={errors.mother_state ? 'is-invalid' : ''}
                            onChange={(opt) => {
                              const sid = opt?.value || '';
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_state: sid,
                                mother_city: '',
                              }));
                              clearError('mother_state');
                              fetchCities(sid, setMotherCities);
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            City <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="mother-city-select"
                            options={motherCityOptions}
                            value={findSelectedOption(motherCityOptions, motherInfo.mother_city)}
                            placeholder={
                              motherInfo.mother_state ? 'Select City' : 'Select State first'
                            }
                            isDisabled={isParentLoaded || !motherInfo.mother_state}
                            isInvalid={Boolean(errors.mother_city)}
                            className={errors.mother_city ? 'is-invalid' : ''}
                            onChange={(opt) => {
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_city: opt?.value || '',
                              }));
                              clearError('mother_city');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Postal Code <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.mother_postal_code)}
                            value={motherInfo.mother_postal_code}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_postal_code: e.target.value,
                              }));
                              clearError('mother_postal_code');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Address 1 <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="text"
                            isInvalid={Boolean(errors.mother_address_1)}
                            value={motherInfo.mother_address_1}
                            disabled={isParentLoaded}
                            onChange={(e) => {
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_address_1: e.target.value,
                              }));
                              clearError('mother_address_1');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={3} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">Address 2 (Optional)</Form.Label>
                          <Form.Control
                            type="text"
                            value={motherInfo.mother_address_2}
                            disabled={isParentLoaded}
                            onChange={(e) =>
                              setMotherInfo((prev) => ({
                                ...prev,
                                mother_address_2: e.target.value,
                              }))
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  </div>

                  {/* Guardian Details */}
                  <div>
                    <h5 className="mb-3 fw-bold">Guardian Details</h5>
                    <div className="mb-3 d-flex align-items-center flex-wrap gap-3">
                      <Form.Label className="mb-0 fw-semibold">If Guardian Is:</Form.Label>
                      <Form.Check
                        inline
                        type="radio"
                        name="guardian_rel"
                        id="g_father"
                        label="Father"
                        value="1"
                        checked={guardianRelation === '1'}
                        onChange={(e) => setGuardianRelation(e.target.value)}
                      />
                      <Form.Check
                        inline
                        type="radio"
                        name="guardian_rel"
                        id="g_mother"
                        label="Mother"
                        value="2"
                        checked={guardianRelation === '2'}
                        onChange={(e) => setGuardianRelation(e.target.value)}
                      />
                      <Form.Check
                        inline
                        type="radio"
                        name="guardian_rel"
                        id="g_others"
                        label="Others"
                        value="3"
                        checked={guardianRelation === '3'}
                        onChange={(e) => setGuardianRelation(e.target.value)}
                      />
                    </div>

                    {guardianRelation === '3' && (
                      <div className="mt-3">
                        <div className="d-flex align-items-center flex-wrap gap-3 mb-3">
                          <div
                            className="d-flex align-items-center justify-content-center rounded bg-light text-secondary flex-shrink-0 overflow-hidden"
                            style={{
                              width: 80,
                              height: 80,
                              borderWidth: 1,
                              borderStyle: 'dashed',
                              borderColor: '#ced4da',
                            }}
                          >
                            {otherGuardianImgPreview ? (
                              <img
                                src={otherGuardianImgPreview}
                                alt="Guardian"
                                className="w-100 h-100 object-fit-cover"
                              />
                            ) : (
                              <i className="ti ti-photo-plus fs-4"></i>
                            )}
                          </div>
                          <div>
                            <div className="d-flex align-items-center gap-2 mb-2">
                              <label
                                className="btn btn-outline-primary btn-sm mb-0"
                                style={{ cursor: 'pointer' }}
                              >
                                <i className="ti ti-upload me-1"></i>
                                Upload
                                <input
                                  type="file"
                                  className="d-none"
                                  accept="image/*"
                                  onChange={(e) =>
                                    handleImageUpload(
                                      e,
                                      setOtherGuardianImgFile,
                                      setOtherGuardianImgPreview
                                    )
                                  }
                                />
                              </label>
                              <Button
                                type="button"
                                variant="outline-secondary"
                                size="sm"
                                onClick={() =>
                                  removeImage(
                                    setOtherGuardianImgFile,
                                    setOtherGuardianImgPreview
                                  )
                                }
                              >
                                Remove
                              </Button>
                            </div>
                            <small className="text-muted d-block">
                              Format: JPG, PNG, WEBP
                            </small>
                          </div>
                        </div>

                        <Row className="g-3">
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                First Name <span className="text-danger">*</span>
                              </Form.Label>
                              <Form.Control
                                type="text"
                                isInvalid={Boolean(errors.other_guardian_first_name)}
                                value={otherGuardianInfo.first_name}
                                onChange={(e) => {
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    first_name: e.target.value,
                                  }));
                                  clearError('other_guardian_first_name');
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                Last Name <span className="text-danger">*</span>
                              </Form.Label>
                              <Form.Control
                                type="text"
                                isInvalid={Boolean(errors.other_guardian_last_name)}
                                value={otherGuardianInfo.last_name}
                                onChange={(e) => {
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    last_name: e.target.value,
                                  }));
                                  clearError('other_guardian_last_name');
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                Phone Number <span className="text-danger">*</span>
                              </Form.Label>
                              <Form.Control
                                type="number"
                                isInvalid={Boolean(errors.other_guardian_phone)}
                                value={otherGuardianInfo.phone}
                                onChange={(e) => {
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    phone: e.target.value,
                                  }));
                                  clearError('other_guardian_phone');
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                Email <span className="text-danger">*</span>
                              </Form.Label>
                              <Form.Control
                                type="email"
                                isInvalid={Boolean(errors.other_guardian_email)}
                                value={otherGuardianInfo.email}
                                onChange={(e) => {
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    email: e.target.value,
                                  }));
                                  clearError('other_guardian_email');
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                Occupation <span className="text-danger">*</span>
                              </Form.Label>
                              <Form.Control
                                type="text"
                                isInvalid={Boolean(errors.other_guardian_occupation)}
                                value={otherGuardianInfo.occupation}
                                onChange={(e) => {
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    occupation: e.target.value,
                                  }));
                                  clearError('other_guardian_occupation');
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">Relation</Form.Label>
                              <Form.Control
                                type="text"
                                placeholder="Uncle / Local Guardian"
                                value={otherGuardianInfo.relation}
                                onChange={(e) =>
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    relation: e.target.value,
                                  }))
                                }
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                Country <span className="text-danger">*</span>
                              </Form.Label>
                              <AppSelect
                                id="guardian-country-select"
                                options={countryOptions}
                                value={findSelectedOption(
                                  countryOptions,
                                  otherGuardianInfo.country
                                )}
                                placeholder="Select Country"
                                isInvalid={Boolean(errors.other_guardian_country)}
                                className={errors.other_guardian_country ? 'is-invalid' : ''}
                                onChange={(opt) => {
                                  const cid = opt?.value || '';
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    country: cid,
                                    state: '',
                                    city: '',
                                  }));
                                  setOtherGuardianCities([]);
                                  clearError('other_guardian_country');
                                  fetchStates(cid, setOtherGuardianStates);
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                State <span className="text-danger">*</span>
                              </Form.Label>
                              <AppSelect
                                id="guardian-state-select"
                                options={otherGuardianStateOptions}
                                value={findSelectedOption(
                                  otherGuardianStateOptions,
                                  otherGuardianInfo.state
                                )}
                                placeholder={
                                  otherGuardianInfo.country
                                    ? 'Select State'
                                    : 'Select Country first'
                                }
                                isDisabled={!otherGuardianInfo.country}
                                isInvalid={Boolean(errors.other_guardian_state)}
                                className={errors.other_guardian_state ? 'is-invalid' : ''}
                                onChange={(opt) => {
                                  const sid = opt?.value || '';
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    state: sid,
                                    city: '',
                                  }));
                                  clearError('other_guardian_state');
                                  fetchCities(sid, setOtherGuardianCities);
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                City <span className="text-danger">*</span>
                              </Form.Label>
                              <AppSelect
                                id="guardian-city-select"
                                options={otherGuardianCityOptions}
                                value={findSelectedOption(
                                  otherGuardianCityOptions,
                                  otherGuardianInfo.city
                                )}
                                placeholder={
                                  otherGuardianInfo.state
                                    ? 'Select City'
                                    : 'Select State first'
                                }
                                isDisabled={!otherGuardianInfo.state}
                                isInvalid={Boolean(errors.other_guardian_city)}
                                className={errors.other_guardian_city ? 'is-invalid' : ''}
                                onChange={(opt) => {
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    city: opt?.value || '',
                                  }));
                                  clearError('other_guardian_city');
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                Postal Code <span className="text-danger">*</span>
                              </Form.Label>
                              <Form.Control
                                type="text"
                                isInvalid={Boolean(errors.other_guardian_postal_code)}
                                value={otherGuardianInfo.postal_code}
                                onChange={(e) => {
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    postal_code: e.target.value,
                                  }));
                                  clearError('other_guardian_postal_code');
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                Address 1 <span className="text-danger">*</span>
                              </Form.Label>
                              <Form.Control
                                type="text"
                                isInvalid={Boolean(errors.other_guardian_address_1)}
                                value={otherGuardianInfo.address_1}
                                onChange={(e) => {
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    address_1: e.target.value,
                                  }));
                                  clearError('other_guardian_address_1');
                                }}
                              />
                            </Form.Group>
                          </Col>
                          <Col lg={3} md={6}>
                            <Form.Group>
                              <Form.Label className="fw-semibold">
                                Address 2 (Optional)
                              </Form.Label>
                              <Form.Control
                                type="text"
                                value={otherGuardianInfo.address_2}
                                onChange={(e) =>
                                  setOtherGuardianInfo((prev) => ({
                                    ...prev,
                                    address_2: e.target.value,
                                  }))
                                }
                              />
                            </Form.Group>
                          </Col>
                        </Row>
                      </div>
                    )}
                  </div>
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="secondary" onClick={handlePrevTab}>
                    Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNextTab}>
                    Next
                  </Button>
                </Card.Footer>
              </Card>
            )}

            {/* TAB 3: Siblings */}
            {activeTab === 'siblings' && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Siblings
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <div className="mb-4">
                    <Form.Label className="fw-bold d-block mb-2">Sibling Info</Form.Label>
                    <div className="d-flex align-items-center flex-wrap gap-3">
                      <span>Is Sibling studying in same school?</span>
                      <Form.Check
                        inline
                        type="radio"
                        name="sibling_radio"
                        id="sib_yes"
                        label="Yes"
                        value="1"
                        checked={hasSibling === '1'}
                        onChange={(e) => setHasSibling(e.target.value)}
                      />
                      <Form.Check
                        inline
                        type="radio"
                        name="sibling_radio"
                        id="sib_no"
                        label="No"
                        value="0"
                        checked={hasSibling === '0'}
                        onChange={(e) => {
                          setHasSibling(e.target.value);
                          setSiblings([]);
                          setSiblingSearchText('');
                          setSiblingSearchResults([]);
                          setHasSearchedSibling(false);
                        }}
                      />
                    </div>
                  </div>

                  {hasSibling === '1' && (
                    <div>
                      {/* Search & Link Enrolled Student in Same Branch */}
                      <div className="border rounded p-3 mb-4 bg-light">
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                          <Form.Label className="fw-bold mb-0">
                            Link Enrolled Student (Same Branch)
                          </Form.Label>
                          <small className="text-muted">
                            Linking an enrolled student automatically reflects on both student profiles.
                          </small>
                        </div>

                        <Row className="g-2 align-items-center">
                          <Col md={8} lg={9}>
                            <Form.Control
                              type="text"
                              value={siblingSearchText}
                              onChange={(e) => setSiblingSearchText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSearchSibling();
                                }
                              }}
                              placeholder="Search active student in this branch by name, admission no, or roll no..."
                            />
                          </Col>
                          <Col md={4} lg={3} className="d-flex gap-2">
                            <Button
                              type="button"
                              variant="primary"
                              className="flex-grow-1"
                              disabled={isSearchingSibling}
                              onClick={handleSearchSibling}
                            >
                              {isSearchingSibling ? (
                                <>
                                  <Spinner animation="border" size="sm" className="me-1" />
                                  Searching...
                                </>
                              ) : (
                                <>
                                  <i className="ti ti-search me-1"></i>Search
                                </>
                              )}
                            </Button>
                            {hasSearchedSibling && (
                              <Button
                                type="button"
                                variant="outline-secondary"
                                onClick={() => {
                                  setSiblingSearchText('');
                                  setSiblingSearchResults([]);
                                  setHasSearchedSibling(false);
                                }}
                              >
                                Clear
                              </Button>
                            )}
                          </Col>
                        </Row>

                        {siblingSearchResults.length > 0 && (
                          <Table
                            bordered
                            hover
                            responsive
                            size="sm"
                            className="align-middle text-nowrap mt-3 mb-0 bg-white"
                          >
                            <thead className="table-light">
                              <tr>
                                <th>Student</th>
                                <th>Admission No</th>
                                <th>Class &amp; Section</th>
                                <th>Roll No</th>
                                <th className="text-end">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {siblingSearchResults.map((stu) => {
                                const isAlreadyLinked = siblings.some(
                                  (s) =>
                                    s.is_linked && Number(s.sibling_student_id) === Number(stu.id)
                                );
                                return (
                                  <tr key={stu.id}>
                                    <td>
                                      <div className="d-flex align-items-center gap-2">
                                        <Avatar
                                          src={stu.picture}
                                          name={stu.full_name}
                                          size={30}
                                          rounded={true}
                                        />
                                        <span className="fw-semibold text-dark">
                                          {stu.full_name}
                                        </span>
                                      </div>
                                    </td>
                                    <td>{stu.admission_number || 'N/A'}</td>
                                    <td>
                                      {stu.class_name || '-'}
                                      {stu.section_name ? ` (${stu.section_name})` : ''}
                                    </td>
                                    <td>{stu.roll_number || '-'}</td>
                                    <td className="text-end">
                                      {isAlreadyLinked ? (
                                        <Badge
                                          bg="success-subtle"
                                          text="success"
                                          className="border border-success-subtle px-2 py-1"
                                        >
                                          Linked
                                        </Badge>
                                      ) : (
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline-primary"
                                          onClick={() => handleLinkSibling(stu)}
                                        >
                                          Link Sibling
                                        </Button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </Table>
                        )}

                        {hasSearchedSibling && !isSearchingSibling && siblingSearchResults.length === 0 && (
                          <div className="text-muted small mt-2">
                            No active enrolled students matched your search in this branch. You can add a manual entry below.
                          </div>
                        )}
                      </div>

                      {/* Added Siblings List (Linked Enrolled + Manual Entries) */}
                      {siblings.length > 0 && (
                        <div className="mb-3">
                          <Form.Label className="fw-bold d-block mb-2">
                            Added Siblings ({siblings.length})
                          </Form.Label>
                          {siblings.map((s) => {
                            if (s.is_linked) {
                              return (
                                <div
                                  key={s.id}
                                  className="border rounded p-3 mb-2 bg-white d-flex align-items-center justify-content-between flex-wrap gap-2"
                                >
                                  <div className="d-flex align-items-center gap-3">
                                    <Avatar
                                      src={s.picture}
                                      name={s.student_name}
                                      size={40}
                                      rounded={true}
                                    />
                                    <div>
                                      <div className="d-flex align-items-center gap-2 flex-wrap">
                                        <span className="fw-bold text-dark">{s.student_name}</span>
                                        <Badge
                                          bg="primary-subtle"
                                          text="primary"
                                          className="border border-primary-subtle"
                                        >
                                          Enrolled Student
                                        </Badge>
                                      </div>
                                      <small className="text-muted">
                                        Adm: {s.admission_number || 'N/A'} | Class:{' '}
                                        {s.class_name || '-'}
                                        {s.section_name ? ` (${s.section_name})` : ''}
                                        {s.roll_number ? ` | Roll: ${s.roll_number}` : ''}
                                      </small>
                                    </div>
                                  </div>
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    onClick={() => removeSiblingRow(s.id)}
                                  >
                                    Remove
                                  </Button>
                                </div>
                              );
                            }

                            const sibSectionOptions = (siblingSectionsMap[s.id] || []).map(
                              (sec) => ({
                                value: String(sec.id),
                                label: sec.section_name,
                              })
                            );
                            const nameHasError = Boolean(errors[`sibling_name_${s.id}`]);

                            return (
                              <div key={s.id} className="border rounded p-3 mb-3 bg-light">
                                <div className="d-flex align-items-center justify-content-between mb-2">
                                  <Badge
                                    bg="secondary-subtle"
                                    text="secondary"
                                    className="border border-secondary-subtle"
                                  >
                                    Manual Entry
                                  </Badge>
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    size="sm"
                                    onClick={() => removeSiblingRow(s.id)}
                                  >
                                    Remove
                                  </Button>
                                </div>
                                <Row className="g-3 align-items-end">
                                  <Col md={4}>
                                    <Form.Group>
                                      <Form.Label className="fw-semibold">
                                        Sibling Student Name <span className="text-danger">*</span>
                                      </Form.Label>
                                      <Form.Control
                                        type="text"
                                        value={s.student_name}
                                        isInvalid={nameHasError}
                                        onChange={(e) =>
                                          updateSiblingRow(s.id, 'student_name', e.target.value)
                                        }
                                        placeholder="Enter Name"
                                      />
                                    </Form.Group>
                                  </Col>
                                  <Col md={3}>
                                    <Form.Group>
                                      <Form.Label className="fw-semibold">Class</Form.Label>
                                      <AppSelect
                                        id={`sibling-class-${s.id}`}
                                        options={classOptions}
                                        value={findSelectedOption(classOptions, s.class_id)}
                                        placeholder="Select Class"
                                        isClearable
                                        onChange={(opt) =>
                                          handleSiblingClassChange(s.id, opt?.value || '')
                                        }
                                      />
                                    </Form.Group>
                                  </Col>
                                  <Col md={3}>
                                    <Form.Group>
                                      <Form.Label className="fw-semibold">Section</Form.Label>
                                      <AppSelect
                                        id={`sibling-section-${s.id}`}
                                        options={sibSectionOptions}
                                        value={findSelectedOption(sibSectionOptions, s.section_id)}
                                        placeholder={s.class_id ? 'Select Section' : 'Select Class'}
                                        isDisabled={!s.class_id}
                                        isClearable
                                        onChange={(opt) =>
                                          updateSiblingRow(s.id, 'section_id', opt?.value || '')
                                        }
                                      />
                                    </Form.Group>
                                  </Col>
                                  <Col md={2}>
                                    <Form.Group>
                                      <Form.Label className="fw-semibold">Roll Number</Form.Label>
                                      <Form.Control
                                        type="text"
                                        value={s.roll_number}
                                        onChange={(e) =>
                                          updateSiblingRow(s.id, 'roll_number', e.target.value)
                                        }
                                        placeholder="Roll No"
                                      />
                                    </Form.Group>
                                  </Col>
                                </Row>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <Button
                        type="button"
                        variant="outline-primary"
                        className="d-inline-flex align-items-center"
                        onClick={addSiblingRow}
                      >
                        <i className="ti ti-circle-plus me-2"></i>Add Manual Sibling
                      </Button>
                    </div>
                  )}
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="secondary" onClick={handlePrevTab}>
                    Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNextTab}>
                    Next
                  </Button>
                </Card.Footer>
              </Card>
            )}

            {/* TAB 4: Address */}
            {activeTab === 'address' && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Address
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <h5 className="mb-3 fw-bold">Current Address</h5>
                  <Row className="g-3">
                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Country <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="current-country-select"
                          options={countryOptions}
                          value={findSelectedOption(countryOptions, currentAddress.current_country)}
                          placeholder="Select Country"
                          isInvalid={Boolean(errors.current_country)}
                          className={errors.current_country ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            const cid = opt?.value || '';
                            setCurrentAddress((prev) => ({
                              ...prev,
                              current_country: cid,
                              current_state: '',
                              current_city: '',
                            }));
                            setCurrentCities([]);
                            clearError('current_country');
                            fetchStates(cid, setCurrentStates);
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          State <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="current-state-select"
                          options={currentStateOptions}
                          value={findSelectedOption(
                            currentStateOptions,
                            currentAddress.current_state
                          )}
                          placeholder={
                            currentAddress.current_country ? 'Select State' : 'Select Country first'
                          }
                          isDisabled={!currentAddress.current_country}
                          isInvalid={Boolean(errors.current_state)}
                          className={errors.current_state ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            const sid = opt?.value || '';
                            setCurrentAddress((prev) => ({
                              ...prev,
                              current_state: sid,
                              current_city: '',
                            }));
                            clearError('current_state');
                            fetchCities(sid, setCurrentCities);
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          City <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="current-city-select"
                          options={currentCityOptions}
                          value={findSelectedOption(
                            currentCityOptions,
                            currentAddress.current_city
                          )}
                          placeholder={
                            currentAddress.current_state ? 'Select City' : 'Select State first'
                          }
                          isDisabled={!currentAddress.current_state}
                          isInvalid={Boolean(errors.current_city)}
                          className={errors.current_city ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            setCurrentAddress((prev) => ({
                              ...prev,
                              current_city: opt?.value || '',
                            }));
                            clearError('current_city');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Postal Code <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          isInvalid={Boolean(errors.current_postal_code)}
                          value={currentAddress.current_postal_code}
                          onChange={(e) => {
                            setCurrentAddress((prev) => ({
                              ...prev,
                              current_postal_code: e.target.value,
                            }));
                            clearError('current_postal_code');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">
                          Address 1 <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          isInvalid={Boolean(errors.current_address_1)}
                          value={currentAddress.current_address_1}
                          onChange={(e) => {
                            setCurrentAddress((prev) => ({
                              ...prev,
                              current_address_1: e.target.value,
                            }));
                            clearError('current_address_1');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Address 2 (Optional)</Form.Label>
                        <Form.Control
                          type="text"
                          value={currentAddress.current_address_2}
                          onChange={(e) =>
                            setCurrentAddress((prev) => ({
                              ...prev,
                              current_address_2: e.target.value,
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col md={12}>
                      <Form.Label className="fw-semibold d-block">
                        Is Permanent Address same as Current Address?
                      </Form.Label>
                      <div className="d-flex align-items-center gap-3">
                        <Form.Check
                          inline
                          type="radio"
                          name="same_perm"
                          id="same_yes"
                          label="Yes"
                          checked={samePermanent === true}
                          onChange={() => setSamePermanent(true)}
                        />
                        <Form.Check
                          inline
                          type="radio"
                          name="same_perm"
                          id="same_no"
                          label="No"
                          checked={samePermanent === false}
                          onChange={() => setSamePermanent(false)}
                        />
                      </div>
                    </Col>
                  </Row>

                  {!samePermanent && (
                    <div className="border-top pt-4 mt-4">
                      <h5 className="mb-3 fw-bold">Permanent Address</h5>
                      <Row className="g-3">
                        <Col xl={3} md={6}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">
                              Country <span className="text-danger">*</span>
                            </Form.Label>
                            <AppSelect
                              id="permanent-country-select"
                              options={countryOptions}
                              value={findSelectedOption(
                                countryOptions,
                                permanentAddress.permanent_country
                              )}
                              placeholder="Select Country"
                              isInvalid={Boolean(errors.permanent_country)}
                              className={errors.permanent_country ? 'is-invalid' : ''}
                              onChange={(opt) => {
                                const cid = opt?.value || '';
                                setPermanentAddress((prev) => ({
                                  ...prev,
                                  permanent_country: cid,
                                  permanent_state: '',
                                  permanent_city: '',
                                }));
                                setPermanentCities([]);
                                clearError('permanent_country');
                                fetchStates(cid, setPermanentStates);
                              }}
                            />
                          </Form.Group>
                        </Col>

                        <Col xl={3} md={6}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">
                              State <span className="text-danger">*</span>
                            </Form.Label>
                            <AppSelect
                              id="permanent-state-select"
                              options={permanentStateOptions}
                              value={findSelectedOption(
                                permanentStateOptions,
                                permanentAddress.permanent_state
                              )}
                              placeholder={
                                permanentAddress.permanent_country
                                  ? 'Select State'
                                  : 'Select Country first'
                              }
                              isDisabled={!permanentAddress.permanent_country}
                              isInvalid={Boolean(errors.permanent_state)}
                              className={errors.permanent_state ? 'is-invalid' : ''}
                              onChange={(opt) => {
                                const sid = opt?.value || '';
                                setPermanentAddress((prev) => ({
                                  ...prev,
                                  permanent_state: sid,
                                  permanent_city: '',
                                }));
                                clearError('permanent_state');
                                fetchCities(sid, setPermanentCities);
                              }}
                            />
                          </Form.Group>
                        </Col>

                        <Col xl={3} md={6}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">
                              City <span className="text-danger">*</span>
                            </Form.Label>
                            <AppSelect
                              id="permanent-city-select"
                              options={permanentCityOptions}
                              value={findSelectedOption(
                                permanentCityOptions,
                                permanentAddress.permanent_city
                              )}
                              placeholder={
                                permanentAddress.permanent_state
                                  ? 'Select City'
                                  : 'Select State first'
                              }
                              isDisabled={!permanentAddress.permanent_state}
                              isInvalid={Boolean(errors.permanent_city)}
                              className={errors.permanent_city ? 'is-invalid' : ''}
                              onChange={(opt) => {
                                setPermanentAddress((prev) => ({
                                  ...prev,
                                  permanent_city: opt?.value || '',
                                }));
                                clearError('permanent_city');
                              }}
                            />
                          </Form.Group>
                        </Col>

                        <Col lg={3} md={6}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">
                              Postal Code <span className="text-danger">*</span>
                            </Form.Label>
                            <Form.Control
                              type="text"
                              isInvalid={Boolean(errors.permanent_postal_code)}
                              value={permanentAddress.permanent_postal_code}
                              onChange={(e) => {
                                setPermanentAddress((prev) => ({
                                  ...prev,
                                  permanent_postal_code: e.target.value,
                                }));
                                clearError('permanent_postal_code');
                              }}
                            />
                          </Form.Group>
                        </Col>

                        <Col lg={3} md={6}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">
                              Address 1 <span className="text-danger">*</span>
                            </Form.Label>
                            <Form.Control
                              type="text"
                              isInvalid={Boolean(errors.permanent_address_1)}
                              value={permanentAddress.permanent_address_1}
                              onChange={(e) => {
                                setPermanentAddress((prev) => ({
                                  ...prev,
                                  permanent_address_1: e.target.value,
                                }));
                                clearError('permanent_address_1');
                              }}
                            />
                          </Form.Group>
                        </Col>

                        <Col lg={3} md={6}>
                          <Form.Group>
                            <Form.Label className="fw-semibold">Address 2 (Optional)</Form.Label>
                            <Form.Control
                              type="text"
                              value={permanentAddress.permanent_address_2}
                              onChange={(e) =>
                                setPermanentAddress((prev) => ({
                                  ...prev,
                                  permanent_address_2: e.target.value,
                                }))
                              }
                            />
                          </Form.Group>
                        </Col>
                      </Row>
                    </div>
                  )}
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="secondary" onClick={handlePrevTab}>
                    Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNextTab}>
                    Next
                  </Button>
                </Card.Footer>
              </Card>
            )}

            {/* TAB 5: Transport Information */}
            {activeTab === 'transport' && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Transport Information
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3 mb-3">
                    <Col lg={4} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-bold">
                          Transport Required? <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="transport-required-select"
                          options={yesNoOptions}
                          value={findSelectedOption(yesNoOptions, transportRequired)}
                          isSearchable={false}
                          isClearable={false}
                          onChange={(opt) => setTransportRequired(opt?.value || '0')}
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  {transportRequired === '1' && (
                    <Row className="g-3">
                      <Col lg={4} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Route <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="transport-route-select"
                            options={transportRouteOptions}
                            value={findSelectedOption(transportRouteOptions, transportInfo.route)}
                            placeholder="Select Route"
                            isInvalid={Boolean(errors.transport_route)}
                            className={errors.transport_route ? 'is-invalid' : ''}
                            onChange={(opt) => {
                              setTransportInfo((prev) => ({
                                ...prev,
                                route: opt?.value || '',
                              }));
                              clearError('transport_route');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={4} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">Pickup Point</Form.Label>
                          <Form.Control
                            type="text"
                            value={transportInfo.pickup_point}
                            onChange={(e) =>
                              setTransportInfo((prev) => ({
                                ...prev,
                                pickup_point: e.target.value,
                              }))
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col lg={4} md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">Drop Point</Form.Label>
                          <Form.Control
                            type="text"
                            value={transportInfo.drop_point}
                            onChange={(e) =>
                              setTransportInfo((prev) => ({
                                ...prev,
                                drop_point: e.target.value,
                              }))
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  )}
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="secondary" onClick={handlePrevTab}>
                    Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNextTab}>
                    Next
                  </Button>
                </Card.Footer>
              </Card>
            )}

            {/* TAB 6: Hostel Information */}
            {activeTab === 'hostel' && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Hostel Information
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3 mb-3">
                    <Col md={4}>
                      <Form.Group>
                        <Form.Label className="fw-bold">
                          Hostel Required? <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="hostel-required-select"
                          options={yesNoOptions}
                          value={findSelectedOption(yesNoOptions, hostelRequired)}
                          isSearchable={false}
                          isClearable={false}
                          onChange={(opt) => setHostelRequired(opt?.value || '0')}
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  {hostelRequired === '1' && (
                    <Row className="g-3">
                      <Col md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">
                            Hostel <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="hostel-name-select"
                            options={hostelOptions}
                            value={findSelectedOption(hostelOptions, hostelInfo.hostel_name)}
                            placeholder="Select Hostel"
                            isInvalid={Boolean(errors.hostel_name)}
                            className={errors.hostel_name ? 'is-invalid' : ''}
                            onChange={(opt) => {
                              handleHostelChange(opt?.value || '');
                              clearError('hostel_name');
                            }}
                          />
                        </Form.Group>
                      </Col>
                      <Col md={6}>
                        <Form.Group>
                          <Form.Label className="fw-semibold">Room No</Form.Label>
                          <AppSelect
                            id="hostel-room-select"
                            options={hostelRoomOptions}
                            value={findSelectedOption(hostelRoomOptions, hostelInfo.hostel_room)}
                            placeholder={
                              hostelInfo.hostel_name ? 'Select Room' : 'Select Hostel first'
                            }
                            isDisabled={!hostelInfo.hostel_name}
                            onChange={(opt) =>
                              setHostelInfo((prev) => ({
                                ...prev,
                                hostel_room: opt?.value || '',
                              }))
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>
                  )}
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="secondary" onClick={handlePrevTab}>
                    Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNextTab}>
                    Next
                  </Button>
                </Card.Footer>
              </Card>
            )}

            {/* TAB 7: Documents */}
            {activeTab === 'documents' && (
              <Card className="shadow-sm mb-4" id="DocumentsTab">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Documents
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3 mb-3">
                    <Col lg={4} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Document Type</Form.Label>
                        <AppSelect
                          id="student-doc-type-select"
                          options={documentTypeOptions}
                          value={findSelectedOption(documentTypeOptions, docTypeInput)}
                          placeholder="Select Document Type"
                          isInvalid={Boolean(errors.doc_type)}
                          className={errors.doc_type ? 'is-invalid' : ''}
                          onChange={(opt) => {
                            setDocTypeInput(opt?.value || '');
                            clearError('doc_type');
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={6} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold mb-1">Attachment</Form.Label>
                        <small className="text-muted d-block mb-2">
                          Upload any supporting document or image
                        </small>
                        <div
                          className={`d-flex align-items-center flex-wrap gap-2 p-2 rounded ${
                            errors.doc_file ? 'border border-danger' : 'border'
                          }`}
                        >
                          <label
                            className="btn btn-outline-primary btn-sm mb-0"
                            style={{ cursor: 'pointer' }}
                          >
                            <i className="ti ti-file-upload me-1"></i>
                            Choose File
                            <input
                              type="file"
                              className="d-none"
                              onChange={(e) => {
                                const f = e.target.files[0];
                                if (f) {
                                  setDocFile(f);
                                  setDocFileName(f.name);
                                  clearError('doc_file');
                                  e.target.value = '';
                                }
                              }}
                            />
                          </label>
                          <small className="text-muted">{docFileName}</small>
                        </div>
                      </Form.Group>
                    </Col>
                  </Row>

                  <div className="border-top pt-3 mb-3">
                    <Button
                      type="button"
                      variant="primary"
                      className="d-inline-flex align-items-center"
                      onClick={handleAddDocument}
                    >
                      <i className="ti ti-circle-plus me-2"></i>Add
                    </Button>
                  </div>

                  <Table bordered hover responsive className="align-middle mb-0" id="docTable">
                    <thead className="table-light">
                      <tr>
                        <th>Document Type</th>
                        <th>File</th>
                        <th style={{ width: '100px' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {documentsList.length > 0 ? (
                        documentsList.map((doc) => {
                          const docTypeName =
                            doc.document_type_name ||
                            documentTypes.find(
                              (dt) => String(dt.id) === String(doc.document_type)
                            )?.document_type_name ||
                            'Document';
                          const fileUrl = doc.file
                            ? URL.createObjectURL(doc.file)
                            : doc.attachments
                            ? formatImageUrl(doc.attachments)
                            : null;

                          return (
                            <tr key={doc.id}>
                              <td>{docTypeName}</td>
                              <td>
                                {fileUrl ? (
                                  <a
                                    href={fileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-primary text-decoration-underline"
                                  >
                                    {doc.file_name || doc.attachments || 'View Document'}
                                  </a>
                                ) : (
                                  doc.file_name || doc.attachments || 'N/A'
                                )}
                              </td>
                              <td>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline-danger"
                                  onClick={() => removeDocument(doc.id)}
                                  title="Remove Document"
                                >
                                  <i className="ti ti-trash"></i>
                                </Button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={3} className="text-center text-muted py-3">
                            No documents added yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="secondary" onClick={handlePrevTab}>
                    Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNextTab}>
                    Next
                  </Button>
                </Card.Footer>
              </Card>
            )}

            {/* TAB 8: Medical History */}
            {activeTab === 'medical' && (
              <Card className="shadow-sm mb-4" id="MedicalHistoryTab">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Medical History
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3 mb-3">
                    <Col md={12}>
                      <Form.Label className="fw-semibold d-block">Medical Condition</Form.Label>
                      <div className="d-flex align-items-center flex-wrap gap-3">
                        <span className="text-muted">Medical Condition of a Student:</span>
                        <Form.Check
                          inline
                          type="radio"
                          name="med_condition"
                          id="good_condition"
                          label="Good"
                          value="1"
                          checked={medicalForm.medical_condition === '1'}
                          onChange={(e) =>
                            setMedicalForm((prev) => ({
                              ...prev,
                              medical_condition: e.target.value,
                            }))
                          }
                        />
                        <Form.Check
                          inline
                          type="radio"
                          name="med_condition"
                          id="bad_condition"
                          label="Bad"
                          value="2"
                          checked={medicalForm.medical_condition === '2'}
                          onChange={(e) =>
                            setMedicalForm((prev) => ({
                              ...prev,
                              medical_condition: e.target.value,
                            }))
                          }
                        />
                        <Form.Check
                          inline
                          type="radio"
                          name="med_condition"
                          id="others_condition"
                          label="Others"
                          value="3"
                          checked={medicalForm.medical_condition === '3'}
                          onChange={(e) =>
                            setMedicalForm((prev) => ({
                              ...prev,
                              medical_condition: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </Col>

                    <Col lg={3} md={6}>
                      <Form.Group className="mb-3">
                        <Form.Label className="fw-semibold">Date</Form.Label>
                        <InputGroup>
                          <InputGroup.Text>
                            <i className="ti ti-calendar"></i>
                          </InputGroup.Text>
                          <Form.Control
                            type="date"
                            value={medicalForm.medical_time}
                            onChange={(e) =>
                              setMedicalForm((prev) => ({
                                ...prev,
                                medical_time: e.target.value,
                              }))
                            }
                          />
                        </InputGroup>
                      </Form.Group>

                      <Form.Check
                        type="checkbox"
                        id="is_informed"
                        label="Informed"
                        checked={medicalForm.is_informed}
                        onChange={(e) =>
                          setMedicalForm((prev) => ({
                            ...prev,
                            is_informed: e.target.checked,
                          }))
                        }
                      />
                    </Col>

                    <Col lg={9} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Description</Form.Label>
                        <Form.Control
                          as="textarea"
                          rows={3}
                          isInvalid={Boolean(errors.medical_description)}
                          value={medicalForm.description}
                          onChange={(e) => {
                            setMedicalForm((prev) => ({ ...prev, description: e.target.value }));
                            clearError('medical_description');
                          }}
                          placeholder="Enter details..."
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  <div className="border-top pt-3 mb-3">
                    <Button
                      type="button"
                      variant="primary"
                      className="d-inline-flex align-items-center"
                      onClick={handleAddMedicalHistory}
                    >
                      <i className="ti ti-circle-plus me-2"></i>Add
                    </Button>
                  </div>

                  <Table bordered hover responsive className="align-middle mb-0" id="medicalTable">
                    <thead className="table-light">
                      <tr>
                        <th>Condition</th>
                        <th>Date</th>
                        <th>Informed</th>
                        <th>Description</th>
                        <th style={{ width: '100px' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {medicalHistoryList.length > 0 ? (
                        medicalHistoryList.map((m) => (
                          <tr key={m.id}>
                            <td>{m.condition_name}</td>
                            <td>{formatDateDMY(m.medical_time)}</td>
                            <td>{m.is_informed ? 'Yes' : 'No'}</td>
                            <td>{m.description}</td>
                            <td>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline-danger"
                                onClick={() => removeMedicalHistory(m.id)}
                                title="Remove Entry"
                              >
                                <i className="ti ti-trash"></i>
                              </Button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5} className="text-center text-muted py-3">
                            No medical history entries added yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="secondary" onClick={handlePrevTab}>
                    Prev
                  </Button>
                  <Button type="button" variant="primary" onClick={handleNextTab}>
                    Next
                  </Button>
                </Card.Footer>
              </Card>
            )}

            {/* TAB 9: Previous School Details */}
            {activeTab === 'previous' && (
              <Card className="shadow-sm mb-4">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Previous School Details
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3 mb-4">
                    <Col md={12}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">School Name</Form.Label>
                        <Form.Control
                          type="text"
                          value={prevSchoolInfo.previous_school_name}
                          onChange={(e) =>
                            setPrevSchoolInfo((prev) => ({
                              ...prev,
                              previous_school_name: e.target.value,
                            }))
                          }
                          placeholder="Previous School Name"
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  <h5 className="mb-3 fw-bold">Address</h5>
                  <Row className="g-3">
                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Country</Form.Label>
                        <AppSelect
                          id="prev-school-country-select"
                          options={countryOptions}
                          value={findSelectedOption(
                            countryOptions,
                            prevSchoolInfo.prev_school_country
                          )}
                          placeholder="Select Country"
                          onChange={(opt) => {
                            const cid = opt?.value || '';
                            setPrevSchoolInfo((prev) => ({
                              ...prev,
                              prev_school_country: cid,
                              prev_school_state: '',
                              prev_school_city: '',
                            }));
                            setPrevSchoolCities([]);
                            fetchStates(cid, setPrevSchoolStates);
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">State</Form.Label>
                        <AppSelect
                          id="prev-school-state-select"
                          options={prevSchoolStateOptions}
                          value={findSelectedOption(
                            prevSchoolStateOptions,
                            prevSchoolInfo.prev_school_state
                          )}
                          placeholder={
                            prevSchoolInfo.prev_school_country
                              ? 'Select State'
                              : 'Select Country first'
                          }
                          isDisabled={!prevSchoolInfo.prev_school_country}
                          onChange={(opt) => {
                            const sid = opt?.value || '';
                            setPrevSchoolInfo((prev) => ({
                              ...prev,
                              prev_school_state: sid,
                              prev_school_city: '',
                            }));
                            fetchCities(sid, setPrevSchoolCities);
                          }}
                        />
                      </Form.Group>
                    </Col>

                    <Col xl={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">City</Form.Label>
                        <AppSelect
                          id="prev-school-city-select"
                          options={prevSchoolCityOptions}
                          value={findSelectedOption(
                            prevSchoolCityOptions,
                            prevSchoolInfo.prev_school_city
                          )}
                          placeholder={
                            prevSchoolInfo.prev_school_state ? 'Select City' : 'Select State first'
                          }
                          isDisabled={!prevSchoolInfo.prev_school_state}
                          onChange={(opt) =>
                            setPrevSchoolInfo((prev) => ({
                              ...prev,
                              prev_school_city: opt?.value || '',
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Postal Code</Form.Label>
                        <Form.Control
                          type="text"
                          value={prevSchoolInfo.prev_school_postal_code}
                          onChange={(e) =>
                            setPrevSchoolInfo((prev) => ({
                              ...prev,
                              prev_school_postal_code: e.target.value,
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Address 1</Form.Label>
                        <Form.Control
                          type="text"
                          value={prevSchoolInfo.prev_school_address_1}
                          onChange={(e) =>
                            setPrevSchoolInfo((prev) => ({
                              ...prev,
                              prev_school_address_1: e.target.value,
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>

                    <Col lg={3} md={6}>
                      <Form.Group>
                        <Form.Label className="fw-semibold">Address 2 (Optional)</Form.Label>
                        <Form.Control
                          type="text"
                          value={prevSchoolInfo.prev_school_address_2}
                          onChange={(e) =>
                            setPrevSchoolInfo((prev) => ({
                              ...prev,
                              prev_school_address_2: e.target.value,
                            }))
                          }
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </Card.Body>
                <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
                  <Button type="button" variant="secondary" onClick={handlePrevTab}>
                    Prev
                  </Button>
                  <Button
                    type="submit"
                    variant="success"
                    className="d-inline-flex align-items-center"
                    disabled={submitting || isArchivedStudent}
                  >
                    {submitting ? (
                      <>
                        <Spinner animation="border" size="sm" className="me-2" />
                        {isEditMode ? 'Updating...' : 'Submitting...'}
                      </>
                    ) : isEditMode ? (
                      'Update Student'
                    ) : (
                      'Submit'
                    )}
                  </Button>
                </Card.Footer>
              </Card>
            )}
          </Form>
        </Col>
      </Row>
    </div>
  );
};

export default AddStudent;
