import { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Card, Col, Modal, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentAssignmentResultApi } from '../../api/studentPortal.api';
import { decodeParam } from '../../utils/idHelper';
import { resolveImageUrl } from '../../utils/url.util';
import NoData from '../../components/common/NoData';

const getOptionLetter = (index) => String.fromCharCode(65 + index);

const QUESTION_TYPE_LABELS = {
  MCQ: 'Multiple Choice',
  TRUE_FALSE: 'True / False',
  SHORT_ANSWER: 'Short Answer',
  LONG_ANSWER: 'Long Answer',
};

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return String(dateStr);
  return dt.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const StudentAssignmentViewResult = () => {
  const { id: rawId } = useParams();
  const assignmentId = decodeParam(rawId);

  const [assignment, setAssignment] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [previewImage, setPreviewImage] = useState(null);

  const loadResult = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchStudentAssignmentResultApi(assignmentId);
      const data = res?.data?.data ?? res?.data ?? {};
      if (data.assignment) setAssignment(data.assignment);
      if (data.attempt) setAttempt(data.attempt);
      if (Array.isArray(data.questions)) setQuestions(data.questions);
    } catch (err) {
      toast.error(err?.message || 'Failed to load assignment result.');
    } finally {
      setLoading(false);
    }
  }, [assignmentId]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadResult();
    });
    return () => {
      cancelled = true;
    };
  }, [loadResult]);

  if (loading) {
    return (
      <div className="content text-center py-5 text-muted">
        <Spinner animation="border" size="sm" className="me-2 text-primary" />
        Loading assignment result...
      </div>
    );
  }

  if (!assignment) {
    return (
      <div className="content">
        <Card className="border-0 shadow-sm">
          <Card.Body className="text-center py-5">
            <NoData
              title="Assignment Result Not Found"
              message="The requested assignment result could not be found."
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

  const scorePercentage =
    attempt?.score_percentage != null
      ? `${Number(attempt.score_percentage).toFixed(2)}%`
      : 'N/A';
  const correctCount = attempt?.correct_answers || 0;
  const totalCount = attempt?.total_questions || questions.length || 0;
  const obtainedMarks = attempt?.obtained_marks ?? correctCount;
  const totalMarks = attempt?.total_marks ?? assignment?.total_marks ?? totalCount;
  const isPassed = attempt?.is_passed != null ? Number(attempt.is_passed) === 1 : true;
  const isPendingEvaluation = Number(attempt?.evaluation_status) === 2;

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">{assignment.title}</h3>
          <p className="text-muted small mb-0">
            Subject: {assignment.subject_name || '-'} &middot; Submitted on{' '}
            {formatDate(attempt?.submitted_at || attempt?.attempted_at)}
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          {isPendingEvaluation ? (
            <Badge bg="warning" text="dark" className="fs-13 px-3 py-2">
              Pending Teacher Evaluation
            </Badge>
          ) : (
            <Badge bg={isPassed ? 'success' : 'danger'} className="fs-13 px-3 py-2">
              {isPassed ? 'Passed' : 'Below Passing Marks'}
            </Badge>
          )}
          <Link to="/student/assignments" className="btn btn-outline-secondary btn-sm">
            Back to Assignments
          </Link>
        </div>
      </div>

      {/* Single Summary Strip Card */}
      <Card className="border-0 shadow-sm mb-4">
        <Card.Body className="py-3">
          <Row className="g-3 text-center text-md-start">
            <Col xs={6} md={3}>
              <div className="text-muted fs-13">Marks Obtained</div>
              <div className="fs-20 fw-bold text-primary">
                {Number(obtainedMarks)} / {Number(totalMarks)}
              </div>
              {assignment.passing_marks != null && (
                <div className="text-muted fs-12">Passing: {Number(assignment.passing_marks)}</div>
              )}
            </Col>
            <Col xs={6} md={3}>
              <div className="text-muted fs-13">Score Percentage</div>
              <div className="fs-20 fw-bold text-success">{scorePercentage}</div>
              <div className="text-muted fs-12">
                {correctCount} of {totalCount} correct
              </div>
            </Col>
            <Col xs={6} md={3}>
              <div className="text-muted fs-13">Attempt Number</div>
              <div className="fs-20 fw-bold text-dark">#{attempt?.attempt_number || 1}</div>
              <div className="text-muted fs-12">Of {assignment.max_attempts || 1} allowed</div>
            </Col>
            <Col xs={6} md={3}>
              <div className="text-muted fs-13">Submission Type</div>
              <div className="fs-16 fw-bold text-dark mt-1">
                {Number(attempt?.is_auto_submitted) === 1 ? 'Auto-Submitted' : 'Manual Submit'}
              </div>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Question Breakdown */}
      <div className="d-flex flex-column gap-3 mb-4">
        {questions.map((q, qIdx) => {
          const studentSub = q.studentSubmission;
          const qType = String(q.question_type || 'MCQ').toUpperCase();
          const isWritten = qType === 'SHORT_ANSWER' || qType === 'LONG_ANSWER';
          const attachments = Array.isArray(studentSub?.attachments) ? studentSub.attachments : [];
          const hasHandwritten = attachments.length > 0;
          const isQCorrect = Number(studentSub?.is_correct) === 1;
          const awardedMarks = studentSub?.marks_awarded ?? (isQCorrect ? q.marks || 1 : 0);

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
                  {hasHandwritten && (
                    <Badge bg="info" className="fs-12 px-2 py-1">
                      Handwritten Photo(s)
                    </Badge>
                  )}
                  <h6 className="fw-bold text-dark mb-0">{q.question}</h6>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                    {Number(awardedMarks)} / {Number(q.marks || 1)} Marks
                  </Badge>
                  {Number(awardedMarks) > 0 || isQCorrect ? (
                    <Badge bg="success" className="fs-12 px-3 py-2">
                      Correct
                    </Badge>
                  ) : hasHandwritten && isPendingEvaluation ? (
                    <Badge bg="warning" text="dark" className="fs-12 px-3 py-2">
                      Under Review
                    </Badge>
                  ) : (
                    <Badge bg="danger" className="fs-12 px-3 py-2">
                      {isWritten && !q.correct_answer_text ? 'Submitted' : 'Incorrect'}
                    </Badge>
                  )}
                </div>
              </Card.Header>

              <Card.Body className="bg-light">
                {hasHandwritten && (
                  <div className="mb-3 p-3 bg-white border rounded">
                    <small className="text-muted fw-semibold text-uppercase d-block mb-2">
                      Submitted Handwritten Pages ({attachments.length})
                    </small>
                    <Row className="g-2">
                      {attachments.map((imgPath, i) => {
                        const fullUrl = resolveImageUrl(imgPath);
                        return (
                          <Col key={i} xs={6} sm={4} md={3}>
                            <Card
                              className="border h-100 mb-0 overflow-hidden"
                              role="button"
                              onClick={() =>
                                setPreviewImage({
                                  url: fullUrl,
                                  title: `Question #${qIdx + 1} - Page ${i + 1}`,
                                })
                              }
                            >
                              <div
                                className="bg-dark d-flex align-items-center justify-content-center position-relative"
                                style={{ height: 140 }}
                              >
                                <img
                                  src={fullUrl}
                                  alt={`Q${qIdx + 1} Page ${i + 1}`}
                                  className="mw-100 mh-100 object-fit-contain"
                                />
                                <Badge
                                  bg="dark"
                                  className="fs-12 px-2 py-1 position-absolute top-0 start-0 m-2"
                                >
                                  Page {i + 1}
                                </Badge>
                              </div>
                            </Card>
                          </Col>
                        );
                      })}
                    </Row>
                  </div>
                )}

                {isWritten ? (
                  <Row className="g-3">
                    <Col md={6}>
                      <div className="p-3 rounded bg-white border h-100">
                        <div className="text-muted fw-semibold text-uppercase fs-12 mb-1">
                          Your Submitted Answer
                        </div>
                        <div className="fs-14 text-dark" style={{ whiteSpace: 'pre-wrap' }}>
                          {studentSub?.answer_text || (
                            <span className="text-muted fst-italic">
                              {hasHandwritten
                                ? 'Submitted as handwritten photo(s) above'
                                : 'No answer submitted'}
                            </span>
                          )}
                        </div>
                      </div>
                    </Col>
                    {q.correct_answer_text && (
                      <Col md={6}>
                        <div className="p-3 rounded bg-white border border-success h-100">
                          <div className="text-success fw-semibold text-uppercase fs-12 mb-1">
                            Reference Answer
                          </div>
                          <div className="fs-14 text-dark" style={{ whiteSpace: 'pre-wrap' }}>
                            {q.correct_answer_text}
                          </div>
                        </div>
                      </Col>
                    )}
                  </Row>
                ) : (
                  <Row className="g-2">
                    {(q.options || []).map((opt, oIdx) => {
                      const isStudentChoice =
                        Number(studentSub?.selected_answer_id) === Number(opt.id);
                      const isActualCorrect = Number(opt.is_correct) === 1;

                      let boxClass = 'bg-white border text-dark';
                      if (isActualCorrect) {
                        boxClass = 'bg-white border border-success text-dark fw-semibold';
                      } else if (isStudentChoice && !isActualCorrect) {
                        boxClass = 'bg-white border border-danger text-dark fw-semibold';
                      }

                      return (
                        <Col key={opt.id} md={6}>
                          <div className={`p-3 rounded d-flex align-items-center gap-2 ${boxClass}`}>
                            <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                              Option {getOptionLetter(oIdx)}
                            </Badge>
                            <span className="fs-14 flex-grow-1">{opt.answer}</span>
                            {isActualCorrect && (
                              <Badge bg="success" className="fs-12 px-2 py-1">
                                Correct
                              </Badge>
                            )}
                            {isStudentChoice && !isActualCorrect && (
                              <Badge bg="danger" className="fs-12 px-2 py-1">
                                Your Choice
                              </Badge>
                            )}
                          </div>
                        </Col>
                      );
                    })}
                  </Row>
                )}

                {studentSub?.teacher_remarks && (
                  <div className="mt-3 p-3 rounded bg-white border border-primary">
                    <small className="text-primary fw-semibold d-block mb-1">Teacher Remarks</small>
                    <span className="small text-dark">{studentSub.teacher_remarks}</span>
                  </div>
                )}
              </Card.Body>
            </Card>
          );
        })}
      </div>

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
    </div>
  );
};

export default StudentAssignmentViewResult;
