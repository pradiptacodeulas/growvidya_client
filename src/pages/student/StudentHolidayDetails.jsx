import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Badge, Button, Card, Col, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentHolidayByIdApi } from '../../api/studentPortal.api';
import NoData from '../../components/common/NoData';
import { decodeParam } from '../../utils/idHelper';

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

const getStatusBadge = (status) => {
  if (status === 'ongoing') {
    return (
      <Badge bg="success" className="fs-13 px-3 py-2">
        Ongoing
      </Badge>
    );
  }
  if (status === 'upcoming') {
    return (
      <Badge bg="primary" className="fs-13 px-3 py-2">
        Upcoming
      </Badge>
    );
  }
  return (
    <Badge bg="secondary" className="fs-13 px-3 py-2">
      Completed
    </Badge>
  );
};

const StudentHolidayDetails = () => {
  const { id: rawId } = useParams();
  const holidayId = decodeParam(rawId);
  const location = useLocation();

  const initialHoliday =
    location.state?.holiday && String(location.state.holiday.id) === String(holidayId)
      ? location.state.holiday
      : null;

  const [holiday, setHoliday] = useState(initialHoliday);
  const [loading, setLoading] = useState(!initialHoliday && Boolean(holidayId));

  const loadHoliday = useCallback(
    async ({ silent = false } = {}) => {
      if (!holidayId) {
        setHoliday(null);
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const res = await fetchStudentHolidayByIdApi(holidayId);
        const data = res?.data?.data ?? res?.data ?? null;
        setHoliday(data);
      } catch (err) {
        if (!silent) {
          toast.error(
            err?.response?.data?.message || err?.message || 'Failed to load holiday details.'
          );
        }
        setHoliday(null);
      } finally {
        setLoading(false);
      }
    },
    [holidayId]
  );

  useEffect(() => {
    if (initialHoliday) return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadHoliday({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [initialHoliday, loadHoliday]);

  const startParsed = holiday
    ? parseLocalDate(holiday.from_ymd || holiday.from_date)
    : null;
  const endParsed = holiday
    ? parseLocalDate(holiday.to_ymd || holiday.to_date) || startParsed
    : null;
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
    }
  }

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">
            {holiday?.title || 'Holiday Details'}
          </h3>
          <p className="text-muted fs-14 mb-0">
            Official holiday schedule and details for your school campus.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0">
          <Link to="/student/holidays" className="btn btn-outline-secondary btn-sm">
            Back to Holidays
          </Link>
          <Button
            variant="outline-primary"
            size="sm"
            onClick={() => loadHoliday()}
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
            Loading holiday details...
          </Card.Body>
        </Card>
      ) : !holiday ? (
        <Card className="border-0 shadow-sm">
          <Card.Body>
            <NoData
              title="Holiday Not Found"
              message="The requested holiday could not be found or is no longer active."
              imageHeight={100}
              py={3}
            />
          </Card.Body>
        </Card>
      ) : (
        <Card className="border-0 shadow-sm">
          <Card.Header className="bg-white border-bottom p-3 p-md-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
            <div>
              <h4 className="fw-bold text-dark mb-2">{holiday.title}</h4>
              <div className="d-flex align-items-center flex-wrap gap-2">
                <Badge bg="light" text="dark" className="fs-13 px-3 py-2 border">
                  {durationDays} {durationDays === 1 ? 'Day' : 'Days'}
                </Badge>
                <Badge bg="dark" className="fs-13 px-3 py-2">
                  {holiday.branch_name || 'All Campuses'}
                </Badge>
              </div>
            </div>
            <div>{getStatusBadge(timelineStatus)}</div>
          </Card.Header>

          <Card.Body className="p-3 p-md-4">
            <Row className="g-3 mb-4">
              <Col sm={6} md={4}>
                <div className="p-3 bg-light rounded border h-100">
                  <div className="text-muted fs-13 mb-1">From Date</div>
                  <div className="fw-bold text-dark fs-15">
                    {effectiveStart ? formatDisplayDate(effectiveStart.date) : '—'}
                  </div>
                </div>
              </Col>
              <Col sm={6} md={4}>
                <div className="p-3 bg-light rounded border h-100">
                  <div className="text-muted fs-13 mb-1">To Date</div>
                  <div className="fw-bold text-dark fs-15">
                    {effectiveEnd ? formatDisplayDate(effectiveEnd.date) : '—'}
                  </div>
                </div>
              </Col>
              <Col sm={12} md={4}>
                <div className="p-3 bg-light rounded border h-100">
                  <div className="text-muted fs-13 mb-1">Campus</div>
                  <div className="fw-bold text-dark fs-15">
                    {holiday.branch_name || 'All Campuses'}
                  </div>
                </div>
              </Col>
            </Row>

            <h6 className="fw-bold text-dark mb-2">Holiday Description &amp; Details</h6>
            <div
              className="p-3 bg-light rounded border text-dark fs-14"
              style={{ lineHeight: 1.75 }}
              dangerouslySetInnerHTML={{
                __html:
                  holiday.details ||
                  '<p class="text-muted mb-0">No additional details provided for this holiday.</p>',
              }}
            />
          </Card.Body>
        </Card>
      )}
    </div>
  );
};

export default StudentHolidayDetails;
