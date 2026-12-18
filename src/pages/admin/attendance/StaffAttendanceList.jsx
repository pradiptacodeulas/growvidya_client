import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import { fetchStaffAttendanceListApi } from '../../../api/adminAttendance.api';
import Avatar from '../../../components/common/Avatar';
import DataTable from '../../../components/common/DataTable';
import ManualCheckOutModal from '../../../components/attendance/ManualCheckOutModal';
import {
  formatAttendanceTime,
  formatWorkingDuration,
} from '../../../utils/attendanceTime.util';

const getAttendanceBadge = (status) => {
  const s = String(status !== null && status !== undefined ? status : '').toLowerCase().trim();
  if (s === 'present' || s === '1') {
    return (
      <Badge
        bg="success-subtle"
        text="success"
        className="border border-success-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-circle-check"></i>Present
      </Badge>
    );
  }
  if (s === 'absent' || s === '0') {
    return (
      <Badge
        bg="danger-subtle"
        text="danger"
        className="border border-danger-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-circle-x"></i>Absent
      </Badge>
    );
  }
  if (s === 'late' || s === '2') {
    return (
      <Badge
        bg="warning-subtle"
        className="text-warning-emphasis border border-warning-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-clock"></i>Late
      </Badge>
    );
  }
  if (s === 'halfday' || s === 'half_day' || s === '3') {
    return (
      <Badge
        bg="info-subtle"
        className="text-info-emphasis border border-info-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-hourglass-empty"></i>Half Day
      </Badge>
    );
  }
  return (
    <Badge
      bg="secondary-subtle"
      className="text-secondary-emphasis border border-secondary-subtle d-inline-flex align-items-center gap-1 fw-medium"
    >
      <i className="ti ti-minus"></i>Not Marked
    </Badge>
  );
};

const getSourceBadge = (source) => {
  const s = String(source || '').toLowerCase().trim();
  if (s === 'app') {
    return (
      <Badge
        bg="success-subtle"
        text="success"
        className="border border-success-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-device-mobile"></i>App
      </Badge>
    );
  }
  if (s === 'machine') {
    return (
      <Badge
        bg="info-subtle"
        className="text-info-emphasis border border-info-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-fingerprint"></i>Machine
      </Badge>
    );
  }
  if (s === 'admin') {
    return (
      <Badge
        bg="secondary-subtle"
        className="text-secondary-emphasis border border-secondary-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-user-shield"></i>Admin
      </Badge>
    );
  }
  if (s === 'qr') {
    return (
      <Badge
        bg="primary-subtle"
        text="primary"
        className="border border-primary-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-qrcode"></i>QR
      </Badge>
    );
  }
  if (s) {
    return (
      <Badge
        bg="secondary-subtle"
        className="text-secondary-emphasis border border-secondary-subtle text-capitalize fw-medium"
      >
        {s}
      </Badge>
    );
  }
  return <span className="text-muted">—</span>;
};

