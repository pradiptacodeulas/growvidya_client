import { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Breadcrumb, Button, Card, Col, Modal, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchHolidayByIdApi, deleteHolidayApi } from '../../../api/adminAnnouncement.api';
import { fetchTeacherHolidayByIdApi } from '../../../api/teacherAnnouncement.api';
import { fetchStudentHolidaysApi } from '../../../api/studentPortal.api';
import { fetchParentHolidaysApi } from '../../../api/parentChild.api';
import NoData from '../../../components/common/NoData';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

const formatYmd = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const parseLocalDate = (raw) => {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str) return null;

  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const dt = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    if (!Number.isNaN(dt.getTime())) {
      return { date: dt, ymd: formatYmd(dt) };
    }
  }

  const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const dt = new Date(Number(slashMatch[3]), Number(slashMatch[2]) - 1, Number(slashMatch[1]));
    if (!Number.isNaN(dt.getTime())) {
      return { date: dt, ymd: formatYmd(dt) };
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const localDt = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    return { date: localDt, ymd: formatYmd(localDt) };
  }
  return null;
};

const formatDisplayDate = (dateObj) => {
  if (!dateObj) return '—';
  return dateObj.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const TIMELINE_BADGE_MAP = {
  ongoing: {
    label: 'Ongoing',
    bg: 'success-subtle',
    text: 'success',
    borderClass: 'border border-success-subtle',
    dotIcon: 'ti-circle-check',
  },
  upcoming: {
    label: 'Upcoming',
    bg: 'info-subtle',
    text: 'info-emphasis',
    borderClass: 'border border-info-subtle',
    dotIcon: 'ti-clock-hour-4',
  },
  completed: {
    label: 'Completed',
    bg: 'secondary-subtle',
    text: 'secondary',
    borderClass: 'border border-secondary-subtle',
    dotIcon: 'ti-check',
  },
};

const ViewHoliday = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();
  const { pathname, state: navState } = useLocation();
  const activeChildId = useSelector((state) => state.parentAuth?.activeChild?.id || null);

  const isTeacher = pathname.startsWith('/teacher');
  const isStudent = pathname.startsWith('/student');
  const isParent = pathname.startsWith('/parent');
  const isReadOnly = isTeacher || isStudent || isParent;

  const basePath = isTeacher
    ? '/teacher'
    : isStudent
    ? '/student'
    : isParent
    ? '/parent'
    : '/admin';

  const listPath = isTeacher
    ? '/teacher/announcements/holidays'
    : isStudent
    ? '/student/holidays'
    : isParent
    ? '/parent/holidays'
    : '/admin/announcement/holiday';

  const [holiday, setHoliday] = useState(navState?.holiday || null);
  const [loading, setLoading] = useState(!navState?.holiday);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadHoliday = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      if (isStudent) {
        const res = await fetchStudentHolidaysApi();
        const rows = res?.holidays || res?.data?.holidays || res?.data || [];
        const match = (Array.isArray(rows) ? rows : []).find((h) => Number(h.id) === Number(id));
        setHoliday(match || null);
      } else if (isParent) {
        const res = await fetchParentHolidaysApi(activeChildId);
        const rows = res?.holidays || res?.data?.holidays || res?.data || [];
        const match = (Array.isArray(rows) ? rows : []).find((h) => Number(h.id) === Number(id));
        setHoliday(match || null);
      } else {
        const fetchFn = isTeacher ? fetchTeacherHolidayByIdApi : fetchHolidayByIdApi;
        const res = await fetchFn(id);
        const item = res?.data?.data || res?.data || res?.holiday || null;
        setHoliday(item);
      }
    } catch (err) {
      console.error('Error loading holiday details:', err);
      toast.error('Failed to load holiday details.');
      setHoliday(null);
    } finally {
      setLoading(false);
    }
  }, [id, isTeacher, isStudent, isParent, activeChildId]);

  useEffect(() => {
    loadHoliday();
  }, [loadHoliday]);

  const handleDeleteConfirm = async () => {
    if (!holiday?.id) return;
    try {
      setDeleting(true);
      await deleteHolidayApi(holiday.id);
      toast.success('Holiday deleted successfully.');
      setDeleteModalOpen(false);
      navigate(listPath);
    } catch (err) {
      console.error('Error deleting holiday:', err);
      toast.error('Failed to delete holiday.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="content">
        <Card className="border-0 shadow-sm">
          <Card.Body className="py-5 text-center">
            <Spinner animation="border" size="sm" variant="primary" className="me-2" />
            <span className="text-muted">Loading holiday details...</span>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!holiday) {
    return (
      <div className="content">
        <div className="mb-3">
          <Button
            as={Link}
            to={listPath}
            variant="outline-secondary"
            size="sm"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to Holidays
          </Button>
        </div>
        <Card className="border-0 shadow-sm">
          <Card.Body className="py-5">
            <NoData
              title="Holiday Not Found"
              message="The requested holiday could not be found or may have been removed."
            />
          </Card.Body>
        </Card>
      </div>
    );
  }

  const startParsed = parseLocalDate(holiday.from_ymd || holiday.fromYmd || holiday.from_date);
  const endParsed =
    parseLocalDate(holiday.to_ymd || holiday.toYmd || holiday.to_date) || startParsed;
  const effectiveStart = startParsed;
  const effectiveEnd =
    startParsed && endParsed && endParsed.date < startParsed.date ? startParsed : endParsed;

  const durationDays =
    effectiveStart && effectiveEnd
      ? Math.max(
          1,
          Math.round((effectiveEnd.date.getTime() - effectiveStart.date.getTime()) / 86400000) + 1
        )
      : 1;

  const todayYmd = formatYmd(new Date());
  let timelineStatus = 'completed';
  if (effectiveStart && effectiveEnd) {
    if (todayYmd >= effectiveStart.ymd && todayYmd <= effectiveEnd.ymd) {
      timelineStatus = 'ongoing';
    } else if (effectiveStart.ymd > todayYmd) {
      timelineStatus = 'upcoming';
    } else {
      timelineStatus = 'completed';
    }
  }

  const timelineMeta = TIMELINE_BADGE_MAP[timelineStatus] || TIMELINE_BADGE_MAP.completed;
  const isInactive = Number(holiday.status) === 2;
  const fromDisplay = effectiveStart ? formatDisplayDate(effectiveStart.date) : '—';
  const toDisplay = effectiveEnd ? formatDisplayDate(effectiveEnd.date) : '—';

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <div className="d-flex align-items-center gap-2 mb-1">
            <Button
              as={Link}
              to={listPath}
              variant="outline-secondary"
              size="sm"
              className="rounded-circle d-inline-flex align-items-center justify-content-center p-0"
              style={{ width: '32px', height: '32px' }}
              title="Back to Holidays"
              aria-label="Back to Holidays"
            >
              <i className="ti ti-arrow-left fs-6"></i>
            </Button>
            <h3 className="mb-0 fw-bold">Holiday Details</h3>
          </div>
          <Breadcrumb className="mb-0 ms-1">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: listPath }}>
              Holidays
            </Breadcrumb.Item>
            <Breadcrumb.Item active>View Holiday</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            as={Link}
            to={listPath}
            variant="outline-secondary"
            size="sm"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i>Back to List
          </Button>

          {!isReadOnly && (
            <>
              <Button
                as={Link}
                to={`/admin/announcement/holiday/edit/${encodeParam(holiday.id)}`}
                variant="primary"
                size="sm"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-edit-circle me-1"></i>Edit Holiday
              </Button>
              <Button
                type="button"
                variant="outline-danger"
                size="sm"
                className="d-inline-flex align-items-center"
                onClick={() => setDeleteModalOpen(true)}
              >
                <i className="ti ti-trash-x me-1"></i>Delete
              </Button>
            </>
          )}
        </Col>
      </Row>

      {/* Main Content Layout */}
      <Row className="g-4">
        {/* Left Column: Holiday Title & Full Details */}
        <Col xs={12} xl={8} lg={7}>
          <Card className="border-0 shadow-sm rounded-4 h-100 mb-0">
            <Card.Header className="bg-white border-bottom p-4">
              <div className="d-flex align-items-start justify-content-between gap-3 flex-wrap">
                <div className="d-flex align-items-start gap-3">
                  <span
                    className="rounded-3 bg-danger-subtle text-danger d-inline-flex align-items-center justify-content-center flex-shrink-0"
                    style={{ width: '48px', height: '48px' }}
                  >
                    <i className="ti ti-beach fs-4"></i>
                  </span>
                  <div>
                    <div className="d-flex align-items-center flex-wrap gap-2 mb-1">
                      <Badge
                        bg={timelineMeta.bg}
                        text={timelineMeta.text}
                        className={`${timelineMeta.borderClass} d-inline-flex align-items-center gap-1`}
                      >
                        <i className={`ti ${timelineMeta.dotIcon}`}></i>
                        <span>{timelineMeta.label}</span>
                      </Badge>
                      {isInactive && (
                        <Badge
                          bg="warning-subtle"
                          text="warning-emphasis"
                          className="border border-warning-subtle d-inline-flex align-items-center gap-1"
                        >
                          <i className="ti ti-circle-filled" style={{ fontSize: '0.5rem' }}></i>
                          <span>Inactive</span>
                        </Badge>
                      )}
                      <Badge bg="light" text="dark" className="border fw-semibold">
                        <i className="ti ti-clock me-1 text-primary"></i>
                        {durationDays} {durationDays === 1 ? 'Day' : 'Days'}
                      </Badge>
                    </div>
                    <h4 className="fw-bold text-dark mb-0 mt-1" style={{ lineHeight: 1.35 }}>
                      {holiday.title}
                    </h4>
                  </div>
                </div>
              </div>
            </Card.Header>

            <Card.Body className="p-4">
              <h6
                className="text-uppercase text-muted small fw-bold mb-3"
                style={{ letterSpacing: '0.05em' }}
              >
                Holiday Description &amp; Details
              </h6>
              <div
                className="p-4 bg-light-subtle rounded-3 border text-dark"
                style={{ lineHeight: '1.8', fontSize: '14.5px', minHeight: '220px' }}
                dangerouslySetInnerHTML={{
                  __html:
                    holiday.details ||
                    '<p class="text-muted mb-0">No additional holiday details provided.</p>',
                }}
              />
            </Card.Body>
          </Card>
        </Col>

        {/* Right Column: Schedule & Metadata */}
        <Col xs={12} xl={4} lg={5}>
          <Card className="border-0 shadow-sm rounded-4 mb-4">
            <Card.Header className="bg-white border-bottom py-3 px-4">
              <h6 className="mb-0 fw-bold text-dark d-flex align-items-center gap-2">
                <i className="ti ti-calendar-stats text-primary fs-5"></i>
                <span>Holiday Schedule</span>
              </h6>
            </Card.Header>
            <Card.Body className="p-4">
              <Row className="g-3 mb-3">
                <Col xs={6}>
                  <div className="p-3 rounded-3 bg-light border">
                    <small className="text-muted d-block mb-1">From Date</small>
                    <strong className="text-dark small d-inline-flex align-items-center">
                      <i className="ti ti-calendar-event me-1 text-primary"></i>
                      {fromDisplay}
                    </strong>
                  </div>
                </Col>
                <Col xs={6}>
                  <div className="p-3 rounded-3 bg-light border">
                    <small className="text-muted d-block mb-1">To Date</small>
                    <strong className="text-dark small d-inline-flex align-items-center">
                      <i className="ti ti-calendar-check me-1 text-secondary"></i>
                      {toDisplay}
                    </strong>
                  </div>
                </Col>
              </Row>

              <div className="d-flex align-items-center justify-content-between py-2 border-bottom">
                <span className="text-muted small">Duration</span>
                <span className="fw-semibold text-dark small">
                  {durationDays} {durationDays === 1 ? 'Day' : 'Days'}
                </span>
              </div>
              <div className="d-flex align-items-center justify-content-between py-2 border-bottom">
                <span className="text-muted small">Timeline Status</span>
                <Badge
                  bg={timelineMeta.bg}
                  text={timelineMeta.text}
                  className={`${timelineMeta.borderClass} d-inline-flex align-items-center gap-1`}
                >
                  <i className={`ti ${timelineMeta.dotIcon}`}></i>
                  <span>{timelineMeta.label}</span>
                </Badge>
              </div>
              {!isReadOnly && (
                <div className="d-flex align-items-center justify-content-between py-2 border-bottom">
                  <span className="text-muted small">Visibility Status</span>
                  <span className="fw-semibold text-dark small">
                    {isInactive ? 'Inactive (Hidden)' : 'Active (Published)'}
                  </span>
                </div>
              )}
              <div className="d-flex align-items-center justify-content-between pt-2">
                <span className="text-muted small">Campus</span>
                <span className="fw-semibold text-dark small">
                  {holiday.branch_name || 'All Campuses'}
                </span>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Confirm Deletion Modal */}
      <Modal
        show={deleteModalOpen}
        onHide={() => !deleting && setDeleteModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Confirm Deletion</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete holiday <strong>&ldquo;{holiday.title}&rdquo;</strong>?
          This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteModalOpen(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteConfirm} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            {deleting ? 'Deleting...' : 'Yes, Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ViewHoliday;
