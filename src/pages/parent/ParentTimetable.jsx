import { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Col, Row, Spinner } from 'react-bootstrap';
import { fetchChildTimetableApi } from '../../api/parentChild.api';
import { openTimetablePdfInTab } from '../../pdf/academicAndNoticePdf';
import Avatar from '../../components/common/Avatar';
import NoData from '../../components/common/NoData';
import { resolveImageUrl } from '../../utils/url.util';

// Format time string HH:MM:SS to HH:MM AM/PM
const formatTime = (timeStr) => {
  if (!timeStr) return '';
  if (timeStr.includes('AM') || timeStr.includes('PM')) return timeStr;
  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours < 10 ? '0' + hours : hours}:${minutes} ${ampm}`;
};

const ParentTimetable = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [routines, setRoutines] = useState([]);
  const [days, setDays] = useState([]);
  const [selectedDay, setSelectedDay] = useState('all');

  const todayDayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  useEffect(() => {
    const loadTimetable = async () => {
      if (!activeChild?.id) return;
      try {
        setLoading(true);
        const res = await fetchChildTimetableApi(activeChild.id);
        const payload = res?.data?.data ?? res?.data ?? {};
        const routineList = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.routines)
          ? payload.routines
          : [];
        const dayList = Array.isArray(payload?.days)
          ? payload.days.filter((d) => Number(d.status) === 1)
          : [];
        setRoutines(routineList);
        setDays(dayList);
      } catch (err) {
        console.error('Failed to load child timetable:', err);
        setRoutines([]);
        setDays([]);
      } finally {
        setLoading(false);
      }
    };

    loadTimetable();
  }, [activeChild?.id]);

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || '-';
  const className = activeChild?.class_name || '-';
  const sectionName = activeChild?.section_name || '-';
  const rollNumber = activeChild?.roll_number || '-';

  // Group routines by dynamic day ID from days_master
  const routinesByDay = useMemo(() => {
    const map = {};
    days.forEach((d) => {
      map[String(d.id)] = [];
    });

    (routines || []).forEach((r) => {
      let dayKey = r?.day !== undefined && r?.day !== null ? String(r.day) : '';
      if (!map[dayKey]) {
        const matchedDay = days.find(
          (d) =>
            d.day_name &&
            r.day_name &&
            String(d.day_name).trim().toLowerCase() === String(r.day_name).trim().toLowerCase()
        );
        if (matchedDay) {
          dayKey = String(matchedDay.id);
        }
      }
      if (dayKey) {
        if (!map[dayKey]) map[dayKey] = [];
        map[dayKey].push(r);
      }
    });

    // Sort periods inside each day by start_time
    Object.keys(map).forEach((k) => {
      map[k].sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
    });

    return map;
  }, [routines, days]);

  const displayDays = days;

  return (
    <div className="content">
      {/* Student Profile Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3 p-md-4">
          <div className="d-md-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center mb-3 mb-md-0">
              <Avatar
                src={photo}
                name={fullName}
                size={60}
                rounded={true}
                className="rounded-circle border border-2 border-primary border-opacity-25 flex-shrink-0 me-3"
              />
              <div>
                <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                  <h5 className="fw-bold text-dark mb-0">{fullName}</h5>
                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                    <i className="ti ti-id-badge me-1"></i>Adm: {admNo}
                  </Badge>
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 small text-muted">
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-school me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName !== '-' ? `(${sectionName})` : ''}
                    </strong>
                  </span>
                  <span className="text-muted opacity-50">&bull;</span>
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-list-numbers me-1 text-info"></i>
                    Roll No: <strong className="text-dark ms-1">{rollNumber}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="d-flex gap-2 flex-wrap">
              <Button
                type="button"
                variant="outline-primary"
                size="sm"
                className="fw-semibold d-inline-flex align-items-center"
                disabled={routines.length === 0}
                onClick={async () => {
                  try {
                    await openTimetablePdfInTab({
                      title: 'Class Weekly Timetable',
                      subtitle: `${activeChild?.class_name || ''}${
                        activeChild?.section_name ? ` (${activeChild.section_name})` : ''
                      }`,
                      routines,
                    });
                  } catch (err) {
                    console.error('Parent timetable PDF error:', err);
                    toast.error('Failed to open timetable PDF.');
                  }
                }}
              >
                <i className="ti ti-file-type-pdf me-1"></i> Timetable PDF
              </Button>
              <Link
                to="/parent/dashboard"
                className="btn btn-outline-secondary btn-sm fw-semibold d-inline-flex align-items-center"
              >
                <i className="ti ti-arrow-left me-1"></i> Back to Dashboard
              </Link>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Routine Schedule Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="fw-bold text-dark mb-0 d-flex align-items-center">
            <i className="ti ti-calendar-time me-2 text-primary fs-5"></i>
            Weekly Class Routine ({routines.length} Periods Scheduled)
          </Card.Title>

          {/* Day Selector Pills */}
          <div className="d-flex align-items-center flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant={selectedDay === 'all' ? 'primary' : 'outline-secondary'}
              className="rounded-pill px-3"
              onClick={() => setSelectedDay('all')}
            >
              All Days{' '}
              <Badge bg="light" text="dark" className="ms-1">
                {routines.length}
              </Badge>
            </Button>
            {displayDays.map((d) => {
              const dayLabel = d.day_name;
              const count = routinesByDay[String(d.id)]?.length || 0;
              const isToday =
                dayLabel && String(dayLabel).trim().toLowerCase() === todayDayName.toLowerCase();
              const isSelected = String(selectedDay) === String(d.id);

              return (
                <Button
                  key={d.id}
                  type="button"
                  size="sm"
                  variant={isSelected ? 'primary' : count > 0 ? 'outline-primary' : 'outline-secondary'}
                  className="rounded-pill px-3"
                  onClick={() => setSelectedDay(d.id)}
                >
                  {dayLabel}
                  <Badge
                    bg={isSelected ? 'light' : count > 0 ? 'primary' : 'light'}
                    text={isSelected ? 'primary' : count > 0 ? 'white' : 'muted'}
                    className={`ms-1 ${!isSelected && count === 0 ? 'border' : ''}`}
                  >
                    {count}
                  </Badge>
                  {isToday && (
                    <Badge bg="warning" text="dark" className="ms-1">
                      Today
                    </Badge>
                  )}
                </Button>
              );
            })}
          </div>
        </Card.Header>

        <Card.Body className="p-4">
          {loading ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span className="fw-semibold">Loading class routine...</span>
            </div>
          ) : routines.length === 0 || displayDays.length === 0 ? (
            <NoData
              title="No Routine Scheduled Yet"
              message={`The school has not published the class routine for Class ${className} ${
                sectionName !== '-' ? `(${sectionName})` : ''
              } yet.`}
              imageHeight={120}
              py={4}
            />
          ) : selectedDay === 'all' ? (
            /* All Days Grid View */
            <Row className="g-4">
              {displayDays.map((d) => {
                const dayLabel = d.day_name;
                const dayPeriods = routinesByDay[String(d.id)] || [];
                const isToday =
                  dayLabel && String(dayLabel).trim().toLowerCase() === todayDayName.toLowerCase();

                return (
                  <Col key={d.id} lg={6} xl={4}>
                    <Card className={`h-100 shadow-sm ${isToday ? 'border-primary border-2' : ''}`}>
                      <Card.Header
                        className={`py-3 px-3 d-flex align-items-center justify-content-between ${
                          isToday ? 'bg-primary text-white' : 'bg-light text-dark'
                        }`}
                      >
                        <h6 className={`fw-bold mb-0 ${isToday ? 'text-white' : 'text-dark'}`}>
                          <i className="ti ti-calendar-event me-2"></i>
                          {dayLabel}
                        </h6>
                        <div className="d-flex align-items-center gap-1">
                          <Badge
                            bg={isToday ? 'light' : 'secondary-subtle'}
                            text={isToday ? 'primary' : 'secondary-emphasis'}
                          >
                            {dayPeriods.length} Period{dayPeriods.length !== 1 ? 's' : ''}
                          </Badge>
                          {isToday && (
                            <Badge bg="warning" text="dark">
                              Today
                            </Badge>
                          )}
                        </div>
                      </Card.Header>

                      <Card.Body className="p-3">
                        {dayPeriods.length > 0 ? (
                          <div className="d-flex flex-column gap-2">
                            {dayPeriods.map((p, idx) => (
                              <div
                                key={p.id || idx}
                                className="p-3 rounded border bg-white"
                                style={{ borderLeft: '4px solid #0d6efd' }}
                              >
                                <div className="d-flex align-items-center justify-content-between mb-1 gap-2 flex-wrap">
                                  <Badge bg="primary-subtle" text="primary-emphasis">
                                    <i className="ti ti-clock me-1"></i>
                                    {p.start_time && p.end_time
                                      ? `${formatTime(p.start_time)} - ${formatTime(p.end_time)}`
                                      : p.period_name || `Period ${idx + 1}`}
                                  </Badge>
                                  <Badge bg="light" text="muted" className="border fw-normal">
                                    {p.period_name || `Period ${idx + 1}`}
                                  </Badge>
                                </div>

                                <h6 className="fw-bold text-dark mb-2">
                                  {p.subject_name || '-'}
                                </h6>

                                <div className="d-flex align-items-center">
                                  <Avatar
                                    src={p.teacher_picture}
                                    name={p.teacher_name}
                                    size={24}
                                    rounded={true}
                                    className="me-2 flex-shrink-0"
                                  />
                                  <small className="text-muted text-truncate">
                                    {p.teacher_name || 'Teacher Not Assigned'}
                                  </small>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="py-2">
                            <NoData
                              message={`No periods scheduled for ${dayLabel}.`}
                              imageHeight={60}
                              py={1}
                            />
                          </div>
                        )}
                      </Card.Body>
                    </Card>
                  </Col>
                );
              })}
            </Row>
          ) : (
            /* Single Selected Day Detailed View */
            <div>
              {(() => {
                const dayPeriods = routinesByDay[String(selectedDay)] || [];
                const dayObj = displayDays.find((d) => String(d.id) === String(selectedDay));
                const dayLabel = dayObj?.day_name || '';
                const isToday =
                  dayLabel && String(dayLabel).trim().toLowerCase() === todayDayName.toLowerCase();

                return (
                  <div>
                    <div className="d-flex align-items-center justify-content-between mb-3 pb-2 border-bottom flex-wrap gap-2">
                      <h5 className="fw-bold text-dark mb-0">
                        {dayLabel} Schedule
                        {isToday && (
                          <Badge bg="primary" className="ms-2">
                            Today
                          </Badge>
                        )}
                      </h5>
                      <div className="d-flex align-items-center gap-2">
                        <Badge bg="primary-subtle" text="primary-emphasis" className="px-2 py-1">
                          {dayPeriods.length} Period{dayPeriods.length !== 1 ? 's' : ''}
                        </Badge>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline-secondary"
                          onClick={() => setSelectedDay('all')}
                        >
                          <i className="ti ti-grid-dots me-1"></i>View All Days
                        </Button>
                      </div>
                    </div>

                    {dayPeriods.length > 0 ? (
                      <Row className="g-3">
                        {dayPeriods.map((p, idx) => (
                          <Col key={p.id || idx} md={6} xl={4}>
                            <Card
                              className="shadow-sm h-100"
                              style={{ borderLeft: '4px solid #0d6efd' }}
                            >
                              <Card.Body className="p-3 d-flex flex-column">
                                <div className="d-flex align-items-center justify-content-between mb-2 gap-2 flex-wrap">
                                  <Badge bg="primary-subtle" text="primary-emphasis" className="px-2 py-1">
                                    <i className="ti ti-clock me-1"></i>
                                    {p.start_time && p.end_time
                                      ? `${formatTime(p.start_time)} - ${formatTime(p.end_time)}`
                                      : p.period_name || `Period ${idx + 1}`}
                                  </Badge>
                                  <Badge bg="light" text="secondary" className="border fw-normal">
                                    {p.period_name || `Period ${idx + 1}`}
                                  </Badge>
                                </div>

                                <h6 className="fw-bold text-dark mb-3">
                                  {p.subject_name || '-'}
                                </h6>

                                <div className="d-flex align-items-center mt-auto pt-2 border-top">
                                  <Avatar
                                    src={p.teacher_picture}
                                    name={p.teacher_name}
                                    size={30}
                                    rounded={true}
                                    className="me-2 flex-shrink-0"
                                  />
                                  <div>
                                    <small className="text-muted d-block">Teacher</small>
                                    <span className="fw-semibold text-dark small">
                                      {p.teacher_name || 'Teacher Not Assigned'}
                                    </span>
                                  </div>
                                </div>
                              </Card.Body>
                            </Card>
                          </Col>
                        ))}
                      </Row>
                    ) : (
                      <div className="text-center py-5 text-muted">
                        <i className="ti ti-coffee fs-1 d-block mb-2 opacity-50"></i>
                        <p className="text-muted mb-3 fw-semibold">
                          No periods scheduled on {dayLabel}.
                        </p>
                        {routines.length > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            className="rounded-pill px-3"
                            onClick={() => setSelectedDay('all')}
                          >
                            <i className="ti ti-calendar me-1"></i>View Weekly Routine (
                            {routines.length} Periods)
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </Card.Body>
      </Card>
    </div>
  );
};

export default ParentTimetable;
