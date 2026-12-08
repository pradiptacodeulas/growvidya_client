import { useEffect, useState, useCallback, useMemo } from 'react';
import { Badge, Button, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import bootstrap5Plugin from '@fullcalendar/bootstrap5';
import { fetchStudentAttendanceApi } from '../../api/studentPortal.api';
import AppSelect from '../../components/common/AppSelect';
import NoData from '../../components/common/NoData';
import StudentPagination from '../../components/student/StudentPagination';

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const parseLocalDateOnly = (val) => {
  if (!val) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      const [y, m, d] = trimmed.slice(0, 10).split('-').map(Number);
      const localDt = new Date(y, m - 1, d);
      return Number.isNaN(localDt.getTime()) ? null : localDt;
    }
  }
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return null;
  return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
};

const toYmd = (val) => {
  const dt = parseLocalDateOnly(val);
  if (!dt) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getAttendanceStatusMeta = (raw) => {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === '1' || val === 'present' || val === 'p') {
    return { label: 'Present', bg: 'success', color: '#198754' };
  }
  if (val === '0' || val === 'absent' || val === 'a') {
    return { label: 'Absent', bg: 'danger', color: '#dc3545' };
  }
  if (val === '2' || val === 'late' || val === 'l') {
    return { label: 'Late', bg: 'warning', text: 'dark', color: '#ffc107' };
  }
  if (val === '3' || val === 'halfday' || val === 'half_day' || val === 'hd') {
    return { label: 'Half Day', bg: 'info', color: '#0dcaf0' };
  }
  if (val === '4' || val === 'holiday' || val === 'h') {
    return { label: 'Holiday', bg: 'primary', color: '#0d6efd' };
  }
  return { label: 'Not Marked', bg: 'light', text: 'dark', color: '#6c757d' };
};

