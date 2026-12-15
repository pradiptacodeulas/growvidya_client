import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  ButtonGroup,
  Card,
  Col,
  Modal,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import { toast } from 'react-toastify';
import { getCalendarEventsApi } from '../../../api/adminReport.api';
import NoData from '../../../components/common/NoData';
import RichTextViewer from '../../../components/common/RichTextViewer';

const MAX_MONTH_EVENTS = 2;
const MAX_WEEK_EVENTS = 4;

const normalizeEventClasses = (cls) =>
  cls ? String(cls).replace(/-transparent\b/g, '-subtle') : '';

const formatScheduleRange = (start, end) => {
  if (!start) return 'All Day';
  const formatPart = (raw) => {
    const str = String(raw).trim();
    const d = new Date(str.includes(' ') && !str.includes('T') ? str.replace(' ', 'T') : str);
    if (Number.isNaN(d.getTime())) return str;
    const hasTime = /\d{2}:\d{2}/.test(str) && !/00:00(:00)?$/.test(str);
    return hasTime
      ? d.toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : d.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        });
  };
  const startText = formatPart(start);
  if (!end) return startText;
  const endText = formatPart(end);
  return endText !== startText ? `${startText} – ${endText}` : startText;
};

const CalendarReport = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentView, setCurrentView] = useState('month'); // 'month', 'week', 'day'
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [selectedDayModal, setSelectedDayModal] = useState(null);

  // Month names & Day names
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Current year & month
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed

  // Fetch events when month, year, or active branch changes
  useEffect(() => {
    fetchEvents();
    const handleBranchChange = () => fetchEvents();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [year, month]);

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const res = await getCalendarEventsApi({
        year,
        month: month + 1,
      });
      if (res && res.data) {
        setEvents(res.data);
      }
    } catch (err) {
      console.error('Error fetching calendar events:', err);
      toast.error('Failed to load calendar events.');
    } finally {
      setLoading(false);
    }
  };

  // Navigation handlers
  const handlePrev = () => {
    if (currentView === 'month') {
      setCurrentDate(new Date(year, month - 1, 1));
    } else if (currentView === 'week') {
      const prevWeek = new Date(currentDate);
      prevWeek.setDate(prevWeek.getDate() - 7);
      setCurrentDate(prevWeek);
    } else if (currentView === 'day') {
      const prevDay = new Date(currentDate);
      prevDay.setDate(prevDay.getDate() - 1);
      setCurrentDate(prevDay);
    }
  };

  const handleNext = () => {
    if (currentView === 'month') {
      setCurrentDate(new Date(year, month + 1, 1));
    } else if (currentView === 'week') {
      const nextWeek = new Date(currentDate);
      nextWeek.setDate(nextWeek.getDate() + 7);
      setCurrentDate(nextWeek);
    } else if (currentView === 'day') {
      const nextDay = new Date(currentDate);
      nextDay.setDate(nextDay.getDate() + 1);
      setCurrentDate(nextDay);
    }
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Format date string YYYY-MM-DD
  const toDateString = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const todayStr = toDateString(new Date());

  // Generate Month View Calendar Matrix
  const monthMatrix = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const firstDayIndex = firstDayOfMonth.getDay(); // 0 = Sun, 1 = Mon ...
    const totalDays = lastDayOfMonth.getDate();

    const matrix = [];
    let currentWeek = [];

    // Preceding days from previous month
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const dayDate = new Date(year, month - 1, dayNum);
      currentWeek.push({
        date: dayDate,
        dateStr: toDateString(dayDate),
        dayNum,
        isCurrentMonth: false,
        isPast: dayDate < new Date().setHours(0, 0, 0, 0),
        isToday: toDateString(dayDate) === todayStr,
      });
    }

    // Days of the current month
    for (let day = 1; day <= totalDays; day++) {
      const dayDate = new Date(year, month, day);
      currentWeek.push({
        date: dayDate,
        dateStr: toDateString(dayDate),
        dayNum: day,
        isCurrentMonth: true,
        isPast: dayDate < new Date().setHours(0, 0, 0, 0),
        isToday: toDateString(dayDate) === todayStr,
      });

      if (currentWeek.length === 7) {
        matrix.push(currentWeek);
        currentWeek = [];
      }
    }

    // Trailing days of the next month to complete the last row
    if (currentWeek.length > 0) {
      let nextDayNum = 1;
      while (currentWeek.length < 7) {
        const dayDate = new Date(year, month + 1, nextDayNum);
        currentWeek.push({
          date: dayDate,
          dateStr: toDateString(dayDate),
          dayNum: nextDayNum,
          isCurrentMonth: false,
          isPast: dayDate < new Date().setHours(0, 0, 0, 0),
          isToday: toDateString(dayDate) === todayStr,
        });
        nextDayNum++;
      }
      matrix.push(currentWeek);
    }

    // Ensure 6 weeks for standard calendar height if only 5 weeks
    if (matrix.length === 5) {
      const lastDayOfPrev = matrix[4][6].date;
      const extraWeek = [];
      for (let i = 1; i <= 7; i++) {
        const extraDate = new Date(lastDayOfPrev);
        extraDate.setDate(extraDate.getDate() + i);
        extraWeek.push({
          date: extraDate,
          dateStr: toDateString(extraDate),
          dayNum: extraDate.getDate(),
          isCurrentMonth: false,
          isPast: extraDate < new Date().setHours(0, 0, 0, 0),
          isToday: toDateString(extraDate) === todayStr,
        });
      }
      matrix.push(extraWeek);
    }

    return matrix;
  }, [year, month, todayStr]);

  // Find events for a given date
  const getEventsForDate = (dateStr) => {
    return events.filter((ev) => {
      const start = (ev.start || '').substring(0, 10);
      const end = (ev.end || '').substring(0, 10);
      if (start && end) {
        return dateStr >= start && dateStr <= end;
      }
      if (start) {
        return dateStr === start;
      }
      return false;
    });
  };

  // Week days for week view
  const weekDays = useMemo(() => {
    const curr = new Date(currentDate);
    const dayOfWeek = curr.getDay();
    const sun = new Date(curr);
    sun.setDate(curr.getDate() - dayOfWeek);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(sun);
      d.setDate(sun.getDate() + i);
      days.push({
        date: d,
        dateStr: toDateString(d),
        dayNum: d.getDate(),
        dayName: dayNames[i],
        isToday: toDateString(d) === todayStr,
      });
    }
    return days;
  }, [currentDate, todayStr]);

  // Open single Event Details Modal
  const handleEventClick = (event) => {
    setSelectedEvent(event);
    setShowModal(true);
  };

  // Open All Records Modal for a specific date
  const handleShowMoreForDate = (dateObj, dateStr, dayEvents) => {
    setSelectedDayModal({
      date: dateObj,
      dateStr,
      events: dayEvents,
    });
  };

  // Format header title
  const headerTitle = useMemo(() => {
    if (currentView === 'month') {
      return `${monthNames[month]} ${year}`;
    }
    if (currentView === 'week') {
      const startDay = weekDays[0];
      const endDay = weekDays[6];
      return `${monthNames[startDay.date.getMonth()]} ${startDay.dayNum} – ${monthNames[endDay.date.getMonth()]} ${endDay.dayNum}, ${year}`;
    }
    return `${monthNames[month]} ${currentDate.getDate()}, ${year}`;
  }, [currentView, month, year, currentDate, weekDays]);

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Calendar Report</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                Calendar Report
              </li>
            </ol>
          </nav>
        </Col>
      </Row>

      {/* Calendar Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-4">
          <div id="calendar" className="w-100">
            {/* Header Toolbar */}
            <div className="d-flex align-items-center justify-content-between flex-wrap gap-3 mb-4">
              {/* Left Button Group: Prev, Next, Today */}
              <Stack direction="horizontal" gap={2}>
                <ButtonGroup size="sm" aria-label="Calendar navigation">
                  <Button
                    type="button"
                    variant="outline-primary"
                    title="Previous"
                    onClick={handlePrev}
                  >
                    <i className="ti ti-chevron-left"></i>
                  </Button>
                  <Button
                    type="button"
                    variant="outline-primary"
                    title="Next"
                    onClick={handleNext}
                  >
                    <i className="ti ti-chevron-right"></i>
                  </Button>
                </ButtonGroup>
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  title="Today"
                  onClick={handleToday}
                >
                  Today
                </Button>
              </Stack>

              {/* Center Title */}
              <h4 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
                {headerTitle}
                {loading && <Spinner animation="border" size="sm" variant="primary" />}
              </h4>

              {/* Right Button Group: Month, Week, Day */}
              <ButtonGroup size="sm" aria-label="Calendar views">
                <Button
                  type="button"
                  variant={currentView === 'month' ? 'primary' : 'outline-secondary'}
                  active={currentView === 'month'}
                  title="Month view"
                  onClick={() => setCurrentView('month')}
                >
                  Month
                </Button>
                <Button
                  type="button"
                  variant={currentView === 'week' ? 'primary' : 'outline-secondary'}
                  active={currentView === 'week'}
                  title="Week view"
                  onClick={() => setCurrentView('week')}
                >
                  Week
                </Button>
                <Button
                  type="button"
                  variant={currentView === 'day' ? 'primary' : 'outline-secondary'}
                  active={currentView === 'day'}
                  title="Day view"
                  onClick={() => setCurrentView('day')}
                >
                  Day
                </Button>
              </ButtonGroup>
            </div>

            {/* MONTH VIEW */}
            {currentView === 'month' && (
              <div style={{ minHeight: '650px' }}>
                <div className="border rounded overflow-hidden">
                  <Table
                    bordered
                    responsive
                    className="mb-0"
                    style={{ width: '100%', minWidth: '850px', tableLayout: 'fixed' }}
                  >
                    <thead className="table-light">
                      <tr>
                        {dayNames.map((dName, idx) => (
                          <th
                            key={idx}
                            className="text-center py-2 fw-semibold text-dark small"
                            style={{ width: '14.28%' }}
                          >
                            {dName}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {monthMatrix.map((week, wIdx) => (
                        <tr key={wIdx} style={{ height: '124px' }}>
                          {week.map((cell, cIdx) => {
                            const dayEvents = getEventsForDate(cell.dateStr);
                            const visibleEvents = dayEvents.slice(0, MAX_MONTH_EVENTS);
                            const hiddenCount = dayEvents.length - visibleEvents.length;
                            const isToday = cell.isToday;
                            const isOther = !cell.isCurrentMonth;

                            return (
                              <td
                                key={cIdx}
                                className={`p-2 align-top position-relative ${
                                  isOther ? 'bg-light text-muted' : ''
                                } ${isToday ? 'bg-primary-subtle border-primary' : ''}`}
                                style={{
                                  height: '124px',
                                  overflow: 'hidden',
                                  transition: 'background 0.2s',
                                }}
                              >
                                <div className="d-flex justify-content-between align-items-center mb-1">
                                  <span
                                    className={`rounded-circle d-inline-flex align-items-center justify-content-center ${
                                      isToday
                                        ? 'bg-primary text-white fw-bold'
                                        : isOther
                                        ? 'text-muted'
                                        : 'text-dark fw-medium'
                                    }`}
                                    style={{ width: '24px', height: '24px', fontSize: '0.75rem' }}
                                  >
                                    {cell.dayNum}
                                  </span>
                                  {dayEvents.length > 0 && (
                                    <Badge
                                      bg="secondary-subtle"
                                      text="secondary"
                                      role="button"
                                      title="View all records for this date"
                                      style={{ fontSize: '0.72rem', cursor: 'pointer' }}
                                      onClick={() =>
                                        handleShowMoreForDate(cell.date, cell.dateStr, dayEvents)
                                      }
                                    >
                                      {dayEvents.length}{' '}
                                      {dayEvents.length === 1 ? 'event' : 'events'}
                                    </Badge>
                                  )}
                                </div>

                                <div className="d-flex flex-column gap-1">
                                  {visibleEvents.map((ev) => (
                                    <div
                                      key={ev.id}
                                      className={`px-2 py-1 rounded border text-truncate fw-medium ${
                                        normalizeEventClasses(ev.className) ||
                                        'bg-primary-subtle border-primary text-primary'
                                      }`}
                                      style={{ fontSize: '0.76rem', cursor: 'pointer' }}
                                      onClick={() => handleEventClick(ev)}
                                      title={ev.title}
                                    >
                                      {ev.title}
                                    </div>
                                  ))}
                                  {hiddenCount > 0 && (
                                    <button
                                      type="button"
                                      className="btn btn-link btn-sm p-0 text-start text-primary fw-semibold text-decoration-none"
                                      style={{ fontSize: '0.75rem', lineHeight: 1.3 }}
                                      onClick={() =>
                                        handleShowMoreForDate(cell.date, cell.dateStr, dayEvents)
                                      }
                                    >
                                      +{hiddenCount} More...
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              </div>
            )}

            {/* WEEK VIEW */}
            {currentView === 'week' && (
              <div style={{ minHeight: '600px' }}>
                <div className="border rounded overflow-hidden">
                  <Table
                    bordered
                    responsive
                    className="mb-0"
                    style={{ width: '100%', minWidth: '850px' }}
                  >
                    <thead className="table-light">
                      <tr>
                        {weekDays.map((wd, idx) => (
                          <th
                            key={idx}
                            className={`text-center py-2 ${
                              wd.isToday ? 'bg-primary text-white' : ''
                            }`}
                          >
                            <div className="fw-bold">{wd.dayName}</div>
                            <div className="small">{wd.dayNum}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr style={{ minHeight: '400px' }}>
                        {weekDays.map((wd, idx) => {
                          const dayEvents = getEventsForDate(wd.dateStr);
                          const visibleEvents = dayEvents.slice(0, MAX_WEEK_EVENTS);
                          const hiddenCount = dayEvents.length - visibleEvents.length;
                          return (
                            <td
                              key={idx}
                              className="p-3 align-top"
                              style={{ width: '14.28%', minHeight: '400px' }}
                            >
                              <div className="d-flex flex-column gap-2">
                                {dayEvents.length === 0 ? (
                                  <span className="text-muted small text-center d-block py-4">
                                    No events
                                  </span>
                                ) : (
                                  <>
                                    {visibleEvents.map((ev) => (
                                      <div
                                        key={ev.id}
                                        className={`p-2 rounded border shadow-sm ${
                                          normalizeEventClasses(ev.className) ||
                                          'bg-primary-subtle border-primary text-primary'
                                        }`}
                                        onClick={() => handleEventClick(ev)}
                                        style={{ cursor: 'pointer' }}
                                        title={ev.title}
                                      >
                                        <p className="fw-bold mb-1 small text-truncate">{ev.title}</p>
                                        <Badge
                                          bg="light"
                                          text="dark"
                                          className="border"
                                          style={{ fontSize: '0.74rem' }}
                                        >
                                          {ev.type}
                                        </Badge>
                                      </div>
                                    ))}
                                    {hiddenCount > 0 && (
                                      <Button
                                        type="button"
                                        variant="outline-primary"
                                        size="sm"
                                        className="w-100 fw-semibold"
                                        onClick={() =>
                                          handleShowMoreForDate(wd.date, wd.dateStr, dayEvents)
                                        }
                                      >
                                        +{hiddenCount} More...
                                      </Button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </Table>
                </div>
              </div>
            )}

            {/* DAY VIEW */}
            {currentView === 'day' && (
              <Card className="border">
                <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                  <Card.Title as="h5" className="mb-0 fw-bold text-dark">
                    Events for {monthNames[month]} {currentDate.getDate()}, {year}
                  </Card.Title>
                  <Badge bg="primary">
                    {getEventsForDate(toDateString(currentDate)).length} scheduled
                  </Badge>
                </Card.Header>
                <Card.Body>
                  <div className="d-flex flex-column gap-3">
                    {getEventsForDate(toDateString(currentDate)).length === 0 ? (
                      <NoData
                        title="No Events Scheduled"
                        message="No events scheduled for this day."
                        imageHeight={100}
                        py={3}
                      />
                    ) : (
                      getEventsForDate(toDateString(currentDate)).map((ev) => (
                        <div
                          key={ev.id}
                          className={`p-3 rounded border shadow-sm ${
                            normalizeEventClasses(ev.className) || 'bg-light'
                          }`}
                          style={{ cursor: 'pointer' }}
                          onClick={() => handleEventClick(ev)}
                        >
                          <div className="d-flex align-items-center justify-content-between mb-2">
                            <h6 className="fw-bold mb-0 text-dark">{ev.title}</h6>
                            <span
                              className={`badge ${ev.badgeColor || 'bg-primary'} text-white`}
                            >
                              {ev.type?.toUpperCase()}
                            </span>
                          </div>
                          <div className="small text-muted mb-2">
                            <i className="ti ti-clock me-1"></i>
                            {ev.start ? new Date(ev.start).toLocaleDateString('en-GB') : 'All Day'}
                            {ev.end && ` - ${new Date(ev.end).toLocaleDateString('en-GB')}`}
                          </div>
                          {ev.details && (
                            <RichTextViewer
                              html={ev.details}
                              emptyText=""
                              className="small text-dark mt-2"
                            />
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </Card.Body>
              </Card>
            )}
          </div>
        </Card.Body>
      </Card>

      {/* Event Details Modal */}
      <Modal show={showModal} onHide={() => setShowModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold text-dark">
            <i className="ti ti-calendar-event me-2 text-primary"></i>
            Event Details
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedEvent && (
            <div>
              <div className="d-flex align-items-center justify-content-between mb-3">
                <h5 className="fw-bold text-dark mb-0">{selectedEvent.title}</h5>
                <span className={`badge ${selectedEvent.badgeColor || 'bg-primary'} text-white`}>
                  {selectedEvent.type?.toUpperCase()}
                </span>
              </div>
              <div className="bg-light p-3 rounded mb-3">
                <Row className="g-2">
                  <Col xs={12}>
                    <span className="text-muted small d-block">Schedule / Date:</span>
                    <span className="text-dark fw-medium small">
                      {selectedEvent.start
                        ? new Date(selectedEvent.start).toLocaleString('en-GB')
                        : '—'}
                      {selectedEvent.end
                        ? ` to ${new Date(selectedEvent.end).toLocaleString('en-GB')}`
                        : ''}
                    </span>
                  </Col>
                </Row>
              </div>
              {selectedEvent.details && (
                <div>
                  <span className="text-muted small d-block mb-1">Details &amp; Description:</span>
                  <RichTextViewer
                    html={selectedEvent.details}
                    emptyText="No additional details provided."
                    className="p-3 border rounded text-dark small"
                    style={{ maxHeight: '200px', overflowY: 'auto' }}
                  />
                </div>
              )}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" size="sm" onClick={() => setShowModal(false)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      {/* All Records for Selected Date Modal ("More...") */}
      <Modal
        show={Boolean(selectedDayModal)}
        onHide={() => setSelectedDayModal(null)}
        centered
        size="lg"
        scrollable
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold text-dark d-flex align-items-center gap-2 flex-wrap">
            <i className="ti ti-calendar-stats text-primary"></i>
            <span>
              {selectedDayModal?.date
                ? selectedDayModal.date.toLocaleDateString('en-GB', {
                    weekday: 'long',
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })
                : 'Date Records'}
            </span>
            {selectedDayModal && (
              <Badge bg="primary-subtle" text="primary" pill className="fs-6">
                {selectedDayModal.events.length}{' '}
                {selectedDayModal.events.length === 1 ? 'record' : 'records'}
              </Badge>
            )}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedDayModal && (
            <div className="d-flex flex-column gap-3">
              {selectedDayModal.events.map((ev, idx) => (
                <div
                  key={`${ev.id}-${idx}`}
                  className="p-3 rounded border bg-white shadow-sm"
                >
                  <div className="d-flex align-items-start justify-content-between gap-2 mb-2">
                    <h6 className="fw-bold text-dark mb-0">{ev.title}</h6>
                    <span
                      className={`badge ${ev.badgeColor || 'bg-primary'} ${
                        ev.badgeColor === 'bg-warning' ? 'text-dark' : 'text-white'
                      } text-uppercase`}
                    >
                      {ev.type || 'Event'}
                    </span>
                  </div>
                  <div className="small text-muted mb-2">
                    <i className="ti ti-clock me-1"></i>
                    {formatScheduleRange(ev.start, ev.end)}
                  </div>
                  {ev.details ? (
                    <RichTextViewer
                      html={ev.details}
                      emptyText=""
                      className="p-2 bg-light border rounded small text-dark"
                    />
                  ) : (
                    <p className="text-muted small mb-0 fst-italic">
                      No additional details provided.
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer className="justify-content-between">
          {selectedDayModal?.date && (
            <Button
              variant="outline-primary"
              size="sm"
              onClick={() => {
                setCurrentDate(selectedDayModal.date);
                setCurrentView('day');
                setSelectedDayModal(null);
              }}
            >
              <i className="ti ti-calendar-event me-1"></i> Open in Day View
            </Button>
          )}
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => setSelectedDayModal(null)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default CalendarReport;
