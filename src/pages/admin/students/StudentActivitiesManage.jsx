import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import apiClient from '../../../api/axios.config';
import {
  fetchStudentsApi,
  fetchStudentActivitiesListApi,
  addStudentActivityApi,
  updateStudentActivityApi,
  deleteStudentActivityApi,
} from '../../../api/adminStudent.api';
import { uploadFileApi } from '../../../api/upload.api';
import {
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
} from '../../../api/teacherAcademic.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import ImagePreviewModal from '../../../components/common/ImagePreviewModal';
import NoData from '../../../components/common/NoData';
import { confirmAction } from '../../../utils/confirmModal';
import { encodeParam } from '../../../utils/idHelper';
import { resolveImageUrl } from '../../../utils/url.util';
import maleUser from '../../../assets/male-user.png';
import femaleUser from '../../../assets/female-user.png';

const PAGE_SIZE = 20;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const getTodayStr = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatDisplayDate = (dateVal) => {
  if (!dateVal) return '-';
  const clean = String(dateVal).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts.map(Number);
    const dt = new Date(y, m - 1, d);
    if (!isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return clean;
};

const StudentActivitiesManage = () => {
  const location = useLocation();
  const isTeacherPortal = location.pathname.startsWith('/teacher');
  const basePath = isTeacherPortal ? '/teacher' : '/admin';

  // Tab: 'assign' (Add Activity) | 'history' (Activity History)
  const [activeTab, setActiveTab] = useState('assign');

  // Academic Dropdowns
  const [classes, setClasses] = useState([]);
  const [assignSections, setAssignSections] = useState([]);
  const [historySections, setHistorySections] = useState([]);
  const [loadingAssignSections, setLoadingAssignSections] = useState(false);
  const [loadingHistorySections, setLoadingHistorySections] = useState(false);

  // ================= TAB 1: ADD ACTIVITY STATE =================
  const [assignClassId, setAssignClassId] = useState('');
  const [assignSectionId, setAssignSectionId] = useState('');
  const [assignSearch, setAssignSearch] = useState('');
  const [activityDate, setActivityDate] = useState(getTodayStr);
  const [activityDescription, setActivityDescription] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [activityPhotoFile, setActivityPhotoFile] = useState(null);
  const [activityPhotoPreview, setActivityPhotoPreview] = useState('');
  const activityPhotoInputRef = useRef(null);
  const activityPhotoPreviewRef = useRef('');
  const [submitting, setSubmitting] = useState(false);

  // Infinite Scroll State for Student Roster
  const [rosterStudents, setRosterStudents] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [loadingMoreRoster, setLoadingMoreRoster] = useState(false);
  const [rosterPage, setRosterPage] = useState(1);
  const [hasMoreRoster, setHasMoreRoster] = useState(false);
  const [totalRosterStudents, setTotalRosterStudents] = useState(0);
  const rosterRequestIdRef = useRef(0);
  const loadingMoreRosterRef = useRef(false);
  const rosterScrollContainerRef = useRef(null);
  const rosterSentinelRef = useRef(null);
  const assignSearchTimeoutRef = useRef(null);

  // ================= TAB 2: ACTIVITY HISTORY STATE =================
  const [historyClassId, setHistoryClassId] = useState('');
  const [historySectionId, setHistorySectionId] = useState('');
  const [historyDate, setHistoryDate] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  // Infinite Scroll State for Activity History
  const [activitiesList, setActivitiesList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingMoreHistory, setLoadingMoreHistory] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [hasMoreHistory, setHasMoreHistory] = useState(false);
  const [totalHistoryRecords, setTotalHistoryRecords] = useState(0);
  const historyRequestIdRef = useRef(0);
  const loadingMoreHistoryRef = useRef(false);
  const historyScrollContainerRef = useRef(null);
  const historySentinelRef = useRef(null);
  const historySearchTimeoutRef = useRef(null);
  const activeTabRef = useRef(activeTab);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Edit Activity Modal State
  const [editingActivity, setEditingActivity] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPhotoFile, setEditPhotoFile] = useState(null);
  const [editPhotoPreview, setEditPhotoPreview] = useState('');
  const [editRemoveImage, setEditRemoveImage] = useState(false);
  const editPhotoInputRef = useRef(null);
  const editPhotoPreviewRef = useRef('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Full-size Photo Preview Modal State
  const [previewModal, setPreviewModal] = useState({
    show: false,
    imageUrl: '',
    title: 'Activity Photo',
    subtitle: '',
  });

  const getStudentAvatar = (student) => {
    const pic = student?.picture;
    const gender = student?.gender || student?.gender_name;
    const fallback = gender === 'Female' || gender === '2' ? femaleUser : maleUser;
    return resolveImageUrl(pic, fallback);
  };

  // Load Classes
  const loadClasses = useCallback(async () => {
    try {
      if (isTeacherPortal) {
        const res = await fetchTeacherClassesApi();
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.classes)
          ? res.data.classes
          : [];
        setClasses(list);
      } else {
        const res = await apiClient.get('/admin/academics/classes');
        const list = Array.isArray(res.data?.data) ? res.data.data : [];
        setClasses(list);
      }
    } catch (err) {
      console.error('Failed to load classes:', err);
    }
  }, [isTeacherPortal]);

  // Cleanup debounce timers & object URLs on unmount
  useEffect(() => {
    return () => {
      if (assignSearchTimeoutRef.current) clearTimeout(assignSearchTimeoutRef.current);
      if (historySearchTimeoutRef.current) clearTimeout(historySearchTimeoutRef.current);
      if (activityPhotoPreviewRef.current) {
        URL.revokeObjectURL(activityPhotoPreviewRef.current);
      }
      if (editPhotoPreviewRef.current) {
        URL.revokeObjectURL(editPhotoPreviewRef.current);
      }
    };
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  // Load Sections for Add Activity Tab
  useEffect(() => {
    if (!assignClassId) {
      setAssignSections([]);
      setAssignSectionId('');
      setLoadingAssignSections(false);
      return;
    }
    const loadSections = async () => {
      try {
        setLoadingAssignSections(true);
        if (isTeacherPortal) {
          const res = await fetchTeacherSectionsApi(assignClassId);
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.data?.sections)
            ? res.data.sections
            : [];
          setAssignSections(list);
        } else {
          const res = await apiClient.get('/admin/academics/sections', {
            params: { classId: assignClassId },
          });
          const list = Array.isArray(res.data?.data) ? res.data.data : [];
          setAssignSections(list);
        }
      } catch (err) {
        setAssignSections([]);
      } finally {
        setLoadingAssignSections(false);
      }
    };
    loadSections();
  }, [assignClassId, isTeacherPortal]);

  // Load Sections for History Tab
  useEffect(() => {
    if (!historyClassId) {
      setHistorySections([]);
      setHistorySectionId('');
      setLoadingHistorySections(false);
      return;
    }
    const loadSections = async () => {
      try {
        setLoadingHistorySections(true);
        if (isTeacherPortal) {
          const res = await fetchTeacherSectionsApi(historyClassId);
          const list = Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.data?.sections)
            ? res.data.sections
            : [];
          setHistorySections(list);
        } else {
          const res = await apiClient.get('/admin/academics/sections', {
            params: { classId: historyClassId },
          });
          const list = Array.isArray(res.data?.data) ? res.data.data : [];
          setHistorySections(list);
        }
      } catch (err) {
        setHistorySections([]);
      } finally {
        setLoadingHistorySections(false);
      }
    };
    loadSections();
  }, [historyClassId, isTeacherPortal]);

  // Fetch Student Roster Batch (Server-Side Infinite Scroll)
  const fetchRosterBatch = useCallback(
    async (pageToFetch = 1, isAppend = false, customFilters = null) => {
      if (isAppend) {
        if (loadingMoreRosterRef.current) return;
        loadingMoreRosterRef.current = true;
        setLoadingMoreRoster(true);
      } else {
        rosterRequestIdRef.current += 1;
        loadingMoreRosterRef.current = false;
        setLoadingMoreRoster(false);
        setHasMoreRoster(false);
        setLoadingRoster(true);
      }

      const activeReqId = rosterRequestIdRef.current;

      try {
        const activeClass =
          customFilters?.classId !== undefined ? customFilters.classId : assignClassId;
        const activeSection =
          customFilters?.sectionId !== undefined ? customFilters.sectionId : assignSectionId;
        const activeSearch =
          customFilters?.search !== undefined ? customFilters.search : assignSearch;

        const res = await fetchStudentsApi({
          page: pageToFetch,
          limit: PAGE_SIZE,
          classId: activeClass || '',
          sectionId: activeSection || '',
          search: (activeSearch || '').trim(),
          status: 1, // Protocol: 1 = Active students
        });

        // Ignore stale out-of-order responses from previous filter selections
        if (activeReqId !== rosterRequestIdRef.current) return;

        const list = Array.isArray(res?.data?.students)
          ? res.data.students
          : Array.isArray(res?.students)
          ? res.students
          : Array.isArray(res?.data)
          ? res.data
          : [];

        const pagination = res?.data?.pagination || res?.pagination;
        const resolvedPage = pagination?.page ? Number(pagination.page) : pageToFetch;
        const resolvedTotal =
          pagination?.total !== undefined ? Number(pagination.total) : list.length;
        const resolvedTotalPages = pagination?.totalPages
          ? Number(pagination.totalPages)
          : Math.max(1, Math.ceil(resolvedTotal / PAGE_SIZE));

        if (isAppend) {
          setRosterStudents((prev) => {
            const existingIds = new Set(prev.map((s) => Number(s.id)));
            const uniqueNew = list.filter((s) => !existingIds.has(Number(s.id)));
            return [...prev, ...uniqueNew];
          });
        } else {
          setRosterStudents(list);
          if (rosterScrollContainerRef.current) {
            rosterScrollContainerRef.current.scrollTop = 0;
          }
        }

        setRosterPage(resolvedPage);
        setTotalRosterStudents(resolvedTotal);
        setHasMoreRoster(resolvedPage < resolvedTotalPages && list.length > 0);
      } catch (err) {
        if (activeReqId !== rosterRequestIdRef.current) return;
        console.error('Failed to load student batch:', err);
        if (!isAppend) {
          setRosterStudents([]);
          setTotalRosterStudents(0);
          setHasMoreRoster(false);
        }
        toast.error('Failed to load students.');
      } finally {
        if (activeReqId === rosterRequestIdRef.current) {
          if (isAppend) {
            loadingMoreRosterRef.current = false;
            setLoadingMoreRoster(false);
          } else {
            setLoadingRoster(false);
          }
        }
      }
    },
    [assignClassId, assignSectionId, assignSearch]
  );

  const fetchRosterBatchRef = useRef(fetchRosterBatch);
  useEffect(() => {
    fetchRosterBatchRef.current = fetchRosterBatch;
  }, [fetchRosterBatch]);

  // Initial Roster Load on Tab Switch
  useEffect(() => {
    if (activeTab === 'assign') {
      fetchRosterBatchRef.current(1, false);
    }
  }, [activeTab]);

  const loadMoreRoster = useCallback(() => {
    if (loadingRoster || loadingMoreRosterRef.current || !hasMoreRoster) return;
    fetchRosterBatch(rosterPage + 1, true);
  }, [loadingRoster, hasMoreRoster, rosterPage, fetchRosterBatch]);

  // IntersectionObserver on scrollable container for Student Roster Infinite Scroll
  useEffect(() => {
    if (activeTab !== 'assign') return;
    const rootEl = rosterScrollContainerRef.current;
    const sentinelEl = rosterSentinelRef.current;
    if (!rootEl || !sentinelEl || !hasMoreRoster || loadingRoster) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreRoster();
        }
      },
      {
        root: rootEl,
        rootMargin: '120px',
        threshold: 0,
      }
    );

    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [activeTab, hasMoreRoster, loadingRoster, loadMoreRoster, rosterStudents.length]);

  const handleRosterTableScroll = useCallback(
    (e) => {
      if (loadingRoster || loadingMoreRosterRef.current || !hasMoreRoster) return;
      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
      if (scrollHeight - scrollTop - clientHeight <= 120) {
        loadMoreRoster();
      }
    },
    [loadingRoster, hasMoreRoster, loadMoreRoster]
  );

  // Filter Handlers for Add Activity Tab
  const handleAssignClassChange = (val) => {
    setAssignClassId(val);
    setAssignSectionId('');
    setSelectedStudent(null);
    fetchRosterBatch(1, false, { classId: val, sectionId: '' });
  };

  const handleAssignSectionChange = (val) => {
    setAssignSectionId(val);
    setSelectedStudent(null);
    fetchRosterBatch(1, false, { sectionId: val });
  };

  const handleAssignSearchChange = (e) => {
    const val = e.target.value;
    setAssignSearch(val);
    if (assignSearchTimeoutRef.current) clearTimeout(assignSearchTimeoutRef.current);
    assignSearchTimeoutRef.current = setTimeout(() => {
      fetchRosterBatch(1, false, { search: val });
    }, 350);
  };

  const clearActivityPhoto = () => {
    if (activityPhotoPreviewRef.current) {
      URL.revokeObjectURL(activityPhotoPreviewRef.current);
      activityPhotoPreviewRef.current = '';
    }
    setActivityPhotoFile(null);
    setActivityPhotoPreview('');
    if (activityPhotoInputRef.current) {
      activityPhotoInputRef.current.value = '';
    }
  };

  const handleActivityPhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.warning('Please select a valid image file (JPG, PNG, WEBP, or GIF).');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.warning('Activity photo must be 10 MB or smaller.');
      e.target.value = '';
      return;
    }

    if (activityPhotoPreviewRef.current) {
      URL.revokeObjectURL(activityPhotoPreviewRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    activityPhotoPreviewRef.current = nextUrl;
    setActivityPhotoFile(file);
    setActivityPhotoPreview(nextUrl);
  };

  // Save Single Student Activity (upload photo only on submit -> zero orphan uploads)
  const handleSaveActivity = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (!selectedStudent?.id) {
      toast.warning('Please select a student from the list.');
      return;
    }
    if (!activityDate) {
      toast.warning('Please select an activity date.');
      return;
    }
    if (!activityDescription.trim()) {
      toast.warning('Please enter an activity description.');
      return;
    }

    try {
      setSubmitting(true);
      let uploadedImagePath = null;

      if (activityPhotoFile) {
        const uploadRes = await uploadFileApi(activityPhotoFile, 'student_activities');
        uploadedImagePath = uploadRes?.data?.file_path || uploadRes?.file_path || '';
        if (!uploadedImagePath) {
          throw new Error('Failed to upload activity photo.');
        }
      }

      const res = await addStudentActivityApi(selectedStudent.id, {
        date: activityDate,
        activity_description: activityDescription.trim(),
        activity_image: uploadedImagePath,
        notify_parents: true,
      });

      if (res?.success) {
        toast.success(res.message || 'Activity added successfully!');
        setActivityDescription('');
        setSelectedStudent(null);
        clearActivityPhoto();
      } else {
        toast.error(res?.message || 'Failed to add student activity.');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Failed to add student activity.');
    } finally {
      setSubmitting(false);
    }
  };

  // Fetch Activity History Batch (Server-Side Infinite Scroll)
  const fetchHistoryBatch = useCallback(
    async (pageToFetch = 1, isAppend = false, customFilters = null) => {
      if (isAppend) {
        if (loadingMoreHistoryRef.current) return;
        loadingMoreHistoryRef.current = true;
        setLoadingMoreHistory(true);
      } else {
        historyRequestIdRef.current += 1;
        loadingMoreHistoryRef.current = false;
        setLoadingMoreHistory(false);
        setHasMoreHistory(false);
        setLoadingHistory(true);
      }

      const activeReqId = historyRequestIdRef.current;

      try {
        const activeClass =
          customFilters?.classId !== undefined ? customFilters.classId : historyClassId;
        const activeSection =
          customFilters?.sectionId !== undefined ? customFilters.sectionId : historySectionId;
        const activeDate =
          customFilters?.date !== undefined ? customFilters.date : historyDate;
        const activeSearch =
          customFilters?.search !== undefined ? customFilters.search : historySearch;

        const res = await fetchStudentActivitiesListApi({
          page: pageToFetch,
          limit: PAGE_SIZE,
          classId: activeClass,
          sectionId: activeSection,
          date: activeDate,
          search: (activeSearch || '').trim(),
        });

        // Ignore stale out-of-order responses from previous filter selections
        if (activeReqId !== historyRequestIdRef.current) return;

        const data = res?.data || {};
        const list = Array.isArray(data.activities) ? data.activities : [];
        const pagination = data.pagination;
        const resolvedPage = pagination?.page ? Number(pagination.page) : pageToFetch;
        const resolvedTotal =
          pagination?.total !== undefined ? Number(pagination.total) : list.length;
        const resolvedTotalPages = pagination?.totalPages
          ? Number(pagination.totalPages)
          : Math.max(1, Math.ceil(resolvedTotal / PAGE_SIZE));

        if (isAppend) {
          setActivitiesList((prev) => {
            const existingIds = new Set(prev.map((a) => Number(a.id)));
            const uniqueNew = list.filter((a) => !existingIds.has(Number(a.id)));
            return [...prev, ...uniqueNew];
          });
        } else {
          setActivitiesList(list);
          if (historyScrollContainerRef.current) {
            historyScrollContainerRef.current.scrollTop = 0;
          }
        }

        setHistoryPage(resolvedPage);
        setTotalHistoryRecords(resolvedTotal);
        setHasMoreHistory(resolvedPage < resolvedTotalPages && list.length > 0);
      } catch (err) {
        if (activeReqId !== historyRequestIdRef.current) return;
        console.error('Failed to load activities history:', err);
        if (!isAppend) {
          setActivitiesList([]);
          setTotalHistoryRecords(0);
          setHasMoreHistory(false);
        }
        toast.error('Failed to load student activities.');
      } finally {
        if (activeReqId === historyRequestIdRef.current) {
          if (isAppend) {
            loadingMoreHistoryRef.current = false;
            setLoadingMoreHistory(false);
          } else {
            setLoadingHistory(false);
          }
        }
      }
    },
    [historyClassId, historySectionId, historyDate, historySearch]
  );

  const fetchHistoryBatchRef = useRef(fetchHistoryBatch);
  useEffect(() => {
    fetchHistoryBatchRef.current = fetchHistoryBatch;
  }, [fetchHistoryBatch]);

  useEffect(() => {
    if (activeTab === 'history') {
      fetchHistoryBatchRef.current(1, false);
    }
  }, [activeTab]);

  // Reload active branch data cleanly on branch switch
  useEffect(() => {
    const handleBranchChange = () => {
      loadClasses();
      setAssignClassId('');
      setAssignSectionId('');
      setSelectedStudent(null);
      setHistoryClassId('');
      setHistorySectionId('');
      if (activeTabRef.current === 'history') {
        fetchHistoryBatchRef.current(1, false, { classId: '', sectionId: '' });
      } else {
        fetchRosterBatchRef.current(1, false, { classId: '', sectionId: '' });
      }
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [loadClasses]);

  const loadMoreHistory = useCallback(() => {
    if (loadingHistory || loadingMoreHistoryRef.current || !hasMoreHistory) return;
    fetchHistoryBatch(historyPage + 1, true);
  }, [loadingHistory, hasMoreHistory, historyPage, fetchHistoryBatch]);

  // IntersectionObserver on scrollable container for Activity History Infinite Scroll
  useEffect(() => {
    if (activeTab !== 'history') return;
    const rootEl = historyScrollContainerRef.current;
    const sentinelEl = historySentinelRef.current;
    if (!rootEl || !sentinelEl || !hasMoreHistory || loadingHistory) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreHistory();
        }
      },
      {
        root: rootEl,
        rootMargin: '120px',
        threshold: 0,
      }
    );

    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [activeTab, hasMoreHistory, loadingHistory, loadMoreHistory, activitiesList.length]);

  const handleHistoryTableScroll = useCallback(
    (e) => {
      if (loadingHistory || loadingMoreHistoryRef.current || !hasMoreHistory) return;
      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
      if (scrollHeight - scrollTop - clientHeight <= 120) {
        loadMoreHistory();
      }
    },
    [loadingHistory, hasMoreHistory, loadMoreHistory]
  );

  const handleHistoryClassChange = (val) => {
    setHistoryClassId(val);
    setHistorySectionId('');
    fetchHistoryBatch(1, false, { classId: val, sectionId: '' });
  };

  const handleHistorySectionChange = (val) => {
    setHistorySectionId(val);
    fetchHistoryBatch(1, false, { sectionId: val });
  };

  const handleHistoryDateChange = (e) => {
    const val = e.target.value;
    setHistoryDate(val);
    fetchHistoryBatch(1, false, { date: val });
  };

  const handleHistorySearchChange = (e) => {
    const val = e.target.value;
    setHistorySearch(val);
    if (historySearchTimeoutRef.current) clearTimeout(historySearchTimeoutRef.current);
    historySearchTimeoutRef.current = setTimeout(() => {
      fetchHistoryBatch(1, false, { search: val });
    }, 350);
  };

  const handleResetHistoryFilters = () => {
    setHistoryClassId('');
    setHistorySectionId('');
    setHistoryDate('');
    setHistorySearch('');
    fetchHistoryBatch(1, false, { classId: '', sectionId: '', date: '', search: '' });
  };

  const clearEditPhotoSelection = () => {
    if (editPhotoPreviewRef.current) {
      URL.revokeObjectURL(editPhotoPreviewRef.current);
      editPhotoPreviewRef.current = '';
    }
    setEditPhotoFile(null);
    setEditPhotoPreview('');
    if (editPhotoInputRef.current) {
      editPhotoInputRef.current.value = '';
    }
  };

  const handleCloseEditModal = () => {
    if (savingEdit) return;
    clearEditPhotoSelection();
    setEditRemoveImage(false);
    setEditingActivity(null);
  };

  const handleOpenEditModal = (act) => {
    clearEditPhotoSelection();
    setEditRemoveImage(false);
    setEditingActivity(act);
    setEditDate(String(act.date || '').split('T')[0] || getTodayStr());
    setEditDescription(act.activity_description || '');
  };

  const handleEditPhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.warning('Please select a valid image file (JPG, PNG, WEBP, or GIF).');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.warning('Activity photo must be 10 MB or smaller.');
      e.target.value = '';
      return;
    }

    if (editPhotoPreviewRef.current) {
      URL.revokeObjectURL(editPhotoPreviewRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    editPhotoPreviewRef.current = nextUrl;
    setEditPhotoFile(file);
    setEditPhotoPreview(nextUrl);
    setEditRemoveImage(false);
  };

  const handleSaveEditActivity = async (e) => {
    e.preventDefault();
    if (!editingActivity) return;
    if (!editDate || !editDescription.trim()) {
      toast.warning('Both date and activity description are required.');
      return;
    }

    try {
      setSavingEdit(true);
      const payload = {
        date: editDate,
        activity_description: editDescription.trim(),
      };

      if (editPhotoFile) {
        const uploadRes = await uploadFileApi(editPhotoFile, 'student_activities');
        const uploadedPath = uploadRes?.data?.file_path || uploadRes?.file_path || '';
        if (!uploadedPath) {
          throw new Error('Failed to upload replacement activity photo.');
        }
        payload.activity_image = uploadedPath;
      } else if (editRemoveImage) {
        payload.remove_image = true;
      }

      const res = await updateStudentActivityApi(editingActivity.id, payload);
      if (res?.success) {
        const updatedAct = res?.data?.activity;
        toast.success('Activity updated successfully.');
        setActivitiesList((prev) =>
          prev.map((item) =>
            item.id === editingActivity.id
              ? {
                  ...item,
                  date: updatedAct?.date ?? editDate,
                  activity_description: updatedAct?.activity_description ?? editDescription.trim(),
                  activity_image:
                    updatedAct && Object.prototype.hasOwnProperty.call(updatedAct, 'activity_image')
                      ? updatedAct.activity_image
                      : editRemoveImage
                      ? null
                      : item.activity_image,
                }
              : item
          )
        );
        clearEditPhotoSelection();
        setEditRemoveImage(false);
        setEditingActivity(null);
      } else {
        toast.error(res?.message || 'Failed to update activity.');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Failed to update activity.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteActivity = async (actId) => {
    const confirmed = await confirmAction({
      title: 'Delete Activity',
      message: 'Are you sure you want to delete this activity?',
      confirmText: 'Yes, Delete',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await deleteStudentActivityApi(actId);
      if (res?.success) {
        toast.success('Activity deleted successfully.');
        const remainingCount = activitiesList.filter((item) => item.id !== actId).length;
        setActivitiesList((prev) => prev.filter((item) => item.id !== actId));
        setTotalHistoryRecords((prev) => Math.max(0, prev - 1));
        if (remainingCount === 0 && hasMoreHistory) {
          fetchHistoryBatch(1, false);
        }
      } else {
        toast.error(res?.message || 'Failed to delete activity.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to delete activity.');
    }
  };

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || cls.name,
      })),
    [classes]
  );

  const assignSectionOptions = useMemo(
    () =>
      assignSections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || sec.name,
      })),
    [assignSections]
  );

  const historySectionOptions = useMemo(
    () =>
      historySections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || sec.name,
      })),
    [historySections]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Student Activities</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/students` }}>
              Students
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Student Activities</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Tabs
        id="student-activities-tabs"
        activeKey={activeTab}
        onSelect={(key) => key && setActiveTab(key)}
        className="mb-3"
        mountOnEnter
        unmountOnExit
      >
        {/* =====================================================================
            TAB 1: SIMPLE & CLEAN ADD ACTIVITY VIEW
            ===================================================================== */}
        <Tab
          eventKey="assign"
          title="Add Activity"
        >
          <Card className="shadow-sm">
            {/* Step 1: Filter Students & Enter Activity */}
            <Card.Header className="bg-white p-3">
              {/* Filter Row */}
              <Row className="g-3 align-items-end">
                <Col xs={12} sm={6} md={3}>
                  <Form.Group controlId="assign-class-select">
                    <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                    <AppSelect
                      inputId="assign-class-select"
                      options={classOptions}
                      value={
                        classOptions.find((opt) => String(opt.value) === String(assignClassId)) ||
                        null
                      }
                      onChange={(opt) => handleAssignClassChange(opt ? opt.value : '')}
                      placeholder="All Classes"
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} sm={6} md={3}>
                  <Form.Group controlId="assign-section-select">
                    <Form.Label className="fw-semibold mb-1">Section</Form.Label>
                    <AppSelect
                      inputId="assign-section-select"
                      options={assignSectionOptions}
                      value={
                        assignSectionOptions.find(
                          (opt) => String(opt.value) === String(assignSectionId)
                        ) || null
                      }
                      onChange={(opt) => handleAssignSectionChange(opt ? opt.value : '')}
                      placeholder="All Sections"
                      isDisabled={!assignClassId}
                      isLoading={loadingAssignSections}
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} md={6}>
                  <Form.Group controlId="assign-search-input">
                    <Form.Label className="fw-semibold mb-1">Search Student</Form.Label>
                    <InputGroup>
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search by student name, roll no, or admission no..."
                        value={assignSearch}
                        onChange={handleAssignSearchChange}
                      />
                    </InputGroup>
                  </Form.Group>
                </Col>
              </Row>

              {/* Selected Student Chip + Single Activity Composer */}
              <Form onSubmit={handleSaveActivity} className="mt-3 pt-3 border-top">
                <div className="mb-3">
                  {selectedStudent ? (
                    <div className="d-inline-flex align-items-center gap-2 px-3 py-2 rounded border border-primary bg-primary-subtle">
                      <Avatar
                        src={getStudentAvatar(selectedStudent)}
                        name={
                          selectedStudent.full_name ||
                          `${selectedStudent.first_name || ''} ${selectedStudent.last_name || ''}`.trim() ||
                          'Student'
                        }
                        size={32}
                        rounded={true}
                        className="rounded-circle border flex-shrink-0"
                      />
                      <div className="lh-sm">
                        <div className="fw-semibold text-dark small">
                          {selectedStudent.full_name ||
                            `${selectedStudent.first_name || ''} ${selectedStudent.last_name || ''}`.trim() ||
                            'Student'}
                        </div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                          Adm: {selectedStudent.admission_number || '-'} •{' '}
                          {selectedStudent.class_name || '-'}{' '}
                          {selectedStudent.section_name ? `(${selectedStudent.section_name})` : ''}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="p-0 ms-2 text-danger text-decoration-none"
                        onClick={() => setSelectedStudent(null)}
                        title="Clear selected student"
                      >
                        <i className="ti ti-x fs-5"></i>
                      </Button>
                    </div>
                  ) : (
                    <span className="small text-muted">
                      <i className="ti ti-hand-click me-1 text-primary"></i>
                      Select a student from the roster below to log an activity.
                    </span>
                  )}
                </div>

                <Row className="g-3 align-items-end">
                  <Col xs={12} sm={4} md={3}>
                    <Form.Group controlId="activity-date-input">
                      <Form.Label className="fw-semibold mb-1">
                        Activity Date <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="date"
                        max={getTodayStr()}
                        value={activityDate}
                        onChange={(e) => setActivityDate(e.target.value)}
                        required
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12} sm={8} md={5}>
                    <Form.Group controlId="activity-description-input">
                      <Form.Label className="fw-semibold mb-1">
                        Activity Description <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        placeholder="Enter activity description for the selected student..."
                        value={activityDescription}
                        onChange={(e) => setActivityDescription(e.target.value)}
                        required
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12} sm={7} md={2}>
                    <Form.Group controlId="activity-photo-input">
                      <Form.Label className="fw-semibold mb-1">Photo (Optional)</Form.Label>
                      <input
                        ref={activityPhotoInputRef}
                        id="activity-photo-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="d-none"
                        onChange={handleActivityPhotoChange}
                        disabled={submitting}
                      />
                      {activityPhotoPreview ? (
                        <div className="d-flex align-items-center gap-2">
                          <img
                            src={activityPhotoPreview}
                            alt="Selected activity"
                            onClick={() =>
                              setPreviewModal({
                                show: true,
                                imageUrl: activityPhotoPreview,
                                title: 'Selected Activity Photo',
                                subtitle: activityPhotoFile?.name || '',
                              })
                            }
                            className="rounded border flex-shrink-0"
                            style={{
                              width: '38px',
                              height: '38px',
                              objectFit: 'cover',
                              cursor: 'pointer',
                            }}
                          />
                          <Button
                            type="button"
                            variant="outline-danger"
                            size="sm"
                            onClick={clearActivityPhoto}
                            disabled={submitting}
                            title="Remove selected photo"
                          >
                            <i className="ti ti-trash"></i>
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="outline-secondary"
                          className="w-100 text-nowrap"
                          onClick={() => activityPhotoInputRef.current?.click()}
                          disabled={submitting}
                        >
                          <i className="ti ti-photo-plus me-1"></i>
                          Add Photo
                        </Button>
                      )}
                    </Form.Group>
                  </Col>

                  <Col xs={12} sm={5} md={2}>
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={submitting || !selectedStudent?.id || !activityDescription.trim()}
                      className="w-100 d-flex align-items-center justify-content-center gap-1"
                    >
                      {submitting ? (
                        <>
                          <Spinner animation="border" size="sm" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <i className="ti ti-check"></i>
                          <span>Save Activity</span>
                        </>
                      )}
                    </Button>
                  </Col>
                </Row>
              </Form>
            </Card.Header>

            {/* Roster Count Sub-bar */}
            <div className="px-3 py-2 bg-light border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2">
              <span className="small text-muted">
                Showing <strong>{rosterStudents.length}</strong> of{' '}
                <strong>{totalRosterStudents}</strong> active students
                {selectedStudent && (
                  <Badge bg="primary" className="ms-2">
                    1 Selected
                  </Badge>
                )}
              </span>

              {selectedStudent && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => setSelectedStudent(null)}
                  className="p-0 text-danger text-decoration-none"
                >
                  Clear Selection
                </Button>
              )}
            </div>

            {/* Student Table with Server-Side Infinite Scroll */}
            <Card.Body className="p-0">
              {loadingRoster ? (
                <div className="text-center py-5">
                  <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                  <span className="text-muted">Loading students...</span>
                </div>
              ) : rosterStudents.length === 0 ? (
                <NoData
                  title="No Students Found"
                  message="No active students match the selected class, section, or search filter."
                  imageHeight={110}
                  py={4}
                />
              ) : (
                <div
                  ref={rosterScrollContainerRef}
                  onScroll={handleRosterTableScroll}
                  style={{ maxHeight: '60vh', overflowY: 'auto', overflowX: 'auto' }}
                >
                  <Table striped bordered hover className="align-middle mb-0">
                    <thead className="table-light" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                      <tr>
                        <th className="ps-3">Admission No</th>
                        <th>Roll No</th>
                        <th>Student Name</th>
                        <th>Class &amp; Section</th>
                        <th className="text-end pe-3">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rosterStudents.map((stu) => {
                        const sid = Number(stu.id);
                        const isSelected = Number(selectedStudent?.id) === sid;
                        const fullName =
                          stu.full_name ||
                          `${stu.first_name || ''} ${stu.last_name || ''}`.trim() ||
                          'Student';

                        return (
                          <tr
                            key={sid}
                            className={isSelected ? 'table-primary' : ''}
                            onClick={() => setSelectedStudent(isSelected ? null : stu)}
                            style={{ cursor: 'pointer' }}
                          >
                            <td className="ps-3">
                              <span className="text-primary fw-semibold">
                                {stu.admission_number || '-'}
                              </span>
                            </td>
                            <td>{stu.roll_number || '-'}</td>
                            <td>
                              <div className="d-flex align-items-center gap-2">
                                <Avatar
                                  src={getStudentAvatar(stu)}
                                  name={fullName}
                                  size={34}
                                  rounded={true}
                                  className="rounded-circle border flex-shrink-0"
                                />
                                <span className="fw-semibold text-dark">{fullName}</span>
                              </div>
                            </td>
                            <td>
                              {stu.class_name || '-'}{' '}
                              {stu.section_name ? `(${stu.section_name})` : ''}
                            </td>
                            <td
                              className="text-end pe-3"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Stack
                                direction="horizontal"
                                gap={2}
                                className="justify-content-end"
                              >
                                <Button
                                  type="button"
                                  variant={isSelected ? 'primary' : 'outline-primary'}
                                  size="sm"
                                  onClick={() => setSelectedStudent(isSelected ? null : stu)}
                                >
                                  {isSelected ? 'Selected' : 'Select'}
                                </Button>
                                <Button
                                  as={Link}
                                  to={`${basePath}/students/${encodeParam(sid)}`}
                                  variant="outline-secondary"
                                  size="sm"
                                >
                                  View
                                </Button>
                              </Stack>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>

                  {/* Infinite scroll sentinel & status */}
                  <div
                    ref={rosterSentinelRef}
                    className={
                      loadingMoreRoster || hasMoreRoster ? 'text-center py-2 text-muted small' : ''
                    }
                  >
                    {loadingMoreRoster ? (
                      <span className="d-inline-flex align-items-center gap-2">
                        <Spinner animation="border" size="sm" variant="primary" />
                        Loading more students...
                      </span>
                    ) : hasMoreRoster ? (
                      <span>Scroll down to load more students...</span>
                    ) : null}
                  </div>
                </div>
              )}
            </Card.Body>

            {!loadingRoster && rosterStudents.length > 0 && (
              <Card.Footer className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-2">
                <span className="text-muted small">
                  Loaded <strong>{rosterStudents.length}</strong> of{' '}
                  <strong>{totalRosterStudents || rosterStudents.length}</strong>{' '}
                  {(totalRosterStudents || rosterStudents.length) === 1 ? 'student' : 'students'}
                </span>
                {selectedStudent && (
                  <span className="text-primary small fw-semibold">
                    Selected:{' '}
                    {selectedStudent.full_name ||
                      `${selectedStudent.first_name || ''} ${selectedStudent.last_name || ''}`.trim()}
                  </span>
                )}
              </Card.Footer>
            )}
          </Card>
        </Tab>

        {/* =====================================================================
            TAB 2: ACTIVITY HISTORY VIEW WITH INFINITE SCROLL
            ===================================================================== */}
        <Tab
          eventKey="history"
          title="Activity History"
        >
          <Card className="shadow-sm">
            <Card.Header className="bg-white p-3">
              <Row className="g-3 align-items-end">
                <Col xs={12} sm={6} md={2}>
                  <Form.Group controlId="history-class-select">
                    <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                    <AppSelect
                      inputId="history-class-select"
                      options={classOptions}
                      value={
                        classOptions.find(
                          (opt) => String(opt.value) === String(historyClassId)
                        ) || null
                      }
                      onChange={(opt) => handleHistoryClassChange(opt ? opt.value : '')}
                      placeholder="All Classes"
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} sm={6} md={2}>
                  <Form.Group controlId="history-section-select">
                    <Form.Label className="fw-semibold mb-1">Section</Form.Label>
                    <AppSelect
                      inputId="history-section-select"
                      options={historySectionOptions}
                      value={
                        historySectionOptions.find(
                          (opt) => String(opt.value) === String(historySectionId)
                        ) || null
                      }
                      onChange={(opt) => handleHistorySectionChange(opt ? opt.value : '')}
                      placeholder="All Sections"
                      isDisabled={!historyClassId}
                      isLoading={loadingHistorySections}
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} sm={6} md={2}>
                  <Form.Group controlId="history-date-input">
                    <Form.Label className="fw-semibold mb-1">Date</Form.Label>
                    <Form.Control
                      type="date"
                      value={historyDate}
                      onChange={handleHistoryDateChange}
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} sm={6} md={4}>
                  <Form.Group controlId="history-search-input">
                    <Form.Label className="fw-semibold mb-1">Search</Form.Label>
                    <InputGroup>
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search student or activity..."
                        value={historySearch}
                        onChange={handleHistorySearchChange}
                      />
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col xs={12} md={2}>
                  <Button
                    type="button"
                    variant="outline-secondary"
                    onClick={handleResetHistoryFilters}
                    className="w-100"
                  >
                    Reset
                  </Button>
                </Col>
              </Row>
            </Card.Header>

            <div className="px-3 py-2 bg-light border-bottom">
              <span className="small text-muted">
                Showing <strong>{activitiesList.length}</strong> of{' '}
                <strong>{totalHistoryRecords}</strong> recorded activities
              </span>
            </div>

            <Card.Body className="p-0">
              {loadingHistory ? (
                <div className="text-center py-5">
                  <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                  <span className="text-muted">Loading activities...</span>
                </div>
              ) : activitiesList.length === 0 ? (
                <NoData
                  title="No Activities Found"
                  message="No student activities match your filters."
                  imageHeight={110}
                  py={4}
                />
              ) : (
                <div
                  ref={historyScrollContainerRef}
                  onScroll={handleHistoryTableScroll}
                  style={{ maxHeight: '60vh', overflowY: 'auto', overflowX: 'auto' }}
                >
                  <Table striped bordered hover className="align-middle mb-0">
                    <thead className="table-light" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                      <tr>
                        <th className="ps-3">Date</th>
                        <th>Student</th>
                        <th>Class &amp; Section</th>
                        <th>Activity Description</th>
                        <th style={{ width: '76px' }} className="text-center">
                          Photo
                        </th>
                        <th className="text-end pe-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activitiesList.map((act) => {
                        const fullName =
                          act.full_name ||
                          `${act.first_name || ''} ${act.last_name || ''}`.trim() ||
                          'Student';
                        const photoUrl = act.activity_image
                          ? resolveImageUrl(act.activity_image)
                          : null;
                        return (
                          <tr key={act.id}>
                            <td className="ps-3 text-nowrap">
                              {formatDisplayDate(act.date)}
                            </td>
                            <td>
                              <div className="d-flex align-items-center gap-2">
                                <Avatar
                                  src={getStudentAvatar(act)}
                                  name={fullName}
                                  size={34}
                                  rounded={true}
                                  className="rounded-circle border flex-shrink-0"
                                />
                                <div>
                                  <Link
                                    to={`${basePath}/students/${encodeParam(act.student_id)}`}
                                    className="fw-semibold text-dark text-decoration-none d-block"
                                  >
                                    {fullName}
                                  </Link>
                                  <small className="text-muted">
                                    Adm: {act.admission_number || '-'} | Roll:{' '}
                                    {act.roll_number || '-'}
                                  </small>
                                </div>
                              </div>
                            </td>
                            <td>
                              {act.class_name || '-'}{' '}
                              {act.section_name ? `(${act.section_name})` : ''}
                            </td>
                            <td>{act.activity_description}</td>
                            <td className="text-center">
                              {photoUrl ? (
                                <img
                                  src={photoUrl}
                                  alt={`${fullName} activity`}
                                  onClick={() =>
                                    setPreviewModal({
                                      show: true,
                                      imageUrl: photoUrl,
                                      title: `${fullName} — Activity Photo`,
                                      subtitle: `${formatDisplayDate(act.date)} • ${act.activity_description || ''}`,
                                    })
                                  }
                                  className="rounded border"
                                  style={{
                                    width: '48px',
                                    height: '48px',
                                    objectFit: 'cover',
                                    cursor: 'pointer',
                                  }}
                                />
                              ) : (
                                <span className="text-muted">—</span>
                              )}
                            </td>
                            <td className="text-end pe-3">
                              <Stack
                                direction="horizontal"
                                gap={2}
                                className="justify-content-end"
                              >
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline-secondary"
                                  onClick={() => handleOpenEditModal(act)}
                                  title="Edit"
                                >
                                  <i className="ti ti-edit"></i>
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline-danger"
                                  onClick={() => handleDeleteActivity(act.id)}
                                  title="Delete"
                                >
                                  <i className="ti ti-trash"></i>
                                </Button>
                              </Stack>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>

                  {/* Infinite scroll sentinel & status */}
                  <div
                    ref={historySentinelRef}
                    className={
                      loadingMoreHistory || hasMoreHistory
                        ? 'text-center py-2 text-muted small'
                        : ''
                    }
                  >
                    {loadingMoreHistory ? (
                      <span className="d-inline-flex align-items-center gap-2">
                        <Spinner animation="border" size="sm" variant="primary" />
                        Loading more activities...
                      </span>
                    ) : hasMoreHistory ? (
                      <span>Scroll down to load more activities...</span>
                    ) : null}
                  </div>
                </div>
              )}
            </Card.Body>

            {!loadingHistory && activitiesList.length > 0 && (
              <Card.Footer className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-2">
                <span className="text-muted small">
                  Loaded <strong>{activitiesList.length}</strong> of{' '}
                  <strong>{totalHistoryRecords || activitiesList.length}</strong>{' '}
                  {(totalHistoryRecords || activitiesList.length) === 1
                    ? 'activity'
                    : 'activities'}
                </span>
              </Card.Footer>
            )}
          </Card>
        </Tab>
      </Tabs>

      {/* Edit Activity Modal */}
      <Modal
        show={Boolean(editingActivity)}
        onHide={handleCloseEditModal}
        centered
      >
        <Form onSubmit={handleSaveEditActivity}>
          <Modal.Header closeButton={!savingEdit}>
            <Modal.Title as="h5" className="fw-bold">
              Edit Activity
            </Modal.Title>
          </Modal.Header>
          <Modal.Body className="p-4">
            <Form.Group controlId="edit-activity-student" className="mb-3">
              <Form.Label className="fw-semibold">Student</Form.Label>
              <Form.Control
                type="text"
                className="bg-light"
                value={
                  editingActivity
                    ? editingActivity.full_name ||
                      `${editingActivity.first_name || ''} ${editingActivity.last_name || ''}`.trim()
                    : ''
                }
                disabled
              />
            </Form.Group>
            <Form.Group controlId="edit-activity-date" className="mb-3">
              <Form.Label className="fw-semibold">
                Activity Date <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="date"
                max={getTodayStr()}
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                required
              />
            </Form.Group>
            <Form.Group controlId="edit-activity-description" className="mb-3">
              <Form.Label className="fw-semibold">
                Activity Description <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                required
              />
            </Form.Group>
            <Form.Group controlId="edit-activity-photo" className="mb-0">
              <Form.Label className="fw-semibold">Activity Photo (Optional)</Form.Label>
              <input
                ref={editPhotoInputRef}
                id="edit-activity-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="d-none"
                onChange={handleEditPhotoChange}
                disabled={savingEdit}
              />
              {(() => {
                const existingUrl =
                  !editRemoveImage && editingActivity?.activity_image
                    ? resolveImageUrl(editingActivity.activity_image)
                    : null;
                const displayUrl = editPhotoPreview || existingUrl;
                return (
                  <div className="d-flex align-items-center gap-3 p-2 border rounded bg-light">
                    {displayUrl ? (
                      <img
                        src={displayUrl}
                        alt="Activity preview"
                        onClick={() =>
                          setPreviewModal({
                            show: true,
                            imageUrl: displayUrl,
                            title: 'Activity Photo',
                            subtitle: editDate ? formatDisplayDate(editDate) : '',
                          })
                        }
                        className="rounded border bg-white flex-shrink-0"
                        style={{
                          width: '64px',
                          height: '64px',
                          objectFit: 'cover',
                          cursor: 'pointer',
                        }}
                      />
                    ) : (
                      <div
                        className="d-flex align-items-center justify-content-center border rounded bg-white text-muted small flex-shrink-0"
                        style={{ width: '64px', height: '64px' }}
                      >
                        No Photo
                      </div>
                    )}
                    <Stack direction="horizontal" gap={2} className="flex-wrap">
                      <Button
                        type="button"
                        variant="outline-primary"
                        size="sm"
                        onClick={() => editPhotoInputRef.current?.click()}
                        disabled={savingEdit}
                      >
                        {displayUrl ? 'Replace Photo' : 'Upload Photo'}
                      </Button>
                      {displayUrl && (
                        <Button
                          type="button"
                          variant="outline-danger"
                          size="sm"
                          onClick={() => {
                            if (editPhotoFile) {
                              clearEditPhotoSelection();
                            } else {
                              setEditRemoveImage(true);
                            }
                          }}
                          disabled={savingEdit}
                        >
                          Remove Photo
                        </Button>
                      )}
                    </Stack>
                  </div>
                );
              })()}
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={handleCloseEditModal}
              disabled={savingEdit}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingEdit}>
              {savingEdit && <Spinner animation="border" size="sm" className="me-2" />}
              {savingEdit ? 'Saving...' : 'Update'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <ImagePreviewModal
        show={previewModal.show}
        onHide={() => setPreviewModal((prev) => ({ ...prev, show: false }))}
        imageUrl={previewModal.imageUrl}
        title={previewModal.title}
        subtitle={previewModal.subtitle}
      />
    </div>
  );
};

export default StudentActivitiesManage;
