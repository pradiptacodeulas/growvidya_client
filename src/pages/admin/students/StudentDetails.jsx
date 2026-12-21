import { getServerBaseUrl, resolveImageUrl, maleUserDefault, femaleUserDefault } from '../../../utils/url.util';
import { confirmAction } from '../../../utils/confirmModal';
import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  Alert,
  Badge,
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
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import {
  fetchStudentByIdApi,
  addStudentActivityApi,
  updateStudentActivityApi,
  deleteStudentActivityApi,
} from '../../../api/adminStudent.api';
import { uploadFileApi } from '../../../api/upload.api';
import { toast } from '../../../utils/toast';
import Avatar from '../../../components/common/Avatar';
import ImagePreviewModal from '../../../components/common/ImagePreviewModal';
import NoData from '../../../components/common/NoData';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import {
  fetchStudentPerformanceApi,
  fetchStudentAssignmentSubmissionDetailApi,
} from '../../../api/adminAcademic.api';
import {
  fetchTeacherStudentPerformanceApi,
  fetchTeacherStudentAssignmentSubmissionDetailApi,
} from '../../../api/teacherAcademic.api';

const SERVER_BASE_URL = getServerBaseUrl();
const ICON_BOX_STYLE = { width: '40px', height: '40px' };
const ALLOWED_ACTIVITY_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const MAX_ACTIVITY_IMAGE_BYTES = 10 * 1024 * 1024;
const getTodayLocalDateStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const getStudentStatusMeta = (statusCode) => {
  const code = Number(statusCode);
  if (code === 1) {
    return {
      label: 'Active',
      bg: 'success-subtle',
      text: 'success',
      border: 'border-success-subtle',
      loginLabel: 'Active & Allowed to Login',
    };
  }
  if (code === 3) {
    return {
      label: 'Promoted',
      bg: 'primary-subtle',
      text: 'primary',
      border: 'border-primary-subtle',
      loginLabel: 'Archived (Promoted to Newer Session)',
    };
  }
  if (code === 5) {
    return {
      label: 'Graduated',
      bg: 'info-subtle',
      text: 'info',
      border: 'border-info-subtle',
      loginLabel: 'Graduated (Alumni — Read-Only)',
    };
  }
  return {
    label: 'Inactive',
    bg: 'danger-subtle',
    text: 'danger',
    border: 'border-danger-subtle',
    loginLabel: 'Inactive / Suspended',
  };
};

