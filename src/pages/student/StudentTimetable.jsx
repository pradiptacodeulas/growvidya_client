import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Badge, Button, Card, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentTimetableApi } from '../../api/studentPortal.api';
import { openTimetablePdfInTab } from '../../pdf/academicAndNoticePdf';
import Avatar from '../../components/common/Avatar';
import NoData from '../../components/common/NoData';

const formatTime12h = (timeStr) => {
  if (!timeStr) return '-';
  const raw = String(timeStr).trim();
  if (raw.includes('AM') || raw.includes('PM')) return raw;
  const parts = raw.split(':');
  if (parts.length < 2) return raw;
  const h = parseInt(parts[0], 10);
  const m = parts[1];
  if (Number.isNaN(h)) return raw;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${m} ${suffix}`;
};

const StudentTimetable = () => {
  const { student } = useSelector((state) => state.studentAuth);

  const [routines, setRoutines] = useState([]);
  const [days, setDays] = useState([]);
  const [selectedDay, setSelectedDay] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const todayDayName = useMemo(
    () => new Date().toLocaleDateString('en-US', { weekday: 'long' }),
    []
  );

  const loadTimetable = useCallback(async ({ silent = false } = {}) => {
    try {
      setLoading(true);
      const res = await fetchStudentTimetableApi();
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
      if (!silent) {
        toast.error(err?.message || 'Failed to load class routine.');
      }
      setRoutines([]);
      setDays([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadTimetable({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadTimetable]);

  const routinesByDay = useMemo(() => {
    const map = {};
    days.forEach((d) => {
      map[String(d.id)] = [];
    });

    routines.forEach((r) => {
      let dayKey = r?.day !== undefined && r?.day !== null ? String(r.day) : '';
      if (!map[dayKey]) {
        const matched = days.find(
          (d) =>
            d.day_name &&
            r.day_name &&
            String(d.day_name).trim().toLowerCase() === String(r.day_name).trim().toLowerCase()
        );
        if (matched) dayKey = String(matched.id);
      }
      if (dayKey) {
        if (!map[dayKey]) map[dayKey] = [];
        map[dayKey].push(r);
      }
    });

    Object.keys(map).forEach((k) => {
      map[k].sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')));
    });

    return map;
  }, [routines, days]);

  const todayPeriodsCount = useMemo(() => {
    const todayObj = days.find(
      (d) => String(d.day_name || '').trim().toLowerCase() === todayDayName.toLowerCase()
    );
    if (!todayObj) return 0;
    return (routinesByDay[String(todayObj.id)] || []).length;
  }, [days, routinesByDay, todayDayName]);

  const displayDays = useMemo(() => {
    if (selectedDay === 'ALL') return days;
    return days.filter((d) => String(d.id) === String(selectedDay));
  }, [days, selectedDay]);

  const classLabel = student?.class_name
    ? `${student.class_name}${student.section_name ? ` (${student.section_name})` : ''}`
    : null;

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">Class Routine &amp; Timetable</h3>
          <p className="text-muted fs-14 mb-0">
            View your weekly class schedule, period timings, subjects, and assigned teachers.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          {classLabel && (
            <Badge bg="primary" className="fs-13 px-3 py-2">
              {classLabel}
            </Badge>
          )}
          <Badge bg="success" className="fs-13 px-3 py-2">
            Today ({todayDayName}): {todayPeriodsCount}
          </Badge>
          <Badge bg="light" text="dark" className="fs-13 px-3 py-2">
            Weekly: {routines.length} Periods
          </Badge>
          <Button
            variant="outline-primary"
            size="sm"
            onClick={async () => {
              try {
                await openTimetablePdfInTab({
                  title: 'Class Weekly Timetable',
                  subtitle: classLabel || '',
                  schoolName: student?.school_name || student?.schoolName || 'Growvidya School',
                  routines,
                });
              } catch (err) {
                console.error('Student timetable PDF error:', err);
                toast.error('Failed to open timetable PDF.');
              }
            }}
            disabled={loading || routines.length === 0}
          >
            <i className="ti ti-file-type-pdf me-1"></i>Timetable PDF
          </Button>
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadTimetable()}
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

      {/* Single Tabbed Routine Card */}
      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-white border-bottom pt-3 pb-0">
          <ul className="nav nav-tabs nav-tabs-bottom border-bottom-0 mb-0 flex-wrap">
            <li className="nav-item">
              <button
                type="button"
                className={`nav-link fw-semibold ${
                  selectedDay === 'ALL' ? 'active text-primary' : 'text-muted'
                }`}
                onClick={() => setSelectedDay('ALL')}
              >
                All Days
              </button>
            </li>
            {days.map((day) => {
              const isActive = String(selectedDay) === String(day.id);
              return (
                <li key={day.id} className="nav-item">
                  <button
                    type="button"
                    className={`nav-link fw-semibold ${
                      isActive ? 'active text-primary' : 'text-muted'
                    }`}
                    onClick={() => setSelectedDay(String(day.id))}
                  >
                    {day.day_name}
                  </button>
                </li>
              );
            })}
          </ul>
        </Card.Header>

        <Card.Body>
          {loading ? (
            <div className="text-center py-5 text-muted fs-14">
              <Spinner animation="border" size="sm" className="me-2 text-primary" />
              Loading class routine...
            </div>
          ) : routines.length === 0 || days.length === 0 ? (
            <NoData
              title="No Routine Scheduled"
              message="No class timetable has been published for your class and section yet."
              imageHeight={120}
              py={4}
            />
          ) : (
            <div className="d-flex flex-column gap-4">
              {displayDays.map((day) => {
                const periods = routinesByDay[String(day.id)] || [];
                const isToday =
                  String(day.day_name || '').trim().toLowerCase() === todayDayName.toLowerCase();

                return (
                  <Card key={day.id} className="mb-0 border overflow-hidden">
                    <Card.Header
                      className={`py-2 d-flex align-items-center justify-content-between ${
                        isToday ? 'bg-secondary text-white' : 'bg-light'
                      }`}
                    >
                      <div className="d-flex align-items-center gap-2">
                        <h6 className={`mb-0 fw-bold ${isToday ? 'text-white' : 'text-dark'}`}>
                          {day.day_name}
                        </h6>
                        {isToday && (
                          <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                            Today
                          </Badge>
                        )}
                      </div>
                      <Badge bg="light" text="dark" className="fs-12 px-2 py-1">
                        {periods.length} {periods.length === 1 ? 'Period' : 'Periods'}
                      </Badge>
                    </Card.Header>
                    <Card.Body className="p-0">
                      {periods.length === 0 ? (
                        <div className="text-center py-4 text-muted fs-14">
                          No periods scheduled for {day.day_name}.
                        </div>
                      ) : (
                        <div className="table-responsive">
                          <Table hover className="align-middle mb-0">
                            <thead className="table-light">
                              <tr className="fs-13 text-muted text-uppercase">
                                <th>Period</th>
                                <th>Timing</th>
                                <th>Subject</th>
                                <th>Teacher</th>
                                <th>Shift</th>
                              </tr>
                            </thead>
                            <tbody>
                              {periods.map((p, idx) => {
                                const cellClass = idx === periods.length - 1 ? 'border-bottom-0' : '';
                                return (
                                  <tr key={p.id || idx}>
                                    <td className={cellClass}>
                                      <Badge bg="primary" className="fs-12 px-2 py-1">
                                        {p.period_name || p.period || `Period ${idx + 1}`}
                                      </Badge>
                                    </td>
                                    <td className={`fs-14 text-nowrap fw-medium text-dark ${cellClass}`}>
                                      {p.start_time
                                        ? `${formatTime12h(p.start_time)} - ${formatTime12h(p.end_time)}`
                                        : 'Scheduled'}
                                    </td>
                                    <td className={`fw-semibold text-dark fs-14 ${cellClass}`}>
                                      {p.subject_name || '-'}
                                    </td>
                                    <td className={cellClass}>
                                      <div className="d-flex align-items-center gap-2">
                                        <Avatar
                                          src={p.teacher_picture}
                                          name={p.teacher_name || 'Teacher'}
                                          size={28}
                                          rounded
                                        />
                                        <span className="fs-14 text-dark">
                                          {p.teacher_name || 'Not Assigned'}
                                        </span>
                                      </div>
                                    </td>
                                    <td className={`fs-14 text-muted ${cellClass}`}>
                                      {p.shift_name || '-'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </Table>
                        </div>
                      )}
                    </Card.Body>
                  </Card>
                );
              })}
            </div>
          )}
        </Card.Body>
      </Card>
    </div>
  );
};

export default StudentTimetable;
