import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Dropdown,
  Form,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchNoticesApi,
  deleteNoticeApi,
} from '../../../api/adminAnnouncement.api';
import { fetchTeacherNoticesApi } from '../../../api/teacherAnnouncement.api';
import AppSelect from '../../../components/common/AppSelect';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const RECIPIENT_NAMES = {
  student: 'Student',
  parent: 'Parent',
  teacher: 'Teacher',
  staff: 'Staff',
  admin: 'Admin',
  super_admin: 'Super Admin',
  'super admin': 'Super Admin',
  '1': 'Student',
  '2': 'Parent',
  '3': 'Teacher',
  '4': 'Admin',
  '5': 'Super Admin',
  '6': 'Staff',
  Student: 'Student',
  Parent: 'Parent',
  Teacher: 'Teacher',
  Admin: 'Admin',
  'Super Admin': 'Super Admin',
  Staff: 'Staff',
};

const RECIPIENT_ROLE_OPTIONS = [
  { value: 'Student', label: 'Student' },
  { value: 'Parent', label: 'Parent' },
  { value: 'Teacher', label: 'Teacher' },
  { value: 'Staff', label: 'Staff' },
];

const TARGET_SCOPE_OPTIONS = [
  { value: 'all', label: 'Branch-Wide / Roles' },
  { value: 'class_section', label: 'Class & Section' },
  { value: 'specific_users', label: 'Specific People' },
];

const NOTICE_STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '3', label: 'Scheduled' },
  { value: '2', label: 'Inactive' },
];

const stripHtml = (html) => {
  if (!html) return '';
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || doc.body.innerText || '').replace(/\s+/g, ' ').trim();
  } catch {
    return String(html)
      .replace(/<[^>]*>?/gm, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }
};