const StudentDetails = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();
  const location = useLocation();
  const isTeacherPortal = location.pathname.startsWith('/teacher');
  const basePath = isTeacherPortal ? '/teacher' : '/admin';

  const searchParams = new URLSearchParams(location.search);
  const rawAssignmentIdParam = searchParams.get('assignmentId');
  const highlightedAssignmentId = rawAssignmentIdParam ? decodeParam(rawAssignmentIdParam) : null;

  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(() =>
    new URLSearchParams(location.search).get('tab') === 'performance' ? 'performance' : 'personal'
  );
  const [subTab, setSubTab] = useState('hostel'); // Hostel vs Transportation tab in sidebar widget
  const [showLoginModal, setShowLoginModal] = useState(false);

  // Academic Performance state (Assignments, Tests & Exam Results)
  const [performanceData, setPerformanceData] = useState(null);
  const [loadingPerformance, setLoadingPerformance] = useState(false);
  const [performanceError, setPerformanceError] = useState('');
  const [performanceFilter, setPerformanceFilter] = useState('ALL');
  const [showAnswerSheetModal, setShowAnswerSheetModal] = useState(false);
  const [answerSheetData, setAnswerSheetData] = useState(null);
  const [loadingAnswerSheet, setLoadingAnswerSheet] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'performance') {
      setActiveTab('performance');
    }
  }, [location.search]);

  const loadPerformance = React.useCallback(async () => {
    if (!id) return;
    setLoadingPerformance(true);
    setPerformanceError('');
    try {
      const fetchPerf = isTeacherPortal ? fetchTeacherStudentPerformanceApi : fetchStudentPerformanceApi;
      const res = await fetchPerf(id);
      const data = res?.data || res;
      setPerformanceData(data || null);
    } catch (err) {
      console.error('Error loading student performance:', err);
      setPerformanceError(err?.message || 'Failed to load student performance data.');
      setPerformanceData(null);
    } finally {
      setLoadingPerformance(false);
    }
  }, [id, isTeacherPortal]);

  useEffect(() => {
    loadPerformance();
  }, [loadPerformance]);

  const handleOpenStudentAnswerSheet = async (assignmentId) => {
    if (!assignmentId || !id) return;
    setShowAnswerSheetModal(true);
    setAnswerSheetData(null);
    setLoadingAnswerSheet(true);
    try {
      const fetchDetail = isTeacherPortal
        ? fetchTeacherStudentAssignmentSubmissionDetailApi
        : fetchStudentAssignmentSubmissionDetailApi;
      const res = await fetchDetail(assignmentId, id);
      const data = res?.data || res;
      setAnswerSheetData(data || null);
    } catch (err) {
      toast.error(err.message || 'Failed to load student answer sheet.');
      setShowAnswerSheetModal(false);
    } finally {
      setLoadingAnswerSheet(false);
    }
  };

  // Single-activity form state
  const [activityDate, setActivityDate] = useState(getTodayLocalDateStr);
  const [activityDescription, setActivityDescription] = useState('');
  const [activityPhotoFile, setActivityPhotoFile] = useState(null);
  const [activityPhotoPreview, setActivityPhotoPreview] = useState('');
  const activityPhotoInputRef = useRef(null);
  const activityPhotoPreviewRef = useRef('');
  const [submittingActivity, setSubmittingActivity] = useState(false);

  // Edit Activity Modal state
  const [editingActivity, setEditingActivity] = useState(null);
  const [editActivityDate, setEditActivityDate] = useState('');
  const [editActivityDescription, setEditActivityDescription] = useState('');
  const [editActivityPhotoFile, setEditActivityPhotoFile] = useState(null);
  const [editActivityPhotoPreview, setEditActivityPhotoPreview] = useState('');
  const [editActivityRemoveImage, setEditActivityRemoveImage] = useState(false);
  const editActivityPhotoInputRef = useRef(null);
  const editActivityPhotoPreviewRef = useRef('');
  const [savingActivityEdit, setSavingActivityEdit] = useState(false);

  // Activity Photo Preview Modal state
  const [activityPreviewModal, setActivityPreviewModal] = useState({
    show: false,
    imageUrl: '',
    title: 'Activity Photo',
    subtitle: '',
  });

  useEffect(() => {
    return () => {
      if (activityPhotoPreviewRef.current) {
        URL.revokeObjectURL(activityPhotoPreviewRef.current);
      }
      if (editActivityPhotoPreviewRef.current) {
        URL.revokeObjectURL(editActivityPhotoPreviewRef.current);
      }
    };
  }, []);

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
    if (!ALLOWED_ACTIVITY_IMAGE_TYPES.includes(file.type)) {
      toast.warning('Please select a valid image file (JPG, PNG, WEBP, or GIF).');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_ACTIVITY_IMAGE_BYTES) {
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

  const handleSubmitActivity = async (e) => {
    e.preventDefault();
    if (!activityDate) {
      toast.warning('Please select an activity date.');
      return;
    }
    if (!activityDescription.trim()) {
      toast.warning('Please enter an activity description.');
      return;
    }
    setSubmittingActivity(true);
    try {
      let uploadedImagePath = null;
      if (activityPhotoFile) {
        const uploadRes = await uploadFileApi(activityPhotoFile, 'student_activities');
        uploadedImagePath = uploadRes?.data?.file_path || uploadRes?.file_path || '';
        if (!uploadedImagePath) {
          throw new Error('Failed to upload activity photo.');
        }
      }

      const res = await addStudentActivityApi(id, {
        date: activityDate,
        activity_description: activityDescription.trim(),
        activity_image: uploadedImagePath,
        notify_parents: true,
      });
      if (res.success) {
        toast.success('Activity added successfully!');
        setActivityDescription('');
        setActivityDate(getTodayLocalDateStr());
        clearActivityPhoto();
        const reloadRes = await fetchStudentByIdApi(id);
        if (reloadRes.success && reloadRes.data) {
          setStudent(reloadRes.data.student);
        }
      } else {
        toast.error(res.message || 'Failed to add activity.');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Failed to submit activity.');
    } finally {
      setSubmittingActivity(false);
    }
  };

  const clearEditActivityPhoto = () => {
    if (editActivityPhotoPreviewRef.current) {
      URL.revokeObjectURL(editActivityPhotoPreviewRef.current);
      editActivityPhotoPreviewRef.current = '';
    }
    setEditActivityPhotoFile(null);
    setEditActivityPhotoPreview('');
    if (editActivityPhotoInputRef.current) {
      editActivityPhotoInputRef.current.value = '';
    }
  };

  const handleCloseEditActivityModal = () => {
    if (savingActivityEdit) return;
    clearEditActivityPhoto();
    setEditActivityRemoveImage(false);
    setEditingActivity(null);
  };

  const handleOpenEditActivityModal = (act) => {
    clearEditActivityPhoto();
    setEditActivityRemoveImage(false);
    setEditingActivity(act);
    setEditActivityDate(String(act.date || '').split('T')[0] || getTodayLocalDateStr());
    setEditActivityDescription(act.activity_description || '');
  };

  const handleEditActivityPhotoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_ACTIVITY_IMAGE_TYPES.includes(file.type)) {
      toast.warning('Please select a valid image file (JPG, PNG, WEBP, or GIF).');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_ACTIVITY_IMAGE_BYTES) {
      toast.warning('Activity photo must be 10 MB or smaller.');
      e.target.value = '';
      return;
    }
    if (editActivityPhotoPreviewRef.current) {
      URL.revokeObjectURL(editActivityPhotoPreviewRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    editActivityPhotoPreviewRef.current = nextUrl;
    setEditActivityPhotoFile(file);
    setEditActivityPhotoPreview(nextUrl);
    setEditActivityRemoveImage(false);
  };

  const handleSaveEditActivity = async (e) => {
    e.preventDefault();
    if (!editingActivity) return;
    if (!editActivityDate || !editActivityDescription.trim()) {
      toast.warning('Both date and activity description are required.');
      return;
    }

    setSavingActivityEdit(true);
    try {
      const payload = {
        date: editActivityDate,
        activity_description: editActivityDescription.trim(),
      };
      if (editActivityPhotoFile) {
        const uploadRes = await uploadFileApi(editActivityPhotoFile, 'student_activities');
        const uploadedPath = uploadRes?.data?.file_path || uploadRes?.file_path || '';
        if (!uploadedPath) {
          throw new Error('Failed to upload replacement activity photo.');
        }
        payload.activity_image = uploadedPath;
      } else if (editActivityRemoveImage) {
        payload.remove_image = true;
      }

      const res = await updateStudentActivityApi(editingActivity.id, payload);
      if (res?.success) {
        const updatedAct = res?.data?.activity;
        toast.success('Activity updated successfully.');
        setStudent((prev) => ({
          ...prev,
          activities: (prev.activities || []).map((a) =>
            a.id === editingActivity.id
              ? {
                  ...a,
                  date: updatedAct?.date ?? editActivityDate,
                  activity_description:
                    updatedAct?.activity_description ?? editActivityDescription.trim(),
                  activity_image:
                    updatedAct && Object.prototype.hasOwnProperty.call(updatedAct, 'activity_image')
                      ? updatedAct.activity_image
                      : editActivityRemoveImage
                      ? null
                      : a.activity_image,
                }
              : a
          ),
        }));
        clearEditActivityPhoto();
        setEditActivityRemoveImage(false);
        setEditingActivity(null);
      } else {
        toast.error(res?.message || 'Failed to update activity.');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Failed to update activity.');
    } finally {
      setSavingActivityEdit(false);
    }
  };

  const handleDeleteSavedActivity = async (actId) => {
    if (!(await confirmAction({ title: 'Delete Activity', message: 'Are you sure you want to delete this activity?', confirmText: 'Yes, Delete', variant: 'danger' }))) return;
    try {
      const res = await deleteStudentActivityApi(actId);
      if (res.success) {
        toast.success('Activity deleted successfully.');
        setStudent((prev) => ({
          ...prev,
          activities: (prev.activities || []).filter((a) => a.id !== actId),
        }));
      } else {
        toast.error(res.message || 'Failed to delete activity.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to delete activity.');
    }
  };

  useEffect(() => {
    const loadStudentDetails = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await fetchStudentByIdApi(id);
        if (res.success && res.data) {
          setStudent(res.data.student);
        } else {
          toast.error('Student record not found.');
          navigate(isTeacherPortal ? '/teacher/students' : '/admin/students');
        }
      } catch (err) {
        toast.error(err.message || 'Failed to load student details.');
        navigate(isTeacherPortal ? '/teacher/students' : '/admin/students');
      } finally {
        setLoading(false);
      }
    };

    loadStudentDetails();
  }, [id, navigate, isTeacherPortal]);

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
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
    } catch {
      // fallback
    }
    return str;
  };

  const getStudentAvatar = (s) => {
    const fallback = (s?.gender === 'Female' || s?.gender_name === 'Female')
      ? femaleUserDefault
      : maleUserDefault;
    return resolveImageUrl(s?.picture, fallback);
  };

  const getDocumentFileUrl = (doc) => {
    const raw = doc?.file_url || doc?.attachments || '';
    if (!raw || raw === '#' || String(raw).trim() === '') return '#';
    if (raw.startsWith('blob:')) return raw;
    const cleanPath = String(raw).trim().replace(/^\//, '');
    if (
      cleanPath.startsWith('http://') ||
      cleanPath.startsWith('https://') ||
      cleanPath.startsWith('data:') ||
      cleanPath.startsWith('upload/') ||
      cleanPath.startsWith('student/')
    ) {
      return resolveImageUrl(cleanPath, '#');
    }
    return resolveImageUrl(`upload/student/attachment/${cleanPath}`, '#');
  };

  const handleDownloadFile = async (fileUrl, fileName) => {
    if (!fileUrl || fileUrl === '#') {
      toast.warning('Document file URL is not available.');
      return;
    }
    try {
      const res = await fetch(fileUrl);
      if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'document.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      window.open(fileUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const getDefaultFallbackAvatar = (s) => {
    return (s?.gender === 'Female' || s?.gender_name === 'Female')
      ? femaleUserDefault
      : maleUserDefault;
  };

  if (loading) {
    return (
      <div className="content py-5 text-center">
        <Spinner animation="border" variant="primary" role="status" />
        <p className="mt-2 text-muted mb-0">Loading student details...</p>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="content py-4">
        <Card className="shadow-sm border-0 p-4 text-center">
          <NoData
            title="Student Not Found"
            message="Could not load student details."
            imageHeight={90}
            py={3}
          />
          <div className="mt-3">
            <Button as={Link} to={`${basePath}/students`} variant="primary" size="sm" className="px-4">
              <i className="ti ti-arrow-left me-1"></i> Back to Students
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const getMotherTongueName = (val) => {
    if (!val) return 'N/A';
    if (!/^\d+$/.test(String(val).trim())) return String(val);
    return 'N/A';
  };

  const motherTongueStr = student.mother_tongue_name || getMotherTongueName(student.mother_tongue);

  const rawLang = student.language_known ? String(student.language_known) : null;
  const languages = rawLang
    ? rawLang
        .split(',')
        .map((l) => getMotherTongueName(l.trim()))
        .filter((l) => l && l !== 'N/A')
    : [];

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Student Details</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item
              linkAs={Link}
              linkProps={{ to: isTeacherPortal ? '/teacher/dashboard' : '/admin/dashboard' }}
            >
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item
              linkAs={Link}
              linkProps={{ to: isTeacherPortal ? '/teacher/students' : '/admin/students' }}
            >
              Students
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Student Details</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            {highlightedAssignmentId && (
              <Button
                as={Link}
                to={`${basePath}/academics/assignments/submissions/${encodeParam(highlightedAssignmentId)}`}
                variant="outline-secondary"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-arrow-left me-1"></i>Back to Assignment Submissions
              </Button>
            )}
            {!isTeacherPortal ? (
              <>
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={() => setShowLoginModal(true)}
                >
                  <i className="ti ti-lock me-2"></i>Login Details
                </Button>
                {![3, 5].includes(Number(student.status)) ? (
                  <Button
                    as={Link}
                    to={`/admin/students/edit/${encodeParam(id)}`}
                    variant="primary"
                    className="d-inline-flex align-items-center"
                  >
                    <i className="ti ti-edit-circle me-2"></i>Edit Student
                  </Button>
                ) : student.promoted_to_student_id ? (
                  <Button
                    as={Link}
                    to={`/admin/students/${encodeParam(student.promoted_to_student_id)}`}
                    variant="primary"
                    className="d-inline-flex align-items-center"
                  >
                    <i className="ti ti-arrow-up-right me-2"></i>Go to Active Profile
                  </Button>
                ) : null}
              </>
            ) : (
              <Button
                as={Link}
                to="/teacher/students"
                variant="outline-secondary"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-arrow-left me-2"></i>Back to Students
              </Button>
            )}
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      {[3, 5].includes(Number(student.status)) && (
        <Alert
          variant="info"
          className="border-info-subtle d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 shadow-sm"
        >
          <div className="d-flex align-items-center gap-2">
            <i className="ti ti-archive fs-4 text-info"></i>
            <div>
              <strong className="d-block">
                {Number(student.status) === 5
                  ? 'Graduated Student Record (Read-Only)'
                  : 'Archived Promoted Record (Read-Only)'}
              </strong>
              <span className="small">
                {Number(student.status) === 5
                  ? 'This student has graduated. Historical academic records are preserved here and cannot be edited or re-activated.'
                  : `This student was moved${
                      student.promoted_to_class_name ? ` to ${student.promoted_to_class_name}` : ''
                    }${
                      student.promoted_to_academic_year ? ` (${student.promoted_to_academic_year})` : ''
                    }. This past session record is read-only and cannot be edited or re-activated.`}
              </span>
            </div>
          </div>
          {student.promoted_to_student_id && (
            <Button
              as={Link}
              to={`${basePath}/students/${encodeParam(student.promoted_to_student_id)}`}
              variant="primary"
              size="sm"
              className="fw-semibold d-inline-flex align-items-center flex-shrink-0"
            >
              <i className="ti ti-arrow-up-right me-1"></i>Go to Active Profile
            </Button>
          )}
        </Alert>
      )}

      <Row className="g-3">
        {/* Student Information Sidebar */}
        <Col xxl={3} xl={4}>
          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white">
              <div className="d-flex align-items-center flex-wrap row-gap-3">
                <Avatar
                  src={student?.picture}
                  name={student?.full_name}
                  size={80}
                  rounded={false}
                  className="me-3 flex-shrink-0 border"
                  style={{ borderRadius: '10px' }}
                />
                <div className="overflow-hidden">
                  {(() => {
                    const statusMeta = getStudentStatusMeta(student.status);
                    return (
                      <Badge
                        bg={statusMeta.bg}
                        text={statusMeta.text}
                        className={`border ${statusMeta.border} d-inline-flex align-items-center mb-1`}
                      >
                        <i className="ti ti-circle-filled me-1" style={{ fontSize: '0.5rem' }}></i>
                        {statusMeta.label}
                      </Badge>
                    );
                  })()}
                  <h5 className="mb-1 text-truncate fw-bold">{student.full_name}</h5>
                  <p className="text-primary mb-0">{student.admission_number || 'N/A'}</p>
                </div>
              </div>
            </Card.Header>

            {/* Basic Information */}
            <Card.Body>
              <h5 className="mb-3 fw-bold">Basic Information</h5>
              <dl className="row mb-0">
                <dt className="col-6 fw-medium text-dark mb-3">Campus</dt>
                <dd className="col-6 mb-3 text-dark">{student.branch_name || 'Main Campus'}</dd>

                <dt className="col-6 fw-medium text-dark mb-3">Roll No</dt>
                <dd className="col-6 mb-3">{student.roll_number || 'N/A'}</dd>

                <dt className="col-6 fw-medium text-dark mb-3">Gender</dt>
                <dd className="col-6 mb-3">
                  {student.gender_name ||
                    (student.gender === 1 || student.gender === '1'
                      ? 'Male'
                      : student.gender === 2 || student.gender === '2'
                      ? 'Female'
                      : student.gender === 3 || student.gender === '3'
                      ? 'Others'
                      : student.gender) ||
                    'N/A'}
                </dd>

                <dt className="col-6 fw-medium text-dark mb-3">Date Of Birth</dt>
                <dd className="col-6 mb-3">{formatDate(student.date_of_birth)}</dd>

                <dt className="col-6 fw-medium text-dark mb-3">Blood Group</dt>
                <dd className="col-6 mb-3">{student.blood_group_name || student.blood_group || 'N/A'}</dd>

                <dt className="col-6 fw-medium text-dark mb-3">House</dt>
                <dd className="col-6 mb-3">{student.house_name || student.house || 'N/A'}</dd>

                <dt className="col-6 fw-medium text-dark mb-3">Religion</dt>
                <dd className="col-6 mb-3">{student.religion_name || student.religion || 'N/A'}</dd>

                <dt className="col-6 fw-medium text-dark mb-3">Category</dt>
                <dd className="col-6 mb-3">{student.category_name || student.category || 'N/A'}</dd>

                <dt className="col-6 fw-medium text-dark mb-3">Mother tongue</dt>
                <dd className="col-6 mb-3">{student.mother_tongue_name || motherTongueStr || 'N/A'}</dd>

                <dt className="col-6 fw-medium text-dark mb-0">Language</dt>
                <dd className="col-6 mb-0">
                  {languages.length > 0 ? (
                    languages.map((lang, idx) => (
                      <Badge key={idx} bg="light" text="dark" className="border me-1 mb-1">
                        {lang}
                      </Badge>
                    ))
                  ) : (
                    'N/A'
                  )}
                </dd>
              </dl>
            </Card.Body>
            {/* /Basic Information */}
          </Card>

          <Card className="shadow-sm">
            <Card.Body>
              <h5 className="mb-3 fw-bold">Primary Contact Info</h5>
              <div className="d-flex align-items-center mb-3">
                <span
                  className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                  style={ICON_BOX_STYLE}
                >
                  <i className="ti ti-phone fs-5"></i>
                </span>
                <div>
                  <span className="text-dark fw-medium d-block">Phone Number</span>
                  <p className="mb-0 text-muted">{student.primary_contact_number || 'N/A'}</p>
                </div>
              </div>
              <div className="d-flex align-items-center">
                <span
                  className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                  style={ICON_BOX_STYLE}
                >
                  <i className="ti ti-mail fs-5"></i>
                </span>
                <div className="overflow-hidden">
                  <span className="text-dark fw-medium d-block">Email Address</span>
                  <p className="mb-0 text-muted text-break">{student.email_address || 'N/A'}</p>
                </div>
              </div>
            </Card.Body>
          </Card>
        </Col>
        {/* /Student Information */}

        <Col xxl={9} xl={8}>
          {/* Navigation Tabs */}
          <Nav
            variant="tabs"
            activeKey={activeTab}
            onSelect={(key) => key && setActiveTab(key)}
            className="mb-3"
          >
            <Nav.Item>
              <Nav.Link eventKey="personal">
                Personal Information
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="parents">
                Parents &amp; Guardian Information
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="siblings">
                Siblings
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="address">
                Address
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="transport">
                Transport Information
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="hostel">
                Hostel Information
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="documents">
                Documents
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="medical">
                Medical History
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="activity">
                Activity
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="previous">
                Previous School Details
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link eventKey="performance">
                Academic Performance
              </Nav.Link>
            </Nav.Item>
          </Nav>
          {/* /Navigation Tabs */}

          <Row id="detailsMainDiv" className="g-3">
              {activeTab === 'personal' && (
                <>
                  {/* Parents Summary Bar */}
                  <Col xxl={12}>
                    <Card className="shadow-sm">
                      <Card.Body>
                        <div className="border rounded p-3 pb-0">
                          <Row>
                            <Col sm={6} lg={4}>
                              <div className="d-flex align-items-center mb-3">
                                <Avatar
                                  src={student?.picture}
                                  name={student?.full_name}
                                  size={45}
                                  rounded={true}
                                  className="me-2 flex-shrink-0"
                                />
                                <div className="ms-2 overflow-hidden">
                                  <h6 className="text-truncate mb-0 fw-semibold">{student.full_name}</h6>
                                </div>
                              </div>
                            </Col>
                            <Col sm={6} lg={4}>
                              <div className="mb-3">
                                <p className="text-dark fw-medium mb-1">Phone</p>
                                <p className="mb-0 text-muted">{student.primary_contact_number || 'N/A'}</p>
                              </div>
                            </Col>
                            <Col sm={6} lg={4}>
                              <div className="d-flex align-items-center justify-content-between">
                                <div className="mb-3 overflow-hidden me-3">
                                  <p className="text-dark fw-medium mb-1">Email</p>
                                  <p className="text-truncate mb-0">
                                    <span className="text-dark">{student.email_address || 'N/A'}</span>
                                  </p>
                                </div>
                              </div>
                            </Col>
                          </Row>
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>

                  <Col xxl={6} className="d-flex">
                    <Card className="shadow-sm flex-fill">
                      <Card.Body className="pb-1">
                        <Row>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Academic Year</p>
                              <p className="mb-0">{student.academic_year_range || student.academic_year_name || student.academic_year_display || (student.academic_year && !/^\d+$/.test(String(student.academic_year).trim()) ? student.academic_year : (student.academic_year_id ? `Academic Year ${student.academic_year_id}` : '—'))}</p>
                            </div>
                          </Col>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Admission Date</p>
                              <p className="mb-0">{formatDate(student.admission_date)}</p>
                            </div>
                          </Col>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Admission Number</p>
                              <p className="text-primary fw-semibold mb-0">{student.admission_number || 'N/A'}</p>
                            </div>
                          </Col>
                        </Row>
                      </Card.Body>
                    </Card>
                  </Col>

                  <Col xxl={6} className="d-flex">
                    <Card className="shadow-sm flex-fill">
                      <Card.Body className="pb-1">
                        <Row>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Class</p>
                              <p className="mb-0">{student.class_name || 'N/A'}</p>
                            </div>
                          </Col>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Section</p>
                              <p className="mb-0">{student.section_name || 'N/A'}</p>
                            </div>
                          </Col>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Roll Number</p>
                              <p className="mb-0">{student.roll_number || 'N/A'}</p>
                            </div>
                          </Col>
                        </Row>
                      </Card.Body>
                    </Card>
                  </Col>

                  <Col xxl={6} className="d-flex">
                    <Card className="shadow-sm flex-fill">
                      <Card.Body className="pb-1">
                        <Row>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Gender</p>
                              <p className="mb-0">
                                {student.gender_name ||
                                  (student.gender === 1 || student.gender === '1'
                                    ? 'Male'
                                    : student.gender === 2 || student.gender === '2'
                                    ? 'Female'
                                    : student.gender === 3 || student.gender === '3'
                                    ? 'Others'
                                    : student.gender) ||
                                  'N/A'}
                              </p>
                            </div>
                          </Col>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Date of Birth</p>
                              <p className="mb-0">{formatDate(student.date_of_birth)}</p>
                            </div>
                          </Col>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Blood Group</p>
                              <p className="mb-0">{student.blood_group_name || student.blood_group || 'N/A'}</p>
                            </div>
                          </Col>
                        </Row>
                      </Card.Body>
                    </Card>
                  </Col>

                  <Col xxl={6} className="d-flex">
                    <Card className="shadow-sm flex-fill">
                      <Card.Body className="pb-1">
                        <Row>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">House</p>
                              <p className="mb-0">{student.house_name || student.house || 'N/A'}</p>
                            </div>
                          </Col>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Religion</p>
                              <p className="mb-0">{student.religion_name || student.religion || 'N/A'}</p>
                            </div>
                          </Col>
                          <Col md={4}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Category</p>
                              <p className="mb-0">{student.category_name || student.category || 'N/A'}</p>
                            </div>
                          </Col>
                        </Row>
                      </Card.Body>
                    </Card>
                  </Col>

                  <Col xxl={12} className="d-flex">
                    <Card className="shadow-sm flex-fill">
                      <Card.Body className="pb-1">
                        <Row>
                          <Col md={6}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Mother Tongue</p>
                              <p className="mb-0">{student.mother_tongue_name || motherTongueStr || 'N/A'}</p>
                            </div>
                          </Col>
                          <Col md={6}>
                            <div className="mb-3">
                              <p className="text-dark fw-medium mb-1">Language Known</p>
                              <p className="mb-0">{student.language_known || 'N/A'}</p>
                            </div>
                          </Col>
                        </Row>
                      </Card.Body>
                    </Card>
                  </Col>

                  {/* Sibling Information Card */}
                  <Col xxl={6} className="d-flex">
                    <Card className="shadow-sm w-100">
                      <Card.Body>
                        <h5 className="mb-3 fw-bold">Sibling Information</h5>
                        {Array.isArray(student.siblings) && student.siblings.length > 0 ? (
                          <div className="d-flex flex-column gap-2">
                            {student.siblings.map((sib, idx) => {
                              const linkedId = sib.is_linked ? (sib.sibling_student_id || sib.id) : null;
                              const displayName = sib.full_name || sib.student_name || 'N/A';
                              return (
                                <div
                                  key={sib.record_id || linkedId || idx}
                                  className="d-flex align-items-center justify-content-between p-2 border rounded bg-light"
                                >
                                  <div className="d-flex align-items-center gap-2">
                                    <Avatar
                                      src={linkedId ? sib.picture : null}
                                      name={displayName}
                                      size={36}
                                      rounded={true}
                                    />
                                    <div>
                                      <div className="d-flex align-items-center gap-2 flex-wrap">
                                        {linkedId ? (
                                          <Link
                                            to={`/admin/students/${encodeParam(linkedId)}`}
                                            className="fw-semibold text-dark text-decoration-none"
                                          >
                                            {displayName}
                                          </Link>
                                        ) : (
                                          <span className="fw-semibold text-dark">{displayName}</span>
                                        )}
                                        {!linkedId && (
                                          <Badge
                                            bg="secondary-subtle"
                                            text="secondary"
                                            className="border border-secondary-subtle"
                                          >
                                            Manual Entry
                                          </Badge>
                                        )}
                                      </div>
                                      <small className="text-muted">
                                        {linkedId ? (
                                          <>
                                            Adm: {sib.admission_number || 'N/A'} | Class:{' '}
                                            {sib.class_name || '-'}{' '}
                                            {sib.section_name ? `(${sib.section_name})` : ''}
                                            {sib.roll_number ? ` | Roll: ${sib.roll_number}` : ''}
                                          </>
                                        ) : (
                                          <>
                                            Class: {sib.class_name || '-'}
                                            {sib.section_name ? ` (${sib.section_name})` : ''}
                                            {sib.roll_number ? ` | Roll: ${sib.roll_number}` : ''}
                                          </>
                                        )}
                                      </small>
                                    </div>
                                  </div>
                                  {linkedId && (
                                    <Button
                                      as={Link}
                                      to={`/admin/students/${encodeParam(linkedId)}`}
                                      size="sm"
                                      variant="outline-primary"
                                    >
                                      View
                                    </Button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <NoData title="No Siblings Linked" message="" imageHeight={80} py={2} />
                        )}
                      </Card.Body>
                    </Card>
                  </Col>

                  {/* Hostel & Transport Tabbed Widget */}
                  <Col xxl={6} className="d-flex">
                    <Card className="shadow-sm w-100">
                      <Card.Body className="pb-2">
                        <Tabs
                          id="student-hostel-transport-tabs"
                          activeKey={subTab}
                          onSelect={(k) => k && setSubTab(k)}
                          className="mb-3"
                        >
                          <Tab eventKey="hostel" title="Hostel">
                            <div className="p-2">
                              {student.hostel_name || student.room_number ? (
                                <div className="d-flex align-items-center mb-2">
                                  <span
                                    className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                                    style={ICON_BOX_STYLE}
                                  >
                                    <i className="ti ti-building-fortress fs-5"></i>
                                  </span>
                                  <div>
                                    <h6 className="mb-1 fw-semibold">{student.hostel_name || 'N/A'}</h6>
                                    <p className="text-primary mb-0">Room No : {student.room_number || 'N/A'}</p>
                                  </div>
                                </div>
                              ) : (
                                <NoData title="No Hostel Details Found" message="" imageHeight={70} py={2} />
                              )}
                            </div>
                          </Tab>

                          <Tab eventKey="transport" title="Transportation">
                            <div className="p-2">
                              {student.transport_route || student.bus_name || student.vehicle_number || student.pickup_point || student.drop_point ? (
                                <>
                                  <div className="d-flex align-items-center mb-3">
                                    <span
                                      className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                                      style={ICON_BOX_STYLE}
                                    >
                                      <i className="ti ti-bus fs-5"></i>
                                    </span>
                                    <div>
                                      <span className="small mb-1 d-block text-muted">Route</span>
                                      <p className="text-dark mb-0 fw-semibold">{student.transport_route || 'N/A'}</p>
                                    </div>
                                  </div>

                                  <Row className="g-3">
                                    <Col sm={6}>
                                      <div className="d-flex align-items-center">
                                        <span
                                          className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                                          style={ICON_BOX_STYLE}
                                        >
                                          <i className="ti ti-bus fs-5"></i>
                                        </span>
                                        <div>
                                          <span className="small mb-1 d-block text-muted">Bus Name</span>
                                          <p className="text-dark mb-0">{student.bus_name || 'N/A'}</p>
                                        </div>
                                      </div>
                                    </Col>
                                    <Col sm={6}>
                                      <div className="d-flex align-items-center">
                                        <span
                                          className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                                          style={ICON_BOX_STYLE}
                                        >
                                          <i className="ti ti-bus fs-5"></i>
                                        </span>
                                        <div>
                                          <span className="small mb-1 d-block text-muted">Bus Number</span>
                                          <p className="text-dark mb-0">{student.vehicle_number || 'N/A'}</p>
                                        </div>
                                      </div>
                                    </Col>
                                    <Col sm={6}>
                                      <div className="d-flex align-items-center">
                                        <span
                                          className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                                          style={ICON_BOX_STYLE}
                                        >
                                          <i className="ti ti-location-pin fs-5"></i>
                                        </span>
                                        <div>
                                          <span className="small mb-1 d-block text-muted">Pickup Point</span>
                                          <p className="text-dark mb-0">{student.pickup_point || 'N/A'}</p>
                                        </div>
                                      </div>
                                    </Col>
                                    <Col sm={6}>
                                      <div className="d-flex align-items-center">
                                        <span
                                          className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                                          style={ICON_BOX_STYLE}
                                        >
                                          <i className="ti ti-location-pin fs-5"></i>
                                        </span>
                                        <div>
                                          <span className="small mb-1 d-block text-muted">Drop Point</span>
                                          <p className="text-dark mb-0">{student.drop_point || 'N/A'}</p>
                                        </div>
                                      </div>
                                    </Col>
                                  </Row>
                                </>
                              ) : (
                                <NoData title="No Transport Details Found" message="" imageHeight={70} py={2} />
                              )}
                            </div>
                          </Tab>
                        </Tabs>
                      </Card.Body>
                    </Card>
                  </Col>
                </>
              )}

              {/* Parents & Guardian Information Tab */}
              {activeTab === 'parents' && (
                <>
                  {/* Father / Guardian Card */}
                  <Col xxl={12} className="d-flex">
                    <Card className="shadow-sm w-100">
                      <Card.Body>
                        <div className="border rounded p-3 pb-0">
                          <Row>
                            <Col sm={6} lg={4}>
                              <div className="d-flex align-items-center mb-3">
                                <Avatar
                                  src={student.father_picture || student.father_info?.father_picture || student.parent_picture}
                                  name={
                                    student.father_name ||
                                    (student.father_info
                                      ? `${student.father_info.father_first_name || ''} ${student.father_info.father_last_name || ''}`.trim()
                                      : '') ||
                                    student.parent_name ||
                                    'Father'
                                  }
                                  size={45}
                                  rounded={false}
                                  className="flex-shrink-0 me-2 border"
                                />
                                <div className="ms-2 overflow-hidden">
                                  <h6 className="text-truncate mb-1 fw-semibold">
                                    {student.father_name || (student.father_info ? `${student.father_info.father_first_name || ''} ${student.father_info.father_last_name || ''}`.trim() : '') || student.parent_name || 'N/A'}
                                  </h6>
                                  <p className="mb-0 text-muted">{student.father_relation || 'Father'}</p>
                                </div>
                              </div>
                            </Col>
                            <Col sm={6} lg={4}>
                              <div className="mb-3">
                                <p className="text-dark fw-medium mb-1">Phone</p>
                                <p className="mb-0">{student.father_phone || student.father_info?.father_phone || student.parent_phone || 'N/A'}</p>
                              </div>
                            </Col>
                            <Col sm={6} lg={4}>
                              <div className="d-flex align-items-center justify-content-between">
                                <div className="mb-3 overflow-hidden me-3">
                                  <p className="text-dark fw-medium mb-1">Email</p>
                                  <p className="text-truncate mb-0">
                                    <span className="text-dark">{student.father_email || student.father_info?.father_email || student.parent_email || 'N/A'}</span>
                                  </p>
                                </div>
                              </div>
                            </Col>
                          </Row>
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>

                  {/* Father / Guardian Address */}
                  <Col xxl={12} className="d-flex">
                    <Card className="shadow-sm flex-fill">
                      <Card.Header className="bg-white">
                        <Card.Title as="h5" className="mb-0 fw-bold">Address</Card.Title>
                      </Card.Header>
                      <Card.Body>
                        <Row>
                          <Col md={6} className="d-flex align-items-center">
                            <span
                              className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                              style={ICON_BOX_STYLE}
                            >
                              <i className="ti ti-map-pins fs-5"></i>
                            </span>
                            <div>
                              <p className="text-dark fw-medium mb-1">Permanent Address</p>
                              <p className="mb-0">{student.father_address || student.address || 'N/A'}</p>
                            </div>
                          </Col>
                        </Row>
                      </Card.Body>
                    </Card>
                  </Col>

                  {/* Mother Card */}
                  <Col xxl={12} className="d-flex">
                    <Card className="shadow-sm w-100">
                      <Card.Body>
                        <div className="border rounded p-3 pb-0">
                          <Row>
                            <Col sm={6} lg={4}>
                              <div className="d-flex align-items-center mb-3">
                                <Avatar
                                  src={student.mother_picture || student.mother_info?.mother_picture}
                                  name={
                                    student.mother_name ||
                                    (student.mother_info
                                      ? `${student.mother_info.mother_first_name || ''} ${student.mother_info.mother_last_name || ''}`.trim()
                                      : '') ||
                                    'Mother'
                                  }
                                  size={45}
                                  rounded={false}
                                  className="flex-shrink-0 me-2 border"
                                />
                                <div className="ms-2 overflow-hidden">
                                  <h6 className="text-truncate mb-1 fw-semibold">
                                    {student.mother_name || (student.mother_info ? `${student.mother_info.mother_first_name || ''} ${student.mother_info.mother_last_name || ''}`.trim() : '') || 'N/A'}
                                  </h6>
                                  <p className="mb-0 text-muted">Mother</p>
                                </div>
                              </div>
                            </Col>
                            <Col sm={6} lg={4}>
                              <div className="mb-3">
                                <p className="text-dark fw-medium mb-1">Phone</p>
                                <p className="mb-0">{student.mother_phone || student.mother_info?.mother_phone || 'N/A'}</p>
                              </div>
                            </Col>
                            <Col sm={6} lg={4}>
                              <div className="d-flex align-items-center justify-content-between">
                                <div className="mb-3 overflow-hidden me-3">
                                  <p className="text-dark fw-medium mb-1">Email</p>
                                  <p className="text-truncate mb-0">
                                    <span className="text-dark">{student.mother_email || student.mother_info?.mother_email || 'N/A'}</span>
                                  </p>
                                </div>
                              </div>
                            </Col>
                          </Row>
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>

                  {/* Mother Address */}
                  <Col xxl={12} className="d-flex">
                    <Card className="shadow-sm flex-fill">
                      <Card.Header className="bg-white">
                        <Card.Title as="h5" className="mb-0 fw-bold">Address</Card.Title>
                      </Card.Header>
                      <Card.Body>
                        <Row>
                          <Col md={6} className="d-flex align-items-center">
                            <span
                              className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                              style={ICON_BOX_STYLE}
                            >
                              <i className="ti ti-map-pins fs-5"></i>
                            </span>
                            <div>
                              <p className="text-dark fw-medium mb-1">Permanent Address</p>
                              <p className="mb-0">{student.mother_address || student.address || 'N/A'}</p>
                            </div>
                          </Col>
                        </Row>
                      </Card.Body>
                    </Card>
                  </Col>

                  {/* Other Guardian Card (if applicable) */}
                  {(student.guardian_relation === 3 || student.guardian_relation === '3' || student.other_guardian_first_name || (student.other_guardian_info && student.other_guardian_info.first_name)) && (
                    <Col xxl={12} className="d-flex">
                      <Card className="shadow-sm w-100">
                        <Card.Body>
                          <div className="border rounded p-3 pb-0">
                            <Row>
                              <Col sm={6} lg={4}>
                                <div className="d-flex align-items-center mb-3">
                                  <Avatar
                                    src={student.other_guardian_picture || student.other_guardian_info?.picture}
                                    name={
                                      student.other_guardian_info?.first_name
                                        ? `${student.other_guardian_info.first_name} ${student.other_guardian_info.last_name || ''}`.trim()
                                        : student.other_guardian_first_name
                                        ? `${student.other_guardian_first_name} ${student.other_guardian_last_name || ''}`.trim()
                                        : 'Guardian'
                                    }
                                    size={45}
                                    rounded={false}
                                    className="flex-shrink-0 me-2 border"
                                  />
                                  <div className="ms-2 overflow-hidden">
                                    <h6 className="text-truncate mb-1 fw-semibold">
                                      {student.other_guardian_info?.first_name ? `${student.other_guardian_info.first_name} ${student.other_guardian_info.last_name || ''}`.trim() : (student.other_guardian_first_name ? `${student.other_guardian_first_name} ${student.other_guardian_last_name || ''}`.trim() : 'Guardian')}
                                    </h6>
                                    <p className="mb-0 text-muted">{student.other_guardian_info?.relation || student.other_guardian_relation || 'Guardian'}</p>
                                  </div>
                                </div>
                              </Col>
                              <Col sm={6} lg={4}>
                                <div className="mb-3">
                                  <p className="text-dark fw-medium mb-1">Phone</p>
                                  <p className="mb-0">{student.other_guardian_info?.phone || student.other_guardian_phone || 'N/A'}</p>
                                </div>
                              </Col>
                              <Col sm={6} lg={4}>
                                <div className="d-flex align-items-center justify-content-between">
                                  <div className="mb-3 overflow-hidden me-3">
                                    <p className="text-dark fw-medium mb-1">Email</p>
                                    <p className="text-truncate mb-0">
                                      <span className="text-dark">{student.other_guardian_info?.email || student.other_guardian_email || 'N/A'}</span>
                                    </p>
                                  </div>
                                </div>
                              </Col>
                            </Row>
                          </div>
                        </Card.Body>
                      </Card>
                    </Col>
                  )}
                </>
              )}

              {/* Address Tab */}
              {activeTab === 'address' && (
                <Col xxl={12}>
                  <Card className="shadow-sm">
                    <Card.Body>
                      <Row className="g-3">
                        {/* Current Address Card */}
                        <Col md={6}>
                          <div className="border rounded p-3 h-100">
                            <div className="d-flex align-items-center mb-3">
                              <span
                                className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-primary"
                                style={ICON_BOX_STYLE}
                              >
                                <i className="ti ti-map-pin fs-5"></i>
                              </span>
                              <div>
                                <h6 className="fw-bold text-dark mb-0">Current Address</h6>
                                <small className="text-muted">Present residential address</small>
                              </div>
                            </div>
                            <Row className="g-2">
                              <Col xs={12}>
                                <p className="text-dark fw-medium mb-1">Address Line 1</p>
                                <p className="text-muted mb-2">
                                  {student.current_address?.address1 ||
                                    (typeof student.address === 'string' ? student.address : '') ||
                                    'N/A'}
                                </p>
                              </Col>
                              {Boolean(student.current_address?.address2) && (
                                <Col xs={12}>
                                  <p className="text-dark fw-medium mb-1">Address Line 2</p>
                                  <p className="text-muted mb-2">{student.current_address.address2}</p>
                                </Col>
                              )}
                              <Col sm={6}>
                                <p className="text-dark fw-medium mb-1">City</p>
                                <p className="text-muted mb-2">{student.current_address?.city_name || 'N/A'}</p>
                              </Col>
                              <Col sm={6}>
                                <p className="text-dark fw-medium mb-1">State</p>
                                <p className="text-muted mb-2">{student.current_address?.state_name || 'N/A'}</p>
                              </Col>
                              <Col sm={6}>
                                <p className="text-dark fw-medium mb-1">Country</p>
                                <p className="text-muted mb-2">{student.current_address?.country_name || 'N/A'}</p>
                              </Col>
                              <Col sm={6}>
                                <p className="text-dark fw-medium mb-1">Postal Code</p>
                                <p className="text-muted mb-2">{student.current_address?.postal_code || 'N/A'}</p>
                              </Col>
                            </Row>
                          </div>
                        </Col>

                        {/* Permanent Address Card */}
                        <Col md={6}>
                          <div className="border rounded p-3 h-100">
                            <div className="d-flex align-items-center mb-3">
                              <span
                                className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-success"
                                style={ICON_BOX_STYLE}
                              >
                                <i className="ti ti-map-pins fs-5"></i>
                              </span>
                              <div>
                                <h6 className="fw-bold text-dark mb-0">Permanent Address</h6>
                                <small className="text-muted">Permanent / Home address</small>
                              </div>
                            </div>
                            <Row className="g-2">
                              <Col xs={12}>
                                <p className="text-dark fw-medium mb-1">Address Line 1</p>
                                <p className="text-muted mb-2">
                                  {student.permanent_address?.address1 ||
                                    student.current_address?.address1 ||
                                    (typeof student.address === 'string' ? student.address : '') ||
                                    'N/A'}
                                </p>
                              </Col>
                              {Boolean(student.permanent_address?.address2) && (
                                <Col xs={12}>
                                  <p className="text-dark fw-medium mb-1">Address Line 2</p>
                                  <p className="text-muted mb-2">{student.permanent_address.address2}</p>
                                </Col>
                              )}
                              <Col sm={6}>
                                <p className="text-dark fw-medium mb-1">City</p>
                                <p className="text-muted mb-2">
                                  {student.permanent_address?.city_name ||
                                    student.current_address?.city_name ||
                                    'N/A'}
                                </p>
                              </Col>
                              <Col sm={6}>
                                <p className="text-dark fw-medium mb-1">State</p>
                                <p className="text-muted mb-2">
                                  {student.permanent_address?.state_name ||
                                    student.current_address?.state_name ||
                                    'N/A'}
                                </p>
                              </Col>
                              <Col sm={6}>
                                <p className="text-dark fw-medium mb-1">Country</p>
                                <p className="text-muted mb-2">
                                  {student.permanent_address?.country_name ||
                                    student.current_address?.country_name ||
                                    'N/A'}
                                </p>
                              </Col>
                              <Col sm={6}>
                                <p className="text-dark fw-medium mb-1">Postal Code</p>
                                <p className="text-muted mb-2">
                                  {student.permanent_address?.postal_code ||
                                    student.current_address?.postal_code ||
                                    'N/A'}
                                </p>
                              </Col>
                            </Row>
                          </div>
                        </Col>
                      </Row>
                    </Card.Body>
                  </Card>
                </Col>
              )}

              {/* Transport Information Tab */}
              {activeTab === 'transport' && (
                <>
                  {student.transport_route || student.bus_name || student.vehicle_number || student.pickup_point || student.drop_point ? (
                    <>
                      <Col xxl={12} className="d-flex">
                        <Card className="shadow-sm w-100">
                          <Card.Body>
                            <div className="border rounded p-3 pb-0">
                              <Row>
                                <Col sm={6} lg={4}>
                                  <div className="mb-3">
                                    <p className="text-dark fw-medium mb-1">Route</p>
                                    <p className="mb-0">{student.transport_route || 'N/A'}</p>
                                  </div>
                                </Col>
                                <Col sm={6} lg={4}>
                                  <div className="d-flex align-items-center justify-content-between">
                                    <div className="mb-3 overflow-hidden me-3">
                                      <p className="text-dark fw-medium mb-1">Bus Name</p>
                                      <p className="text-truncate mb-0">
                                        <span className="text-dark">{student.bus_name || 'N/A'}</span>
                                      </p>
                                    </div>
                                  </div>
                                </Col>
                                <Col sm={6} lg={4}>
                                  <div className="d-flex align-items-center justify-content-between">
                                    <div className="mb-3 overflow-hidden me-3">
                                      <p className="text-dark fw-medium mb-1">Bus Number</p>
                                      <p className="text-truncate mb-0">
                                        <span className="text-dark">{student.vehicle_number || 'N/A'}</span>
                                      </p>
                                    </div>
                                  </div>
                                </Col>
                              </Row>
                            </div>
                          </Card.Body>
                        </Card>
                      </Col>

                      <Col xxl={12} className="d-flex">
                        <Card className="shadow-sm flex-fill">
                          <Card.Header className="bg-white">
                            <Card.Title as="h5" className="mb-0 fw-bold">Address</Card.Title>
                          </Card.Header>
                          <Card.Body>
                            <Row className="g-3">
                              <Col md={6} className="d-flex align-items-center">
                                <span
                                  className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                                  style={ICON_BOX_STYLE}
                                >
                                  <i className="ti ti-map-pin-up fs-5"></i>
                                </span>
                                <div>
                                  <p className="text-dark fw-medium mb-1">Pickup Point</p>
                                  <p className="mb-0">{student.pickup_point || 'N/A'}</p>
                                </div>
                              </Col>
                              <Col md={6} className="d-flex align-items-center">
                                <span
                                  className="d-inline-flex align-items-center justify-content-center rounded bg-light border me-2 flex-shrink-0 text-secondary"
                                  style={ICON_BOX_STYLE}
                                >
                                  <i className="ti ti-map-pins fs-5"></i>
                                </span>
                                <div>
                                  <p className="text-dark fw-medium mb-1">Drop Point</p>
                                  <p className="mb-0">{student.drop_point || 'N/A'}</p>
                                </div>
                              </Col>
                            </Row>
                          </Card.Body>
                        </Card>
                      </Col>
                    </>
                  ) : (
                    <Col xxl={12}>
                      <Card className="shadow-sm">
                        <Card.Body>
                          <NoData title="No Transport Details Found" message="" imageHeight={90} py={3} />
                        </Card.Body>
                      </Card>
                    </Col>
                  )}
                </>
              )}

              {/* Hostel Information Tab */}
              {activeTab === 'hostel' && (
                <Col xxl={12} className="d-flex">
                  <Card className="shadow-sm w-100">
                    <Card.Body>
                      {student.hostel_name || student.room_number ? (
                        <div className="border rounded p-3 pb-0">
                          <Row>
                            <Col sm={6} lg={6}>
                              <div className="mb-3">
                                <p className="text-dark fw-medium mb-1">Hostel Name</p>
                                <p className="mb-0">{student.hostel_name || 'N/A'}</p>
                              </div>
                            </Col>
                            <Col sm={6} lg={6}>
                              <div className="d-flex align-items-center justify-content-between">
                                <div className="mb-3 overflow-hidden me-3">
                                  <p className="text-dark fw-medium mb-1">Room Number</p>
                                  <p className="text-truncate mb-0">
                                    <span className="text-dark">{student.room_number || 'N/A'}</span>
                                  </p>
                                </div>
                              </div>
                            </Col>
                          </Row>
                        </div>
                      ) : (
                        <NoData title="No Hostel Details Found" message="" imageHeight={90} py={3} />
                      )}
                    </Card.Body>
                  </Card>
                </Col>
              )}

              {/* Documents Tab */}
              {activeTab === 'documents' && (
                <Col xxl={12} className="d-flex">
                  <Card className="shadow-sm flex-fill">
                    <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                      <Card.Title as="h5" className="mb-0 fw-bold">Documents</Card.Title>
                      <Badge bg="primary">
                        {student.documents?.length || 0} Attached
                      </Badge>
                    </Card.Header>
                    <Card.Body>
                      {student.documents && student.documents.length > 0 ? (
                        student.documents.map((doc) => {
                          const docType = doc.document_type_name || 'Document';
                          const fileName = doc.file_name || doc.attachments || 'attachment.pdf';
                          const fileUrl = getDocumentFileUrl(doc);

                          const isPdf = fileName.toLowerCase().endsWith('.pdf') || (doc.attachments && doc.attachments.toLowerCase().endsWith('.pdf'));
                          const isImg = fileName.toLowerCase().match(/\.(jpg|jpeg|png|webp|svg)$/) || (doc.attachments && doc.attachments.toLowerCase().match(/\.(jpg|jpeg|png|webp|svg)$/));

                          return (
                            <div
                              key={doc.id}
                              className="bg-light border rounded d-flex align-items-center justify-content-between mb-3 p-3"
                            >
                              <div className="d-flex align-items-center overflow-hidden">
                                <span
                                  className="d-inline-flex align-items-center justify-content-center rounded bg-white border flex-shrink-0 text-primary"
                                  style={ICON_BOX_STYLE}
                                >
                                  {isPdf ? (
                                    <i className="ti ti-pdf fs-5 text-danger"></i>
                                  ) : isImg ? (
                                    <i className="ti ti-photo fs-5 text-success"></i>
                                  ) : (
                                    <i className="ti ti-file-text fs-5 text-primary"></i>
                                  )}
                                </span>
                                <div className="ms-3 overflow-hidden">
                                  <p className="text-truncate fw-semibold text-dark mb-0">
                                    {docType}
                                  </p>
                                  <small className="text-muted text-truncate d-block">
                                    {fileName}
                                  </small>
                                </div>
                              </div>
                              <Stack direction="horizontal" gap={2} className="flex-shrink-0">
                                {fileUrl !== '#' && (
                                  <>
                                    <Button
                                      as="a"
                                      href={fileUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      variant="outline-secondary"
                                      size="sm"
                                      title="Open Document in New Tab"
                                    >
                                      <i className="ti ti-eye"></i>
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="primary"
                                      size="sm"
                                      title="Download Document"
                                      onClick={() => handleDownloadFile(fileUrl, fileName)}
                                    >
                                      <i className="ti ti-download"></i>
                                    </Button>
                                  </>
                                )}
                              </Stack>
                            </div>
                          );
                        })
                      ) : (
                        <div className="py-3">
                          <NoData title="No Documents Found" message="No documents uploaded for this student." imageHeight={70} py={2} />
                        </div>
                      )}
                    </Card.Body>
                  </Card>
                </Col>
              )}

              {/* Medical History Tab */}
              {activeTab === 'medical' && (
                <>
                  {student.medical_history && student.medical_history.length > 0 ? (
                    student.medical_history.map((med, idx) => (
                      <Col key={med.id || idx} xxl={12} className="d-flex">
                        <Card className="shadow-sm w-100">
                          <Card.Body>
                            <div className="border rounded p-3 pb-0">
                              <Row>
                                <Col sm={6} lg={3}>
                                  <div className="mb-3">
                                    <p className="text-dark fw-medium mb-1">Medical Condition</p>
                                    <p className="mb-0">
                                      {med.condition_name ||
                                        (med.medical_condition === 1
                                          ? 'Good'
                                          : med.medical_condition === 2
                                          ? 'Bad'
                                          : 'Other')}
                                    </p>
                                  </div>
                                </Col>
                                <Col sm={6} lg={3}>
                                  <div className="mb-3">
                                    <p className="text-dark fw-medium mb-1">Date</p>
                                    <p className="mb-0">{formatDate(med.medical_time)}</p>
                                  </div>
                                </Col>
                                <Col sm={6} lg={3}>
                                  <div className="d-flex align-items-center justify-content-between">
                                    <div className="mb-3 overflow-hidden me-3">
                                      <p className="text-dark fw-medium mb-1">Description</p>
                                      <p className="text-truncate mb-0">
                                        <span className="text-dark">{med.description || 'N/A'}</span>
                                      </p>
                                    </div>
                                  </div>
                                </Col>
                                <Col sm={6} lg={3}>
                                  <div className="d-flex align-items-center justify-content-between">
                                    <div className="mb-3 overflow-hidden me-3">
                                      <p className="text-dark fw-medium mb-1">Informed</p>
                                      <p className="text-truncate mb-0">
                                        <span className="text-dark">
                                          {med.is_informed == 1 ? 'Informed' : 'N/A'}
                                        </span>
                                      </p>
                                    </div>
                                  </div>
                                </Col>
                              </Row>
                            </div>
                          </Card.Body>
                        </Card>
                      </Col>
                    ))
                  ) : (
                    <Col xxl={12}>
                      <Card className="shadow-sm">
                        <Card.Body>
                          <NoData title="No Medical History Found" message="" imageHeight={90} py={3} />
                        </Card.Body>
                      </Card>
                    </Col>
                  )}
                </>
              )}

              {/* Activity Tab */}
              {activeTab === 'activity' && (
                <>
                  {/* List of Existing Saved Activities */}
                  {student.activities && student.activities.length > 0 && (
                    <Col xxl={12}>
                      <Card className="shadow-sm">
                        <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                          <Card.Title as="h5" className="mb-0 fw-bold">Activity History</Card.Title>
                          <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
                            {student.activities.length} Records
                          </Badge>
                        </Card.Header>
                        <Card.Body className="p-3">
                          {student.activities.map((act) => {
                            const photoUrl = act.activity_image
                              ? resolveImageUrl(act.activity_image)
                              : null;
                            return (
                              <div
                                key={act.id}
                                className="border rounded p-3 mb-3 bg-white d-flex align-items-center justify-content-between"
                              >
                                <Row className="w-100 align-items-center g-2">
                                  <Col md={2}>
                                    <p className="text-dark fw-medium mb-1">Date</p>
                                    <p className="mb-0 text-muted">{formatDate(act.date)}</p>
                                  </Col>
                                  <Col md={photoUrl ? 6 : 8}>
                                    <p className="text-dark fw-medium mb-1">Activity Description</p>
                                    <p className="mb-0 text-dark">{act.activity_description}</p>
                                  </Col>
                                  {photoUrl && (
                                    <Col md={2} className="text-md-center">
                                      <img
                                        src={photoUrl}
                                        alt="Activity"
                                        onClick={() =>
                                          setActivityPreviewModal({
                                            show: true,
                                            imageUrl: photoUrl,
                                            title: 'Activity Photo',
                                            subtitle: `${formatDate(act.date)} • ${act.activity_description || ''}`,
                                          })
                                        }
                                        className="rounded border"
                                        style={{
                                          width: '56px',
                                          height: '56px',
                                          objectFit: 'cover',
                                          cursor: 'pointer',
                                        }}
                                      />
                                    </Col>
                                  )}
                                  <Col md={2} className="text-end">
                                    <Stack
                                      direction="horizontal"
                                      gap={2}
                                      className="justify-content-end"
                                    >
                                      <Button
                                        type="button"
                                        variant="outline-secondary"
                                        size="sm"
                                        title="Edit Activity"
                                        onClick={() => handleOpenEditActivityModal(act)}
                                      >
                                        <i className="ti ti-edit"></i>
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline-danger"
                                        size="sm"
                                        title="Delete Activity"
                                        onClick={() => handleDeleteSavedActivity(act.id)}
                                      >
                                        <i className="ti ti-trash"></i>
                                      </Button>
                                    </Stack>
                                  </Col>
                                </Row>
                              </div>
                            );
                          })}
                        </Card.Body>
                      </Card>
                    </Col>
                  )}

                  {/* Add Activity Section */}
                  <Col xxl={12}>
                    <Card className="shadow-sm">
                      <Card.Header className="bg-white">
                        <Card.Title as="h5" className="mb-0 fw-bold">Add Activity</Card.Title>
                      </Card.Header>
                      <Card.Body>
                        <Form id="activityForm" onSubmit={handleSubmitActivity}>
                          <Row className="g-3">
                            <Col md={4}>
                              <Form.Group controlId="studentActivityDate">
                                <Form.Label className="fw-semibold">
                                  Date <span className="text-danger">*</span>
                                </Form.Label>
                                <Form.Control
                                  type="date"
                                  max={getTodayLocalDateStr()}
                                  value={activityDate}
                                  onChange={(e) => setActivityDate(e.target.value)}
                                  required
                                />
                              </Form.Group>
                            </Col>
                            <Col md={8}>
                              <Form.Group controlId="studentActivityPhoto">
                                <Form.Label className="fw-semibold">
                                  Activity Photo (Optional)
                                </Form.Label>
                                <input
                                  ref={activityPhotoInputRef}
                                  id="studentActivityPhoto"
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,image/gif"
                                  className="d-none"
                                  onChange={handleActivityPhotoChange}
                                  disabled={submittingActivity}
                                />
                                <div className="d-flex align-items-center gap-3">
                                  {activityPhotoPreview ? (
                                    <>
                                      <img
                                        src={activityPhotoPreview}
                                        alt="Activity preview"
                                        onClick={() =>
                                          setActivityPreviewModal({
                                            show: true,
                                            imageUrl: activityPhotoPreview,
                                            title: 'Selected Activity Photo',
                                            subtitle: activityPhotoFile?.name || '',
                                          })
                                        }
                                        className="rounded border flex-shrink-0"
                                        style={{
                                          width: '48px',
                                          height: '48px',
                                          objectFit: 'cover',
                                          cursor: 'pointer',
                                        }}
                                      />
                                      <Button
                                        type="button"
                                        variant="outline-secondary"
                                        size="sm"
                                        onClick={() => activityPhotoInputRef.current?.click()}
                                        disabled={submittingActivity}
                                      >
                                        Change Photo
                                      </Button>
                                      <Button
                                        type="button"
                                        variant="outline-danger"
                                        size="sm"
                                        onClick={clearActivityPhoto}
                                        disabled={submittingActivity}
                                      >
                                        Remove
                                      </Button>
                                    </>
                                  ) : (
                                    <Button
                                      type="button"
                                      variant="outline-secondary"
                                      onClick={() => activityPhotoInputRef.current?.click()}
                                      disabled={submittingActivity}
                                    >
                                      <i className="ti ti-photo-plus me-1"></i>
                                      Choose Photo (JPG, PNG, WEBP, GIF — max 10 MB)
                                    </Button>
                                  )}
                                </div>
                              </Form.Group>
                            </Col>
                            <Col md={12}>
                              <Form.Group controlId="studentActivityDescription">
                                <Form.Label className="fw-semibold">
                                  Activity Description <span className="text-danger">*</span>
                                </Form.Label>
                                <Form.Control
                                  as="textarea"
                                  rows={3}
                                  placeholder="Enter activity description..."
                                  value={activityDescription}
                                  onChange={(e) => setActivityDescription(e.target.value)}
                                  required
                                />
                              </Form.Group>
                            </Col>
                          </Row>

                          <div className="pt-3 text-end">
                            <Button
                              type="submit"
                              variant="primary"
                              className="d-inline-flex align-items-center"
                              disabled={submittingActivity || !activityDescription.trim()}
                            >
                              {submittingActivity && (
                                <Spinner animation="border" size="sm" className="me-2" />
                              )}
                              {submittingActivity ? 'Saving...' : 'Save Activity'}
                            </Button>
                          </div>
                        </Form>
                      </Card.Body>
                    </Card>
                  </Col>
                </>
              )}

              {/* Academic Performance Tab (Assignments, Tests & Exam Results) */}
              {activeTab === 'performance' && (
                <Col xxl={12}>
                  {loadingPerformance ? (
                    <Card className="shadow-sm">
                      <Card.Body className="text-center py-5">
                        <Spinner animation="border" variant="primary" role="status" />
                        <p className="mt-2 text-muted mb-0">Loading academic performance data...</p>
                      </Card.Body>
                    </Card>
                  ) : !performanceData ? (
                    <Card className="shadow-sm">
                      <Card.Body className="text-center">
                        <NoData
                          title="No Performance Data Found"
                          message={performanceError || 'Could not load student performance records.'}
                          imageHeight={90}
                          py={3}
                        />
                        {performanceError && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-primary"
                            className="mt-2"
                            onClick={loadPerformance}
                          >
                            <i className="ti ti-refresh me-1"></i> Retry
                          </Button>
                        )}
                      </Card.Body>
                    </Card>
                  ) : (
                    <>
                      {/* Subject-wise Performance Breakdown */}
                      {Array.isArray(performanceData.subject_performance) &&
                        performanceData.subject_performance.length > 0 && (
                          <Card className="shadow-sm mb-3">
                            <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                              <Card.Title as="h5" className="mb-0 fw-bold">
                                Subject-wise Assignment &amp; Test Performance
                              </Card.Title>
                              <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
                                {performanceData.subject_performance.length} Subject(s)
                              </Badge>
                            </Card.Header>
                            <Card.Body className="p-0">
                              <Table striped bordered hover responsive className="align-middle mb-0">
                                <thead className="table-light">
                                  <tr>
                                    <th className="ps-3">Subject</th>
                                    <th className="text-center">Assigned</th>
                                    <th className="text-center">Submitted</th>
                                    <th className="text-center">Pending</th>
                                    <th className="text-center">Missed</th>
                                    <th className="text-center">Completion Rate</th>
                                    <th className="text-end pe-3">Average Score</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {performanceData.subject_performance.map((sub, sIdx) => (
                                    <tr key={sub.subject_id || sIdx}>
                                      <td className="ps-3 fw-bold text-dark">{sub.subject_name}</td>
                                      <td className="text-center fw-semibold">{sub.total_assigned}</td>
                                      <td className="text-center text-success fw-semibold">
                                        {sub.submitted_count}
                                      </td>
                                      <td className="text-center text-warning fw-semibold">
                                        {sub.pending_count}
                                      </td>
                                      <td className="text-center text-danger fw-semibold">
                                        {sub.missed_count}
                                      </td>
                                      <td className="text-center">
                                        <Badge bg="light" text="dark" className="border px-2 py-1">
                                          {sub.completion_rate}%
                                        </Badge>
                                      </td>
                                      <td className="text-end pe-3">
                                        {sub.average_score != null ? (
                                          <Badge
                                            pill
                                            bg={
                                              Number(sub.average_score) >= 75
                                                ? 'success-subtle'
                                                : Number(sub.average_score) >= 40
                                                ? 'primary-subtle'
                                                : 'danger-subtle'
                                            }
                                            text={
                                              Number(sub.average_score) >= 75
                                                ? 'success'
                                                : Number(sub.average_score) >= 40
                                                ? 'primary'
                                                : 'danger'
                                            }
                                            className={`px-3 py-1 fw-bold border ${
                                              Number(sub.average_score) >= 75
                                                ? 'border-success-subtle'
                                                : Number(sub.average_score) >= 40
                                                ? 'border-primary-subtle'
                                                : 'border-danger-subtle'
                                            }`}
                                          >
                                            {Number(sub.average_score).toFixed(1)}%
                                          </Badge>
                                        ) : (
                                          <span className="text-muted">—</span>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </Table>
                            </Card.Body>
                          </Card>
                        )}

                      {/* Submitted Assignments & Tests List */}
                      <Card className="shadow-sm mb-3">
                        <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
                          <Card.Title as="h5" className="mb-0 fw-bold">
                            Assignments &amp; Tests Submissions
                          </Card.Title>
                          <div className="d-flex align-items-center gap-1 flex-wrap">
                            {[
                              { key: 'ALL', label: `All (${performanceData.summary?.total_assigned ?? 0})` },
                              { key: 'Submitted', label: `Submitted (${performanceData.summary?.submitted_count ?? 0})` },
                              { key: 'Pending', label: `Pending (${performanceData.summary?.pending_count ?? 0})` },
                              { key: 'Missed', label: `Missed (${performanceData.summary?.missed_count ?? 0})` },
                            ].map((f) => (
                              <Button
                                key={f.key}
                                type="button"
                                size="sm"
                                variant={performanceFilter === f.key ? 'primary' : 'outline-secondary'}
                                onClick={() => setPerformanceFilter(f.key)}
                                className="rounded-pill px-3 fw-semibold"
                              >
                                {f.label}
                              </Button>
                            ))}
                          </div>
                        </Card.Header>
                        <Card.Body className="p-0">
                          {(() => {
                            const allAsgs = Array.isArray(performanceData.assignments)
                              ? performanceData.assignments
                              : [];
                            const filteredAsgs =
                              performanceFilter === 'ALL'
                                ? allAsgs
                                : allAsgs.filter((a) => a.submission_status === performanceFilter);

                            if (filteredAsgs.length === 0) {
                              return (
                                <div className="p-4">
                                  <NoData
                                    title="No Assignments or Tests Found"
                                    message="No records match the selected status filter."
                                    imageHeight={80}
                                    py={2}
                                  />
                                </div>
                              );
                            }

                            return (
                              <Table striped bordered hover responsive className="align-middle mb-0 text-nowrap">
                                <thead className="table-light">
                                  <tr>
                                    <th className="ps-3">#</th>
                                    <th>Title</th>
                                    <th>Type</th>
                                    <th>Subject</th>
                                    <th>Assigned Date</th>
                                    <th>Due Date</th>
                                    <th className="text-center">Status</th>
                                    <th className="text-center">Score</th>
                                    <th className="text-end pe-3">Action</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {filteredAsgs.map((asg, aIdx) => {
                                    const isHighlighted =
                                      highlightedAssignmentId &&
                                      String(asg.id) === String(highlightedAssignmentId);
                                    return (
                                      <tr
                                        key={asg.id || aIdx}
                                        className={isHighlighted ? 'table-primary' : ''}
                                      >
                                        <td className="ps-3 text-muted fw-semibold">{aIdx + 1}</td>
                                        <td className="fw-bold text-dark">{asg.title}</td>
                                        <td>
                                          <Badge bg="secondary-subtle" text="secondary" className="border">
                                            {asg.assignment_type || '—'}
                                          </Badge>
                                        </td>
                                        <td className="fw-medium text-dark">{asg.subject_name}</td>
                                        <td>{formatDate(asg.assigned_date)}</td>
                                        <td>{formatDate(asg.due_date)}</td>
                                        <td className="text-center">
                                          {asg.submission_status === 'Submitted' ? (
                                            <Badge
                                              pill
                                              bg="success-subtle"
                                              text="success"
                                              className="border border-success-subtle px-2 py-1 fw-semibold"
                                            >
                                              <i className="ti ti-check me-1"></i> Submitted
                                            </Badge>
                                          ) : asg.submission_status === 'Missed' ? (
                                            <Badge
                                              pill
                                              bg="danger-subtle"
                                              text="danger"
                                              className="border border-danger-subtle px-2 py-1 fw-semibold"
                                            >
                                              <i className="ti ti-alert-circle me-1"></i> Missed
                                            </Badge>
                                          ) : (
                                            <Badge
                                              pill
                                              bg="warning-subtle"
                                              text="warning"
                                              className="border border-warning-subtle px-2 py-1 fw-semibold"
                                            >
                                              <i className="ti ti-clock me-1"></i> Pending
                                            </Badge>
                                          )}
                                        </td>
                                        <td className="text-center">
                                          {asg.is_submitted && asg.score_percentage != null ? (
                                            <div>
                                              <span className="fw-bold text-dark">
                                                {Number(asg.score_percentage).toFixed(1)}%
                                              </span>
                                              <small className="text-muted d-block">
                                                ({asg.correct_answers} / {asg.total_questions} Correct)
                                              </small>
                                            </div>
                                          ) : (
                                            <span className="text-muted">—</span>
                                          )}
                                        </td>
                                        <td className="text-end pe-3">
                                          {asg.is_submitted ? (
                                            <Button
                                              as={Link}
                                              to={`${basePath}/academics/assignments/submissions/${encodeParam(asg.id)}/${encodeParam(id)}`}
                                              size="sm"
                                              variant="primary"
                                              className="px-3 py-1 d-inline-flex align-items-center"
                                            >
                                              <i className="ti ti-eye me-1"></i> Answer Sheet
                                            </Button>
                                          ) : (
                                            <span className="text-muted small">Not Attempted</span>
                                          )}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </Table>
                            );
                          })()}
                        </Card.Body>
                      </Card>

                      {/* Formal Examination Results */}
                      <Card className="shadow-sm">
                        <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                          <Card.Title as="h5" className="mb-0 fw-bold">
                            Formal Examination Results
                          </Card.Title>
                          <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
                            {Array.isArray(performanceData.exam_results)
                              ? performanceData.exam_results.length
                              : 0}{' '}
                            Exam(s)
                          </Badge>
                        </Card.Header>
                        <Card.Body>
                          {!Array.isArray(performanceData.exam_results) ||
                          performanceData.exam_results.length === 0 ? (
                            <NoData
                              title="No Examination Results Found"
                              message="No formal examination results have been recorded for this student yet."
                              imageHeight={80}
                              py={2}
                            />
                          ) : (
                            <div className="d-flex flex-column gap-3">
                              {performanceData.exam_results.map((exam, exIdx) => (
                                <div key={exam.exam_result_id || exIdx} className="border rounded-3 overflow-hidden">
                                  <div className="bg-light px-3 py-2 border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2">
                                    <div>
                                      <h6 className="fw-bold text-dark mb-0">{exam.exam_name || '—'}</h6>
                                      {exam.academic_year && (
                                        <small className="text-muted">Academic Year: {exam.academic_year}</small>
                                      )}
                                    </div>
                                    <Stack direction="horizontal" gap={2} className="flex-wrap">
                                      <Badge bg="white" text="dark" className="border px-2 py-1">
                                        Marks: <strong>{exam.obtainedMarks}</strong> / {exam.totalMarks}
                                      </Badge>
                                      <Badge bg="primary" className="px-2 py-1">
                                        {exam.percentage}%
                                      </Badge>
                                      {exam.overallGrade && exam.overallGrade !== '-' && (
                                        <Badge bg="success" className="px-2 py-1">
                                          Grade: {exam.overallGrade}
                                        </Badge>
                                      )}
                                    </Stack>
                                  </div>
                                  <Table striped bordered hover responsive size="sm" className="mb-0 align-middle">
                                    <thead className="table-light">
                                      <tr>
                                        <th className="ps-3">Subject</th>
                                        <th className="text-center">Marks Obtained</th>
                                        <th className="text-center">Full Marks</th>
                                        <th className="text-center">Grade</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(exam.subjects || []).map((sub, sIdx) => (
                                        <tr key={sub.subject_id || sIdx}>
                                          <td className="ps-3 fw-semibold text-dark">{sub.subject_name}</td>
                                          <td className="text-center fw-bold text-primary">{sub.obtained}</td>
                                          <td className="text-center text-muted">{sub.full_marks}</td>
                                          <td className="text-center">
                                            <Badge bg="light" text="dark" className="border">
                                              {sub.grade_name || '—'}
                                            </Badge>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </Table>
                                </div>
                              ))}
                            </div>
                          )}
                        </Card.Body>
                      </Card>
                    </>
                  )}
                </Col>
              )}

              {/* Previous School Details Tab */}
              {activeTab === 'previous' && (
                <Col xxl={12} className="d-flex">
                  <Card className="shadow-sm w-100">
                    <Card.Body>
                      {student.previous_school_info || student.previous_school ? (
                        <div className="border rounded p-3 pb-0">
                          <h5 className="mb-3 fw-bold">Previous School Information</h5>
                          <Row>
                            <Col sm={6} lg={4} className="mb-3">
                              <p className="text-dark fw-medium mb-1">School Name</p>
                              <p className="mb-0">
                                {student.previous_school_info?.previous_school_name ||
                                  student.previous_school_info?.school_name ||
                                  student.previous_school?.school_name ||
                                  'N/A'}
                              </p>
                            </Col>
                            <Col sm={6} lg={4} className="mb-3">
                              <p className="text-dark fw-medium mb-1">Postal Code</p>
                              <p className="mb-0">
                                {student.previous_school_info?.prev_school_postal_code ||
                                  student.previous_school_info?.postal_code ||
                                  student.previous_school?.postal_code ||
                                  'N/A'}
                              </p>
                            </Col>
                            <Col sm={6} lg={4} className="mb-3">
                              <p className="text-dark fw-medium mb-1">Address 1</p>
                              <p className="mb-0">
                                {student.previous_school_info?.prev_school_address_1 ||
                                  student.previous_school_info?.address1 ||
                                  student.previous_school?.address1 ||
                                  'N/A'}
                              </p>
                            </Col>
                            {Boolean(
                              student.previous_school_info?.prev_school_address_2 ||
                                student.previous_school_info?.address2 ||
                                student.previous_school?.address2
                            ) && (
                              <Col sm={6} lg={4} className="mb-3">
                                <p className="text-dark fw-medium mb-1">Address 2</p>
                                <p className="mb-0">
                                  {student.previous_school_info?.prev_school_address_2 ||
                                    student.previous_school_info?.address2 ||
                                    student.previous_school?.address2}
                                </p>
                              </Col>
                            )}
                          </Row>
                        </div>
                      ) : (
                        <NoData title="No Previous School Details Found" message="" imageHeight={90} py={3} />
                      )}
                    </Card.Body>
                  </Card>
                </Col>
              )}

              {activeTab === 'siblings' && (
                <Col xxl={12}>
                  <Card className="shadow-sm">
                    <Card.Header className="bg-white">
                      <Card.Title as="h5" className="mb-0 fw-bold">Siblings Information</Card.Title>
                    </Card.Header>
                    <Card.Body>
                      {Array.isArray(student.siblings) && student.siblings.length > 0 ? (
                        <Row className="g-3">
                          {student.siblings.map((sib, idx) => {
                            const linkedId = sib.is_linked ? (sib.sibling_student_id || sib.id) : null;
                            const displayName = sib.full_name || sib.student_name || 'N/A';
                            return (
                              <Col key={sib.record_id || linkedId || idx} md={6}>
                                <div className="d-flex align-items-center justify-content-between p-3 border rounded h-100">
                                  <div className="d-flex align-items-center gap-3">
                                    <Avatar
                                      src={linkedId ? sib.picture : null}
                                      name={displayName}
                                      size={44}
                                      rounded={true}
                                    />
                                    <div>
                                      <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                                        <h6 className="mb-0 fw-bold">
                                          {linkedId ? (
                                            <Link
                                              to={`/admin/students/${encodeParam(linkedId)}`}
                                              className="text-dark text-decoration-none"
                                            >
                                              {displayName}
                                            </Link>
                                          ) : (
                                            <span className="text-dark">{displayName}</span>
                                          )}
                                        </h6>
                                        {linkedId ? (
                                          <Badge
                                            bg="primary-subtle"
                                            text="primary"
                                            className="border border-primary-subtle"
                                          >
                                            Enrolled
                                          </Badge>
                                        ) : (
                                          <Badge
                                            bg="secondary-subtle"
                                            text="secondary"
                                            className="border border-secondary-subtle"
                                          >
                                            Manual Entry
                                          </Badge>
                                        )}
                                      </div>
                                      <p className="mb-0 text-muted small">
                                        {linkedId && (
                                          <>
                                            Admission No: <strong>{sib.admission_number || 'N/A'}</strong> |{' '}
                                          </>
                                        )}
                                        Class:{' '}
                                        <strong>
                                          {sib.class_name || '-'}{' '}
                                          {sib.section_name ? `(${sib.section_name})` : ''}
                                        </strong>
                                        {sib.roll_number && (
                                          <>
                                            {' '}| Roll No: <strong>{sib.roll_number}</strong>
                                          </>
                                        )}
                                      </p>
                                    </div>
                                  </div>
                                  {linkedId && (
                                    <Button
                                      as={Link}
                                      to={`/admin/students/${encodeParam(linkedId)}`}
                                      size="sm"
                                      variant="outline-primary"
                                    >
                                      View Profile
                                    </Button>
                                  )}
                                </div>
                              </Col>
                            );
                          })}
                        </Row>
                      ) : (
                        <NoData title="No Siblings Found" message="" imageHeight={90} py={3} />
                      )}
                    </Card.Body>
                  </Card>
                </Col>
              )}

              {activeTab !== 'personal' &&
                activeTab !== 'parents' &&
                activeTab !== 'siblings' &&
                activeTab !== 'address' &&
                activeTab !== 'transport' &&
                activeTab !== 'hostel' &&
                activeTab !== 'documents' &&
                activeTab !== 'medical' &&
                activeTab !== 'previous' &&
                activeTab !== 'performance' &&
                activeTab !== 'activity' && (
                  <Col xxl={12}>
                    <Card className="shadow-sm">
                      <Card.Body>
                        <NoData title="No Additional Records Found" message="" imageHeight={90} py={3} />
                      </Card.Body>
                    </Card>
                  </Col>
                )}
            </Row>
          </Col>
        </Row>

      {/* Student Answer Sheet Modal */}
      <Modal
        show={showAnswerSheetModal}
        onHide={() => setShowAnswerSheetModal(false)}
        centered
        scrollable
        size="lg"
      >
        <Modal.Header closeButton className="bg-white">
          <div>
            <Modal.Title as="h5" className="fw-bold text-dark mb-0">
              {answerSheetData?.assignment?.title || 'Student Answer Sheet'}
            </Modal.Title>
            <small className="text-muted">
              Subject: {answerSheetData?.assignment?.subject_name || '—'} •{' '}
              Score:{' '}
              <strong className="text-primary">
                {answerSheetData?.attempt?.score_percentage != null
                  ? `${Number(answerSheetData.attempt.score_percentage).toFixed(1)}%`
                  : '—'}
              </strong>{' '}
              ({answerSheetData?.attempt?.correct_answers ?? 0} /{' '}
              {answerSheetData?.attempt?.total_questions ?? (answerSheetData?.questions?.length || 0)} Correct)
            </small>
          </div>
        </Modal.Header>
        <Modal.Body className="bg-light">
          {loadingAnswerSheet ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" role="status" />
              <p className="mt-2 text-muted mb-0">Loading answer sheet...</p>
            </div>
          ) : !answerSheetData || !Array.isArray(answerSheetData.questions) || answerSheetData.questions.length === 0 ? (
            <NoData title="No Questions Found" message="No questions recorded for this assignment." imageHeight={80} py={2} />
          ) : (
            <div className="d-flex flex-column gap-3">
              {answerSheetData.questions.map((q, qIdx) => {
                const sub = q.studentSubmission;
                const isCorrect = Number(sub?.is_correct) === 1;
                const isAnswered = sub?.selected_answer_id != null;
                const opts = Array.isArray(q.options) ? q.options : Array.isArray(q.answers) ? q.answers : [];

                return (
                  <Card key={q.id || qIdx} className="border shadow-sm mb-0 bg-white">
                    <Card.Header className="bg-white py-2 px-3 border-bottom d-flex align-items-center justify-content-between">
                      <div className="d-flex align-items-center gap-2">
                        <Badge pill bg="primary-subtle" text="primary" className="border border-primary-subtle px-2 py-1">
                          Q#{qIdx + 1}
                        </Badge>
                        <h6 className="mb-0 fw-bold text-dark">{q.question}</h6>
                      </div>
                      {isAnswered ? (
                        isCorrect ? (
                          <Badge pill bg="success-subtle" text="success" className="border border-success-subtle">
                            <i className="ti ti-check me-1"></i> Correct
                          </Badge>
                        ) : (
                          <Badge pill bg="danger-subtle" text="danger" className="border border-danger-subtle">
                            <i className="ti ti-x me-1"></i> Incorrect
                          </Badge>
                        )
                      ) : (
                        <Badge pill bg="secondary-subtle" text="secondary" className="border">
                          Not Answered
                        </Badge>
                      )}
                    </Card.Header>
                    <Card.Body className="p-3">
                      <Row className="g-2">
                        {opts.map((opt, oIdx) => {
                          const letter = String.fromCharCode(65 + oIdx);
                          const isStudentChoice = Number(sub?.selected_answer_id) === Number(opt.id);
                          const isActualCorrect = Number(opt.is_correct) === 1;

                          return (
                            <Col key={opt.id || oIdx} xs={12} md={6}>
                              <div
                                className="rounded p-2 d-flex align-items-center justify-content-between gap-2 h-100"
                                style={{
                                  border: isActualCorrect
                                    ? '1.5px solid #86efac'
                                    : isStudentChoice
                                    ? '1.5px solid #fca5a5'
                                    : '1px solid #e2e8f0',
                                  backgroundColor: isActualCorrect
                                    ? '#f0fdf4'
                                    : isStudentChoice
                                    ? '#fef2f2'
                                    : '#ffffff',
                                  padding: '10px 14px',
                                }}
                              >
                                <div className="d-flex align-items-center gap-2">
                                  <Badge bg="secondary">{letter}</Badge>
                                  <span className="small fw-medium text-dark">{opt.answer}</span>
                                </div>
                                <div className="d-flex align-items-center gap-1">
                                  {isStudentChoice && (
                                    <Badge pill bg={isActualCorrect ? 'primary' : 'danger'}>
                                      Student&apos;s Choice
                                    </Badge>
                                  )}
                                  {isActualCorrect && (
                                    <Badge pill bg="success">
                                      Correct
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </Col>
                          );
                        })}
                      </Row>
                    </Card.Body>
                  </Card>
                );
              })}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer className="bg-white">
          <Button
            type="button"
            variant="outline-secondary"
            size="sm"
            className="px-4"
            onClick={() => setShowAnswerSheetModal(false)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Login Details Modal */}
      <Modal
        show={Boolean(showLoginModal && student)}
        onHide={() => setShowLoginModal(false)}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Student App Login Credentials
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="bg-light p-3 rounded border">
            <div className="mb-2">
              <small className="text-muted d-block">App Username / Admission No</small>
              <strong className="text-dark fs-6">{student.admission_number || (student.id ? `STU-${student.id}` : 'N/A')}</strong>
            </div>
            <div className="mb-2">
              <small className="text-muted d-block">Student Name</small>
              <strong className="text-dark">{student.first_name} {student.last_name || ''}</strong>
            </div>
            <div className="mb-2">
              <small className="text-muted d-block">Student Email</small>
              <strong className="text-dark">{student.email_address || 'N/A'}</strong>
            </div>
            <div className="mb-2">
              <small className="text-muted d-block">Primary Contact Phone</small>
              <strong className="text-dark">{student.primary_contact_number || 'N/A'}</strong>
            </div>
            <div className="mb-2">
              <small className="text-muted d-block">Parent / Guardian Contact</small>
              <strong className="text-dark">{student.parent_phone || student.father_phone || student.mother_phone || 'N/A'}</strong>
            </div>
            <div>
              <small className="text-muted d-block">Account Status</small>
              {(() => {
                const statusMeta = getStudentStatusMeta(student.status);
                return (
                  <Badge
                    bg={statusMeta.bg}
                    text={statusMeta.text}
                    className={`border ${statusMeta.border}`}
                  >
                    {statusMeta.loginLabel}
                  </Badge>
                );
              })()}
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setShowLoginModal(false)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Edit Activity Modal */}
      <Modal
        show={Boolean(editingActivity)}
        onHide={handleCloseEditActivityModal}
        centered
      >
        <Form onSubmit={handleSaveEditActivity}>
          <Modal.Header closeButton={!savingActivityEdit}>
            <Modal.Title as="h5" className="fw-bold">
              Edit Activity
            </Modal.Title>
          </Modal.Header>
          <Modal.Body className="p-4">
            <Form.Group controlId="studentEditActivityDate" className="mb-3">
              <Form.Label className="fw-semibold">
                Date <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="date"
                max={getTodayLocalDateStr()}
                value={editActivityDate}
                onChange={(e) => setEditActivityDate(e.target.value)}
                required
              />
            </Form.Group>
            <Form.Group controlId="studentEditActivityDescription" className="mb-3">
              <Form.Label className="fw-semibold">
                Activity Description <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                value={editActivityDescription}
                onChange={(e) => setEditActivityDescription(e.target.value)}
                required
              />
            </Form.Group>
            <Form.Group controlId="studentEditActivityPhoto" className="mb-0">
              <Form.Label className="fw-semibold">Activity Photo (Optional)</Form.Label>
              <input
                ref={editActivityPhotoInputRef}
                id="studentEditActivityPhoto"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="d-none"
                onChange={handleEditActivityPhotoChange}
                disabled={savingActivityEdit}
              />
              {(() => {
                const existingUrl =
                  !editActivityRemoveImage && editingActivity?.activity_image
                    ? resolveImageUrl(editingActivity.activity_image)
                    : null;
                const displayUrl = editActivityPhotoPreview || existingUrl;
                return (
                  <div className="d-flex align-items-center gap-3 p-2 border rounded bg-light">
                    {displayUrl ? (
                      <img
                        src={displayUrl}
                        alt="Activity preview"
                        onClick={() =>
                          setActivityPreviewModal({
                            show: true,
                            imageUrl: displayUrl,
                            title: 'Activity Photo',
                            subtitle: editActivityDate ? formatDate(editActivityDate) : '',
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
                        onClick={() => editActivityPhotoInputRef.current?.click()}
                        disabled={savingActivityEdit}
                      >
                        {displayUrl ? 'Replace Photo' : 'Upload Photo'}
                      </Button>
                      {displayUrl && (
                        <Button
                          type="button"
                          variant="outline-danger"
                          size="sm"
                          onClick={() => {
                            if (editActivityPhotoFile) {
                              clearEditActivityPhoto();
                            } else {
                              setEditActivityRemoveImage(true);
                            }
                          }}
                          disabled={savingActivityEdit}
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
              onClick={handleCloseEditActivityModal}
              disabled={savingActivityEdit}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingActivityEdit}>
              {savingActivityEdit && <Spinner animation="border" size="sm" className="me-2" />}
              {savingActivityEdit ? 'Saving...' : 'Update'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      <ImagePreviewModal
        show={activityPreviewModal.show}
        onHide={() => setActivityPreviewModal((prev) => ({ ...prev, show: false }))}
        imageUrl={activityPreviewModal.imageUrl}
        title={activityPreviewModal.title}
        subtitle={activityPreviewModal.subtitle}
      />
    </div>
  );
};

export default StudentDetails;
