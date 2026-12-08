import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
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
import { fetchHolidaysApi, deleteHolidayApi } from '../../../api/adminAnnouncement.api';
import { fetchTeacherHolidaysApi } from '../../../api/teacherAnnouncement.api';
import { fetchStudentHolidaysApi } from '../../../api/studentPortal.api';
import { fetchParentHolidaysApi } from '../../../api/parentChild.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import NoData from '../../../components/common/NoData';
import AppSelect from '../../../components/common/AppSelect';
import { encodeParam } from '../../../utils/idHelper';

const STATUS_FILTER_OPTIONS = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
];

// Strip HTML tags and decode entities for plain-text excerpts & CSV export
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

  // Match YYYY-MM-DD at start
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

  // Match DD/MM/YYYY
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

const STATUS_BADGE_MAP = {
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

const HolidayList = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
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

  const getViewPath = useCallback(
    (id) => {
      const encoded = encodeParam(id);
      if (isTeacher) return `/teacher/announcements/holidays/view/${encoded}`;
      if (isStudent) return `/student/holidays/view/${encoded}`;
      if (isParent) return `/parent/holidays/view/${encoded}`;
      return `/admin/announcement/holiday/view/${encoded}`;
    },
    [isTeacher, isStudent, isParent]
  );

  const calendarRef = useRef(null);

  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'table'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'upcoming' | 'ongoing' | 'completed'
  const [yearFilter, setYearFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');

  // Tracks currently visible calendar month/year in FullCalendar
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteModal, setDeleteModal] = useState({ show: false, id: null, ids: [], name: '' });
  const [deleting, setDeleting] = useState(false);

  const fetchHolidaysFromServer = useCallback(async () => {
    let res;
    if (isTeacher) {
      res = await fetchTeacherHolidaysApi();
    } else if (isStudent) {
      res = await fetchStudentHolidaysApi();
    } else if (isParent) {
      res = await fetchParentHolidaysApi(activeChildId);
    } else {
      res = await fetchHolidaysApi();
    }
    if (Array.isArray(res?.data?.holidays)) return res.data.holidays;
    if (Array.isArray(res?.holidays)) return res.holidays;
    if (Array.isArray(res?.data?.data)) return res.data.data;
    if (Array.isArray(res?.data)) return res.data;
    return [];
  }, [isTeacher, isStudent, isParent, activeChildId]);

  const handleRefresh = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await fetchHolidaysFromServer();
      setHolidays(rows);
      setSelectedIds([]);
    } catch {
      toast.error('Failed to load holiday list.');
      setHolidays([]);
    } finally {
      setLoading(false);
    }
  }, [fetchHolidaysFromServer]);

  useEffect(() => {
    let active = true;

    const initialLoad = async () => {
      try {
        const rows = await fetchHolidaysFromServer();
        if (active) {
          setHolidays(rows);
        }
      } catch {
        if (active) {
          toast.error('Failed to load holiday list.');
          setHolidays([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    initialLoad();

    const handleBranchChange = () => {
      handleRefresh();
    };
    window.addEventListener('branch_changed', handleBranchChange);

    return () => {
      active = false;
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, [fetchHolidaysFromServer, handleRefresh]);

  // Normalize live DB holidays with parsed local dates, inclusive duration, and timeline status
  const normalizedHolidays = useMemo(() => {
    const todayYmd = formatYmd(new Date());

    return holidays.map((h) => {
      const startParsed = parseLocalDate(h.from_ymd || h.from_date);
      const endParsed = parseLocalDate(h.to_ymd || h.to_date) || startParsed;

      const effectiveStart = startParsed;
      const effectiveEnd =
        startParsed && endParsed && endParsed.date < startParsed.date ? startParsed : endParsed;

      let durationDays = 0;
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
        ...h,
        fromParsed: effectiveStart,
        toParsed: effectiveEnd,
        fromYmd: effectiveStart ? effectiveStart.ymd : '',
        toYmd: effectiveEnd ? effectiveEnd.ymd : '',
        fromDisplay: effectiveStart ? formatDisplayDate(effectiveStart.date) : '—',
        toDisplay: effectiveEnd ? formatDisplayDate(effectiveEnd.date) : '—',
        durationDays,
        timelineStatus,
        cleanDetails: stripHtml(h.details || ''),
      };
    });
  }, [holidays]);

  // Dynamic years strictly derived from actual holiday records in DB
  const availableYears = useMemo(() => {
    const yearSet = new Set();
    normalizedHolidays.forEach((h) => {
      if (h.fromParsed) yearSet.add(h.fromParsed.year);
      if (h.toParsed) yearSet.add(h.toParsed.year);
    });
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [normalizedHolidays]);

  // Dynamic months strictly derived from actual holiday records in DB
  const availableMonths = useMemo(() => {
    const monthSet = new Set();
    normalizedHolidays.forEach((h) => {
      if (h.fromParsed && h.toParsed) {
        const cursor = new Date(h.fromParsed.year, h.fromParsed.month, 1);
        const endMonth = new Date(h.toParsed.year, h.toParsed.month, 1);
        while (cursor <= endMonth) {
          if (yearFilter === 'all' || cursor.getFullYear() === Number(yearFilter)) {
            monthSet.add(cursor.getMonth());
          }
          cursor.setMonth(cursor.getMonth() + 1);
        }
      }
    });
    return Array.from(monthSet).sort((a, b) => a - b);
  }, [normalizedHolidays, yearFilter]);

  const hasBranchData = useMemo(
    () => normalizedHolidays.some((h) => Boolean(h.branch_name)),
    [normalizedHolidays]
  );

  // Filtered dataset for Table View & Calendar View
  const filteredHolidays = useMemo(() => {
    return normalizedHolidays.filter((h) => {
      if (viewMode === 'table' && statusFilter !== 'all' && h.timelineStatus !== statusFilter) {
        return false;
      }

      if (yearFilter !== 'all') {
        const targetYear = Number(yearFilter);
        const startYear = h.fromParsed?.year;
        const endYear = h.toParsed?.year;
        if (!startYear || !endYear || targetYear < startYear || targetYear > endYear) {
          return false;
        }
      }

      if (viewMode === 'table' && monthFilter !== 'all') {
        const targetMonth = Number(monthFilter);
        if (!h.fromParsed || !h.toParsed) return false;

        if (yearFilter !== 'all') {
          const y = Number(yearFilter);
          const mStart = formatYmd(new Date(y, targetMonth, 1));
          const mEnd = formatYmd(new Date(y, targetMonth + 1, 0));
          if (h.toYmd < mStart || h.fromYmd > mEnd) return false;
        } else {
          // Match any year where the holiday touches targetMonth
          let touchesMonth = false;
          const cur = new Date(h.fromParsed.year, h.fromParsed.month, 1);
          const last = new Date(h.toParsed.year, h.toParsed.month, 1);
          while (cur <= last) {
            if (cur.getMonth() === targetMonth) {
              touchesMonth = true;
              break;
            }
            cur.setMonth(cur.getMonth() + 1);
          }
          if (!touchesMonth) return false;
        }
      }

      return true;
    });
  }, [normalizedHolidays, statusFilter, yearFilter, monthFilter, viewMode]);

  // Summary metrics derived purely from live API records
  const summaryStats = useMemo(() => {
    let totalDays = 0;
    let upcomingCount = 0;
    let ongoingCount = 0;
    let nextHoliday = null;

    normalizedHolidays.forEach((h) => {
      if (Number(h.status ?? 1) === 2) return;
      totalDays += h.durationDays;
      if (h.timelineStatus === 'ongoing') {
        ongoingCount += 1;
        if (
          !nextHoliday ||
          (nextHoliday.timelineStatus !== 'ongoing' && h.fromYmd < nextHoliday.fromYmd)
        ) {
          nextHoliday = h;
        }
      } else if (h.timelineStatus === 'upcoming') {
        upcomingCount += 1;
        if (
          !nextHoliday ||
          (nextHoliday.timelineStatus === 'upcoming' && h.fromYmd < nextHoliday.fromYmd)
        ) {
          nextHoliday = h;
        }
      }
    });

    return {
      totalHolidays: normalizedHolidays.length,
      totalDays,
      upcomingCount,
      ongoingCount,
      nextHoliday,
    };
  }, [normalizedHolidays]);

  // FullCalendar events mapped from filtered live holidays (FullCalendar all-day end is exclusive -> +1 day)
  const calendarEvents = useMemo(() => {
    return filteredHolidays
      .filter((h) => Boolean(h.fromParsed && h.toParsed) && Number(h.status ?? 1) !== 2)
      .map((h) => {
        const colors =
          h.timelineStatus === 'ongoing'
            ? { backgroundColor: '#d1e7dd', borderColor: '#10B981', textColor: '#0f5132' }
            : h.durationDays > 1
            ? { backgroundColor: '#e0e7ff', borderColor: '#4F46E5', textColor: '#312e81' }
            : { backgroundColor: '#fee2e2', borderColor: '#EF4444', textColor: '#991b1b' };

        return {
          id: String(h.id),
          title: h.title || '',
          start: h.fromYmd,
          end: addDaysYmd(h.toParsed.date, 1),
          allDay: true,
          backgroundColor: colors.backgroundColor,
          borderColor: colors.borderColor,
          textColor: colors.textColor,
          classNames: ['rounded-1', 'px-1'],
          extendedProps: {
            holiday: h,
          },
        };
      });
  }, [filteredHolidays]);

  // Holidays overlapping the currently viewed month in Calendar View
  const currentMonthHolidays = useMemo(() => {
    const monthStartYmd = formatYmd(new Date(calendarCursor.year, calendarCursor.month, 1));
    const monthEndYmd = formatYmd(new Date(calendarCursor.year, calendarCursor.month + 1, 0));

    return filteredHolidays
      .filter((h) => h.fromYmd && h.toYmd && h.toYmd >= monthStartYmd && h.fromYmd <= monthEndYmd)
      .sort((a, b) => a.fromYmd.localeCompare(b.fromYmd));
  }, [filteredHolidays, calendarCursor]);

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
    setMonthFilter('all');
    if (val !== 'all') {
      const nextYear = Number(val);
      setCalendarCursor((prev) => ({ ...prev, year: nextYear }));
      if (calendarRef.current) {
        const api = calendarRef.current.getApi();
        api.gotoDate(new Date(nextYear, calendarCursor.month, 1));
      }
    }
  };

  const handleClearFilters = () => {
    setStatusFilter('all');
    setYearFilter('all');
    setMonthFilter('all');
  };

  const hasActiveFilters =
    yearFilter !== 'all' ||
    (viewMode === 'table' && (statusFilter !== 'all' || monthFilter !== 'all'));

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
      await Promise.all(idsToDelete.map((id) => deleteHolidayApi(id)));
      toast.success(
        idsToDelete.length > 1
          ? `${idsToDelete.length} holidays deleted successfully.`
          : 'Holiday deleted successfully.'
      );
      setDeleteModal({ show: false, id: null, ids: [], name: '' });
      setSelectedIds([]);
      await handleRefresh();
    } catch {
      toast.error('Failed to delete holiday.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === filteredHolidays.length && filteredHolidays.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredHolidays.map((h) => h.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExportCSV = () => {
    if (filteredHolidays.length === 0) return toast.info('No holidays to export.');
    const headers = [
      'Sl No.',
      'Holiday Title',
      'From Date',
      'To Date',
      'Duration (Days)',
      ...(hasBranchData ? ['Campus'] : []),
      'Status',
      'Details',
    ];
    let csv = `${headers.join(',')}\n`;

    filteredHolidays.forEach((h, idx) => {
      const statusLabel = STATUS_BADGE_MAP[h.timelineStatus]?.label || '';
      const rowCells = [
        idx + 1,
        h.title || '',
        h.fromDisplay === '—' ? '' : h.fromDisplay,
        h.toDisplay === '—' ? '' : h.toDisplay,
        h.durationDays || '',
        ...(hasBranchData ? [h.branch_name || ''] : []),
        statusLabel,
        h.cleanDetails,
      ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`);

      csv += `${rowCells.join(',')}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Holidays_${formatYmd(new Date())}.csv`;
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
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'title',
        header: 'Holiday Title',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={getViewPath(row.id)}
            state={{ holiday: row }}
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
        width: '115px',
        align: 'center',
        cell: ({ value }) =>
          value > 0 ? (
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
          ) : (
            <span className="text-muted">—</span>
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
          const meta = STATUS_BADGE_MAP[value] || STATUS_BADGE_MAP.completed;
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
                label: 'View Holiday',
                icon: 'ti ti-eye text-info',
                to: getViewPath(row.id),
              },
              ...(!isReadOnly
                ? [
                    {
                      label: 'Edit Holiday',
                      icon: 'ti ti-edit-circle text-primary',
                      to: `/admin/announcement/holiday/edit/${encodeParam(row.id)}`,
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
                          name: row.title || 'this holiday',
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
  }, [hasBranchData, isReadOnly, getViewPath]);

  const renderCalendarEventContent = useCallback((eventInfo) => {
    const holiday = eventInfo.event.extendedProps?.holiday;
    const days = holiday?.durationDays || 1;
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

  const yearFilterOptions = useMemo(
    () => availableYears.map((yr) => ({ value: String(yr), label: String(yr) })),
    [availableYears]
  );

  const monthFilterOptions = useMemo(
    () => availableMonths.map((mIdx) => ({ value: String(mIdx), label: getMonthLabel(mIdx) })),
    [availableMonths]
  );

  const tableFilterControls = (
    <div className="d-flex align-items-center flex-wrap gap-2">
      {viewMode === 'table' && (
        <div style={{ minWidth: '140px' }}>
          <AppSelect
            id="holiday-status-filter"
            size="sm"
            options={STATUS_FILTER_OPTIONS}
            value={
              STATUS_FILTER_OPTIONS.find((opt) => opt.value === String(statusFilter)) || null
            }
            onChange={(opt) => setStatusFilter(opt ? opt.value : 'all')}
            placeholder="All Status"
            isSearchable={false}
            isClearable
            aria-label="Filter by status"
          />
        </div>
      )}

      {availableYears.length > 0 && (
        <div style={{ minWidth: '125px' }}>
          <AppSelect
            id="holiday-year-filter"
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

      {viewMode === 'table' && availableMonths.length > 0 && (
        <div style={{ minWidth: '140px' }}>
          <AppSelect
            id="holiday-month-filter"
            size="sm"
            options={monthFilterOptions}
            value={monthFilterOptions.find((opt) => opt.value === String(monthFilter)) || null}
            onChange={(opt) => setMonthFilter(opt ? opt.value : 'all')}
            placeholder="All Months"
            isSearchable={availableMonths.length > 6}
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
          onClick={handleClearFilters}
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
          <h3 className="mb-1 fw-bold">Holidays</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            {!isStudent && !isParent && <Breadcrumb.Item active>Announcement</Breadcrumb.Item>}
            <Breadcrumb.Item active>Holidays</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          {/* Segmented Calendar / Table View Switcher */}
          <ButtonGroup size="sm" aria-label="Holiday display mode">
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

          {!isReadOnly && viewMode === 'table' && selectedIds.length > 0 && (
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
                  name: `${selectedIds.length} selected holidays`,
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
            aria-label="Refresh holidays"
          >
            <i className="ti ti-refresh"></i>
          </Button>

          {!isReadOnly && (
            <>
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

              <Button
                as={Link}
                to="/admin/announcement/holidays/add"
                size="sm"
                variant="primary"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-plus me-1"></i>Add
              </Button>
            </>
          )}
        </Col>
      </Row>

      {/* Live Summary Metrics Strip */}
      {!loading && normalizedHolidays.length > 0 && (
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
                  <div className="text-muted small fw-medium">Total Holidays</div>
                  <h4 className="fw-bold text-dark mb-0">{summaryStats.totalHolidays}</h4>
                </div>
              </Card.Body>
            </Card>
          </Col>

          <Col xs={12} sm={6} xl={3} className="d-flex">
            <Card className="border-0 shadow-sm w-100 mb-0">
              <Card.Body className="p-3 d-flex align-items-center gap-3">
                <span
                  className="rounded-3 bg-danger-subtle text-danger d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '44px', height: '44px' }}
                >
                  <i className="ti ti-beach fs-4"></i>
                </span>
                <div>
                  <div className="text-muted small fw-medium">Total Vacation Days</div>
                  <h4 className="fw-bold text-dark mb-0">{summaryStats.totalDays}</h4>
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
                  <div className="text-muted small fw-medium">Upcoming / Ongoing</div>
                  <h4 className="fw-bold text-dark mb-0">
                    {summaryStats.upcomingCount + summaryStats.ongoingCount}
                  </h4>
                </div>
              </Card.Body>
            </Card>
          </Col>

          <Col xs={12} sm={6} xl={3} className="d-flex">
            <Card className="border-0 shadow-sm w-100 mb-0">
              <Card.Body className="p-3 d-flex align-items-center gap-3 overflow-hidden">
                <span
                  className="rounded-3 bg-success-subtle text-success d-inline-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '44px', height: '44px' }}
                >
                  <i className="ti ti-calendar-event fs-4"></i>
                </span>
                <div className="overflow-hidden" style={{ minWidth: 0 }}>
                  <div className="text-muted small fw-medium">
                    {summaryStats.nextHoliday?.timelineStatus === 'ongoing'
                      ? 'Active Holiday'
                      : 'Next Holiday'}
                  </div>
                  {summaryStats.nextHoliday ? (
                    <>
                      <Link
                        to={getViewPath(summaryStats.nextHoliday.id)}
                        state={{ holiday: summaryStats.nextHoliday }}
                        className="fw-bold text-dark text-decoration-none text-truncate d-block small"
                        title={summaryStats.nextHoliday.title}
                      >
                        {summaryStats.nextHoliday.title}
                      </Link>
                      <small className="text-muted">{summaryStats.nextHoliday.fromDisplay}</small>
                    </>
                  ) : (
                    <div className="fw-semibold text-muted small">—</div>
                  )}
                </div>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}

      {/* MODE 1: INTERACTIVE FULLCALENDAR + MONTHLY SCHEDULE SIDEBAR */}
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
                    Single-Day Holiday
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
                    Multi-Day Break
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

                {tableFilterControls}
              </Card.Header>

              <Card.Body className="p-3 p-md-4">
                {loading ? (
                  <div className="text-center py-5">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    <span className="text-muted">Loading holiday calendar...</span>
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
                    events={calendarEvents}
                    eventContent={renderCalendarEventContent}
                    eventClick={(info) => {
                      const holiday = info.event.extendedProps?.holiday;
                      if (holiday) {
                        navigate(getViewPath(holiday.id), { state: { holiday } });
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

          {/* Monthly Holiday Breakdown Panel */}
          <Col xs={12} xl={4}>
            <Card className="border-0 shadow-sm rounded-3 h-100">
              <Card.Header className="bg-white border-bottom py-3 px-4 d-flex align-items-center justify-content-between">
                <div>
                  <h5 className="mb-0 fw-bold text-dark fs-6">
                    {getMonthLabel(calendarCursor.month)} {calendarCursor.year}
                  </h5>
                  <p className="text-muted small mb-0 mt-1">Holidays scheduled in this month</p>
                </div>
                <Badge
                  pill
                  bg="primary-subtle"
                  text="primary"
                  className="border border-primary-subtle px-2 py-1 fw-bold"
                >
                  {currentMonthHolidays.length}
                </Badge>
              </Card.Header>

              <Card.Body className="p-3" style={{ maxHeight: '620px', overflowY: 'auto' }}>
                {loading ? (
                  <div className="text-center py-5 text-muted small">
                    Loading monthly schedule...
                  </div>
                ) : currentMonthHolidays.length === 0 ? (
                  <NoData
                    title="No Holidays This Month"
                    message={`No holidays are scheduled in ${getMonthLabel(
                      calendarCursor.month
                    )} ${calendarCursor.year}.`}
                    imageHeight={95}
                    py={4}
                  />
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {currentMonthHolidays.map((h) => {
                      const statusMeta =
                        STATUS_BADGE_MAP[h.timelineStatus] || STATUS_BADGE_MAP.completed;

                      return (
                        <div
                          key={h.id}
                          onClick={() => navigate(getViewPath(h.id), { state: { holiday: h } })}
                          className="p-3 rounded-3 border bg-white"
                          style={{
                            cursor: 'pointer',
                            borderLeft: `4px solid ${
                              h.timelineStatus === 'ongoing'
                                ? '#10B981'
                                : h.durationDays > 1
                                ? '#4F46E5'
                                : '#EF4444'
                            }`,
                          }}
                        >
                          <div className="d-flex align-items-start justify-content-between gap-2 mb-1">
                            <h6 className="fw-bold text-dark mb-0 small">{h.title}</h6>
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
                              {h.fromYmd === h.toYmd
                                ? h.fromDisplay
                                : `${h.fromDisplay} → ${h.toDisplay}`}
                            </span>
                            <Badge bg="light" text="dark" className="border fw-semibold">
                              {h.durationDays} {h.durationDays === 1 ? 'Day' : 'Days'}
                            </Badge>
                            {h.branch_name && (
                              <Badge
                                bg="primary-subtle"
                                text="primary"
                                className="border border-primary-subtle"
                              >
                                {h.branch_name}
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

      {/* MODE 2: DATA TABLE WITH PAGINATION */}
      {viewMode === 'table' && (
        <DataTable
          title="All Scheduled Holidays"
          subtitle="Official school vacation calendar, festival breaks, and gazetted holidays."
          columns={columns}
          data={filteredHolidays}
          loading={loading}
          pagination={true}
          defaultPageSize={10}
          pageSizeOptions={[10, 25, 50, 100]}
          selectable={!isReadOnly}
          selectedIds={selectedIds}
          onSelectRow={handleSelectRow}
          onSelectAll={handleSelectAll}
          headerActions={tableFilterControls}
          searchPlaceholder="Search holidays..."
          emptyMessage="No holidays found in the academic calendar."
        />
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() => !deleting && setDeleteModal({ show: false, id: null, ids: [], name: '' })}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Holiday</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete{' '}
          {deleteModal.name ? <strong>{deleteModal.name}</strong> : 'this record'}? This action
          cannot be undone.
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
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default HolidayList;
