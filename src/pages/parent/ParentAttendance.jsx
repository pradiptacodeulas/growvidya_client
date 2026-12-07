import { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Card, Spinner } from 'react-bootstrap';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import bootstrap5Plugin from '@fullcalendar/bootstrap5';
import { fetchChildAttendanceApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';

const ParentAttendance = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState([]);

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || '-';
  const className = activeChild?.class_name || '-';
  const sectionName = activeChild?.section_name || '-';
  const rollNumber = activeChild?.roll_number || '-';

  // Fetch Attendance Records
  useEffect(() => {
    const loadAttendance = async () => {
      if (!activeChild?.id) return;
      try {
        setLoading(true);
        const res = await fetchChildAttendanceApi(activeChild.id);
        const list = Array.isArray(res?.data?.data?.records)
          ? res.data.data.records
          : Array.isArray(res?.data?.records)
          ? res.data.records
          : Array.isArray(res?.data?.data)
          ? res.data.data
          : [];
        setRecords(list);
      } catch (err) {
        console.error('Failed to load child attendance:', err);
      } finally {
        setLoading(false);
      }
    };

    loadAttendance();
  }, [activeChild?.id]);

  // Helper to extract YYYY-MM-DD safely without timezone shift
  const extractDateOnly = (dateVal) => {
    if (!dateVal) return '';
    if (typeof dateVal === 'string') {
      const match = dateVal.match(/^(\d{4}-\d{2}-\d{2})/);
      if (match) return match[1];
    }
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // Map attendance records to calendar events
  const events = useMemo(() => {
    return records
      .map((r) => {
        const val = String(r.attendance ?? '').toLowerCase().trim();
        const dateStr = extractDateOnly(r.date);
        if (!dateStr) return null;

        let title = 'Present';
        let color = '#10b981'; // Green

        if (val === '0' || val === 'absent' || val === 'a') {
          title = 'Absent';
          color = '#ef4444'; // Red
        } else if (val === '2' || val === 'late' || val === 'l') {
          title = 'Late';
          color = '#f59e0b'; // Amber
        } else if (val === '3' || val === 'halfday' || val === 'half_day' || val === 'hd') {
          title = 'Half Day';
          color = '#06b6d4'; // Cyan
        } else if (val === '4' || val === 'holiday' || val === 'f' || val === 'h') {
          title = 'Holiday';
          color = '#6366f1'; // Indigo
        } else {
          title = 'Present';
          color = '#10b981'; // Green
        }

        return {
          id: String(r.id || `${dateStr}-${val}`),
          title,
          start: dateStr,
          allDay: true,
          backgroundColor: color,
          borderColor: color,
          textColor: '#ffffff',
        };
      })
      .filter(Boolean);
  }, [records]);

  // Determine initial calendar focus date
  const latestDateStr = events.length > 0 ? events[0].start : null;
  const initialCalendarDate = useMemo(() => {
    return latestDateStr ? new Date(`${latestDateStr}T00:00:00`) : new Date();
  }, [latestDateStr]);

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

            <div className="d-flex gap-2">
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

      {/* Attendance Status Legend */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3">
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
            <h5 className="fw-bold text-dark mb-0 me-3">
              <i className="ti ti-calendar-check text-warning me-2"></i>Student Attendance Calendar
            </h5>
            <div className="d-flex align-items-center flex-wrap gap-2">
              <Badge
                bg="success-subtle"
                text="success-emphasis"
                className="border border-success-subtle px-3 py-2 rounded-pill d-inline-flex align-items-center gap-2"
              >
                <span className="rounded-circle bg-success d-inline-block" style={{ width: '10px', height: '10px' }}></span>
                <span>
                  <i className="ti ti-circle-check me-1"></i>Present
                </span>
              </Badge>
              <Badge
                bg="danger-subtle"
                text="danger-emphasis"
                className="border border-danger-subtle px-3 py-2 rounded-pill d-inline-flex align-items-center gap-2"
              >
                <span className="rounded-circle bg-danger d-inline-block" style={{ width: '10px', height: '10px' }}></span>
                <span>
                  <i className="ti ti-circle-x me-1"></i>Absent
                </span>
              </Badge>
              <Badge
                bg="warning-subtle"
                text="warning-emphasis"
                className="border border-warning-subtle px-3 py-2 rounded-pill d-inline-flex align-items-center gap-2"
              >
                <span className="rounded-circle bg-warning d-inline-block" style={{ width: '10px', height: '10px' }}></span>
                <span>
                  <i className="ti ti-clock me-1"></i>Late
                </span>
              </Badge>
              <Badge
                bg="info-subtle"
                text="info-emphasis"
                className="border border-info-subtle px-3 py-2 rounded-pill d-inline-flex align-items-center gap-2"
              >
                <span className="rounded-circle bg-info d-inline-block" style={{ width: '10px', height: '10px' }}></span>
                <span>
                  <i className="ti ti-hourglass-low me-1"></i>Half Day
                </span>
              </Badge>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Calendar Container Card */}
      <Card className="shadow-sm">
        <Card.Body className="p-4 position-relative">
          {loading && (
            <div
              className="position-absolute top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center bg-white bg-opacity-75"
              style={{ zIndex: 10 }}
            >
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span className="text-muted fw-semibold">Loading attendance calendar...</span>
            </div>
          )}
          <div id="attendanceCalendar" style={{ minHeight: '650px' }}>
            <FullCalendar
              plugins={[dayGridPlugin, timeGridPlugin, bootstrap5Plugin]}
              themeSystem="bootstrap5"
              buttonIcons={false}
              initialView="dayGridMonth"
              headerToolbar={{
                left: 'prev,next today',
                center: 'title',
                right: 'dayGridMonth,timeGridWeek',
              }}
              buttonText={{
                today: 'Today',
                prev: '‹ Prev',
                next: 'Next ›',
                month: 'Month',
                week: 'Week',
              }}
              initialDate={initialCalendarDate}
              events={events}
              height="auto"
              contentHeight={620}
              aspectRatio={1.8}
              dayMaxEvents={2}
              displayEventTime={false}
            />
          </div>
        </Card.Body>
      </Card>
    </div>
  );
};

export default ParentAttendance;