const toYmd = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const NoticeList = () => {
  const { pathname } = useLocation();
  const isTeacher = pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';

  // Server-side data & pagination state
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [summary, setSummary] = useState({
    totalNotices: 0,
    activeCount: 0,
    scheduledCount: 0,
    inactiveCount: 0,
    classTargetedCount: 0,
    specificUsersCount: 0,
    branchWideCount: 0,
  });

  // Server-side filters
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [targetTypeFilter, setTargetTypeFilter] = useState('all_scopes');
  const [recipientFilter, setRecipientFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Date Range Preset / Custom Range
  const [rangeDropdownOpen, setRangeDropdownOpen] = useState(false);
  const [selectedRange, setSelectedRange] = useState('');
  const [rangeLabel, setRangeLabel] = useState('All Dates');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [deleteModal, setDeleteModal] = useState({
    show: false,
    id: null,
    name: '',
    isBulk: false,
  });

  // Debounce search input before hitting server
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const queryParams = {
        page,
        limit,
      };
      if (debouncedSearch) queryParams.search = debouncedSearch;
      if (targetTypeFilter && targetTypeFilter !== 'all_scopes') {
        queryParams.target_type = targetTypeFilter;
      }
      if (recipientFilter) queryParams.recipient = recipientFilter;
      if (!isTeacher && statusFilter !== 'all') queryParams.status = statusFilter;
      if (startDate) queryParams.start_date = startDate;
      if (endDate) queryParams.end_date = endDate;

      const fetchFn = isTeacher ? fetchTeacherNoticesApi : fetchNoticesApi;
      const res = await fetchFn(queryParams);

      const rows = Array.isArray(res?.notices)
        ? res.notices
        : Array.isArray(res?.data?.notices)
        ? res.data.notices
        : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : [];

      setNotices(rows);

      if (res?.pagination) {
        setTotal(Number(res.pagination.total || 0));
        setTotalPages(Math.max(1, Number(res.pagination.totalPages || 1)));
      } else {
        setTotal(rows.length);
        setTotalPages(Math.max(1, Math.ceil(rows.length / limit)));
      }

      if (res?.summary) {
        setSummary({
          totalNotices: Number(res.summary.totalNotices || 0),
          activeCount: Number(res.summary.activeCount || 0),
          scheduledCount: Number(res.summary.scheduledCount || 0),
          inactiveCount: Number(res.summary.inactiveCount || 0),
          classTargetedCount: Number(res.summary.classTargetedCount || 0),
          specificUsersCount: Number(res.summary.specificUsersCount || 0),
          branchWideCount: Number(res.summary.branchWideCount || 0),
        });
      }

      setSelectedIds([]);
    } catch (err) {
      console.error('Error loading notices:', err);
      toast.error('Failed to load notice list.');
      setNotices([]);
    } finally {
      setLoading(false);
    }
  }, [
    isTeacher,
    page,
    limit,
    debouncedSearch,
    targetTypeFilter,
    recipientFilter,
    statusFilter,
    startDate,
    endDate,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const handleRefreshEvents = () => {
      loadData();
    };
    window.addEventListener('branch_changed', handleRefreshEvents);
    window.addEventListener('growvidya:new_notice', handleRefreshEvents);
    return () => {
      window.removeEventListener('branch_changed', handleRefreshEvents);
      window.removeEventListener('growvidya:new_notice', handleRefreshEvents);
    };
  }, [loadData]);

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return dateStr;
      return d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return dateStr;
    }
  };

  const handleSelectRange = (preset) => {
    if (selectedRange === preset && preset !== 'Custom Range') {
      setSelectedRange('');
      setRangeLabel('All Dates');
      setStartDate('');
      setEndDate('');
      setPage(1);
      setRangeDropdownOpen(false);
      return;
    }

    setSelectedRange(preset);
    const now = new Date();
    const formatDateSlash = (d) => {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    };

    if (preset === 'Today') {
      const ymd = toYmd(now);
      setStartDate(ymd);
      setEndDate(ymd);
      setRangeLabel(`Today (${formatDateSlash(now)})`);
      setPage(1);
      setRangeDropdownOpen(false);
    } else if (preset === 'Yesterday') {
      const yest = new Date(now);
      yest.setDate(now.getDate() - 1);
      const ymd = toYmd(yest);
      setStartDate(ymd);
      setEndDate(ymd);
      setRangeLabel(`Yesterday (${formatDateSlash(yest)})`);
      setPage(1);
      setRangeDropdownOpen(false);
    } else if (preset === 'Last 7 Days') {
      const past7 = new Date(now);
      past7.setDate(now.getDate() - 6);
      setStartDate(toYmd(past7));
      setEndDate(toYmd(now));
      setRangeLabel(`${formatDateSlash(past7)} - ${formatDateSlash(now)}`);
      setPage(1);
      setRangeDropdownOpen(false);
    } else if (preset === 'Last 30 Days') {
      const past30 = new Date(now);
      past30.setDate(now.getDate() - 29);
      setStartDate(toYmd(past30));
      setEndDate(toYmd(now));
      setRangeLabel(`${formatDateSlash(past30)} - ${formatDateSlash(now)}`);
      setPage(1);
      setRangeDropdownOpen(false);
    } else if (preset === 'This Year') {
      const curYear = now.getFullYear();
      setStartDate(`${curYear}-01-01`);
      setEndDate(`${curYear}-12-31`);
      setRangeLabel(`Year : ${curYear}`);
      setPage(1);
      setRangeDropdownOpen(false);
    }
  };

  const handleApplyCustomRange = () => {
    if (!customStart || !customEnd) {
      toast.warning('Please select both Start Date and End Date.');
      return;
    }
    setStartDate(customStart);
    setEndDate(customEnd);
    setRangeLabel(`${customStart} - ${customEnd}`);
    setPage(1);
    setRangeDropdownOpen(false);
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setTargetTypeFilter('all_scopes');
    setRecipientFilter('');
    setStatusFilter('all');
    setSelectedRange('');
    setRangeLabel('All Dates');
    setStartDate('');
    setEndDate('');
    setCustomStart('');
    setCustomEnd('');
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      targetTypeFilter !== 'all_scopes' ||
      recipientFilter ||
      statusFilter !== 'all' ||
      startDate ||
      endDate
  );

  const confirmDelete = (notice) => {
    setDeleteModal({
      show: true,
      id: notice.id,
      name: notice.title || 'Notice',
      isBulk: false,
    });
  };

  const confirmBulkDelete = () => {
    if (selectedIds.length === 0) {
      toast.info('Please select at least one notice to delete.');
      return;
    }
    setDeleteModal({
      show: true,
      id: null,
      name: `${selectedIds.length} selected notice(s)`,
      isBulk: true,
    });
  };

  const handleDeleteConfirm = async () => {
    try {
      setSubmitting(true);
      if (deleteModal.isBulk) {
        await Promise.all(selectedIds.map((id) => deleteNoticeApi(id).catch(() => null)));
        toast.success('Selected notices deleted successfully.');
        setSelectedIds([]);
      } else if (deleteModal.id) {
        await deleteNoticeApi(deleteModal.id);
        toast.success('Notice deleted successfully.');
        setSelectedIds((prev) => prev.filter((id) => id !== deleteModal.id));
      }
      setDeleteModal({ show: false, id: null, name: '', isBulk: false });
      loadData();
    } catch (err) {
      console.error('Error deleting notice:', err);
      toast.error('Failed to delete notice.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectAll = () => {
    if (notices.length === 0) return;
    const allCurrentIds = notices.map((n) => n.id);
    const allSelected = allCurrentIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !allCurrentIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...allCurrentIds])));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const getRoleLabels = (notice) => {
    const rawList =
      Array.isArray(notice.target_roles) && notice.target_roles.length > 0
        ? notice.target_roles
        : Array.isArray(notice.message_to)
        ? notice.message_to
        : [];
    const seen = new Set();
    const result = [];
    for (const r of rawList) {
      const raw = String(r ?? '').trim();
      if (!raw || raw === '0') continue;
      const label = RECIPIENT_NAMES[raw] || RECIPIENT_NAMES[raw.toLowerCase()] || raw;
      const key = label.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        result.push(label);
      }
    }
    return result;
  };

  const hasBranchData = useMemo(
    () => notices.some((n) => Boolean(n.branch_name)),
    [notices]
  );

  const handleExportCSV = () => {
    if (notices.length === 0) {
      toast.info('No notices available to export.');
      return;
    }
    const headers = [
      'Sl No.',
      'Title',
      'Scope',
      'Recipients / Roles',
      ...(hasBranchData ? ['Campus'] : []),
      'Publish Date & Time',
      'Status',
      'Message Details',
    ];
    let csv = `${headers.join(',')}\n`;

    notices.forEach((n, idx) => {
      const scopeLabel =
        n.target_type === 'class_section'
          ? 'Class & Section'
          : n.target_type === 'specific_users'
          ? 'Specific People'
          : 'Branch-Wide / Roles';
      const roleLabels = getRoleLabels(n).join('; ');
      const statusNum = Number(n.status);
      const statusLabel =
        statusNum === 3
          ? 'Scheduled'
          : statusNum === 2 || statusNum === 0
          ? 'Inactive'
          : 'Active';
      const cleanMsg = stripHtml(n.message || '');

      const cells = [
        (page - 1) * limit + idx + 1,
        n.title || '',
        scopeLabel,
        roleLabels || 'All Roles',
        ...(hasBranchData ? [n.branch_name || 'All Branches'] : []),
        formatDateTime(n.publish_on || n.notice_date || n.created_at),
        statusLabel,
        cleanMsg,
      ].map((c) => `"${String(c).replace(/"/g, '""')}"`);

      csv += `${cells.join(',')}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Notice_Board_${toYmd(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getViewNoticePath = useCallback(
    (id) =>
      isTeacher
        ? `/teacher/announcements/notices/view/${encodeParam(id)}`
        : `/admin/announcement/notice/view/${encodeParam(id)}`,
    [isTeacher]
  );

  const columns = useMemo(() => {
    const cols = [
      {
        key: 'index',
        header: 'Sl No.',
        width: '68px',
        align: 'center',
        sortable: false,
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'title',
        header: 'Notice Title',
        minWidth: '280px',
        sortable: true,
        cell: ({ row }) => (
          <Link
            to={getViewNoticePath(row.id)}
            className="fw-semibold text-primary text-decoration-none d-inline-block text-truncate"
            style={{ maxWidth: '520px' }}
            title={row.title}
          >
            {row.title || 'Untitled Notice'}
          </Link>
        ),
      },
    ];

    if (hasBranchData) {
      cols.push({
        accessorKey: 'branch_name',
        header: 'Campus',
        width: '140px',
        sortable: true,
        cell: ({ value }) =>
          value ? (
            <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
              <i className="ti ti-building me-1"></i>
              {value}
            </Badge>
          ) : (
            <span className="text-muted small">All Campuses</span>
          ),
      });
    }

    cols.push(
      {
        accessorKey: 'publish_on',
        header: 'Publish Date & Time',
        width: '220px',
        sortable: true,
        cell: ({ row }) => (
          <span className="text-dark fw-medium small d-inline-flex align-items-center">
            <i className="ti ti-calendar-time me-1 text-primary fs-6"></i>
            {formatDateTime(row.publish_on || row.notice_date || row.created_at)}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '110px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => {
          const statusNum = Number(value);
          if (statusNum === 3) {
            return (
              <Badge
                bg="info-subtle"
                text="info-emphasis"
                className="border border-info-subtle d-inline-flex align-items-center gap-1"
              >
                <i className="ti ti-clock-hour-4" style={{ fontSize: '0.75rem' }}></i>
                <span>Scheduled</span>
              </Badge>
            );
          }
          const isInactive = statusNum === 2 || statusNum === 0;
          return isInactive ? (
            <Badge
              bg="danger-subtle"
              text="danger-emphasis"
              className="border border-danger-subtle d-inline-flex align-items-center gap-1"
            >
              <i className="ti ti-circle-filled" style={{ fontSize: '0.5rem' }}></i>
              <span>Inactive</span>
            </Badge>
          ) : (
            <Badge
              bg="success-subtle"
              text="success"
              className="border border-success-subtle d-inline-flex align-items-center gap-1"
            >
              <i className="ti ti-circle-filled" style={{ fontSize: '0.5rem' }}></i>
              <span>Active</span>
            </Badge>
          );
        },
      },
      {
        key: 'actions',
        header: 'Action',
        width: '85px',
        align: 'center',
        sortable: false,
        cell: ({ row }) => (
          <TableActionMenu
            items={[
              {
                label: 'View Notice',
                icon: 'ti ti-eye text-info',
                to: getViewNoticePath(row.id),
              },
              ...(!isTeacher
                ? [
                    {
                      label: 'Edit Notice',
                      icon: 'ti ti-edit-circle text-primary',
                      to: `${basePath}/announcement/notice/edit/${encodeParam(row.id)}`,
                    },
                    {
                      label: 'Delete',
                      icon: 'ti ti-trash-x',
                      variant: 'danger',
                      onClick: () => confirmDelete(row),
                    },
                  ]
                : []),
            ]}
          />
        ),
      }
    );

    return cols;
  }, [hasBranchData, isTeacher, basePath, getViewNoticePath]);

  const selectedRecipientOption = useMemo(
    () => RECIPIENT_ROLE_OPTIONS.find((opt) => opt.value === recipientFilter) || null,
    [recipientFilter]
  );

  const selectedTargetScopeOption = useMemo(
    () => TARGET_SCOPE_OPTIONS.find((opt) => opt.value === targetTypeFilter) || null,
    [targetTypeFilter]
  );

  const selectedStatusOption = useMemo(
    () => NOTICE_STATUS_OPTIONS.find((opt) => opt.value === String(statusFilter)) || null,
    [statusFilter]
  );

  const filterToolbarControls = (
    <div className="d-flex align-items-center flex-wrap gap-2">
      {/* Bulk Delete Action when rows selected */}
      {!isTeacher && selectedIds.length > 0 && (
        <Button
          type="button"
          size="sm"
          variant="danger"
          className="d-inline-flex align-items-center"
          onClick={confirmBulkDelete}
        >
          <i className="ti ti-trash me-1"></i>
          Delete ({selectedIds.length})
        </Button>
      )}

      {/* Audience Scope Filter */}
      <div style={{ minWidth: '175px' }}>
        <AppSelect
          id="notice-scope-filter"
          isClearable
          isSearchable={false}
          options={TARGET_SCOPE_OPTIONS}
          value={selectedTargetScopeOption}
          placeholder="All Scopes"
          aria-label="Filter by target scope"
          onChange={(opt) => {
            setTargetTypeFilter(opt ? opt.value : 'all_scopes');
            setPage(1);
          }}
        />
      </div>

      {/* Target Role Filter */}
      <div style={{ minWidth: '140px' }}>
        <AppSelect
          id="notice-role-filter"
          isClearable
          isSearchable={false}
          options={RECIPIENT_ROLE_OPTIONS}
          value={selectedRecipientOption}
          placeholder="All Roles"
          onChange={(opt) => {
            setRecipientFilter(opt ? opt.value : '');
            setPage(1);
          }}
        />
      </div>

      {/* Status Filter (Admin only) */}
      {!isTeacher && (
        <div style={{ minWidth: '130px' }}>
          <AppSelect
            id="notice-status-filter"
            isClearable
            isSearchable={false}
            options={NOTICE_STATUS_OPTIONS}
            value={selectedStatusOption}
            placeholder="All Status"
            aria-label="Filter by status"
            onChange={(opt) => {
              setStatusFilter(opt ? opt.value : 'all');
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Date Range Picker Dropdown */}
      <Dropdown
        show={rangeDropdownOpen}
        onToggle={(nextShow, meta) => {
          if (meta?.source !== 'select') {
            setRangeDropdownOpen(nextShow);
          }
        }}
        align="end"
      >
        <Dropdown.Toggle
          variant="outline-secondary"
          id="notice-date-range-dropdown"
          className="d-inline-flex align-items-center gap-1"
        >
          <i className="ti ti-calendar-event text-primary"></i>
          <span>{rangeLabel}</span>
        </Dropdown.Toggle>

        <Dropdown.Menu className="p-2 shadow-sm" style={{ minWidth: '240px' }}>
          {['Today', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'This Year', 'Custom Range'].map(
            (preset) => (
              <button
                key={preset}
                type="button"
                className={`dropdown-item rounded-2 py-1 px-2 small ${
                  selectedRange === preset ? 'active' : ''
                }`}
                onClick={() => handleSelectRange(preset)}
              >
                {preset}
              </button>
            )
          )}

          {selectedRange === 'Custom Range' && (
            <div className="p-2 border-top mt-2">
              <Form.Group className="mb-2" controlId="noticeCustomStart">
                <Form.Label className="small mb-1">Start Date</Form.Label>
                <Form.Control
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                />
              </Form.Group>
              <Form.Group className="mb-2" controlId="noticeCustomEnd">
                <Form.Label className="small mb-1">End Date</Form.Label>
                <Form.Control
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                />
              </Form.Group>
              <div className="d-flex justify-content-end gap-2 mt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  onClick={() => {
                    setSelectedRange('');
                    setRangeLabel('All Dates');
                    setStartDate('');
                    setEndDate('');
                    setRangeDropdownOpen(false);
                  }}
                >
                  Clear
                </Button>
                <Button type="button" size="sm" variant="primary" onClick={handleApplyCustomRange}>
                  Apply
                </Button>
              </div>
            </div>
          )}
        </Dropdown.Menu>
      </Dropdown>

      {/* Reset Filters */}
      {hasActiveFilters && (
        <Button
          type="button"
          size="sm"
          variant="outline-secondary"
          className="d-inline-flex align-items-center"
          onClick={handleResetFilters}
          title="Reset all filters"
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
          <h3 className="mb-1 fw-bold">Notice Board</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Announcement</Breadcrumb.Item>
            <Breadcrumb.Item active>Notice Board</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline-secondary"
            onClick={loadData}
            title="Refresh"
            aria-label="Refresh notices"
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
              to={`${basePath}/announcement/notice/add`}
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
                <i className="ti ti-speakerphone fs-4"></i>
              </span>
              <div>
                <div className="text-muted small fw-medium">Total Notices</div>
                <h4 className="fw-bold text-dark mb-0">{summary.totalNotices}</h4>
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
                <i className="ti ti-circle-check fs-4"></i>
              </span>
              <div>
                <div className="text-muted small fw-medium">Active Published</div>
                <div className="d-flex align-items-center gap-2">
                  <h4 className="fw-bold text-dark mb-0">{summary.activeCount}</h4>
                  {!isTeacher && summary.scheduledCount > 0 && (
                    <Badge
                      bg="info-subtle"
                      text="info-emphasis"
                      className="border border-info-subtle fw-medium"
                    >
                      <i className="ti ti-clock-hour-4 me-1"></i>
                      {summary.scheduledCount} Scheduled
                    </Badge>
                  )}
                </div>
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
                <i className="ti ti-school fs-4"></i>
              </span>
              <div>
                <div className="text-muted small fw-medium">Class &amp; Section Notices</div>
                <h4 className="fw-bold text-dark mb-0">{summary.classTargetedCount}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} xl={3} className="d-flex">
          <Card className="border-0 shadow-sm w-100 mb-0">
            <Card.Body className="p-3 d-flex align-items-center gap-3">
              <span
                className="rounded-3 bg-warning-subtle text-warning d-inline-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-user-check fs-4"></i>
              </span>
              <div>
                <div className="text-muted small fw-medium">Direct / Specific Notices</div>
                <h4 className="fw-bold text-dark mb-0">{summary.specificUsersCount}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* DATATABLE VIEW (WITH SERVER-SIDE PAGINATION) */}
      <DataTable
        title="All School Notices"
        columns={columns}
        data={notices}
        loading={loading}
        searchable={true}
        searchPlaceholder="Search notice title..."
        searchValue={searchInput}
        onSearchChange={(val) => setSearchInput(val)}
        headerActions={filterToolbarControls}
        selectable={!isTeacher}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        pagination={{
          page,
          limit,
          total,
          totalPages,
          onPageChange: (newPage) => setPage(newPage),
          onLimitChange: (newLimit) => {
            setLimit(newLimit);
            setPage(1);
          },
        }}
        emptyMessage="No notices found matching your filters."
      />

      {/* Confirm Deletion Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() =>
          !submitting && setDeleteModal({ show: false, id: null, name: '', isBulk: false })
        }
        centered
      >
        <Modal.Header closeButton={!submitting}>
          <Modal.Title as="h5">Confirm Deletion</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {deleteModal.isBulk
            ? `Are you sure you want to delete ${deleteModal.name}? This action cannot be undone.`
            : `Are you sure you want to delete notice "${deleteModal.name}"? This action cannot be undone.`}
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            disabled={submitting}
            onClick={() => setDeleteModal({ show: false, id: null, name: '', isBulk: false })}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteConfirm} disabled={submitting}>
            {submitting && <Spinner animation="border" size="sm" className="me-2" />}
            {submitting ? 'Deleting...' : 'Yes, Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default NoticeList;