const StaffAttendanceList = () => {
  const todayStr = new Date().toISOString().split('T')[0];
  const [targetDate, setTargetDate] = useState(todayStr);
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(false);

  // Server-level Pagination & Search states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [search, setSearch] = useState('');
  const [checkOutTarget, setCheckOutTarget] = useState(null);

  const loadAttendance = useCallback(
    async (targetPage = currentPage, targetLimit = pageSize, targetSearch = search) => {
      try {
        setLoading(true);
        const res = await fetchStaffAttendanceListApi({
          date: targetDate,
          page: targetPage,
          limit: targetLimit,
          search: targetSearch,
        });

        const list = res?.data?.staffs || [];
        setStaffList(list);

        if (res?.data?.pagination) {
          setTotalRecords(res.data.pagination.total || 0);
          setTotalPages(res.data.pagination.totalPages || 1);
          setCurrentPage(res.data.pagination.page || 1);
        } else {
          setTotalRecords(list.length);
          setTotalPages(1);
        }
      } catch (err) {
        toast.error('Failed to load staff attendance list.');
      } finally {
        setLoading(false);
      }
    },
    [targetDate, currentPage, pageSize, search]
  );

  useEffect(() => {
    loadAttendance(1, pageSize, search);

    const handleBranchChange = () => {
      loadAttendance(1, pageSize, search);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [targetDate, loadAttendance, pageSize, search]);

  const handleSearchChange = (val) => {
    setSearch(val);
    setCurrentPage(1);
    loadAttendance(1, pageSize, val);
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
    loadAttendance(page, pageSize, search);
  };

  const handlePageSizeChange = (size) => {
    setPageSize(size);
    setCurrentPage(1);
    loadAttendance(1, size, search);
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
        accessorKey: 'staff_code',
        header: 'Staff ID',
        sortable: true,
        cell: ({ value, row }) => (
          <span className="fw-semibold text-primary">
            {value || `STF${row.staff_id || row.user_id || ''}`}
          </span>
        ),
      },
      {
        accessorKey: 'full_name',
        header: 'Name',
        sortable: true,
        cell: ({ value, row }) => (
          <div className="d-flex align-items-center">
            <Avatar
              src={row.picture}
              name={value}
              size={32}
              rounded={true}
              className="me-2 flex-shrink-0"
            />
            <span className="fw-medium text-dark">{value}</span>
          </div>
        ),
      },
      {
        accessorKey: 'role_name',
        header: 'Role',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border fw-medium">
            {value || '—'}
          </Badge>
        ),
      },
      {
        accessorKey: 'attendance',
        header: 'Attendance',
        width: '140px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => getAttendanceBadge(value),
      },
      {
        accessorKey: 'check_in_time',
        header: 'Check-in Time',
        width: '125px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => (
          <span className="text-dark small">{formatAttendanceTime(value) || '—'}</span>
        ),
      },
      {
        accessorKey: 'check_out_time',
        header: 'Check-out Time',
        width: '130px',
        align: 'center',
        sortable: true,
        cell: ({ value, row }) => {
          const isPresentLike = [1, 2, 3].includes(Number(row.attendance));
          if (!value) {
            return isPresentLike ? (
              <Button
                variant="outline-warning"
                size="sm"
                className="py-0 px-2"
                onClick={() => setCheckOutTarget(row)}
                title="Record manual check-out"
              >
                <i className="ti ti-logout me-1"></i>Check Out
              </Button>
            ) : (
              <span className="text-muted small">—</span>
            );
          }
          return (
            <span
              className="text-dark small"
              title={row.check_out_source ? `Check-out via ${row.check_out_source}` : undefined}
            >
              {formatAttendanceTime(value)}
            </span>
          );
        },
      },
      {
        accessorKey: 'working_minutes',
        header: 'Duration',
        width: '95px',
        align: 'center',
        cell: ({ value, row }) => {
          const formatted = formatWorkingDuration(row.check_in_time, row.check_out_time, value);
          return <span className="text-dark small fw-medium">{formatted || '—'}</span>;
        },
      },
      {
        accessorKey: 'source',
        header: 'Source',
        width: '110px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => getSourceBadge(value),
      },
    ],
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Staff Attendance</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <li className="breadcrumb-item">Attendance</li>
            <Breadcrumb.Item active>Staff Attendance</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              onClick={() => loadAttendance(1, pageSize, search)}
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>

            <Button
              as={Link}
              to="/admin/attendance/staff/add"
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-plus me-1"></i>Add
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Date Filter Bar */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col md={3} sm={6}>
              <Form.Group controlId="staffAttendanceDate">
                <Form.Label className="fw-semibold small mb-1">Attendance Date</Form.Label>
                <Form.Control
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Main DataTable */}
      <DataTable
        title="Staff Attendance Sheet"
        columns={columns}
        data={staffList}
        loading={loading}
        pagination={{
          page: currentPage,
          limit: pageSize,
          total: totalRecords,
          totalPages: totalPages,
          onPageChange: handlePageChange,
          onLimitChange: handlePageSizeChange,
        }}
        searchValue={search}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Search staff by name or code..."
        emptyMessage={`No staff attendance records found for ${targetDate}.`}
      />

      <ManualCheckOutModal
        show={Boolean(checkOutTarget)}
        onHide={() => setCheckOutTarget(null)}
        entityType="staff"
        record={checkOutTarget}
        date={targetDate}
        onSuccess={() => loadAttendance(currentPage, pageSize, search)}
      />
    </div>
  );
};

export default StaffAttendanceList;
