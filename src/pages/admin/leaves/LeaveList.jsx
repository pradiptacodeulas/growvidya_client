import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Breadcrumb, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import {
  fetchAllLeavesApi,
  updateLeaveStatusApi,
  deleteLeaveApi,
} from '../../../api/adminLeave.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { confirmAction } from '../../../utils/confirmModal';
import { encodeParam } from '../../../utils/idHelper';

const ROLE_FILTER_OPTIONS = [
  { value: '1', label: 'Staff' },
  { value: '2', label: 'Teacher' },
  { value: '3', label: 'Driver' },
];

const STATUS_FILTER_OPTIONS = [
  { value: '1', label: 'Pending' },
  { value: '2', label: 'Approved' },
  { value: '3', label: 'Rejected' },
];

const formatLocalDate = (ymd) => {
  if (!ymd) return '—';
  const clean = String(ymd).split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts.map(Number);
    const dt = new Date(y, m - 1, d);
    if (!isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return clean;
};

const LeaveList = () => {
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedItems, setSelectedItems] = useState([]);

  const [filter, setFilter] = useState({
    role: '',
    status: '',
    date: '',
  });

  const loadLeaves = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchAllLeavesApi(filter);
      setLeaves(res?.data?.leaves || []);
      setSelectedItems([]);
    } catch (err) {
      toast.error('Failed to load applied leaves.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  useEffect(() => {
    const handleRefresh = () => loadLeaves();
    window.addEventListener('branch_changed', handleRefresh);
    window.addEventListener('growvidya:leave_status_updated', handleRefresh);
    return () => {
      window.removeEventListener('branch_changed', handleRefresh);
      window.removeEventListener('growvidya:leave_status_updated', handleRefresh);
    };
  }, [loadLeaves]);

  const summary = useMemo(() => {
    const total = leaves.length;
    const pending = leaves.filter((l) => Number(l.leave_status) === 1).length;
    const approved = leaves.filter((l) => Number(l.leave_status) === 2).length;
    const rejected = leaves.filter((l) => Number(l.leave_status) === 3).length;
    return { total, pending, approved, rejected };
  }, [leaves]);

  const selectedRoleFilterOption = useMemo(
    () => ROLE_FILTER_OPTIONS.find((opt) => String(opt.value) === String(filter.role)) || null,
    [filter.role]
  );

  const handleSelectAll = () => {
    if (selectedItems.length === leaves.length && leaves.length > 0) {
      setSelectedItems([]);
    } else {
      setSelectedItems(leaves.map((l) => l.id));
    }
  };

  const handleSelectItem = (id) => {
    setSelectedItems((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleUpdateOverallStatus = async (row, targetStatus) => {
    const isApprove = Number(targetStatus) === 2;
    const confirmed = await confirmAction({
      title: isApprove ? 'Approve Leave Application' : 'Reject Leave Application',
      message: `Are you sure you want to ${isApprove ? 'approve' : 'reject'} this leave application${row.person_name ? ` for ${row.person_name}` : ''}?`,
      confirmText: isApprove ? 'Yes, Approve' : 'Yes, Reject',
      variant: isApprove ? 'success' : 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await updateLeaveStatusApi(row.id, targetStatus);
      const notif = res?.data?.notification;
      if (notif?.pushSent) {
        toast.success(
          `Leave ${isApprove ? 'approved' : 'rejected'} and push notification sent to applicant.`
        );
      } else if (notif?.quotaExhausted) {
        toast.success(
          `Leave ${isApprove ? 'approved' : 'rejected'}. (Push quota exhausted — notice saved for user on reload).`
        );
      } else {
        toast.success(`Leave ${isApprove ? 'approved' : 'rejected'} successfully.`);
      }
      loadLeaves();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update leave status.');
    }
  };

  const handleDeleteLeave = async (id) => {
    const confirmed = await confirmAction({
      title: 'Delete Leave Application',
      message: 'Are you sure you want to delete this leave application?',
      confirmText: 'Yes, Delete',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await deleteLeaveApi(id);
      toast.success('Leave application deleted successfully.');
      loadLeaves();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete leave application.');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedItems.length === 0) return;
    const confirmed = await confirmAction({
      title: 'Delete Selected Leave Applications',
      message: `Are you sure you want to delete ${selectedItems.length} selected leave application(s)?`,
      confirmText: 'Yes, Delete All',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await Promise.all(selectedItems.map((id) => deleteLeaveApi(id)));
      toast.success(`${selectedItems.length} leave application(s) deleted successfully.`);
      setSelectedItems([]);
      loadLeaves();
    } catch (err) {
      toast.error('Failed to delete some selected leave applications.');
      loadLeaves();
    }
  };

  const handleExportCSV = () => {
    if (leaves.length === 0) return toast.info('No leaves to export');
    let csv = 'Sl No.,Role,Applicant,Leave Type,Duration,Status,Date\n';
    leaves.forEach((l, idx) => {
      const statusText =
        Number(l.leave_status) === 2
          ? 'Approved'
          : Number(l.leave_status) === 3
          ? 'Rejected'
          : 'Pending';
      const roleText =
        l.role_label ||
        (Number(l.role) === 2 ? 'Teacher' : Number(l.role) === 3 ? 'Driver' : 'Staff');
      const durationText =
        l.duration_label ||
        (Number(l.duration) === 1 ? 'Full Day' : Number(l.duration) === 2 ? 'Half Day' : 'Multiple');
      const dateStr = l.leave_dates_str
        ? String(l.leave_dates_str).split(',').join(' | ')
        : l.leave_date
        ? String(l.leave_date).split('T')[0]
        : '';
      csv += `"${idx + 1}","${roleText}","${l.person_name || ''}","${l.leave_name || ''}","${durationText}","${statusText}","${dateStr}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date();
    const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    a.download = `Applied_Leaves_${todayLocal}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = useMemo(
    () => [
      {
        key: 'index',
        header: 'Sl No.',
        width: '70px',
        align: 'center',
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'person_name',
        header: 'Applicant',
        sortable: true,
        cell: ({ row }) => (
          <div className="d-flex align-items-center">
            <Avatar
              src={row.person_picture}
              name={row.person_name}
              size={36}
              className="me-2"
            />
            <div>
              <Link
                to={`/admin/leaves/details/${encodeParam(row.id)}`}
                className="fw-semibold text-dark text-decoration-none d-block"
              >
                {row.person_name || '—'}
              </Link>
              <span className="text-muted small">
                {row.role_label ||
                  (Number(row.role) === 2
                    ? 'Teacher'
                    : Number(row.role) === 3
                    ? 'Driver'
                    : 'Staff')}
              </span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'leave_name',
        header: 'Leave Type',
        sortable: true,
        cell: ({ value, row }) => (
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <span className="text-dark fw-medium">{value || '—'}</span>
            {Number(row.is_paid) === 0 ? (
              <Badge
                bg="warning-subtle"
                text="warning-emphasis"
                className="border border-warning-subtle"
              >
                Non-Paid
              </Badge>
            ) : (
              <Badge
                bg="success-subtle"
                text="success-emphasis"
                className="border border-success-subtle"
              >
                Paid
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'duration',
        header: 'Duration',
        sortable: true,
        width: '120px',
        align: 'center',
        cell: ({ value, row }) => {
          const totalDates = Number(row.total_dates_count || 0);
          return (
            <Badge bg="light" text="dark" className="border">
              {Number(value) === 1
                ? 'Full Day'
                : Number(value) === 2
                ? 'Half Day'
                : totalDates > 1
                ? `Multiple (${totalDates}d)`
                : 'Multiple'}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'leave_date',
        header: 'Leave Date(s)',
        sortable: true,
        width: '210px',
        cell: ({ value, row }) => {
          const dateList = row.leave_dates_str
            ? String(row.leave_dates_str)
                .split(',')
                .map((d) => d.trim())
                .filter(Boolean)
            : [];

          if (dateList.length > 1) {
            return (
              <div className="text-dark fw-medium small">
                {formatLocalDate(dateList[0])} – {formatLocalDate(dateList[dateList.length - 1])}
              </div>
            );
          }

          return (
            <span className="text-dark fw-medium small">
              {formatLocalDate(dateList[0] || value)}
            </span>
          );
        },
      },
      {
        accessorKey: 'leave_status',
        header: 'Status',
        width: '160px',
        align: 'center',
        sortable: true,
        cell: ({ value, row }) => {
          const s = Number(value);
          const total = Number(row.total_dates_count || 0);
          const approved = Number(row.approved_dates_count || 0);
          const pending = Number(row.pending_dates_count || 0);

          if (total > 1 && approved > 0 && approved < total && pending === 0) {
            return (
              <Badge
                bg="info-subtle"
                text="info-emphasis"
                className="border border-info-subtle d-inline-flex align-items-center"
              >
                <i className="ti ti-circle-check me-1"></i>
                Approved ({approved}/{total})
              </Badge>
            );
          }

          if (s === 2) {
            return (
              <Badge
                bg="success-subtle"
                text="success-emphasis"
                className="border border-success-subtle d-inline-flex align-items-center"
              >
                <i className="ti ti-circle-check me-1"></i>Approved
              </Badge>
            );
          }
          if (s === 3) {
            return (
              <Badge
                bg="danger-subtle"
                text="danger-emphasis"
                className="border border-danger-subtle d-inline-flex align-items-center"
              >
                <i className="ti ti-circle-x me-1"></i>Rejected
              </Badge>
            );
          }
          return (
            <Badge
              bg="warning-subtle"
              text="warning-emphasis"
              className="border border-warning-subtle d-inline-flex align-items-center"
            >
              <i className="ti ti-clock me-1"></i>
              {total > 1 && approved > 0 ? `Pending (${approved}/${total})` : 'Pending'}
            </Badge>
          );
        },
      },
      {
        key: 'actions',
        header: 'Action',
        width: '90px',
        align: 'center',
        sortable: false,
        cell: ({ row }) => {
          const s = Number(row.leave_status);
          const items = [
            {
              label: 'View / Review Dates',
              icon: 'ti ti-eye',
              variant: 'primary',
              to: `/admin/leaves/details/${encodeParam(row.id)}`,
            },
          ];

          if (
            s !== 2 ||
            Number(row.pending_dates_count) > 0 ||
            Number(row.rejected_dates_count) > 0
          ) {
            items.push({
              label: 'Approve Leave',
              icon: 'ti ti-check',
              variant: 'success',
              onClick: () => handleUpdateOverallStatus(row, 2),
            });
          }

          if (
            s !== 3 ||
            Number(row.pending_dates_count) > 0 ||
            Number(row.approved_dates_count) > 0
          ) {
            items.push({
              label: 'Reject Leave',
              icon: 'ti ti-x',
              variant: 'danger',
              onClick: () => handleUpdateOverallStatus(row, 3),
            });
          }

          items.push({
            label: 'Delete',
            icon: 'ti ti-trash',
            variant: 'danger',
            onClick: () => handleDeleteLeave(row.id),
          });

          return <TableActionMenu items={items} />;
        },
      },
    ],
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Leave Applications</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Leaves</Breadcrumb.Item>
            <Breadcrumb.Item active>Applied Leaves</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          {selectedItems.length > 0 && (
            <Button
              type="button"
              variant="danger"
              className="d-inline-flex align-items-center"
              onClick={handleBulkDelete}
            >
              <i className="ti ti-trash me-1"></i>
              Delete Selected ({selectedItems.length})
            </Button>
          )}

          <Button
            type="button"
            variant="outline-primary"
            onClick={loadLeaves}
            disabled={loading}
            title="Refresh"
          >
            {loading ? (
              <Spinner animation="border" size="sm" />
            ) : (
              <i className="ti ti-refresh"></i>
            )}
          </Button>

          <Button
            type="button"
            variant="outline-secondary"
            className="d-inline-flex align-items-center"
            onClick={handleExportCSV}
          >
            <i className="ti ti-file-export me-2"></i>Export CSV
          </Button>

          <Button
            as={Link}
            to="/admin/leaves/apply"
            variant="primary"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-square-rounded-plus me-2"></i>Apply Leave
          </Button>
        </Col>
      </Row>

      {/* KPI Summary Cards */}
      <Row className="g-3 mb-4">
        <Col xl={3} sm={6} className="d-flex">
          <Card className="flex-fill mb-0 shadow-sm">
            <Card.Body className="d-flex align-items-center justify-content-between p-3">
              <div>
                <p className="small fw-medium text-muted mb-1">Total Applications</p>
                <h4 className="mb-0 fw-bold">{summary.total}</h4>
              </div>
              <div
                className="bg-primary-subtle text-primary rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-calendar-event fs-4"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="flex-fill mb-0 shadow-sm">
            <Card.Body className="d-flex align-items-center justify-content-between p-3">
              <div>
                <p className="small fw-medium text-muted mb-1">Pending Review</p>
                <h4 className="mb-0 fw-bold text-warning">{summary.pending}</h4>
              </div>
              <div
                className="bg-warning-subtle text-warning-emphasis rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-clock fs-4"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="flex-fill mb-0 shadow-sm">
            <Card.Body className="d-flex align-items-center justify-content-between p-3">
              <div>
                <p className="small fw-medium text-muted mb-1">Approved</p>
                <h4 className="mb-0 fw-bold text-success">{summary.approved}</h4>
              </div>
              <div
                className="bg-success-subtle text-success rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-circle-check fs-4"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xl={3} sm={6} className="d-flex">
          <Card className="flex-fill mb-0 shadow-sm">
            <Card.Body className="d-flex align-items-center justify-content-between p-3">
              <div>
                <p className="small fw-medium text-muted mb-1">Rejected</p>
                <h4 className="mb-0 fw-bold text-danger">{summary.rejected}</h4>
              </div>
              <div
                className="bg-danger-subtle text-danger rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-circle-x fs-4"></i>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Filter Bar */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col md={3}>
              <Form.Group controlId="filter_role">
                <Form.Label className="fw-semibold small mb-1">Type</Form.Label>
                <AppSelect
                  id="filter_role"
                  size="sm"
                  options={ROLE_FILTER_OPTIONS}
                  value={selectedRoleFilterOption}
                  onChange={(opt) =>
                    setFilter((prev) => ({
                      ...prev,
                      role: opt ? String(opt.value) : '',
                    }))
                  }
                  placeholder="All Types"
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="filter_status">
                <Form.Label className="fw-semibold small mb-1">Status</Form.Label>
                <AppSelect
                  id="filter_status"
                  size="sm"
                  options={STATUS_FILTER_OPTIONS}
                  value={
                    STATUS_FILTER_OPTIONS.find(
                      (opt) => String(opt.value) === String(filter.status)
                    ) || null
                  }
                  onChange={(opt) =>
                    setFilter((prev) => ({
                      ...prev,
                      status: opt ? String(opt.value) : '',
                    }))
                  }
                  placeholder="All Status"
                  isSearchable={false}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="filter_date">
                <Form.Label className="fw-semibold small mb-1">Leave Date</Form.Label>
                <Form.Control
                  type="date"
                  size="sm"
                  value={filter.date}
                  onChange={(e) => setFilter((prev) => ({ ...prev, date: e.target.value }))}
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Button
                type="button"
                variant="outline-secondary"
                size="sm"
                className="w-100"
                onClick={() => setFilter({ role: '', status: '', date: '' })}
              >
                <i className="ti ti-rotate-clockwise me-1"></i>Reset Filters
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Main DataTable */}
      <DataTable
        title="Applied Leaves"
        subtitle="Review, approve, or reject leave requests submitted by teachers and staff."
        columns={columns}
        data={leaves}
        loading={loading}
        selectable={true}
        selectedIds={selectedItems}
        onSelectRow={handleSelectItem}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search by applicant name, role, or leave type..."
        emptyMessage="No leave applications found."
      />
    </div>
  );
};

export default LeaveList;
