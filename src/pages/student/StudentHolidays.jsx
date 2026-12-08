import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import bootstrap5Plugin from '@fullcalendar/bootstrap5';
import { fetchStudentHolidaysApi } from '../../api/studentPortal.api';
import AppSelect from '../../components/common/AppSelect';
import NoData from '../../components/common/NoData';
import StudentPagination from '../../components/student/StudentPagination';
import { encodeParam } from '../../utils/idHelper';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Status' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
];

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

const addDaysYmd = (dateObj, days) => {
  const next = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate() + days);
  return formatYmd(next);
};

const formatDisplayDate = (dateObj) => {
  if (!dateObj) return '—';
  return dateObj.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const stripHtml = (html) => {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const computeHolidayMeta = (holiday, todayYmd) => {
  const startParsed = parseLocalDate(holiday.from_ymd || holiday.from_date);
  const endParsed = parseLocalDate(holiday.to_ymd || holiday.to_date) || startParsed;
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

  let timelineStatus = holiday.timeline_status || 'completed';
  if (!holiday.timeline_status && effectiveStart && effectiveEnd) {
    if (todayYmd >= effectiveStart.ymd && todayYmd <= effectiveEnd.ymd) {
      timelineStatus = 'ongoing';
    } else if (effectiveStart.ymd > todayYmd) {
      timelineStatus = 'upcoming';
    } else {
      timelineStatus = 'completed';
    }
  }

  return {
    effectiveStart,
    effectiveEnd,
    durationDays,
    timelineStatus,
    fromDisplay: effectiveStart ? formatDisplayDate(effectiveStart.date) : '—',
    toDisplay: effectiveEnd ? formatDisplayDate(effectiveEnd.date) : '—',
  };
};

const getStatusBadge = (status) => {
  if (status === 'ongoing') {
    return (
      <Badge bg="success" className="px-3 py-2">
        Ongoing
      </Badge>
    );
  }
  if (status === 'upcoming') {
    return (
      <Badge bg="primary" className="px-3 py-2">
        Upcoming
      </Badge>
    );
  }
  return (
    <Badge bg="secondary" className="px-3 py-2">
      Completed
    </Badge>
  );
};

const getEventColor = (status) => {
  if (status === 'ongoing') return '#198754';
  if (status === 'upcoming') return '#0d6efd';
  return '#6c757d';
};

const StudentHolidays = () => {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('list');
  const [holidays, setHolidays] = useState([]);
  const [calendarHolidays, setCalendarHolidays] = useState([]);
  const [years, setYears] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [statusFilter, setStatusFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [calendarLoading, setCalendarLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadHolidays = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const res = await fetchStudentHolidaysApi({
          page,
          limit,
          search: debouncedSearch,
          status: statusFilter,
          year: yearFilter,
        });
        const payload = res?.data ?? res ?? {};
        if (Array.isArray(payload)) {
          setHolidays(payload);
          setPagination({ total: payload.length, page: 1, limit, totalPages: 1 });
        } else {
          const items = Array.isArray(payload.items) ? payload.items : [];
          setHolidays(items);
          if (Array.isArray(payload.years)) {
            setYears(payload.years);
          }
          setPagination(
            payload.pagination || { total: items.length, page, limit, totalPages: 1 }
          );
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load holidays.');
        }
        setHolidays([]);
        setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      } finally {
        setLoading(false);
      }
    },
    [page, limit, debouncedSearch, statusFilter, yearFilter]
  );

  const loadCalendarHolidays = useCallback(async ({ silent = false } = {}) => {
    try {
      setCalendarLoading(true);
      const res = await fetchStudentHolidaysApi();
      const rows = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.holidays)
        ? res.holidays
        : Array.isArray(res)
        ? res
        : [];
      setCalendarHolidays(rows);
    } catch (err) {
      if (!silent) {
        toast.error(err?.message || 'Failed to load holiday calendar.');
      }
      setCalendarHolidays([]);
    } finally {
      setCalendarLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadHolidays({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadHolidays]);

  useEffect(() => {
    if (activeTab !== 'calendar') return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadCalendarHolidays({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, loadCalendarHolidays]);

  const handleRefresh = () => {
    if (activeTab === 'calendar') {
      loadCalendarHolidays();
    } else {
      loadHolidays();
    }
  };

  const todayYmd = formatYmd(new Date());
  const hasFilters = Boolean(
    (statusFilter && statusFilter !== 'all') || yearFilter || searchInput.trim()
  );

  const calendarEvents = calendarHolidays
    .map((h) => {
      const meta = computeHolidayMeta(h, todayYmd);
      if (!meta.effectiveStart || !meta.effectiveEnd) return null;
      const bg = getEventColor(meta.timelineStatus);
      return {
        id: String(h.id),
        title: h.title || 'Holiday',
        start: meta.effectiveStart.ymd,
        end: addDaysYmd(meta.effectiveEnd.date, 1),
        allDay: true,
        backgroundColor: bg,
        borderColor: bg,
        textColor: '#ffffff',
        extendedProps: { holiday: h },
      };
    })
    .filter(Boolean);

  const isBusy = activeTab === 'calendar' ? calendarLoading : loading;

  const yearOptions = useMemo(
    () => [
      { value: '', label: 'All Years' },
      ...years.map((y) => ({ value: String(y), label: String(y) })),
    ],
    [years]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="mb-1 fw-bold">School Holidays</h3>
          <p className="text-muted mb-0">
            View upcoming, ongoing, and scheduled school holidays for your campus.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          <Badge bg="primary" className="px-3 py-2">
            {pagination.total} Holiday{pagination.total === 1 ? '' : 's'}
          </Badge>
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={handleRefresh}
            disabled={isBusy}
          >
            {isBusy ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* Single Clean Holidays Card */}
      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-white border-bottom pt-3 pb-0">
          <ul className="nav nav-tabs border-bottom-0 mb-0 flex-wrap">
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link fw-semibold ${
                  activeTab === 'list' ? 'active text-primary' : 'text-muted'
                }`}
                onClick={() => setActiveTab('list')}
              >
                Holiday List
              </button>
            </li>
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link fw-semibold ${
                  activeTab === 'calendar' ? 'active text-primary' : 'text-muted'
                }`}
                onClick={() => setActiveTab('calendar')}
              >
                Calendar View
              </button>
            </li>
          </ul>
        </Card.Header>

        {activeTab === 'list' ? (
          <>
            {/* Filter Toolbar */}
            <div className="px-3 py-3 border-bottom bg-white">
              <Row className="g-2 align-items-center">
                <Col lg={4}>
                  <Form.Control
                    size="sm"
                    type="search"
                    placeholder="Search holiday title or details..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                  />
                </Col>
                <Col sm={6} lg={3}>
                  <AppSelect
                    id="student-holidays-status-filter"
                    size="sm"
                    aria-label="Filter by status"
                    options={STATUS_OPTIONS}
                    value={
                      STATUS_OPTIONS.find((opt) => opt.value === String(statusFilter)) ||
                      STATUS_OPTIONS[0]
                    }
                    onChange={(opt) => {
                      setStatusFilter(opt ? opt.value : 'all');
                      setPage(1);
                    }}
                    isSearchable={false}
                    isClearable={false}
                  />
                </Col>
                <Col sm={6} lg={3}>
                  <AppSelect
                    id="student-holidays-year-filter"
                    size="sm"
                    aria-label="Filter by year"
                    options={yearOptions}
                    value={
                      yearOptions.find((opt) => opt.value === String(yearFilter)) ||
                      yearOptions[0]
                    }
                    onChange={(opt) => {
                      setYearFilter(opt ? opt.value : '');
                      setPage(1);
                    }}
                    isSearchable={yearOptions.length > 6}
                    isClearable={false}
                  />
                </Col>
                <Col lg={2} className="d-flex justify-content-lg-end">
                  {hasFilters && (
                    <Button
                      variant="outline-secondary"
                      size="sm"
                      onClick={() => {
                        setStatusFilter('all');
                        setYearFilter('');
                        setSearchInput('');
                        setDebouncedSearch('');
                        setPage(1);
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </Col>
              </Row>
            </div>

            <Card.Body className="p-0">
              <div className="table-responsive">
                <Table hover className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted text-uppercase">
                      <th>#</th>
                      <th>Holiday</th>
                      <th>Date</th>
                      <th className="text-center">Duration</th>
                      <th className="text-center">Status</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="text-center py-5 text-muted">
                          <Spinner animation="border" size="sm" className="me-2 text-primary" />
                          Loading holidays...
                        </td>
                      </tr>
                    ) : holidays.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-4">
                          <NoData
                            title="No Holidays Found"
                            message="No school holidays match your selected filters."
                            imageHeight={100}
                            py={2}
                          />
                        </td>
                      </tr>
                    ) : (
                      holidays.map((item, idx) => {
                        const meta = computeHolidayMeta(item, todayYmd);
                        const rowNumber = (pagination.page - 1) * pagination.limit + idx + 1;
                        const cellClass = idx === holidays.length - 1 ? 'border-bottom-0' : '';
                        const excerpt = stripHtml(item.details);
                        const sameDay = meta.fromDisplay === meta.toDisplay;

                        return (
                          <tr key={item.id || idx}>
                            <td className={`text-muted ${cellClass}`}>{rowNumber}</td>
                            <td className={cellClass} style={{ maxWidth: 340 }}>
                              <div className="fw-semibold text-dark">
                                {item.title || 'Untitled Holiday'}
                              </div>
                              {excerpt && (
                                <div className="text-muted small text-truncate">{excerpt}</div>
                              )}
                            </td>
                            <td className={`text-dark text-nowrap ${cellClass}`}>
                              {sameDay
                                ? meta.fromDisplay
                                : `${meta.fromDisplay} – ${meta.toDisplay}`}
                            </td>
                            <td className={`text-center ${cellClass}`}>
                              <Badge bg="light" text="dark" className="px-2 py-1 border">
                                {meta.durationDays} {meta.durationDays === 1 ? 'Day' : 'Days'}
                              </Badge>
                            </td>
                            <td className={`text-center ${cellClass}`}>
                              {getStatusBadge(meta.timelineStatus)}
                            </td>
                            <td className={`text-end ${cellClass}`}>
                              <Button
                                variant="outline-primary"
                                size="sm"
                                onClick={() =>
                                  navigate(`/student/holidays/view/${encodeParam(item.id)}`, {
                                    state: { holiday: item },
                                  })
                                }
                              >
                                View
                              </Button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              </div>
            </Card.Body>

            {pagination.total > 0 && (
              <Card.Footer className="bg-white border-top py-3">
                <StudentPagination
                  pagination={pagination}
                  onPageChange={(nextPage) => setPage(nextPage)}
                  onLimitChange={(nextLimit) => {
                    setLimit(nextLimit);
                    setPage(1);
                  }}
                  disabled={loading}
                />
              </Card.Footer>
            )}
          </>
        ) : (
          <Card.Body>
            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
              <div className="d-flex align-items-center flex-wrap gap-2">
                <Badge bg="success" className="px-3 py-2">
                  Ongoing
                </Badge>
                <Badge bg="primary" className="px-3 py-2">
                  Upcoming
                </Badge>
                <Badge bg="secondary" className="px-3 py-2">
                  Completed
                </Badge>
              </div>
              <span className="text-muted small">Click any holiday on the calendar to view details.</span>
            </div>

            {calendarLoading ? (
              <div className="text-center py-5 text-muted">
                <Spinner animation="border" size="sm" className="me-2 text-primary" />
                Loading holiday calendar...
              </div>
            ) : (
              <FullCalendar
                plugins={[dayGridPlugin, bootstrap5Plugin]}
                themeSystem="bootstrap5"
                buttonIcons={false}
                buttonText={{ today: 'Today', prev: '‹ Prev', next: 'Next ›', month: 'Month' }}
                initialView="dayGridMonth"
                height="auto"
                events={calendarEvents}
                headerToolbar={{
                  left: 'prev,next today',
                  center: 'title',
                  right: '',
                }}
                eventClick={(info) => {
                  const holiday = info.event.extendedProps?.holiday;
                  if (holiday?.id) {
                    navigate(`/student/holidays/view/${encodeParam(holiday.id)}`, {
                      state: { holiday },
                    });
                  }
                }}
                eventDisplay="block"
              />
            )}
          </Card.Body>
        )}
      </Card>
    </div>
  );
};

export default StudentHolidays;
