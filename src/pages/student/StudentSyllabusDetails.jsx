import { useEffect, useState, useCallback } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Button, Card, ListGroup, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentSyllabusByIdApi } from '../../api/studentPortal.api';
import NoData from '../../components/common/NoData';
import { decodeParam } from '../../utils/idHelper';

const getStatusBadge = (status) => {
  const s = Number(status);
  if (s === 3) {
    return (
      <Badge bg="success" className="fs-13 px-3 py-2">
        Complete
      </Badge>
    );
  }
  if (s === 2) {
    return (
      <Badge bg="info" className="fs-13 px-3 py-2">
        In Progress
      </Badge>
    );
  }
  return (
    <Badge bg="warning" text="dark" className="fs-13 px-3 py-2">
      Pending
    </Badge>
  );
};

const StudentSyllabusDetails = () => {
  const { id: rawId } = useParams();
  const syllabusId = decodeParam(rawId);
  const location = useLocation();
  const { student } = useSelector((state) => state.studentAuth);

  const initialItem =
    location.state?.syllabus &&
    String(location.state.syllabus.id) === String(syllabusId)
      ? location.state.syllabus
      : null;
  const [syllabus, setSyllabus] = useState(initialItem);
  const [loading, setLoading] = useState(!initialItem && Boolean(syllabusId));

  const loadSyllabusItem = useCallback(
    async ({ silent = false } = {}) => {
      if (!syllabusId) {
        setSyllabus(null);
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await fetchStudentSyllabusByIdApi(syllabusId);
        const data = res?.data?.data ?? res?.data ?? null;
        setSyllabus(data);
      } catch (err) {
        if (!silent) {
          toast.error(
            err?.response?.data?.message || err?.message || 'Failed to load syllabus details.'
          );
        }
        setSyllabus(null);
      } finally {
        setLoading(false);
      }
    },
    [syllabusId]
  );

  useEffect(() => {
    if (initialItem) return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadSyllabusItem({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [initialItem, loadSyllabusItem]);

  const className =
    syllabus?.class_name || student?.class_name || student?.class || student?.className || '-';

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">
            {syllabus?.subject_name ? `${syllabus.subject_name} — Syllabus` : 'Syllabus Details'}
          </h3>
          <p className="text-muted fs-14 mb-0">
            Detailed subject syllabus topics and completion status.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0">
          <Link to="/student/syllabus" className="btn btn-outline-secondary btn-sm">
            Back to My Syllabus
          </Link>
          <Button
            variant="outline-primary"
            size="sm"
            onClick={() => loadSyllabusItem()}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
        </div>
      </div>

      {loading ? (
        <Card className="border-0 shadow-sm">
          <Card.Body className="text-center py-5 text-muted fs-14">
            <Spinner animation="border" size="sm" className="me-2 text-primary" />
            Loading syllabus details...
          </Card.Body>
        </Card>
      ) : !syllabus ? (
        <Card className="border-0 shadow-sm">
          <Card.Body>
            <NoData
              title="Syllabus Not Found"
              message="The requested syllabus item could not be found for your class."
              imageHeight={100}
              py={3}
            />
          </Card.Body>
        </Card>
      ) : (
        <Card className="border-0 shadow-sm">
          <Card.Header className="bg-white border-bottom p-3 p-md-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div>
              <h4 className="fw-bold text-dark mb-2">
                {syllabus.subject_name || 'Subject Syllabus'}
              </h4>
              <div className="d-flex align-items-center flex-wrap gap-2">
                <Badge bg="light" text="dark" className="fs-13 px-3 py-2">
                  Class: {className}
                </Badge>
                {(syllabus.academic_year_name || syllabus.academic_year_code) && (
                  <Badge bg="primary" className="fs-13 px-3 py-2">
                    Session: {syllabus.academic_year_name || syllabus.academic_year_code}
                  </Badge>
                )}
              </div>
            </div>
            <div>{getStatusBadge(syllabus.status)}</div>
          </Card.Header>

          <ListGroup variant="flush">
            <ListGroup.Item className="p-3 p-md-4">
              <h6 className="fw-bold text-dark mb-2">Lesson / Syllabus Topics</h6>
              <div
                className="p-3 bg-light rounded border text-dark fs-14"
                style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}
              >
                {syllabus.lession || syllabus.lesson || 'No lesson details provided.'}
              </div>
            </ListGroup.Item>
          </ListGroup>
        </Card>
      )}
    </div>
  );
};

export default StudentSyllabusDetails;