const StudentAttendance = () => {
  const now = useMemo(() => new Date(), []);
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [activeTab, setActiveTab] = useState('log');
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [summary, setSummary] = useState({
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    halfday: 0,
    percentage: 0,
  });
  const [loading, setLoading] = useState(true);

  const years = useMemo(
    () => [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1],
    [now]
  );

  const yearOptions = useMemo(
    () => years.map((y) => ({ value: y, label: String(y) })),
    [years]
  );

  const loadAttendance = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const pagingParams = activeTab === 'log' ? { page, limit } : {};
        const res = await fetchStudentAttendanceApi(selectedMonth, selectedYear, pagingParams);
        const payload = res?.data?.data ?? res?.data ?? {};
        const list = Array.isArray(payload?.records)
          ? payload.records
          : Array.isArray(payload)
          ? payload
          : [];
        const rawSummary = payload?.summary || {};
        setRecords(list);
        setSummary({
          total: Number(rawSummary.total ?? list.length),
          present: Number(rawSummary.present ?? 0),
          absent: Number(rawSummary.absent ?? 0),
          late: Number(rawSummary.late ?? 0),
          halfday: Number(rawSummary.halfday ?? 0),
          percentage: Number(rawSummary.total ?? list.length) > 0 ? Number(rawSummary.percentage ?? 0) : 0,
        });
        if (payload?.pagination) {
          setPagination(payload.pagination);
        } else {
          setPagination({ total: list.length, page: 1, limit, totalPages: 1 });
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load attendance records.');
        }
        setRecords([]);
        setSummary({ total: 0, present: 0, absent: 0, late: 0, halfday: 0, percentage: 0 });
        setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      } finally {
        setLoading(false);
      }
    },
    [selectedMonth, selectedYear, activeTab, page, limit]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadAttendance({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadAttendance]);

  const calendarEvents = useMemo(
    () =>
      records
        .map((rec, idx) => {
          const ymd = toYmd(rec.date || rec.attendance_date);
          if (!ymd) return null;
          const meta = getAttendanceStatusMeta(rec.attendance);
          return {
            id: String(rec.id || `${ymd}-${idx}`),
            title: meta.label,
            start: ymd,
            allDay: true,
            backgroundColor: meta.color,
            borderColor: meta.color,
            textColor: meta.label === 'Late' ? '#212529' : '#ffffff',
          };
        })
        .filter(Boolean),
    [records]
  );

  const selectedMonthLabel = MONTHS.find((m) => m.value === selectedMonth)?.label || '';
  const calendarKey = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const calendarInitialDate = `${calendarKey}-01`;

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="mb-1 fw-bold">My Attendance</h3>
          <p className="text-muted mb-0">
            Track your monthly attendance percentage, daily attendance log, and calendar summary.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          <div style={{ minWidth: '145px' }}>
            <AppSelect
              id="student-attendance-month"
              size="sm"
              aria-label="Select month"
              options={MONTHS}
              value={MONTHS.find((m) => m.value === Number(selectedMonth)) || null}
              onChange={(opt) => {
                if (opt) {
                  setSelectedMonth(Number(opt.value));
                  setPage(1);
                }
              }}
              isClearable={false}
            />
          </div>
          <div style={{ minWidth: '100px' }}>
            <AppSelect
              id="student-attendance-year"
              size="sm"
              aria-label="Select year"
              options={yearOptions}
              value={yearOptions.find((y) => y.value === Number(selectedYear)) || null}
              onChange={(opt) => {
                if (opt) {
                  setSelectedYear(Number(opt.value));
                  setPage(1);
                }
              }}
              isSearchable={false}
              isClearable={false}
            />
          </div>
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadAttendance()}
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

      {/* Single Clean Attendance Summary Strip inside Main Card */}
      <Card className="border-0 shadow-sm">
        <div className="bg-light border-bottom p-3">
          <Row className="g-3 text-center text-md-start">
            <Col xs={6} md={3}>
              <div className="text-muted small">Present Days</div>
              <div className="fs-4 fw-bold text-success">{summary.present}</div>
            </Col>
            <Col xs={6} md={3}>
              <div className="text-muted small">Absent Days</div>
              <div className="fs-4 fw-bold text-danger">{summary.absent}</div>
            </Col>
            <Col xs={6} md={3}>
              <div className="text-muted small">Late / Half Day</div>
              <div className="fs-4 fw-bold text-warning">
                {summary.late + summary.halfday}
              </div>
            </Col>
            <Col xs={6} md={3}>
              <div className="text-muted small">Monthly Percentage</div>
              <div
                className={`fs-4 fw-bold ${
                  summary.total === 0
                    ? 'text-muted'
                    : summary.percentage >= 75
                    ? 'text-primary'
                    : 'text-danger'
                }`}
              >
                {summary.total > 0 ? `${summary.percentage}%` : '—'}
              </div>
            </Col>
          </Row>
        </div>

        <Card.Header className="bg-white border-bottom pt-3 pb-0">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <ul className="nav nav-tabs border-bottom-0 mb-0">
              <li className="nav-item">
                <button
                  type="button"
                  className={`nav-link fw-semibold ${
                    activeTab === 'log' ? 'active text-primary' : 'text-muted'
                  }`}
                  onClick={() => {
                    setActiveTab('log');
                    setPage(1);
                  }}
                >
                  Daily Attendance Log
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
            <span className="text-muted small pb-2">
              Showing {selectedMonthLabel} {selectedYear}
            </span>
          </div>
        </Card.Header>

        <Card.Body className={activeTab === 'log' ? 'p-0' : ''}>
          {activeTab === 'log' ? (
            <div className="table-responsive">
              <Table hover className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted text-uppercase">
                    <th>Date</th>
                    <th>Day</th>
                    <th>Status</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" className="me-2 text-primary" />
                        Loading attendance records...
                      </td>
                    </tr>
                  ) : records.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-4">
                        <NoData
                          title="No Attendance Records Found"
                          message={`No attendance has been logged for ${selectedMonthLabel} ${selectedYear}.`}
                          imageHeight={100}
                          py={2}
                        />
                      </td>
                    </tr>
                  ) : (
                    records.map((rec, idx) => {
                      const localDt = parseLocalDateOnly(rec.date || rec.attendance_date);
                      const formattedDate = localDt
                        ? localDt.toLocaleDateString('en-GB', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : String(rec.date || rec.attendance_date || '-');
                      const dayName = localDt
                        ? localDt.toLocaleDateString('en-US', { weekday: 'long' })
                        : '-';
                      const statusMeta = getAttendanceStatusMeta(rec.attendance);
                      const cellClass = idx === records.length - 1 ? 'border-bottom-0' : '';
                      return (
                        <tr key={rec.id || idx}>
                          <td className={`fw-semibold text-dark ${cellClass}`}>
                            {formattedDate}
                          </td>
                          <td className={`text-muted ${cellClass}`}>{dayName}</td>
                          <td className={cellClass}>
                            <Badge
                              bg={statusMeta.bg}
                              text={statusMeta.text}
                              className="px-3 py-2"
                            >
                              {statusMeta.label}
                            </Badge>
                          </td>
                          <td className={`text-muted ${cellClass}`}>
                            {rec.notes || rec.remarks || rec.note || '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </Table>
            </div>
          ) : (
            <div>
              <div className="d-flex align-items-center flex-wrap gap-2 mb-3">
                <Badge bg="success" className="px-3 py-2">
                  Present
                </Badge>
                <Badge bg="danger" className="px-3 py-2">
                  Absent
                </Badge>
                <Badge bg="warning" text="dark" className="px-3 py-2">
                  Late
                </Badge>
                <Badge bg="info" className="px-3 py-2">
                  Half Day
                </Badge>
                <Badge bg="primary" className="px-3 py-2">
                  Holiday
                </Badge>
              </div>
              {loading ? (
                <div className="text-center py-5 text-muted">
                  <Spinner animation="border" size="sm" className="me-2 text-primary" />
                  Loading calendar...
                </div>
              ) : (
                <FullCalendar
                  key={calendarKey}
                  plugins={[dayGridPlugin, bootstrap5Plugin]}
                  themeSystem="bootstrap5"
                  buttonIcons={false}
                  buttonText={{ today: 'Today', prev: '‹ Prev', next: 'Next ›', month: 'Month' }}
                  initialView="dayGridMonth"
                  initialDate={calendarInitialDate}
                  headerToolbar={{
                    left: '',
                    center: 'title',
                    right: '',
                  }}
                  events={calendarEvents}
                  eventDisplay="block"
                  height="auto"
                  dayMaxEvents={2}
                  displayEventTime={false}
                />
              )}
            </div>
          )}
        </Card.Body>

        {activeTab === 'log' && pagination.total > 0 && (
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
      </Card>
    </div>
  );
};

export { StudentAttendance };
export default StudentAttendance;
