import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Badge,
  Breadcrumb,
  Button,
  ButtonGroup,
  Card,
  Col,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import { toast } from 'react-toastify';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import bootstrap5Plugin from '@fullcalendar/bootstrap5';
import { fetchEventsApi, deleteEventApi } from '../../../api/adminAnnouncement.api';
import { fetchTeacherEventsApi } from '../../../api/teacherAnnouncement.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import NoData from '../../../components/common/NoData';
import AppSelect from '../../../components/common/AppSelect';
import { encodeParam } from '../../../utils/idHelper';

const TIMELINE_FILTER_OPTIONS = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
];

const STATUS_FILTER_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

// Strip HTML tags and decode entities for CSV export
const stripHtml = (html) => {
  if (!html) return '';
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || doc.body.innerText || '').trim();
  } catch {
    return String(html)
      .replace(/<[^>]*>?/gm, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
  }
};

// Format local Date object to YYYY-MM-DD without UTC timezone drift
const formatYmd = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Parse YYYY-MM-DD (or DD/MM/YYYY or ISO string) safely at local midnight
const parseLocalDate = (raw) => {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str) return null;

  const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    const dt = new Date(y, m - 1, d);
    if (!Number.isNaN(dt.getTime())) {
      return { date: dt, ymd: formatYmd(dt), year: y, month: m - 1 };
    }
  }

  const slashMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const d = Number(slashMatch[1]);
    const m = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    const dt = new Date(y, m - 1, d);
    if (!Number.isNaN(dt.getTime())) {
      return { date: dt, ymd: formatYmd(dt), year: y, month: m - 1 };
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const localDt = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    return {
      date: localDt,
      ymd: formatYmd(localDt),
      year: localDt.getFullYear(),
      month: localDt.getMonth(),
    };
  }
  return null;
};

// Add N days to a local Date and return YYYY-MM-DD (used for FullCalendar exclusive all-day end date)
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

const getMonthLabel = (monthIndex) =>
  new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(2000, monthIndex, 1));

const MONTHS = [
  { value: 0, label: 'January' },
  { value: 1, label: 'February' },
  { value: 2, label: 'March' },
  { value: 3, label: 'April' },
  { value: 4, label: 'May' },
  { value: 5, label: 'June' },
  { value: 6, label: 'July' },
  { value: 7, label: 'August' },
  { value: 8, label: 'September' },
  { value: 9, label: 'October' },
  { value: 10, label: 'November' },
  { value: 11, label: 'December' },
];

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

const normalizeEventRecord = (ev, todayYmd) => {
  const startParsed = parseLocalDate(ev.from_ymd || ev.from_date);
  const endParsed = parseLocalDate(ev.to_ymd || ev.to_date) || startParsed;
  const effectiveStart = startParsed;
  const effectiveEnd =
    startParsed && endParsed && endParsed.date < startParsed.date ? startParsed : endParsed;

  let durationDays = 1;
  if (effectiveStart && effectiveEnd) {
    durationDays = Math.max(
      1,
      Math.round((effectiveEnd.date.getTime() - effectiveStart.date.getTime()) / 86400000) + 1
    );
  }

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

  return {
    ...ev,
    fromParsed: effectiveStart,
    toParsed: effectiveEnd,
    fromYmd: effectiveStart ? effectiveStart.ymd : '',
    toYmd: effectiveEnd ? effectiveEnd.ymd : '',
    fromDisplay: effectiveStart ? formatDisplayDate(effectiveStart.date) : '—',
    toDisplay: effectiveEnd ? formatDisplayDate(effectiveEnd.date) : '—',
    durationDays,
    timelineStatus,
  };
};

