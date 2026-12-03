import { useEffect, useState, useRef, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { Alert, Badge, Button, ButtonGroup, Card, Col, Form, Modal, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
  fetchStudentAssignmentForAttemptApi,
  submitStudentAssignmentAttemptApi,
} from '../../api/studentPortal.api';
import { uploadMultipleFilesApi } from '../../api/upload.api';
import { decodeParam, encodeParam } from '../../utils/idHelper';
import { resolveImageUrl } from '../../utils/url.util';
import NoData from '../../components/common/NoData';

const getOptionLetter = (index) => String.fromCharCode(65 + index);
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGES_PER_QUESTION = 5;

const QUESTION_TYPE_LABELS = {
  MCQ: 'Multiple Choice',
  TRUE_FALSE: 'True / False',
  SHORT_ANSWER: 'Short Answer',
  LONG_ANSWER: 'Long Answer',
};

const formatCountdown = (totalSeconds) => {
  if (totalSeconds == null || totalSeconds < 0) return '00:00';
  const secs = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(secs / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const remainingSecs = secs % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(
      remainingSecs
    ).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(remainingSecs).padStart(2, '0')}`;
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

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return String(dateStr);
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const normalizeQuestionAnswer = (raw) => {
  if (!raw) {
    return {
      answer_mode: 'ONLINE',
      selected_answer_id: null,
      answer_text: '',
      attachments: [],
    };
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return {
      answer_mode:
        raw.answer_mode ||
        (Array.isArray(raw.attachments) && raw.attachments.length > 0 ? 'HANDWRITTEN' : 'ONLINE'),
      selected_answer_id: raw.selected_answer_id ?? null,
      answer_text: raw.answer_text ?? '',
      attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
    };
  }
  if (typeof raw === 'number' || /^\d+$/.test(String(raw).trim())) {
    return {
      answer_mode: 'ONLINE',
      selected_answer_id: Number(raw),
      answer_text: '',
      attachments: [],
    };
  }
  return {
    answer_mode: 'ONLINE',
    selected_answer_id: null,
    answer_text: String(raw),
    attachments: [],
  };
};

const StudentAttemptAssignment = () => {
  const { id: rawId } = useParams();
  const assignmentId = decodeParam(rawId);
  const navigate = useNavigate();

  const [assignment, setAssignment] = useState(null);
  const [attemptInfo, setAttemptInfo] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [uploadingByQuestion, setUploadingByQuestion] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(null);

  const [previewImage, setPreviewImage] = useState(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [cameraModalQuestionId, setCameraModalQuestionId] = useState(null);
  const videoRef = useRef(null);
  const cameraStreamRef = useRef(null);

  const answersRef = useRef({});
  const autoSubmittedRef = useRef(false);
  const timerAnchorRef = useRef(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const stopCameraStream = useCallback(() => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const performSubmission = useCallback(
    async (isAutoSubmit = false) => {
      if (autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      stopCameraStream();
      setCameraModalQuestionId(null);
      setShowReviewModal(false);

      try {
        setSubmitting(true);
        if (isAutoSubmit) {
          toast.info('Time is up! Automatically submitting your assignment...');
        }
        const res = await submitStudentAssignmentAttemptApi(assignmentId, {
          answers: answersRef.current,
          isAutoSubmit,
        });
        if (res.data?.status || res.data?.success) {
          toast.success(
            res.data?.message ||
              (isAutoSubmit
                ? 'Assignment automatically submitted on time expiry!'
                : 'Assignment submitted successfully!')
          );
          navigate(`/student/assignments/result/${encodeParam(assignmentId)}`);
        } else {
          autoSubmittedRef.current = false;
          toast.error(res.data?.message || 'Failed to submit assignment.');
        }
      } catch (err) {
        autoSubmittedRef.current = false;
        toast.error(err.response?.data?.message || 'Error submitting assignment.');
      } finally {
        setSubmitting(false);
      }
    },
    [assignmentId, navigate, stopCameraStream]
  );

  const loadAssignmentDetails = useCallback(async () => {
    try {
      setLoading(true);
      autoSubmittedRef.current = false;
      timerAnchorRef.current = null;

      const res = await fetchStudentAssignmentForAttemptApi(assignmentId);
      const data = res?.data?.data || res?.data || {};

      if (data.alreadyAttempted) {
        toast.info('You have already completed your allowed attempts for this assignment.');
        navigate(`/student/assignments/result/${encodeParam(assignmentId)}`);
        return;
      }

      if (data.isNotStarted) {
        toast.warning('This assignment is not yet open for attempts.');
        navigate('/student/assignments');
        return;
      }

      if (data.assignment) {
        setAssignment(data.assignment);
        const expired = Boolean(data.isExpired);
        setIsExpired(expired);
        if (expired) {
          toast.error('The deadline for this assignment has expired. Submissions are closed.');
          navigate('/student/assignments');
          return;
        }
      }

      if (data.activeAttempt || data.attempt) {
        setAttemptInfo(data.activeAttempt || data.attempt);
      }

      if (Array.isArray(data.questions)) {
        setQuestions(data.questions);
      }

      if (data.remainingSeconds != null) {
        const initSecs = Math.max(0, Number(data.remainingSeconds));
        timerAnchorRef.current = {
          initialRemaining: initSecs,
          startedClientPerfMs: performance.now(),
        };
        setRemainingSeconds(initSecs);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load assignment questions.');
      navigate('/student/assignments');
    } finally {
      setLoading(false);
    }
  }, [assignmentId, navigate]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadAssignmentDetails();
    });
    return () => {
      cancelled = true;
    };
  }, [loadAssignmentDetails]);

  useEffect(() => {
    if (remainingSeconds == null || isExpired || loading) return undefined;

    if (remainingSeconds <= 0) {
      if (!autoSubmittedRef.current && questions.length > 0) {
        performSubmission(true);
      }
      return undefined;
    }

    if (!timerAnchorRef.current) {
      timerAnchorRef.current = {
        initialRemaining: remainingSeconds,
        startedClientPerfMs: performance.now(),
      };
    }

    const intervalId = setInterval(() => {
      if (!timerAnchorRef.current) return;
      const elapsedSeconds = Math.floor(
        (performance.now() - timerAnchorRef.current.startedClientPerfMs) / 1000
      );
      const nextRemaining = Math.max(0, timerAnchorRef.current.initialRemaining - elapsedSeconds);
      setRemainingSeconds(nextRemaining);

      if (nextRemaining <= 0) {
        clearInterval(intervalId);
        if (!autoSubmittedRef.current) {
          performSubmission(true);
        }
      }
    }, 1000);

    return () => clearInterval(intervalId);
  }, [remainingSeconds, isExpired, loading, questions.length, performSubmission]);

  const updateQuestionAnswer = (questionId, updater) => {
    if (isExpired) {
      toast.warning('This assignment has expired. Answering questions is no longer allowed.');
      return;
    }
    setAnswers((prev) => {
      const current = normalizeQuestionAnswer(prev[questionId]);
      const next = typeof updater === 'function' ? updater(current) : { ...current, ...updater };
      return { ...prev, [questionId]: next };
    });
  };

  const handleModeChange = (questionId, mode) => {
    updateQuestionAnswer(questionId, (curr) => ({ ...curr, answer_mode: mode }));
  };

  const handleSelectOption = (questionId, optionId) => {
    updateQuestionAnswer(questionId, (curr) => ({ ...curr, selected_answer_id: optionId }));
  };

  const handleTextAnswerChange = (questionId, textValue) => {
    updateQuestionAnswer(questionId, (curr) => ({ ...curr, answer_text: textValue }));
  };

  const validateAndUploadFiles = async (questionId, rawFiles, replaceIndex = null) => {
    if (isExpired) return;
    const files = Array.from(rawFiles || []);
    if (files.length === 0) return;

    const currentAns = normalizeQuestionAnswer(answers[questionId]);
    const existingCount = currentAns.attachments.length;
    const targetNewCount = replaceIndex !== null ? existingCount : existingCount + files.length;

    if (targetNewCount > MAX_IMAGES_PER_QUESTION) {
      toast.warning(`You can upload a maximum of ${MAX_IMAGES_PER_QUESTION} images per question.`);
      return;
    }

    for (const file of files) {
      const mime = String(file.type || '').toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.includes(mime)) {
        toast.error(`Invalid file "${file.name}". Only JPG, PNG, and WEBP images are allowed.`);
        return;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        toast.error(`Image "${file.name}" exceeds the 5 MB file size limit.`);
        return;
      }
    }

    try {
      setUploadingByQuestion((prev) => ({ ...prev, [questionId]: true }));
      const res = await uploadMultipleFilesApi(files, 'student/assignment_submissions');
      const uploadedList = res?.data?.files || res?.files || [];
      const newPaths = uploadedList.map((f) => f.file_path || f.url).filter(Boolean);

      if (newPaths.length === 0) {
        toast.error('Failed to upload image(s). Please try again.');
        return;
      }

      updateQuestionAnswer(questionId, (curr) => {
        const nextAttachments = [...curr.attachments];
        if (replaceIndex !== null && replaceIndex >= 0 && replaceIndex < nextAttachments.length) {
          nextAttachments[replaceIndex] = newPaths[0];
        } else {
          nextAttachments.push(...newPaths);
        }
        return {
          ...curr,
          answer_mode: 'HANDWRITTEN',
          attachments: nextAttachments.slice(0, MAX_IMAGES_PER_QUESTION),
        };
      });

      toast.success(
        replaceIndex !== null
          ? 'Handwritten answer image replaced.'
          : `${newPaths.length} handwritten answer photo(s) uploaded.`
      );
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to upload image.');
    } finally {
      setUploadingByQuestion((prev) => ({ ...prev, [questionId]: false }));
    }
  };

  const handleRemoveImage = (questionId, imgIndex) => {
    updateQuestionAnswer(questionId, (curr) => ({
      ...curr,
      attachments: curr.attachments.filter((_, idx) => idx !== imgIndex),
    }));
  };

  const handleOpenCameraModal = async (questionId) => {
    if (isExpired) return;
    const currentAns = normalizeQuestionAnswer(answers[questionId]);
    if (currentAns.attachments.length >= MAX_IMAGES_PER_QUESTION) {
      toast.warning(`Maximum ${MAX_IMAGES_PER_QUESTION} photos allowed per question.`);
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast.info('Direct camera stream is unavailable on this browser. Please use gallery upload.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraModalQuestionId(questionId);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch {
      toast.warning('Could not access camera. Please allow camera permission or upload photos.');
    }
  };

  const handleCapturePhotoFromStream = async () => {
    if (!videoRef.current || !cameraModalQuestionId) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          toast.error('Could not capture photo from camera.');
          return;
        }
        const fileName = `handwritten_q${cameraModalQuestionId}_${Date.now()}.jpg`;
        const file = new File([blob], fileName, { type: 'image/jpeg' });
        const targetQId = cameraModalQuestionId;
        stopCameraStream();
        setCameraModalQuestionId(null);
        await validateAndUploadFiles(targetQId, [file]);
      },
      'image/jpeg',
      0.9
    );
  };

  const isQuestionAnswered = (q) => {
    const ans = normalizeQuestionAnswer(answers[q.id]);
    if (ans.attachments.length > 0) return true;
    const qType = String(q.question_type || 'MCQ').toUpperCase();
    if (qType === 'SHORT_ANSWER' || qType === 'LONG_ANSWER') {
      return String(ans.answer_text || '').trim().length > 0;
    }
    return ans.selected_answer_id != null;
  };

  const handleOpenReviewBeforeSubmit = (e) => {
    e.preventDefault();
    if (isExpired) {
      toast.error('The deadline for this assignment has expired.');
      navigate('/student/assignments');
      return;
    }
    if (Object.values(uploadingByQuestion).some(Boolean)) {
      toast.info('Please wait for your handwritten photo upload to finish.');
      return;
    }
    const unanswered = questions.filter((q) => !isQuestionAnswered(q));
    if (unanswered.length > 0) {
      toast.warning(`Please answer all questions before submitting. (${unanswered.length} remaining)`);
      return;
    }
    setShowReviewModal(true);
  };

  if (loading) {
    return (
      <div className="content text-center py-5 text-muted">
        <Spinner animation="border" size="sm" className="me-2 text-primary" />
        Loading assignment questions...
      </div>
    );
  }

  if (!assignment) {
    return (
      <div className="content">
        <Card className="border-0 shadow-sm">
          <Card.Body className="text-center py-5">
            <NoData
              title="Assignment Not Found"
              message="The requested assignment could not be found."
              imageHeight={100}
              py={2}
            />
            <Link to="/student/assignments" className="btn btn-primary btn-sm mt-3">
              Back to Assignments
            </Link>
          </Card.Body>
        </Card>
      </div>
    );
  }

  const answeredCount = questions.filter((q) => isQuestionAnswered(q)).length;
  const handwrittenQuestionsCount = questions.filter(
    (q) => normalizeQuestionAnswer(answers[q.id]).attachments.length > 0
  ).length;
  const isTimerLow = remainingSeconds != null && remainingSeconds <= 300;
  const isTimerCritical = remainingSeconds != null && remainingSeconds <= 60;

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">{assignment.title}</h3>
          <p className="text-muted small mb-0">
            Subject: {assignment.subject_name || '-'} &middot; Start:{' '}
            {formatDate(assignment.assigned_date)} {formatTime12h(assignment.start_time)} &middot;
            End: {formatDate(assignment.due_date)} {formatTime12h(assignment.end_time)}
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          {assignment.total_marks != null && (
            <Badge bg="light" text="dark" className="fs-13 px-3 py-2">
              Total Marks: {Number(assignment.total_marks)}
              {assignment.passing_marks != null ? ` (Pass: ${Number(assignment.passing_marks)})` : ''}
            </Badge>
          )}
          <Link to="/student/assignments" className="btn btn-outline-secondary btn-sm">
            Back to Assignments
          </Link>
        </div>
      </div>

      {/* Sticky Progress & Timer Bar */}
      <Card
        className={`shadow-sm mb-3 sticky-top ${
          isTimerCritical
            ? 'border-danger bg-white'
            : isTimerLow
            ? 'border-warning bg-white'
            : 'border-primary bg-white'
        }`}
        style={{ top: 70, zIndex: 1020 }}
      >
        <Card.Body className="py-2 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <Badge bg="primary" className="fs-13 px-3 py-2">
              Answered: {answeredCount} / {questions.length}
            </Badge>
            {handwrittenQuestionsCount > 0 && (
              <Badge bg="info" className="fs-13 px-3 py-2">
                {handwrittenQuestionsCount} Handwritten Upload(s)
              </Badge>
            )}
            {attemptInfo?.attempt_number && (
              <span className="text-muted fs-13">
                Attempt #{attemptInfo.attempt_number} of {assignment.max_attempts || 1}
              </span>
            )}
          </div>

          {remainingSeconds != null && (
            <div className="d-flex align-items-center gap-2">
              <span className="text-muted text-uppercase fw-semibold fs-13">Remaining Time:</span>
              <Badge
                bg={isTimerCritical ? 'danger' : isTimerLow ? 'warning' : 'dark'}
                text={isTimerLow && !isTimerCritical ? 'dark' : undefined}
                className="fs-13 px-3 py-2"
              >
                {formatCountdown(remainingSeconds)}
              </Badge>
            </div>
          )}
        </Card.Body>
      </Card>

      {assignment.instructions && (
        <Alert variant="info" className="mb-4">
          <h6 className="fw-bold mb-1">
            <i className="ti ti-info-circle me-1"></i>Assignment Instructions
          </h6>
          <p className="mb-0 small" style={{ whiteSpace: 'pre-wrap' }}>
            {assignment.instructions}
          </p>
        </Alert>
      )}

      <Form onSubmit={handleOpenReviewBeforeSubmit} id="attemptForm">
        {questions.length === 0 ? (
          <Card className="border-0 shadow-sm mb-4">
            <Card.Body>
              <NoData
                title="No Questions Found"
                message="No questions found in this assignment."
                imageHeight={90}
                py={3}
              />
            </Card.Body>
          </Card>
        ) : (
          <div className="d-flex flex-column gap-3 mb-4">
            {questions.map((q, qIdx) => {
              const qType = String(q.question_type || 'MCQ').toUpperCase();
              const qAns = normalizeQuestionAnswer(answers[q.id]);
              const isHandwrittenMode = qAns.answer_mode === 'HANDWRITTEN';
              const isUploading = Boolean(uploadingByQuestion[q.id]);

              return (
                <Card key={q.id} className="border-0 shadow-sm mb-0">
                  <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <Badge bg="primary" className="fs-12 px-2 py-1">
                        Q#{qIdx + 1}
                      </Badge>
                      <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                        {QUESTION_TYPE_LABELS[qType] || qType}
                      </Badge>
                      <h6 className="fw-bold text-dark mb-0">{q.question}</h6>
                    </div>
                    <div className="d-flex align-items-center gap-2 flex-wrap">
                      <ButtonGroup size="sm">
                        <Button
                          variant={!isHandwrittenMode ? 'primary' : 'outline-secondary'}
                          onClick={() => handleModeChange(q.id, 'ONLINE')}
                          disabled={isExpired}
                        >
                          {qType === 'MCQ' || qType === 'TRUE_FALSE' ? 'Select Option' : 'Type Online'}
                        </Button>
                        <Button
                          variant={isHandwrittenMode ? 'primary' : 'outline-secondary'}
                          onClick={() => handleModeChange(q.id, 'HANDWRITTEN')}
                          disabled={isExpired}
                        >
                          Handwritten
                          {qAns.attachments.length > 0 && (
                            <Badge bg="light" text="dark" className="fs-12 px-2 py-1 ms-1">
                              {qAns.attachments.length}
                            </Badge>
                          )}
                        </Button>
                      </ButtonGroup>
                      <Badge bg="warning" text="dark" className="fs-12 px-2 py-1">
                        {q.marks || 1} Mark{Number(q.marks || 1) !== 1 ? 's' : ''}
                      </Badge>
                    </div>
                  </Card.Header>

                  <Card.Body className="bg-light">
                    {q.instructions && (
                      <Alert variant="light" className="border small py-2 mb-3">
                        <i className="ti ti-info-circle text-info me-1"></i>
                        {q.instructions}
                      </Alert>
                    )}

                    {!isHandwrittenMode ? (
                      qType === 'SHORT_ANSWER' ? (
                        <Form.Group>
                          <Form.Label className="small fw-semibold text-muted">
                            Your Short Answer
                          </Form.Label>
                          <Form.Control
                            type="text"
                            placeholder="Type your short answer here..."
                            value={qAns.answer_text}
                            onChange={(e) => handleTextAnswerChange(q.id, e.target.value)}
                            disabled={isExpired}
                          />
                        </Form.Group>
                      ) : qType === 'LONG_ANSWER' ? (
                        <Form.Group>
                          <Form.Label className="small fw-semibold text-muted">
                            Your Detailed Answer
                          </Form.Label>
                          <Form.Control
                            as="textarea"
                            rows={4}
                            placeholder="Write your detailed response here..."
                            value={qAns.answer_text}
                            onChange={(e) => handleTextAnswerChange(q.id, e.target.value)}
                            disabled={isExpired}
                          />
                        </Form.Group>
                      ) : (
                        <Row className="g-2">
                          {(q.options || []).map((opt, oIdx) => {
                            const isSelected = Number(qAns.selected_answer_id) === Number(opt.id);
                            return (
                              <Col key={opt.id} md={6}>
                                <label
                                  className={`w-100 p-3 border rounded d-flex align-items-center gap-2 mb-0 ${
                                    isSelected ? 'border-primary bg-light' : 'bg-white'
                                  }`}
                                  role="button"
                                >
                                  <input
                                    type="radio"
                                    className="form-check-input mt-0"
                                    name={`answers[${q.id}]`}
                                    value={opt.id}
                                    checked={isSelected}
                                    onChange={() => handleSelectOption(q.id, opt.id)}
                                    disabled={isExpired}
                                  />
                                  <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                                    {qType === 'TRUE_FALSE'
                                      ? oIdx === 0
                                        ? 'T'
                                        : 'F'
                                      : `Option ${getOptionLetter(oIdx)}`}
                                  </Badge>
                                  <span className="small fw-medium text-dark flex-grow-1">
                                    {opt.answer}
                                  </span>
                                </label>
                              </Col>
                            );
                          })}
                        </Row>
                      )
                    ) : (
                      <div className="bg-white border rounded p-3">
                        <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3 pb-2 border-bottom">
                          <div>
                            <h6 className="fw-bold text-dark mb-0 small">
                              Upload Handwritten Answer Photos
                            </h6>
                            <small className="text-muted">
                              JPG, PNG, or WEBP &middot; Max 5 MB each &middot; Up to{' '}
                              {MAX_IMAGES_PER_QUESTION} pages
                            </small>
                          </div>
                          <div className="d-flex align-items-center gap-2 flex-wrap">
                            <Button
                              variant="outline-primary"
                              size="sm"
                              onClick={() => handleOpenCameraModal(q.id)}
                              disabled={
                                isExpired ||
                                isUploading ||
                                qAns.attachments.length >= MAX_IMAGES_PER_QUESTION
                              }
                            >
                              <i className="ti ti-camera me-1"></i>Use Camera
                            </Button>
                            <label
                              className={`btn btn-sm btn-primary mb-0 ${
                                isExpired ||
                                isUploading ||
                                qAns.attachments.length >= MAX_IMAGES_PER_QUESTION
                                  ? 'disabled'
                                  : ''
                              }`}
                            >
                              <i className="ti ti-upload me-1"></i>
                              {isUploading ? 'Uploading...' : 'Upload Photos'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                className="d-none"
                                onChange={(e) => {
                                  validateAndUploadFiles(q.id, e.target.files);
                                  e.target.value = '';
                                }}
                                disabled={
                                  isExpired ||
                                  isUploading ||
                                  qAns.attachments.length >= MAX_IMAGES_PER_QUESTION
                                }
                              />
                            </label>
                          </div>
                        </div>

                        {qAns.attachments.length === 0 ? (
                          <div className="text-center py-4 border rounded bg-light text-muted small">
                            No handwritten photos uploaded for Question #{qIdx + 1} yet.
                          </div>
                        ) : (
                          <Row className="g-2 mb-3">
                            {qAns.attachments.map((imgPath, imgIdx) => {
                              const fullImgUrl = resolveImageUrl(imgPath);
                              return (
                                <Col key={imgIdx} xs={6} sm={4} md={3}>
                                  <Card className="border h-100 mb-0 overflow-hidden">
                                    <div
                                      className="bg-dark d-flex align-items-center justify-content-center position-relative"
                                      style={{ height: 140 }}
                                      role="button"
                                      onClick={() =>
                                        setPreviewImage({
                                          url: fullImgUrl,
                                          title: `Question #${qIdx + 1} - Page ${imgIdx + 1}`,
                                        })
                                      }
                                    >
                                      <img
                                        src={fullImgUrl}
                                        alt={`Q${qIdx + 1} Page ${imgIdx + 1}`}
                                        className="mw-100 mh-100 object-fit-contain"
                                      />
                                      <Badge
                                        bg="dark"
                                        className="fs-12 px-2 py-1 position-absolute top-0 start-0 m-2"
                                      >
                                        Page {imgIdx + 1}
                                      </Badge>
                                    </div>
                                    <Card.Footer className="bg-white p-2 d-flex align-items-center justify-content-between gap-1">
                                      <Button
                                        variant="outline-secondary"
                                        size="sm"
                                        onClick={() =>
                                          setPreviewImage({
                                            url: fullImgUrl,
                                            title: `Question #${qIdx + 1} - Page ${imgIdx + 1}`,
                                          })
                                        }
                                      >
                                        <i className="ti ti-eye"></i>
                                      </Button>
                                      <label
                                        className="btn btn-sm btn-outline-primary mb-0"
                                        title="Replace image"
                                      >
                                        <i className="ti ti-refresh"></i>
                                        <input
                                          type="file"
                                          accept="image/jpeg,image/png,image/webp"
                                          className="d-none"
                                          onChange={(e) => {
                                            validateAndUploadFiles(q.id, e.target.files, imgIdx);
                                            e.target.value = '';
                                          }}
                                          disabled={isExpired || isUploading}
                                        />
                                      </label>
                                      <Button
                                        variant="outline-danger"
                                        size="sm"
                                        onClick={() => handleRemoveImage(q.id, imgIdx)}
                                        disabled={isExpired || isUploading}
                                      >
                                        <i className="ti ti-trash"></i>
                                      </Button>
                                    </Card.Footer>
                                  </Card>
                                </Col>
                              );
                            })}
                          </Row>
                        )}

                        <Form.Group className="mt-2">
                          <Form.Label className="small text-muted mb-1">
                            Additional Note (Optional)
                          </Form.Label>
                          <Form.Control
                            size="sm"
                            type="text"
                            placeholder="Add an optional note about your handwritten pages..."
                            value={qAns.answer_text}
                            onChange={(e) => handleTextAnswerChange(q.id, e.target.value)}
                            disabled={isExpired}
                          />
                        </Form.Group>
                      </div>
                    )}
                  </Card.Body>
                </Card>
              );
            })}
          </div>
        )}

        <Card className="border-0 shadow-sm mb-4">
          <Card.Body className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <span className="text-muted small">
              Progress: <strong className="text-dark">{answeredCount}</strong> of{' '}
              <strong className="text-dark">{questions.length}</strong> questions answered
            </span>
            <div className="d-flex align-items-center gap-2">
              <Link to="/student/assignments" className="btn btn-outline-secondary btn-sm">
                Cancel
              </Link>
              <Button
                type="submit"
                variant={isExpired ? 'secondary' : 'success'}
                size="sm"
                disabled={submitting || questions.length === 0 || isExpired}
              >
                {submitting ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-1" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <i className="ti ti-send me-1"></i>Review &amp; Submit
                  </>
                )}
              </Button>
            </div>
          </Card.Body>
        </Card>
      </Form>

      {/* Camera Capture Modal */}
      <Modal
        show={Boolean(cameraModalQuestionId)}
        onHide={() => {
          stopCameraStream();
          setCameraModalQuestionId(null);
        }}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title className="fw-bold h6 mb-0">
            <i className="ti ti-camera me-2 text-primary"></i>Capture Handwritten Answer Photo
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-0 bg-dark text-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-100"
            style={{ maxHeight: 380, objectFit: 'contain' }}
          />
        </Modal.Body>
        <Modal.Footer className="d-flex justify-content-between">
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => {
              stopCameraStream();
              setCameraModalQuestionId(null);
            }}
          >
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleCapturePhotoFromStream}>
            <i className="ti ti-camera me-1"></i>Capture &amp; Upload
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Image Preview Modal */}
      <Modal
        show={Boolean(previewImage)}
        onHide={() => setPreviewImage(null)}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title className="fw-bold h6 mb-0">{previewImage?.title}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="bg-dark text-center">
          <img
            src={previewImage?.url}
            alt={previewImage?.title}
            className="img-fluid"
            style={{ maxHeight: '70vh', objectFit: 'contain' }}
          />
        </Modal.Body>
      </Modal>

      {/* Review Before Submit Modal */}
      <Modal
        show={showReviewModal}
        onHide={() => !submitting && setShowReviewModal(false)}
        centered
        size="lg"
      >
        <Modal.Header closeButton={!submitting}>
          <Modal.Title className="fw-bold h5 mb-0">
            Review Your Answers Before Submitting
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ maxHeight: '68vh', overflowY: 'auto' }}>
          <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
            <Badge bg="success" className="fs-13 px-3 py-2">
              Answered: {answeredCount} / {questions.length}
            </Badge>
            <Badge bg="info" className="fs-13 px-3 py-2">
              Handwritten Questions: {handwrittenQuestionsCount}
            </Badge>
          </div>

          <div className="d-flex flex-column gap-2">
            {questions.map((q, idx) => {
              const qAns = normalizeQuestionAnswer(answers[q.id]);
              const selectedOpt = (q.options || []).find(
                (o) => Number(o.id) === Number(qAns.selected_answer_id)
              );

              return (
                <div key={q.id} className="p-3 border rounded bg-light">
                  <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                    <span className="fw-semibold text-dark fs-14">
                      Q#{idx + 1}: {q.question}
                    </span>
                    <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                      {qAns.attachments.length > 0 ? 'Handwritten' : 'Online'}
                    </Badge>
                  </div>
                  {qAns.attachments.length > 0 ? (
                    <div className="d-flex align-items-center gap-2 flex-wrap mt-2">
                      {qAns.attachments.map((img, i) => (
                        <img
                          key={i}
                          src={resolveImageUrl(img)}
                          alt={`Q${idx + 1} Page ${i + 1}`}
                          className="rounded border"
                          style={{ width: 56, height: 56, objectFit: 'cover', cursor: 'pointer' }}
                          onClick={() =>
                            setPreviewImage({
                              url: resolveImageUrl(img),
                              title: `Question #${idx + 1} - Page ${i + 1}`,
                            })
                          }
                        />
                      ))}
                      {qAns.answer_text && (
                        <small className="text-muted d-block w-100 mt-1">
                          Note: {qAns.answer_text}
                        </small>
                      )}
                    </div>
                  ) : selectedOpt ? (
                    <div className="text-primary fw-semibold small">
                      Selected: {selectedOpt.answer}
                    </div>
                  ) : (
                    <div className="text-dark small" style={{ whiteSpace: 'pre-wrap' }}>
                      {qAns.answer_text || '—'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Modal.Body>
        <Modal.Footer className="d-flex justify-content-between">
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => setShowReviewModal(false)}
            disabled={submitting}
          >
            Back to Edit
          </Button>
          <Button
            variant="success"
            size="sm"
            onClick={() => performSubmission(false)}
            disabled={submitting}
          >
            {submitting ? 'Submitting...' : 'Confirm & Submit'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default StudentAttemptAssignment;
