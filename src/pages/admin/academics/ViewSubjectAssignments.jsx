import { useEffect, useState, useMemo, useCallback } from 'react';
import { confirmAction } from '../../../utils/confirmModal';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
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
  Table,
} from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
  fetchClassByIdApi,
  fetchClassesApi,
  fetchSectionsApi,
  fetchSubjectsApi,
  fetchSubjectByIdApi,
  fetchAssignmentsApi,
  fetchAssignmentQuestionsApi,
  publishAssignmentApi,
  deleteAssignmentApi,
} from '../../../api/adminAcademic.api';
import {
  fetchTeacherClassByIdApi,
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
  fetchTeacherSubjectsApi,
  fetchTeacherSubjectByIdApi,
  fetchTeacherAssignmentsApi,
  fetchTeacherAssignmentQuestionsApi,
  publishTeacherAssignmentApi,
  deleteTeacherAssignmentApi,
} from '../../../api/teacherAcademic.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';

const QUESTION_TYPE_LABELS = {
  MCQ: 'MCQ',
  TRUE_FALSE: 'True / False',
  SHORT_ANSWER: 'Short Answer',
  LONG_ANSWER: 'Long Answer',
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const formatTime12h = (timeStr) => {
  if (!timeStr) return '';
  const parts = String(timeStr).trim().split(':');
  if (parts.length < 2) return timeStr;
  const h = parseInt(parts[0], 10);
  const m = parts[1];
  if (Number.isNaN(h)) return timeStr;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${m} ${suffix}`;
};

const ViewSubjectAssignments = () => {
  const isTeacher = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';
  const navigate = useNavigate();

  const { teacher } = useSelector((state) => state.teacherAuth || {});
  const { user: adminUser } = useSelector((state) => state.auth || {});

  const getEffectiveBranchId = useCallback(() => {
    if (isTeacher) {
      const tBranch = teacher?.branchId || teacher?.branch_id;
      if (tBranch && Number(tBranch) > 0) return Number(tBranch);
      try {
        const raw = localStorage.getItem('teacher_user') || localStorage.getItem('teacher');
        if (raw) {
          const parsed = JSON.parse(raw);
          const bId = parsed?.branchId || parsed?.branch_id;
          if (bId && Number(bId) > 0) return Number(bId);
        }
      } catch (e) {}
      return null;
    }
    const activeBranch = localStorage.getItem('active_branch_id');
    if (activeBranch && activeBranch !== 'all' && activeBranch !== 'null' && Number(activeBranch) > 0) {
      return Number(activeBranch);
    }
    const aBranch = adminUser?.branchId || adminUser?.branch_id;
    if (aBranch && Number(aBranch) > 0) return Number(aBranch);
    return null;
  }, [isTeacher, teacher, adminUser]);

  const {
    subjectId: rawSubId,
    classId: rawClassId,
    sectionId: rawSecId,
  } = useParams();

  const subjectId = decodeParam(rawSubId);
  const classId = decodeParam(rawClassId);
  const sectionId = decodeParam(rawSecId);

  const encodedSubjectId = encodeParam(subjectId);
  const encodedClassId = encodeParam(classId);
  const encodedSectionId = encodeParam(sectionId);

  const [subjectInfo, setSubjectInfo] = useState(null);
  const [classInfo, setClassInfo] = useState(null);
  const [sectionInfo, setSectionInfo] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter & Pagination
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Questions Modal State
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [showQuestionsModal, setShowQuestionsModal] = useState(false);
  const [questionSearch, setQuestionSearch] = useState('');

  const filteredQuestions = useMemo(() => {
    if (!questionSearch.trim()) return questions;
    const term = questionSearch.toLowerCase().trim();
    return questions.filter((q) => {
      const qText = (q.question || '').toLowerCase();
      const answersMatch =
        Array.isArray(q.answers) &&
        q.answers.some((a) => (a.answer || '').toLowerCase().includes(term));
      const keyMatch = (q.correct_answer_text || '').toLowerCase().includes(term);
      return qText.includes(term) || answersMatch || keyMatch;
    });
  }, [questions, questionSearch]);

  const [reloadTrigger, setReloadTrigger] = useState(0);

  const reloadData = useCallback(() => {
    setLoading(true);
    setReloadTrigger((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const fetchData = async () => {
      try {
        const effectiveBranchId = getEffectiveBranchId();
        const branchQuery = effectiveBranchId ? { branch_id: effectiveBranchId } : {};

        const fetchClassById = isTeacher ? fetchTeacherClassByIdApi : fetchClassByIdApi;
        const fetchSections = isTeacher ? fetchTeacherSectionsApi : fetchSectionsApi;
        const fetchSubjects = isTeacher ? fetchTeacherSubjectsApi : fetchSubjectsApi;
        const fetchSubjectById = isTeacher ? fetchTeacherSubjectByIdApi : fetchSubjectByIdApi;
        const fetchAssignments = isTeacher ? fetchTeacherAssignmentsApi : fetchAssignmentsApi;
        const fetchClasses = isTeacher ? fetchTeacherClassesApi : fetchClassesApi;

        const [clsRes, secRes, subRes, subByIdRes, asgRes] = await Promise.all([
          fetchClassById(classId).catch(() => null),
          fetchSections(isTeacher ? { classId, ...branchQuery } : classId).catch(() => ({ data: [] })),
          fetchSubjects({ classId, ...branchQuery }).catch(() => ({ data: [] })),
          fetchSubjectById(subjectId).catch(() => null),
          fetchAssignments({
            class_id: classId,
            section_id: sectionId,
            subject_id: subjectId,
            ...branchQuery,
          }).catch(() => ({ data: [] })),
        ]);

        if (isCancelled) return;

        // Class Info
        let clsData = clsRes?.data || clsRes;
        if (!clsData) {
          const allClasses = await fetchClasses(branchQuery);
          const list = Array.isArray(allClasses?.data) ? allClasses.data : Array.isArray(allClasses) ? allClasses : [];
          clsData = list.find((c) => String(c.id) === String(classId));
        }
        setClassInfo(clsData);

        // Section Info
        const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
        const currentSec = secList.find((s) => String(s.id) === String(sectionId));
        setSectionInfo(currentSec);

        // Subject Info (strictly verify subject belongs to the selected class)
        const subList = Array.isArray(subRes?.data) ? subRes.data : Array.isArray(subRes) ? subRes : [];
        const singleSub = subByIdRes?.data || subByIdRes;
        const matchedSingleSub =
          singleSub &&
          singleSub.id &&
          singleSub.class_id != null &&
          Number(singleSub.class_id) === Number(classId)
            ? singleSub
            : null;
        const currentSub =
          matchedSingleSub ||
          subList.find(
            (s) =>
              String(s.id) === String(subjectId) &&
              s.class_id != null &&
              Number(s.class_id) === Number(classId)
          ) ||
          null;
        setSubjectInfo(currentSub);

        if (isTeacher && (!clsData || !currentSub || (sectionId && !currentSec))) {
          toast.error('Selected class, section, or subject does not belong to your authorized branch.');
          navigate('/teacher/academics/assignments');
          return;
        }

        // Assignments
        const rawAsgs = Array.isArray(asgRes?.data?.assignments)
          ? asgRes.data.assignments
          : Array.isArray(asgRes?.data)
          ? asgRes.data
          : Array.isArray(asgRes)
          ? asgRes
          : [];
        const filteredAsgs = effectiveBranchId
          ? rawAsgs.filter((a) => !a.branch_id || Number(a.branch_id) === Number(effectiveBranchId))
          : rawAsgs;
        setAssignments(filteredAsgs);
      } catch (err) {
        if (!isCancelled) {
          console.error('Error loading subject assignments view:', err);
          toast.error('Failed to load assignments.');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      isCancelled = true;
    };
  }, [classId, sectionId, subjectId, isTeacher, reloadTrigger, getEffectiveBranchId, navigate]);

  const handlePublish = async (asgId) => {
    if (!(await confirmAction({ title: 'Publish Assignment', message: 'Are you sure you want to publish this assignment? Once published, it will be locked.', confirmText: 'Yes, Publish', variant: 'primary' }))) {
      return;
    }
    try {
      const publishAsg = isTeacher ? publishTeacherAssignmentApi : publishAssignmentApi;
      await publishAsg(asgId);
      toast.success('Assignment published successfully!');
      reloadData();
    } catch (err) {
      toast.error(err.message || 'Failed to publish assignment.');
    }
  };

  const handleDelete = async (asgId) => {
    if (!(await confirmAction({ title: 'Delete Assignment', message: 'Are you sure you want to delete this assignment?', confirmText: 'Yes, Delete', variant: 'danger' }))) {
      return;
    }
    try {
      const deleteAsg = isTeacher ? deleteTeacherAssignmentApi : deleteAssignmentApi;
      await deleteAsg(asgId);
      toast.success('Assignment deleted successfully.');
      reloadData();
    } catch (err) {
      toast.error(err.message || 'Failed to delete assignment.');
    }
  };

  const handleOpenQuestions = async (asg) => {
    setSelectedAssignment(asg);
    setQuestionSearch('');
    setShowQuestionsModal(true);
    try {
      setLoadingQuestions(true);
      const fetchQuestions = isTeacher ? fetchTeacherAssignmentQuestionsApi : fetchAssignmentQuestionsApi;
      const res = await fetchQuestions(asg.id);
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setQuestions(list);
    } catch (err) {
      console.error('Failed to load assignment questions:', err);
      toast.error('Failed to load assignment questions.');
      setQuestions([]);
    } finally {
      setLoadingQuestions(false);
    }
  };

  // Filtered Assignments
  const filteredAssignments = assignments.filter((a) =>
    (a.title || '').toLowerCase().includes(search.toLowerCase()) ||
    (a.type_name || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalPages = Math.ceil(filteredAssignments.length / perPage) || 1;
  const startIndex = (currentPage - 1) * perPage;
  const currentRows = filteredAssignments.slice(startIndex, startIndex + perPage);

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Class Assignments</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to={`${basePath}/academics/assignments`}>Class Assignment</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Assignments List
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Link
            to={`${basePath}/academics/assignments/subject/${encodedClassId}/${encodedSectionId}`}
            className="btn btn-outline-secondary btn-sm d-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i> Back to Subjects
          </Link>
          <Link
            to={`${basePath}/academics/assignments/addForm/${encodedSubjectId}/${encodedClassId}/${encodedSectionId}`}
            className="btn btn-primary btn-sm d-flex align-items-center"
          >
            <i className="ti ti-plus me-1"></i>Add
          </Link>
        </div>
      </div>
      {/* /Page Header */}

      {/* Header Info Banner */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3 d-flex align-items-center justify-content-between flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <div
              className="bg-primary-subtle text-primary rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: '50px', height: '50px' }}
            >
              <i className="ti ti-book-2 fs-4"></i>
            </div>
            <div>
              <h4 className="text-dark mb-1 fw-bold">{subjectInfo?.subject_name || 'Subject'}</h4>
              <p className="text-muted mb-0 small">
                Class: <span className="text-dark fw-semibold">{classInfo?.class_name || classId}</span> |{' '}
                Section: <span className="text-dark fw-semibold">{sectionInfo?.section_name || sectionId}</span>
              </p>
            </div>
          </div>
          <Badge bg="light" text="dark" className="border px-3 py-2 fw-semibold d-inline-flex align-items-center">
            <i className="ti ti-layers-subtract me-1 text-primary"></i> Total Assignments: {assignments.length}
          </Badge>
        </Card.Body>
      </Card>

      {/* Assignments Table List */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="mb-0 fw-bold d-flex align-items-center">
            <i className="ti ti-list me-2 text-primary"></i> Subject Assignments List
          </Card.Title>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <InputGroup className="datatable-search-input">
              <InputGroup.Text>
                <i className="ti ti-search"></i>
              </InputGroup.Text>
              <Form.Control
                type="search"
                placeholder="Search assignments..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
            </InputGroup>
            <Badge
              bg="primary-subtle"
              text="primary-emphasis"
              className="border border-primary-subtle fw-semibold px-3 py-2"
            >
              {filteredAssignments.length} Item(s)
            </Badge>
          </div>
        </Card.Header>

        <Card.Body className="p-0">
          <Table
            striped
            bordered
            hover
            responsive
            className="align-middle mb-0 text-nowrap"
            style={{ minWidth: '1050px' }}
          >
            <thead className="table-light">
              <tr>
                <th className="ps-3 text-nowrap" style={{ width: '40px' }}>#</th>
                <th className="text-nowrap" style={{ minWidth: '220px' }}>Assignment Title</th>
                <th className="text-nowrap" style={{ minWidth: '110px' }}>Type</th>
                <th className="text-nowrap" style={{ minWidth: '165px' }}>Start Schedule</th>
                <th className="text-nowrap" style={{ minWidth: '165px' }}>End Schedule</th>
                <th className="text-center text-nowrap" style={{ minWidth: '130px' }}>Duration &amp; Marks</th>
                <th className="text-center text-nowrap" style={{ minWidth: '120px' }}>Status</th>
                <th className="text-center text-nowrap" style={{ minWidth: '130px' }}>Questions</th>
                <th className="text-center text-nowrap" style={{ minWidth: '170px' }}>Submissions / Avg Score</th>
                <th className="text-end pe-3 text-nowrap" style={{ minWidth: '165px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading assignments...
                  </td>
                </tr>
              ) : currentRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-4">
                    <NoData
                      title="No Assignments Found"
                      message="No assignments found for this subject."
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                currentRows.map((asg, idx) => {
                  const slNo = startIndex + idx + 1;
                  const isPublished = Number(asg.is_published) === 1;
                  const encodedAsgId = encodeParam(asg.id);
                  const actionItems = [
                    ...(isPublished || Number(asg.submitted_count) > 0
                      ? [
                          {
                            key: 'submissions',
                            label: 'Results & Submissions',
                            icon: 'ti ti-chart-bar',
                            variant: 'primary',
                            to: `${basePath}/academics/assignments/submissions/${encodedAsgId}`,
                            title: 'View Student Submissions, Test Results & Performance',
                          },
                        ]
                      : []),
                    {
                      key: 'questions',
                      label: 'View Questions',
                      icon: 'ti ti-eye',
                      onClick: () => handleOpenQuestions(asg),
                      title: 'View Questions & Answers',
                    },
                    ...(!isPublished
                      ? [
                          {
                            key: 'edit',
                            label: 'Edit',
                            icon: 'ti ti-edit',
                            to: `${basePath}/academics/assignments/editForm/${encodedAsgId}`,
                            title: 'Edit Assignment',
                          },
                          { divider: true },
                          {
                            key: 'delete',
                            label: 'Delete',
                            icon: 'ti ti-trash',
                            variant: 'danger',
                            onClick: () => handleDelete(asg.id),
                            title: 'Delete Assignment',
                          },
                        ]
                      : []),
                  ];

                  return (
                    <tr key={asg.id}>
                      <td className="ps-3 fw-bold text-muted text-nowrap">{slNo}</td>
                      <td className="text-nowrap">
                        <span className="fw-bold text-dark d-block">{asg.title}</span>
                        {asg.max_attempts && (
                          <small className="text-muted">
                            Max Attempts: {asg.max_attempts}
                          </small>
                        )}
                      </td>
                      <td className="text-nowrap">
                        <Badge
                          bg="secondary-subtle"
                          text="secondary-emphasis"
                          className="border border-secondary-subtle px-2 py-1 text-nowrap"
                        >
                          {asg.type_name || '—'}
                        </Badge>
                      </td>
                      <td className="text-nowrap">
                        <div className="text-success fw-medium d-flex flex-column">
                          <span className="d-inline-flex align-items-center">
                            <i className="ti ti-calendar-check me-1"></i>
                            {formatDate(asg.assigned_date)}
                          </span>
                          {asg.start_time && (
                            <small className="text-muted ms-3">
                              {formatTime12h(asg.start_time)}
                            </small>
                          )}
                        </div>
                      </td>
                      <td className="text-nowrap">
                        <div className="text-danger fw-medium d-flex flex-column">
                          <span className="d-inline-flex align-items-center">
                            <i className="ti ti-clock me-1"></i>
                            {formatDate(asg.due_date)}
                          </span>
                          {asg.end_time && (
                            <small className="text-muted ms-3">
                              {formatTime12h(asg.end_time)}
                            </small>
                          )}
                        </div>
                      </td>
                      <td className="text-center text-nowrap">
                        <div className="d-inline-flex flex-column align-items-center gap-1">
                          <Badge bg="light" text="dark" className="border px-2 py-1">
                            <i className="ti ti-hourglass me-1 text-primary"></i>
                            {asg.duration_minutes ? `${asg.duration_minutes} mins` : 'Full Window'}
                          </Badge>
                          {asg.total_marks != null && (
                            <Badge
                              bg="warning-subtle"
                              text="warning-emphasis"
                              className="border border-warning-subtle px-2 py-1"
                            >
                              {Number(asg.total_marks)} Marks
                              {asg.passing_marks != null ? ` (Pass: ${Number(asg.passing_marks)})` : ''}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="text-center text-nowrap">
                        {isPublished ? (
                          <Badge pill bg="success" className="px-3 py-1 fw-semibold d-inline-flex align-items-center">
                            <i className="ti ti-checks me-1"></i> Published
                          </Badge>
                        ) : (
                          <Badge pill bg="warning" text="dark" className="px-3 py-1 fw-semibold d-inline-flex align-items-center">
                            <i className="ti ti-pencil me-1"></i> Draft
                          </Badge>
                        )}
                      </td>
                      <td className="text-center text-nowrap">
                        <Badge
                          pill
                          bg="info-subtle"
                          text="info-emphasis"
                          className="border border-info-subtle px-3 py-1 fw-semibold"
                        >
                          {asg.question_count || 0} Question(s)
                        </Badge>
                      </td>
                      <td className="text-center text-nowrap">
                        {isPublished ? (
                          <div className="d-inline-flex flex-column align-items-center gap-1">
                            <Badge
                              pill
                              bg="primary-subtle"
                              text="primary-emphasis"
                              className="border border-primary-subtle px-2 py-1 fw-semibold"
                            >
                              <i className="ti ti-users me-1"></i>
                              {Number(asg.submitted_count) || 0} / {Number(asg.total_students) || 0} Submitted
                            </Badge>
                            {Number(asg.submitted_count) > 0 && asg.avg_score_percentage != null && (
                              <Badge
                                pill
                                bg="success-subtle"
                                text="success-emphasis"
                                className="border border-success-subtle px-2 py-1 fw-semibold"
                              >
                                Avg Score: {Number(asg.avg_score_percentage).toFixed(1)}%
                              </Badge>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted small">Not Published</span>
                        )}
                      </td>
                      <td className="text-end pe-3 text-nowrap">
                        <div className="d-flex justify-content-end align-items-center gap-2 flex-nowrap text-nowrap">
                          {!isPublished ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="success"
                              onClick={() => handlePublish(asg.id)}
                              className="px-3 py-1 fw-medium text-nowrap d-inline-flex align-items-center"
                              title="Publish Assignment"
                            >
                              <i className="ti ti-send me-1"></i> Publish
                            </Button>
                          ) : (
                            <Badge
                              bg="light"
                              text="secondary"
                              className="border px-2 py-1 d-inline-flex align-items-center text-nowrap"
                              title="Published assignments are locked"
                            >
                              <i className="ti ti-lock me-1"></i> Locked
                            </Badge>
                          )}

                          <TableActionMenu
                            inline={false}
                            menuWidth="215px"
                            placement={
                              idx >= Math.max(0, currentRows.length - 2) && currentRows.length > 2
                                ? 'top-end'
                                : 'bottom-end'
                            }
                            items={actionItems}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>

        <TablePaginationFooter
          page={currentPage}
          limit={perPage}
          total={filteredAssignments.length}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onLimitChange={(newLimit) => {
            setPerPage(newLimit);
            setCurrentPage(1);
          }}
          itemLabel="entries"
          loading={loading}
        />
      </Card>

      {/* Questions & Answers Modal */}
      <Modal
        show={showQuestionsModal}
        onHide={() => setShowQuestionsModal(false)}
        size="lg"
        centered
        scrollable
      >
        <Modal.Header closeButton className="bg-white py-3 px-4">
          <div className="d-flex align-items-center gap-3 flex-grow-1" style={{ minWidth: 0 }}>
            <div
              className="d-inline-flex align-items-center justify-content-center flex-shrink-0 rounded-3 bg-primary-subtle text-primary border border-primary-subtle"
              style={{ width: '44px', height: '44px', minWidth: '44px' }}
            >
              <i className="ti ti-help-hexagon fs-4"></i>
            </div>
            <div className="flex-grow-1" style={{ minWidth: 0 }}>
              <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                <Modal.Title as="h5" className="text-dark fw-bold mb-0 fs-6" id="questionsModalTitle">
                  {selectedAssignment?.title}
                </Modal.Title>
                <Badge
                  pill
                  bg="primary-subtle"
                  text="primary-emphasis"
                  className="border border-primary-subtle fw-semibold"
                >
                  {selectedAssignment?.type_name || 'Classwork'}
                </Badge>
              </div>
              <div className="d-flex align-items-center gap-2 text-muted small flex-wrap">
                <span className="d-inline-flex align-items-center">
                  <i className="ti ti-calendar-event me-1 text-primary"></i>
                  Start:&nbsp;<strong className="text-dark fw-medium">{formatDate(selectedAssignment?.assigned_date)} {formatTime12h(selectedAssignment?.start_time)}</strong>
                </span>
                <span className="text-muted d-none d-sm-inline mx-1">•</span>
                <span className="d-inline-flex align-items-center">
                  <i className="ti ti-clock-hour-4 me-1 text-danger"></i>
                  End:&nbsp;<strong className="text-dark fw-medium">{formatDate(selectedAssignment?.due_date)} {formatTime12h(selectedAssignment?.end_time)}</strong>
                </span>
                {selectedAssignment?.duration_minutes && (
                  <>
                    <span className="text-muted d-none d-sm-inline mx-1">•</span>
                    <span className="d-inline-flex align-items-center">
                      <i className="ti ti-hourglass me-1 text-info"></i>
                      Duration:&nbsp;<strong className="text-dark fw-medium">{selectedAssignment.duration_minutes} mins</strong>
                    </span>
                  </>
                )}
                {selectedAssignment?.total_marks != null && (
                  <>
                    <span className="text-muted d-none d-sm-inline mx-1">•</span>
                    <span className="d-inline-flex align-items-center">
                      <i className="ti ti-award me-1 text-warning"></i>
                      Total Marks:&nbsp;<strong className="text-dark fw-medium">{Number(selectedAssignment.total_marks)}</strong>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </Modal.Header>

        {/* Sub-header / Filter Toolbar */}
        {!loadingQuestions && questions.length > 0 && (
          <div className="border-bottom d-flex align-items-center justify-content-between flex-wrap gap-2 px-4 py-2 bg-light">
            <div className="d-flex align-items-center gap-2">
              <Badge bg="white" text="dark" pill className="border fw-medium px-3 py-2 d-inline-flex align-items-center">
                <i className="ti ti-list-check me-2 text-primary"></i>
                <span>
                  <strong>{filteredQuestions.length}</strong> {filteredQuestions.length === 1 ? 'Question' : 'Questions'}
                  {questionSearch && ` (of ${questions.length})`}
                </span>
              </Badge>
              {questionSearch && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="p-0 text-primary small text-decoration-none fw-medium"
                  onClick={() => setQuestionSearch('')}
                >
                  Clear search
                </Button>
              )}
            </div>

            <InputGroup className="datatable-search-input">
              <InputGroup.Text className="bg-white">
                <i className="ti ti-search text-muted"></i>
              </InputGroup.Text>
              <Form.Control
                type="text"
                placeholder="Search questions..."
                value={questionSearch}
                onChange={(e) => setQuestionSearch(e.target.value)}
              />
              {questionSearch && (
                <Button
                  variant="outline-secondary"
                  onClick={() => setQuestionSearch('')}
                  title="Clear"
                >
                  <i className="ti ti-x"></i>
                </Button>
              )}
            </InputGroup>
          </div>
        )}

        {/* Modal Body */}
        <Modal.Body id="questionsModalBody" className="p-4 bg-light">
          {selectedAssignment?.instructions && (
            <Alert variant="info" className="rounded-3 mb-3 p-3 small">
              <strong className="d-block mb-1">
                <i className="ti ti-info-circle me-1"></i> Assignment Instructions:
              </strong>
              <span style={{ whiteSpace: 'pre-wrap' }}>{selectedAssignment.instructions}</span>
            </Alert>
          )}

          {loadingQuestions ? (
            <div className="text-center py-5 bg-white rounded-3 border">
              <Spinner animation="border" variant="primary" role="status" />
              <p className="text-muted mt-3 mb-0 small fw-medium">Loading questions &amp; options...</p>
            </div>
          ) : questions.length === 0 ? (
            <div className="bg-white rounded-3 border p-4 text-center">
              <NoData
                title="No Questions Found"
                message="No questions have been attached to this assignment yet."
                imageHeight={90}
                py={2}
              />
            </div>
          ) : filteredQuestions.length === 0 ? (
            <div className="bg-white rounded-3 border p-4 text-center">
              <NoData
                title="No Matching Questions"
                message={`No questions match "${questionSearch}".`}
                imageHeight={90}
                py={2}
              />
            </div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {filteredQuestions.map((q, qIdx) => {
                const qType = String(q.question_type || 'MCQ').toUpperCase();
                const answers = Array.isArray(q.answers) ? q.answers : [];
                const originalIndex = questions.findIndex((orig) => orig.id === q.id);
                const displayNum = originalIndex >= 0 ? originalIndex + 1 : qIdx + 1;

                return (
                  <Card key={q.id || qIdx} className="shadow-sm mb-0 bg-white rounded-3 overflow-hidden">
                    <Card.Header className="bg-white d-flex align-items-start justify-content-between gap-3 py-3 px-3">
                      <div className="d-flex align-items-start flex-grow-1 gap-2" style={{ minWidth: 0 }}>
                        <Badge
                          pill
                          bg="primary-subtle"
                          text="primary-emphasis"
                          className="border border-primary-subtle fw-bold flex-shrink-0 px-2 py-1"
                        >
                          Question #{displayNum}
                        </Badge>
                        <Badge bg="light" text="dark" pill className="border flex-shrink-0 px-2 py-1">
                          {QUESTION_TYPE_LABELS[qType] || qType}
                        </Badge>
                        <div className="flex-grow-1">
                          <h6 className="fw-bold text-dark mb-0 text-break" style={{ lineHeight: '1.55' }}>
                            {q.question}
                          </h6>
                          {q.instructions && (
                            <small className="text-muted d-block mt-1">
                              <i className="ti ti-info-circle me-1"></i>
                              {q.instructions}
                            </small>
                          )}
                        </div>
                      </div>
                      <Badge bg="light" text="dark" pill className="border fw-semibold flex-shrink-0 px-2 py-1">
                        {q.marks || 1} Mark{Number(q.marks || 1) !== 1 ? 's' : ''}
                      </Badge>
                    </Card.Header>

                    <Card.Body className="p-3 bg-white">
                      {qType === 'SHORT_ANSWER' || qType === 'LONG_ANSWER' ? (
                        q.correct_answer_text ? (
                          <div className="p-3 rounded-3 border border-success-subtle bg-success-subtle bg-opacity-10">
                            <div className="text-success small fw-bold text-uppercase mb-1">
                              <i className="ti ti-check me-1"></i> Expected / Reference Answer Key
                            </div>
                            <div className="small text-dark fw-medium" style={{ whiteSpace: 'pre-wrap' }}>
                              {q.correct_answer_text}
                            </div>
                          </div>
                        ) : (
                          <p className="text-muted small mb-0 fst-italic">
                            Written response question ({QUESTION_TYPE_LABELS[qType] || qType}).
                          </p>
                        )
                      ) : answers.length === 0 ? (
                        <p className="text-muted small mb-0 fst-italic">No options recorded for this question.</p>
                      ) : (
                        <Row className="g-2">
                          {answers.map((ans, aIdx) => {
                            const isCorrect = Number(ans.is_correct) === 1;
                            const letter = String.fromCharCode(65 + aIdx);
                            return (
                              <Col key={ans.id || aIdx} xs={12} md={6}>
                                {isCorrect ? (
                                  <div
                                    className="rounded-3 d-flex align-items-center justify-content-between h-100 p-3 gap-2"
                                    style={{
                                      backgroundColor: '#f0fdf4',
                                      border: '1.5px solid #86efac',
                                    }}
                                  >
                                    <div className="d-flex align-items-center flex-grow-1 gap-2" style={{ minWidth: 0 }}>
                                      <span
                                        className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0 fw-bold small text-white bg-success"
                                        style={{ width: '28px', height: '28px', minWidth: '28px' }}
                                      >
                                        {letter}
                                      </span>
                                      <span className="small fw-semibold text-dark text-break">
                                        {ans.answer}
                                      </span>
                                    </div>
                                    <Badge
                                      pill
                                      bg="success-subtle"
                                      text="success-emphasis"
                                      className="border border-success-subtle fw-semibold flex-shrink-0 d-inline-flex align-items-center gap-1"
                                    >
                                      <i className="ti ti-check fw-bold"></i>
                                      Correct
                                    </Badge>
                                  </div>
                                ) : (
                                  <div className="rounded-3 d-flex align-items-center justify-content-between h-100 bg-white border p-3 gap-2">
                                    <div className="d-flex align-items-center flex-grow-1 gap-2" style={{ minWidth: 0 }}>
                                      <span
                                        className="rounded-circle d-inline-flex align-items-center justify-content-center flex-shrink-0 fw-semibold small border bg-light text-muted"
                                        style={{ width: '28px', height: '28px', minWidth: '28px' }}
                                      >
                                        {letter}
                                      </span>
                                      <span className="small text-secondary text-break">
                                        {ans.answer}
                                      </span>
                                    </div>
                                    <i className="ti ti-circle text-muted opacity-50 flex-shrink-0"></i>
                                  </div>
                                )}
                              </Col>
                            );
                          })}
                        </Row>
                      )}
                    </Card.Body>
                  </Card>
                );
              })}
            </div>
          )}
        </Modal.Body>

        <Modal.Footer className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div className="text-muted small d-flex align-items-center gap-2">
            <i className="ti ti-circle-check text-success fs-5"></i>
            <span>Green highlighted option / key indicates the verified correct answer.</span>
          </div>
          <Button
            type="button"
            variant="outline-secondary"
            size="sm"
            className="px-4 fw-semibold rounded-pill"
            onClick={() => setShowQuestionsModal(false)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ViewSubjectAssignments;