const EventList = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isTeacher = pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';

  const calendarRef = useRef(null);

  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'table'
  const [calendarRawEvents, setCalendarRawEvents] = useState([]);
  const [tableEvents, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);

  // Tracks currently visible calendar month/year in FullCalendar
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  // Server pagination & filter state for Table View
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [timelineFilter, setTimelineFilter] = useState('all'); // 'all' | 'upcoming' | 'ongoing' | 'completed'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | '1' | '2'
  const [yearFilter, setYearFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');

  const [summary, setSummary] = useState({
    totalEvents: 0,
    activeCount: 0,
    inactiveCount: 0,
    ongoingCount: 0,
    upcomingCount: 0,
    completedCount: 0,
  });
  const [availableYears, setAvailableYears] = useState([]);

  // Delete modal state (supports single & bulk delete)
  const [deleteModal, setDeleteModal] = useState({
    show: false,
    id: null,
    ids: [],
    name: '',
  });
  const [deleting, setDeleting] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Load full dataset for Calendar View
  const loadCalendarEvents = useCallback(async () => {
    try {
      const fetchEvents = isTeacher ? fetchTeacherEventsApi : fetchEventsApi;
      const res = await fetchEvents().catch(() => null);
      const rows =
        res?.events ||
        res?.data?.events ||
        (Array.isArray(res?.data) ? res.data : []);
      setCalendarRawEvents(Array.isArray(rows) ? rows : []);
    } catch {
      setCalendarRawEvents([]);
    }
  }, [isTeacher]);

  // Load server-paginated dataset & summary metrics
  const loadTableData = useCallback(async () => {
    try {
      setLoading(true);
      const fetchEvents = isTeacher ? fetchTeacherEventsApi : fetchEventsApi;
      const queryParams = {
        page,
        limit: pageSize,
      };
      if (debouncedSearch) queryParams.search = debouncedSearch;
      if (timelineFilter !== 'all') queryParams.timeline = timelineFilter;
      if (!isTeacher && statusFilter !== 'all') queryParams.status = statusFilter;
      if (yearFilter !== 'all') queryParams.year = yearFilter;
      if (monthFilter !== 'all') queryParams.month = monthFilter;

      const res = await fetchEvents(queryParams).catch(() => null);
      const rows =
        res?.events ||
        res?.data?.events ||
        (Array.isArray(res?.data) ? res.data : []);
      setEvents(Array.isArray(rows) ? rows : []);
      setSelectedIds([]);

      const pg = res?.pagination || res?.data?.pagination;
      if (pg) {
        setTotalCount(Number(pg.total) || 0);
        setTotalPages(Math.max(1, Number(pg.totalPages) || 1));
      } else {
        const len = Array.isArray(rows) ? rows.length : 0;
        setTotalCount(len);
        setTotalPages(Math.max(1, Math.ceil(len / pageSize)));
      }

      const srvSummary = res?.summary || res?.data?.summary;
      if (srvSummary) {
        setSummary({
          totalEvents: Number(srvSummary.totalEvents) || 0,
          activeCount: Number(srvSummary.activeCount) || 0,
          inactiveCount: Number(srvSummary.inactiveCount) || 0,
          ongoingCount: Number(srvSummary.ongoingCount) || 0,
          upcomingCount: Number(srvSummary.upcomingCount) || 0,
          completedCount: Number(srvSummary.completedCount) || 0,
        });
      }

      const srvYears = res?.availableYears || res?.data?.availableYears;
      if (Array.isArray(srvYears)) {
        setAvailableYears(srvYears);
      }
    } catch {
      toast.error('Failed to load event list.');
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [
    isTeacher,
    page,
    pageSize,
    debouncedSearch,
    timelineFilter,
    statusFilter,
    yearFilter,
    monthFilter,
  ]);

  const handleRefresh = useCallback(() => {
    loadCalendarEvents();
    loadTableData();
  }, [loadCalendarEvents, loadTableData]);

  useEffect(() => {
    loadCalendarEvents();
  }, [loadCalendarEvents]);

  useEffect(() => {
    loadTableData();
  }, [loadTableData]);

  useEffect(() => {
    const handleBranchChange = () => {
      setPage(1);
      loadCalendarEvents();
      loadTableData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [loadCalendarEvents, loadTableData]);

  // Normalized events for Table View
  const normalizedTableEvents = useMemo(() => {
    const todayYmd = formatYmd(new Date());
    return tableEvents.map((ev) => normalizeEventRecord(ev, todayYmd));
  }, [tableEvents]);

  // Normalized events for Calendar View (filtered by yearFilter if selected)
  const normalizedCalendarEvents = useMemo(() => {
    const todayYmd = formatYmd(new Date());
    return calendarRawEvents
      .map((ev) => normalizeEventRecord(ev, todayYmd))
      .filter((ev) => {
        if (Number(ev.status ?? 1) === 2) return false;
        if (yearFilter !== 'all') {
          const targetYear = Number(yearFilter);
          const startYear = ev.fromParsed?.year;
          const endYear = ev.toParsed?.year;
          if (!startYear || !endYear || targetYear < startYear || targetYear > endYear) {
            return false;
          }
        }
        return true;
      });
  }, [calendarRawEvents, yearFilter]);

  // FullCalendar event objects (end date is exclusive -> +1 day)
  const fullCalendarEvents = useMemo(() => {
    return normalizedCalendarEvents
      .filter((ev) => Boolean(ev.fromParsed && ev.toParsed))
      .map((ev) => {
        const colors =
          ev.timelineStatus === 'ongoing'
            ? { backgroundColor: '#d1e7dd', borderColor: '#10B981', textColor: '#0f5132' }
            : ev.durationDays > 1
            ? { backgroundColor: '#e0e7ff', borderColor: '#4F46E5', textColor: '#312e81' }
            : { backgroundColor: '#fee2e2', borderColor: '#EF4444', textColor: '#991b1b' };

        return {
          id: String(ev.id),
          title: ev.title || '',
          start: ev.fromYmd,
          end: addDaysYmd(ev.toParsed.date, 1),
          allDay: true,
          backgroundColor: colors.backgroundColor,
          borderColor: colors.borderColor,
          textColor: colors.textColor,
          classNames: ['rounded-1', 'px-1'],
          extendedProps: {
            eventItem: ev,
          },
        };
      });
  }, [normalizedCalendarEvents]);

  // Events overlapping the currently viewed month in Calendar View
  const currentMonthEvents = useMemo(() => {
    const monthStartYmd = formatYmd(new Date(calendarCursor.year, calendarCursor.month, 1));
    const monthEndYmd = formatYmd(new Date(calendarCursor.year, calendarCursor.month + 1, 0));

    return normalizedCalendarEvents
      .filter(
        (ev) => ev.fromYmd && ev.toYmd && ev.toYmd >= monthStartYmd && ev.fromYmd <= monthEndYmd
      )
      .sort((a, b) => a.fromYmd.localeCompare(b.fromYmd));
  }, [normalizedCalendarEvents, calendarCursor]);

  const hasBranchData = useMemo(
    () =>
      normalizedTableEvents.some((ev) => Boolean(ev.branch_name)) ||
      normalizedCalendarEvents.some((ev) => Boolean(ev.branch_name)),
    [normalizedTableEvents, normalizedCalendarEvents]
  );

  const getViewPath = useCallback(
    (id) =>
      isTeacher
        ? `/teacher/announcements/events/view/${encodeParam(id)}`
        : `/admin/announcement/event/view/${encodeParam(id)}`,
    [isTeacher]
  );

  const handleDatesSet = useCallback((arg) => {
    const viewStart = arg.view?.currentStart;
    if (viewStart) {
      setCalendarCursor((prev) => {
        const nextYear = viewStart.getFullYear();
        const nextMonth = viewStart.getMonth();
        if (prev.year === nextYear && prev.month === nextMonth) return prev;
        return { year: nextYear, month: nextMonth };
      });
    }
  }, []);

  const handleYearFilterChange = (val) => {
    setYearFilter(val);
    setPage(1);
    if (val !== 'all') {
      const nextYear = Number(val);
      setCalendarCursor((prev) => ({ ...prev, year: nextYear }));
      if (calendarRef.current) {
        const api = calendarRef.current.getApi();
        api.gotoDate(new Date(nextYear, calendarCursor.month, 1));
      }
    }
  };

  const renderCalendarEventContent = useCallback((eventInfo) => {
    const ev = eventInfo.event.extendedProps?.eventItem;
    const days = ev?.durationDays || 1;
    return (
      <div className="d-flex align-items-center justify-content-between gap-1 w-100 overflow-hidden px-1">
        <span className="text-truncate fw-semibold">{eventInfo.event.title}</span>
        {days > 1 && (
          <span
            className="flex-shrink-0 rounded-pill px-1"
            style={{
              fontSize: '10px',
              backgroundColor: 'rgba(255,255,255,0.75)',
              lineHeight: 1.4,
            }}
          >
            {days}d
          </span>
        )}
      </div>
    );
  }, []);

  const handleDeleteConfirm = async () => {
    const idsToDelete =
      Array.isArray(deleteModal.ids) && deleteModal.ids.length > 0
        ? deleteModal.ids
        : deleteModal.id
        ? [deleteModal.id]
        : [];
    if (idsToDelete.length === 0) return;

    try {
      setDeleting(true);
      await Promise.all(idsToDelete.map((id) => deleteEventApi(id)));
      toast.success(
        idsToDelete.length > 1
          ? `${idsToDelete.length} events deleted successfully.`
          : 'Event deleted successfully.'
      );
      setDeleteModal({ show: false, id: null, ids: [], name: '' });
      setSelectedIds([]);
      handleRefresh();
    } catch {
      toast.error('Failed to delete event.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === normalizedTableEvents.length && normalizedTableEvents.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(normalizedTableEvents.map((e) => e.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setTimelineFilter('all');
    setStatusFilter('all');
    setYearFilter('all');
    setMonthFilter('all');
    setPage(1);
  };

  const hasActiveFilters =
    yearFilter !== 'all' ||
    (viewMode === 'table' &&
      (Boolean(searchTerm.trim()) ||
        timelineFilter !== 'all' ||
        statusFilter !== 'all' ||
        monthFilter !== 'all'));

  const handleExportCSV = () => {
    const sourceRows = viewMode === 'calendar' ? normalizedCalendarEvents : normalizedTableEvents;
    if (sourceRows.length === 0) return toast.info('No events to export.');
    const headers = [
      'Sl No.',
      'Event Title',
      'From Date',
      'To Date',
      'Duration (Days)',
      ...(hasBranchData ? ['Campus'] : []),
      'Timeline',
      'Details',
    ];
    let csv = `${headers.join(',')}\n`;

    sourceRows.forEach((ev, idx) => {
      const timelineLabel = TIMELINE_BADGE_MAP[ev.timelineStatus]?.label || '';
      const rowCells = [
        idx + 1,
        ev.title || '',
        ev.fromDisplay === '—' ? '' : ev.fromDisplay,
        ev.toDisplay === '—' ? '' : ev.toDisplay,
        ev.durationDays || 1,
        ...(hasBranchData ? [ev.branch_name || ''] : []),
        timelineLabel,
        stripHtml(ev.details || ''),
      ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`);

      csv += `${rowCells.join(',')}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Events_List_${formatYmd(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo(() => {
    const cols = [
      {
        key: 'index',
        header: 'Sl No.',
        width: '70px',
        align: 'center',
        sortable: false,
        cell: ({ index }) => (
          <span className="text-muted fw-medium">{(page - 1) * pageSize + index + 1}</span>
        ),
      },
      {
        accessorKey: 'title',
        header: 'Event Title',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={getViewPath(row.id)}
            className="fw-bold text-primary text-decoration-none d-inline-block"
          >
            {value || '—'}
          </Link>
        ),
      },
      {
        accessorKey: 'fromYmd',
        header: 'From Date',
        sortable: true,
        width: '155px',
        cell: ({ row }) => (
          <span className="text-dark fw-medium small d-inline-flex align-items-center">
            <i className="ti ti-calendar-event me-1 text-primary"></i>
            {row.fromDisplay}
          </span>
        ),
      },
      {
        accessorKey: 'toYmd',
        header: 'To Date',
        sortable: true,
        width: '155px',
        cell: ({ row }) => (
          <span className="text-dark fw-medium small d-inline-flex align-items-center">
            <i className="ti ti-calendar-check me-1 text-secondary"></i>
            {row.toDisplay}
          </span>
        ),
      },
      {
        accessorKey: 'durationDays',
        header: 'Duration',
        sortable: true,
        width: '120px',
        align: 'center',
        cell: ({ value }) => (
          <Badge
            pill
            bg={value > 1 ? 'primary-subtle' : 'light'}
            text={value > 1 ? 'primary' : 'dark'}
            className={`px-2 py-1 fw-semibold ${
              value > 1 ? 'border border-primary-subtle' : 'border'
            }`}
          >
            {value} {value === 1 ? 'Day' : 'Days'}
          </Badge>
        ),
      },
    ];

    if (hasBranchData) {
      cols.push({
        accessorKey: 'branch_name',
        header: 'Campus',
        sortable: true,
        width: '150px',
        cell: ({ value }) =>
          value ? (
            <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
              <i className="ti ti-building me-1"></i>
              {value}
            </Badge>
          ) : (
            <span className="text-muted small">—</span>
          ),
      });
    }

    cols.push(
      {
        accessorKey: 'timelineStatus',
        header: 'Status',
        sortable: true,
        width: '140px',
        align: 'center',
        cell: ({ value, row }) => {
          const meta = TIMELINE_BADGE_MAP[value] || TIMELINE_BADGE_MAP.completed;
          const isInactive = Number(row.status) === 2;
          return (
            <div className="d-inline-flex align-items-center flex-wrap justify-content-center gap-1">
              <Badge
                bg={meta.bg}
                text={meta.text}
                className={`${meta.borderClass} d-inline-flex align-items-center gap-1`}
              >
                <i className={`ti ${meta.dotIcon}`}></i>
                <span>{meta.label}</span>
              </Badge>
              {isInactive && (
                <Badge
                  bg="danger-subtle"
                  text="danger-emphasis"
                  className="border border-danger-subtle"
                >
                  Inactive
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        key: 'actions',
        header: 'Action',
        width: '90px',
        align: 'center',
        sortable: false,
        cell: ({ row }) => (
          <TableActionMenu
            items={[
              {
                label: 'View Event',
                icon: 'ti ti-eye text-info',
                to: getViewPath(row.id),
              },
              ...(!isTeacher
                ? [
                    {
                      label: 'Edit Event',
                      icon: 'ti ti-edit-circle text-primary',
                      to: `/admin/announcement/event/edit/${encodeParam(row.id)}`,
                    },
                    {
                      label: 'Delete',
                      icon: 'ti ti-trash-x',
                      variant: 'danger',
                      onClick: () =>
                        setDeleteModal({
                          show: true,
                          id: row.id,
                          ids: [row.id],
                          name: row.title || 'this event',
                        }),
                    },
                  ]
                : []),
            ]}
          />
        ),
      }
    );

    return cols;
  }, [page, pageSize, hasBranchData, isTeacher, getViewPath]);

  const yearFilterOptions = useMemo(
    () => availableYears.map((yr) => ({ value: String(yr), label: String(yr) })),
    [availableYears]
  );

  const monthFilterOptions = useMemo(
    () => MONTHS.map((m) => ({ value: String(m.value), label: m.label })),
    []
  );

  const filterControls = (
    <div className="d-flex align-items-center flex-wrap gap-2">
      {viewMode === 'table' && (
        <div style={{ minWidth: '145px' }}>
          <AppSelect
            id="event-timeline-filter"
            size="sm"
            options={TIMELINE_FILTER_OPTIONS}
            value={
              TIMELINE_FILTER_OPTIONS.find((opt) => opt.value === String(timelineFilter)) || null
            }
            onChange={(opt) => {
              setTimelineFilter(opt ? opt.value : 'all');
              setPage(1);
            }}
            placeholder="All Timeline"
            isSearchable={false}
            isClearable
            aria-label="Filter by timeline"
          />
        </div>
      )}

      {viewMode === 'table' && !isTeacher && (
        <div style={{ minWidth: '130px' }}>
          <AppSelect
            id="event-status-filter"
            size="sm"
            options={STATUS_FILTER_OPTIONS}
            value={
              STATUS_FILTER_OPTIONS.find((opt) => opt.value === String(statusFilter)) || null
            }
            onChange={(opt) => {
              setStatusFilter(opt ? opt.value : 'all');
              setPage(1);
            }}
            placeholder="All Status"
            isSearchable={false}
            isClearable
            aria-label="Filter by visibility status"
          />
        </div>
      )}

      {availableYears.length > 0 && (
        <div style={{ minWidth: '125px' }}>
          <AppSelect
            id="event-year-filter"
            size="sm"
            options={yearFilterOptions}
            value={yearFilterOptions.find((opt) => opt.value === String(yearFilter)) || null}
            onChange={(opt) => handleYearFilterChange(opt ? opt.value : 'all')}
            placeholder="All Years"
            isSearchable={availableYears.length > 6}
            isClearable
            aria-label="Filter by year"
          />
        </div>
      )}

      {viewMode === 'table' && (
        <div style={{ minWidth: '140px' }}>
          <AppSelect
            id="event-month-filter"
            size="sm"
            options={monthFilterOptions}
            value={monthFilterOptions.find((opt) => opt.value === String(monthFilter)) || null}
            onChange={(opt) => {
              setMonthFilter(opt ? opt.value : 'all');
              setPage(1);
            }}
            placeholder="All Months"
            isClearable
            aria-label="Filter by month"
          />
        </div>
      )}

      {hasActiveFilters && (
        <Button
          type="button"
          size="sm"
          variant="outline-secondary"
          className="d-inline-flex align-items-center"
          onClick={handleResetFilters}
          title="Reset filters"
        >
          <i className="ti ti-filter-off me-1"></i>Reset
        </Button>
      )}
    </div>
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Events</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Announcement</Breadcrumb.Item>
            <Breadcrumb.Item active>Events</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          {/* Segmented Calendar / Table View Switcher */}
          <ButtonGroup size="sm" aria-label="Event display mode">
            <Button
              type="button"
              variant={viewMode === 'calendar' ? 'primary' : 'outline-secondary'}
              className="d-inline-flex align-items-center gap-1"
              onClick={() => setViewMode('calendar')}
            >
              <i className="ti ti-calendar-month"></i>
              <span>Calendar View</span>
            </Button>
            <Button
              type="button"
              variant={viewMode === 'table' ? 'primary' : 'outline-secondary'}
              className="d-inline-flex align-items-center gap-1"
              onClick={() => setViewMode('table')}
            >
              <i className="ti ti-table"></i>
              <span>Table View</span>
            </Button>
          </ButtonGroup>

          {!isTeacher && viewMode === 'table' && selectedIds.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="danger"
              className="d-inline-flex align-items-center"
              onClick={() =>
                setDeleteModal({
                  show: true,
                  id: null,
                  ids: selectedIds,
                  name: `${selectedIds.length} selected events`,
                })
              }
            >
              <i className="ti ti-trash-x me-1"></i>
              Delete ({selectedIds.length})
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline-secondary"
            onClick={handleRefresh}
            title="Refresh"
            aria-label="Refresh events"
          >
            <i className="ti ti-refresh"></i>
          </Button>

          <TableActionMenu
            trigger={
              <Button
                type="button"
                size="sm"
                variant="outline-secondary"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-file-export me-1"></i>Export
              </Button>
            }
            items={[
              {
                label: 'Export as CSV / Excel',
                icon: 'ti ti-file-type-xls text-success',
                onClick: handleExportCSV,
              },
            ]}
          />

          {!isTeacher && (
            <Button
              as={Link}
              to="/admin/announcement/events/add"
              size="sm"
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-plus me-1"></i>Add
            </Button>
          )}
        </Col>
      </Row>

      {/* Live Summary KPI Strip */}
      <Row className="g-3 mb-4">
        <Col xs={12} sm={6} xl={3} className="d-flex">
          <Card className="border-0 shadow-sm w-100 mb-0">
            <Card.Body className="p-3 d-flex align-items-center gap-3">
              <span
                className="rounded-3 bg-primary-subtle text-primary d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-calendar-stats fs-4"></i>
              </span>
              <div>
                <div className="text-muted small fw-medium">Total Events</div>
                <h4 className="fw-bold text-dark mb-0">{summary.totalEvents}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} xl={3} className="d-flex">
          <Card className="border-0 shadow-sm w-100 mb-0">
            <Card.Body className="p-3 d-flex align-items-center gap-3">
              <span
                className="rounded-3 bg-success-subtle text-success d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-calendar-check fs-4"></i>
              </span>
              <div>
                <div className="text-muted small fw-medium">Ongoing Events</div>
                <h4 className="fw-bold text-dark mb-0">{summary.ongoingCount}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} xl={3} className="d-flex">
          <Card className="border-0 shadow-sm w-100 mb-0">
            <Card.Body className="p-3 d-flex align-items-center gap-3">
              <span
                className="rounded-3 bg-info-subtle text-info d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-calendar-up fs-4"></i>
              </span>
              <div>
                <div className="text-muted small fw-medium">Upcoming Events</div>
                <h4 className="fw-bold text-dark mb-0">{summary.upcomingCount}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} xl={3} className="d-flex">
          <Card className="border-0 shadow-sm w-100 mb-0">
            <Card.Body className="p-3 d-flex align-items-center gap-3">
              <span
                className="rounded-3 bg-secondary-subtle text-secondary d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-calendar-time fs-4"></i>
              </span>
              <div>
                <div className="text-muted small fw-medium">Completed Events</div>
                <h4 className="fw-bold text-dark mb-0">{summary.completedCount}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* MODE 1: INTERACTIVE FULLCALENDAR + MONTHLY EVENT SCHEDULE SIDEBAR */}
      {viewMode === 'calendar' && (
        <Row className="g-4 mb-4">
          <Col xs={12} xl={8}>
            <Card className="border-0 shadow-sm rounded-3 h-100">
              <Card.Header className="bg-white border-bottom py-3 px-4 d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div className="d-flex align-items-center flex-wrap gap-3">
                  <span className="d-inline-flex align-items-center gap-1 small text-muted fw-medium">
                    <span
                      className="rounded-circle d-inline-block"
                      style={{
                        width: '10px',
                        height: '10px',
                        backgroundColor: '#EF4444',
                      }}
                    ></span>
                    Single-Day Event
                  </span>
                  <span className="d-inline-flex align-items-center gap-1 small text-muted fw-medium">
                    <span
                      className="rounded-circle d-inline-block"
                      style={{
                        width: '10px',
                        height: '10px',
                        backgroundColor: '#4F46E5',
                      }}
                    ></span>
                    Multi-Day Program
                  </span>
                  <span className="d-inline-flex align-items-center gap-1 small text-muted fw-medium">
                    <span
                      className="rounded-circle d-inline-block"
                      style={{
                        width: '10px',
                        height: '10px',
                        backgroundColor: '#10B981',
                      }}
                    ></span>
                    Ongoing
                  </span>
                </div>

                {filterControls}
              </Card.Header>

              <Card.Body className="p-3 p-md-4">
                {loading ? (
                  <div className="text-center py-5">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    <span className="text-muted">Loading event calendar...</span>
                  </div>
                ) : (
                  <FullCalendar
                    ref={calendarRef}
                    plugins={[dayGridPlugin, bootstrap5Plugin]}
                    themeSystem="bootstrap5"
                    buttonIcons={false}
                    buttonText={{
                      today: 'Today',
                      prev: '‹ Prev',
                      next: 'Next ›',
                      month: 'Month',
                    }}
                    initialView="dayGridMonth"
                    initialDate={formatYmd(new Date(calendarCursor.year, calendarCursor.month, 1))}
                    headerToolbar={{
                      left: 'prev,next today',
                      center: 'title',
                      right: '',
                    }}
                    events={fullCalendarEvents}
                    eventContent={renderCalendarEventContent}
                    eventClick={(info) => {
                      const ev = info.event.extendedProps?.eventItem;
                      if (ev) {
                        navigate(getViewPath(ev.id));
                      }
                    }}
                    datesSet={handleDatesSet}
                    dayMaxEvents={3}
                    fixedWeekCount={false}
                    height="auto"
                  />
                )}
              </Card.Body>
            </Card>
          </Col>

          {/* Monthly Event Breakdown Panel */}
          <Col xs={12} xl={4}>
            <Card className="border-0 shadow-sm rounded-3 h-100">
              <Card.Header className="bg-white border-bottom py-3 px-4 d-flex align-items-center justify-content-between">
                <div>
                  <h5 className="mb-0 fw-bold text-dark fs-6">
                    {getMonthLabel(calendarCursor.month)} {calendarCursor.year}
                  </h5>
                  <p className="text-muted small mb-0 mt-1">Events scheduled in this month</p>
                </div>
                <Badge
                  pill
                  bg="primary-subtle"
                  text="primary"
                  className="border border-primary-subtle px-2 py-1 fw-bold"
                >
                  {currentMonthEvents.length}
                </Badge>
              </Card.Header>

              <Card.Body className="p-3" style={{ maxHeight: '620px', overflowY: 'auto' }}>
                {loading ? (
                  <div className="text-center py-5 text-muted small">
                    Loading monthly schedule...
                  </div>
                ) : currentMonthEvents.length === 0 ? (
                  <NoData
                    title="No Events This Month"
                    message={`No events are scheduled in ${getMonthLabel(
                      calendarCursor.month
                    )} ${calendarCursor.year}.`}
                    imageHeight={95}
                    py={4}
                  />
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {currentMonthEvents.map((ev) => {
                      const statusMeta =
                        TIMELINE_BADGE_MAP[ev.timelineStatus] || TIMELINE_BADGE_MAP.completed;

                      return (
                        <div
                          key={ev.id}
                          onClick={() => navigate(getViewPath(ev.id))}
                          className="p-3 rounded-3 border bg-white"
                          style={{
                            cursor: 'pointer',
                            borderLeft: `4px solid ${
                              ev.timelineStatus === 'ongoing'
                                ? '#10B981'
                                : ev.durationDays > 1
                                ? '#4F46E5'
                                : '#EF4444'
                            }`,
                          }}
                        >
                          <div className="d-flex align-items-start justify-content-between gap-2 mb-1">
                            <h6 className="fw-bold text-dark mb-0 small">{ev.title}</h6>
                            <Badge
                              bg={statusMeta.bg}
                              text={statusMeta.text}
                              className={`${statusMeta.borderClass} flex-shrink-0`}
                            >
                              {statusMeta.label}
                            </Badge>
                          </div>

                          <div className="d-flex align-items-center flex-wrap gap-2 small text-muted mt-1">
                            <span>
                              <i className="ti ti-calendar-event me-1 text-primary"></i>
                              {ev.fromYmd === ev.toYmd
                                ? ev.fromDisplay
                                : `${ev.fromDisplay} → ${ev.toDisplay}`}
                            </span>
                            <Badge bg="light" text="dark" className="border fw-semibold">
                              {ev.durationDays} {ev.durationDays === 1 ? 'Day' : 'Days'}
                            </Badge>
                            {ev.branch_name && (
                              <Badge
                                bg="primary-subtle"
                                text="primary"
                                className="border border-primary-subtle"
                              >
                                {ev.branch_name}
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* MODE 2: SERVER-PAGINATED DATA TABLE */}
      {viewMode === 'table' && (
        <DataTable
          title="All Events & Programs"
          subtitle="Manage upcoming school gatherings, sports days, celebrations, and extracurriculars."
          columns={columns}
          data={normalizedTableEvents}
          loading={loading}
          pagination={true}
          serverPagination={true}
          currentPage={page}
          pageSize={pageSize}
          totalCount={totalCount}
          totalPages={totalPages}
          onPageChange={(nextPage) => setPage(nextPage)}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          searchValue={searchTerm}
          onSearchChange={(val) => setSearchTerm(val)}
          selectable={!isTeacher}
          selectedIds={selectedIds}
          onSelectRow={handleSelectRow}
          onSelectAll={handleSelectAll}
          headerActions={filterControls}
          searchPlaceholder="Search events by title or details..."
          emptyMessage="No events found matching your criteria."
        />
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() => !deleting && setDeleteModal({ show: false, id: null, ids: [], name: '' })}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Event</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{deleteModal.name}</strong>? This action cannot
          be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            disabled={deleting}
            onClick={() => setDeleteModal({ show: false, id: null, ids: [], name: '' })}
          >
            Cancel
          </Button>
          <Button variant="danger" disabled={deleting} onClick={handleDeleteConfirm}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            {deleting ? 'Deleting...' : 'Yes, Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default EventList;
