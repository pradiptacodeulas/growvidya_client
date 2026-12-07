import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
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
  bulkAddStudentActivitiesApi,
  updateStudentActivityApi,
  deleteStudentActivityApi,
} from '../../../api/adminStudent.api';
import {
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
} from '../../../api/teacherAcademic.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import { confirmAction } from '../../../utils/confirmModal';
import { encodeParam } from '../../../utils/idHelper';
import { resolveImageUrl } from '../../../utils/url.util';
import maleUser from '../../../assets/male-user.png';
import femaleUser from '../../../assets/female-user.png';

const PAGE_SIZE = 20;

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
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Infinite Scroll State for Student Roster
  const [rosterStudents, setRosterStudents] = useState([]);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [loadingMoreRoster, setLoadingMoreRoster] = useState(false);
  const [rosterPage, setRosterPage] = useState(1);
  const [hasMoreRoster, setHasMoreRoster] = useState(false);
  const [totalRosterStudents, setTotalRosterStudents] = useState(0);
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
  const historySentinelRef = useRef(null);
  const historySearchTimeoutRef = useRef(null);

  // Edit Activity Modal State
  const [editingActivity, setEditingActivity] = useState(null);
  const [editDate, setEditDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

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

  useEffect(() => {
    loadClasses();
    const handleBranchChange = () => {
      loadClasses();
      fetchRosterBatch(1, false);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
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

  // Fetch Student Roster Batch (Infinite Scroll)
  const fetchRosterBatch = useCallback(
    async (pageToFetch = 1, isAppend = false, customFilters = null) => {
      try {
        if (isAppend) {
          setLoadingMoreRoster(true);
        } else {
          setLoadingRoster(true);
        }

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

        const list = Array.isArray(res?.data?.students)
          ? res.data.students
          : Array.isArray(res?.students)
          ? res.students
          : Array.isArray(res?.data)
          ? res.data
          : [];

        const total =
          res?.data?.pagination?.total !== undefined
            ? Number(res.data.pagination.total)
            : list.length;

        setTotalRosterStudents(total);

        if (isAppend) {
          setRosterStudents((prev) => {
            const existingIds = new Set(prev.map((s) => Number(s.id)));
            const uniqueNew = list.filter((s) => !existingIds.has(Number(s.id)));
            const combined = [...prev, ...uniqueNew];
            setHasMoreRoster(combined.length < total && list.length > 0);
            return combined;
          });
        } else {
          setRosterStudents(list);
          setHasMoreRoster(list.length < total && list.length > 0);
        }
        setRosterPage(pageToFetch);
      } catch (err) {
        console.error('Failed to load student batch:', err);
        if (!isAppend) {
          setRosterStudents([]);
          setHasMoreRoster(false);
        }
      } finally {
        setLoadingRoster(false);
        setLoadingMoreRoster(false);
      }
    },
    [assignClassId, assignSectionId, assignSearch]
  );

  // Initial Roster Load
  useEffect(() => {
    if (activeTab === 'assign') {
      fetchRosterBatch(1, false);
    }
  }, [activeTab]);

  // IntersectionObserver for Student Roster Infinite Scroll
  useEffect(() => {
    if (activeTab !== 'assign') return;
    const target = rosterSentinelRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMoreRoster && !loadingRoster && !loadingMoreRoster) {
          fetchRosterBatch(rosterPage + 1, true);
        }
      },
      { threshold: 0.1, rootMargin: '150px' }
    );

    observer.observe(target);
    return () => observer.unobserve(target);
  }, [activeTab, hasMoreRoster, loadingRoster, loadingMoreRoster, rosterPage, fetchRosterBatch]);

  // Filter Handlers for Add Activity Tab
  const handleAssignClassChange = (val) => {
    setAssignClassId(val);
    setAssignSectionId('');
    setSelectedStudentIds([]);
    fetchRosterBatch(1, false, { classId: val, sectionId: '' });
  };

  const handleAssignSectionChange = (val) => {
    setAssignSectionId(val);
    setSelectedStudentIds([]);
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

  // Selection Helpers
  const isAllLoadedSelected =
    rosterStudents.length > 0 &&
    rosterStudents.every((s) => selectedStudentIds.includes(Number(s.id)));

  const handleToggleSelectAllLoaded = () => {
    const loadedIds = rosterStudents.map((s) => Number(s.id));
    if (isAllLoadedSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !loadedIds.includes(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...loadedIds])));
    }
  };

  const handleToggleStudent = (studentId) => {
    const numId = Number(studentId);
    setSelectedStudentIds((prev) =>
      prev.includes(numId) ? prev.filter((id) => id !== numId) : [...prev, numId]
    );
  };

  // Save Activity (Push notification is handled automatically in the backend)
  const handleSaveActivity = async (e) => {
    if (e && e.preventDefault) e.preventDefault();

    if (selectedStudentIds.length === 0) {
      toast.warning('Please select at least one student from the list.');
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

    const entries = selectedStudentIds.map((sid) => ({
      student_id: Number(sid),
      date: activityDate,
      activity_description: activityDescription.trim(),
    }));

    try {
      setSubmitting(true);
      const res = await bulkAddStudentActivitiesApi({
        entries,
        notify_parents: true,
      });

      if (res?.success) {
        toast.success(res.message || 'Activity added successfully!');
        setActivityDescription('');
        setSelectedStudentIds([]);
      } else {
        toast.error(res?.message || 'Failed to add student activity.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to add student activity.');
    } finally {
      setSubmitting(false);
    }
  };

  // Fetch Activity History Batch (Infinite Scroll)
  const fetchHistoryBatch = useCallback(
    async (pageToFetch = 1, isAppend = false, customFilters = null) => {
      try {
        if (isAppend) {
          setLoadingMoreHistory(true);
        } else {
          setLoadingHistory(true);
        }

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

        const data = res?.data || {};
        const list = Array.isArray(data.activities) ? data.activities : [];
        const total =
          data.pagination?.total !== undefined ? Number(data.pagination.total) : list.length;

        setTotalHistoryRecords(total);

        if (isAppend) {
          setActivitiesList((prev) => {
            const existingIds = new Set(prev.map((a) => Number(a.id)));
            const uniqueNew = list.filter((a) => !existingIds.has(Number(a.id)));
            const combined = [...prev, ...uniqueNew];
            setHasMoreHistory(combined.length < total && list.length > 0);
            return combined;
          });
        } else {
          setActivitiesList(list);
          setHasMoreHistory(list.length < total && list.length > 0);
        }
        setHistoryPage(pageToFetch);
      } catch (err) {
        console.error('Failed to load activities history:', err);
        if (!isAppend) {
          setActivitiesList([]);
          setHasMoreHistory(false);
        }
      } finally {
        setLoadingHistory(false);
        setLoadingMoreHistory(false);
      }
    },
    [historyClassId, historySectionId, historyDate, historySearch]
  );

  useEffect(() => {
    if (activeTab === 'history') {
      fetchHistoryBatch(1, false);
    }
  }, [activeTab]);

  // IntersectionObserver for Activity History Infinite Scroll
  useEffect(() => {
    if (activeTab !== 'history') return;
    const target = historySentinelRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          hasMoreHistory &&
          !loadingHistory &&
          !loadingMoreHistory
        ) {
          fetchHistoryBatch(historyPage + 1, true);
        }
      },
      { threshold: 0.1, rootMargin: '150px' }
    );

    observer.observe(target);
    return () => observer.unobserve(target);
  }, [activeTab, hasMoreHistory, loadingHistory, loadingMoreHistory, historyPage, fetchHistoryBatch]);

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

  const handleOpenEditModal = (act) => {
    setEditingActivity(act);
    setEditDate(String(act.date || '').split('T')[0] || getTodayStr());
    setEditDescription(act.activity_description || '');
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
      const res = await updateStudentActivityApi(editingActivity.id, {
        date: editDate,
        activity_description: editDescription.trim(),
      });
      if (res?.success) {
        toast.success('Activity updated successfully.');
        setActivitiesList((prev) =>
          prev.map((item) =>
            item.id === editingActivity.id
              ? { ...item, date: editDate, activity_description: editDescription.trim() }
              : item
          )
        );
        setEditingActivity(null);
      } else {
        toast.error(res?.message || 'Failed to update activity.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update activity.');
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
        setActivitiesList((prev) => prev.filter((item) => item.id !== actId));
        setTotalHistoryRecords((prev) => Math.max(0, prev - 1));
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
          title={
            <>
              <i className="ti ti-plus me-1"></i>Add Activity
            </>
          }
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

              {/* Simple Add Activity Form Row */}
              <Form onSubmit={handleSaveActivity} className="mt-3 pt-3 border-top">
                <Row className="g-3 align-items-end">
                  <Col xs={12} sm={4} md={3}>
                    <Form.Group controlId="activity-date-input">
                      <Form.Label className="fw-semibold mb-1">
                        Activity Date <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="date"
                        value={activityDate}
                        onChange={(e) => setActivityDate(e.target.value)}
                        required
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12} sm={8} md={6}>
                    <Form.Group controlId="activity-description-input">
                      <Form.Label className="fw-semibold mb-1">
                        Activity Description <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        placeholder="Enter activity description for selected students..."
                        value={activityDescription}
                        onChange={(e) => setActivityDescription(e.target.value)}
                        required
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12} md={3}>
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={
                        submitting ||
                        selectedStudentIds.length === 0 ||
                        !activityDescription.trim()
                      }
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
                          <span>
                            Save Activity{' '}
                            {selectedStudentIds.length > 0 ? `(${selectedStudentIds.length})` : ''}
                          </span>
                        </>
                      )}
                    </Button>
                  </Col>
                </Row>
              </Form>
            </Card.Header>

            {/* Selection Summary Sub-bar */}
            <div className="px-3 py-2 bg-light border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2">
              <span className="small text-muted">
                Showing <strong>{rosterStudents.length}</strong> of{' '}
                <strong>{totalRosterStudents}</strong> active students
                {selectedStudentIds.length > 0 && (
                  <Badge bg="primary" className="ms-2">
                    {selectedStudentIds.length} Selected
                  </Badge>
                )}
              </span>

              {rosterStudents.length > 0 && (
                <Stack direction="horizontal" gap={2}>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={handleToggleSelectAllLoaded}
                    className="p-0 text-decoration-none fw-semibold"
                  >
                    {isAllLoadedSelected ? 'Unselect All' : 'Select All'}
                  </Button>
                  {selectedStudentIds.length > 0 && (
                    <>
                      <span className="text-muted">•</span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        onClick={() => setSelectedStudentIds([])}
                        className="p-0 text-danger text-decoration-none"
                      >
                        Clear
                      </Button>
                    </>
                  )}
                </Stack>
              )}
            </div>

            {/* Student Table with Automatic Infinite Scroll */}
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
                <>
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: '48px' }} className="ps-3">
                          <Form.Check
                            type="checkbox"
                            className="mb-0"
                            checked={isAllLoadedSelected}
                            onChange={handleToggleSelectAllLoaded}
                            aria-label="Select all students"
                          />
                        </th>
                        <th>Admission No</th>
                        <th>Roll No</th>
                        <th>Student Name</th>
                        <th>Class &amp; Section</th>
                        <th className="text-end pe-3">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rosterStudents.map((stu) => {
                        const sid = Number(stu.id);
                        const isChecked = selectedStudentIds.includes(sid);
                        const fullName =
                          stu.full_name ||
                          `${stu.first_name || ''} ${stu.last_name || ''}`.trim() ||
                          'Student';

                        return (
                          <tr
                            key={sid}
                            className={isChecked ? 'table-primary' : ''}
                            onClick={() => handleToggleStudent(sid)}
                            style={{ cursor: 'pointer' }}
                          >
                            <td className="ps-3" onClick={(e) => e.stopPropagation()}>
                              <Form.Check
                                type="checkbox"
                                className="mb-0"
                                checked={isChecked}
                                onChange={() => handleToggleStudent(sid)}
                                aria-label={`Select ${fullName}`}
                              />
                            </td>
                            <td>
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
                              <Button
                                as={Link}
                                to={`${basePath}/students/${encodeParam(sid)}`}
                                variant="outline-primary"
                                size="sm"
                              >
                                View
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>

                  {/* Infinite Scroll Sentinel */}
                  <div ref={rosterSentinelRef} className="py-3 text-center">
                    {loadingMoreRoster && (
                      <div className="d-inline-flex align-items-center text-muted small">
                        <Spinner
                          animation="border"
                          size="sm"
                          variant="primary"
                          className="me-2"
                        />
                        Loading more students...
                      </div>
                    )}
                  </div>
                </>
              )}
            </Card.Body>
          </Card>
        </Tab>

        {/* =====================================================================
            TAB 2: ACTIVITY HISTORY VIEW WITH INFINITE SCROLL
            ===================================================================== */}
        <Tab
          eventKey="history"
          title={
            <>
              <i className="ti ti-list me-1"></i>Activity History
            </>
          }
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
                <>
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-3">Date</th>
                        <th>Student</th>
                        <th>Class &amp; Section</th>
                        <th>Activity Description</th>
                        <th className="text-end pe-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activitiesList.map((act) => {
                        const fullName =
                          act.full_name ||
                          `${act.first_name || ''} ${act.last_name || ''}`.trim() ||
                          'Student';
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

                  {/* Infinite Scroll Sentinel */}
                  <div ref={historySentinelRef} className="py-3 text-center">
                    {loadingMoreHistory && (
                      <div className="d-inline-flex align-items-center text-muted small">
                        <Spinner
                          animation="border"
                          size="sm"
                          variant="primary"
                          className="me-2"
                        />
                        Loading more activities...
                      </div>
                    )}
                  </div>
                </>
              )}
            </Card.Body>
          </Card>
        </Tab>
      </Tabs>

      {/* Edit Activity Modal */}
      <Modal
        show={Boolean(editingActivity)}
        onHide={() => !savingEdit && setEditingActivity(null)}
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
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
                required
              />
            </Form.Group>
            <Form.Group controlId="edit-activity-description" className="mb-0">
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
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setEditingActivity(null)}
              disabled={savingEdit}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingEdit}>
              {savingEdit && <Spinner animation="border" size="sm" className="me-2" />}
              {savingEdit ? 'Saving...' : 'Save Changes'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default StudentActivitiesManage;
