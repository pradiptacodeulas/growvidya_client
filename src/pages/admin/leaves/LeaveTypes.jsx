import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Breadcrumb, Button, Col, Row, Spinner } from 'react-bootstrap';
import {
  fetchLeaveTypesApi,
  deleteLeaveTypeApi,
} from '../../../api/adminLeave.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { confirmAction } from '../../../utils/confirmModal';
import { encodeParam } from '../../../utils/idHelper';

const LeaveTypes = () => {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const loadTypes = useCallback(async (branchOverride) => {
    try {
      setLoading(true);
      const bId =
        branchOverride !== undefined
          ? branchOverride
          : localStorage.getItem('active_branch_id') || 'all';
      const params = bId && bId !== 'all' ? { branch_id: bId } : {};
      const res = await fetchLeaveTypesApi(params);
      setTypes(res?.data?.types || res?.types || []);
      setSelectedIds([]);
    } catch (err) {
      toast.error('Failed to load leave assigns.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const currentBranch = localStorage.getItem('active_branch_id') || 'all';
    loadTypes(currentBranch);

    const handleBranchChange = (e) => {
      const newBranch = e?.detail?.branchId ?? localStorage.getItem('active_branch_id') ?? 'all';
      loadTypes(newBranch);
    };

    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [loadTypes]);

  const handleDelete = async (id) => {
    const confirmed = await confirmAction({
      title: 'Delete Leave Assignment',
      message: 'Are you sure you want to delete this leave assignment rule?',
      confirmText: 'Yes, Delete',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await deleteLeaveTypeApi(id);
      toast.success('Leave assignment deleted successfully!');
      loadTypes();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete leave assignment.');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const confirmed = await confirmAction({
      title: 'Delete Selected Leave Assignments',
      message: `Are you sure you want to delete ${selectedIds.length} selected leave assignment(s)?`,
      confirmText: 'Yes, Delete All',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      await Promise.all(selectedIds.map((id) => deleteLeaveTypeApi(id)));
      toast.success(`${selectedIds.length} leave assignment(s) deleted successfully.`);
      setSelectedIds([]);
      loadTypes();
    } catch (err) {
      toast.error('Failed to delete some selected leave assignments.');
      loadTypes();
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === types.length && types.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(types.map((t) => t.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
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
        accessorKey: 'role',
        header: 'Category',
        sortable: true,
        width: '110px',
        align: 'center',
        cell: ({ value, row }) => (
          <Badge bg="light" text="dark" className="border fw-semibold">
            {row.role_label ||
              (Number(value) === 2 ? 'Teacher' : Number(value) === 3 ? 'Driver' : 'Staff')}
          </Badge>
        ),
      },
      {
        accessorKey: 'leave_name',
        header: 'Leave Name',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`/admin/leaves/assign/edit/${encodeParam(row.id)}`}
            className="fw-semibold text-primary text-decoration-none"
          >
            {value}
          </Link>
        ),
      },
      {
        accessorKey: 'branch_name',
        header: 'Campus / Branch',
        sortable: true,
        cell: ({ row }) =>
          row.branch_name ? (
            <Badge
              bg="primary-subtle"
              text="primary-emphasis"
              className="border border-primary-subtle d-inline-flex align-items-center"
            >
              <i className="ti ti-building me-1"></i>
              {row.branch_name}
            </Badge>
          ) : (
            <Badge
              bg="secondary-subtle"
              text="secondary-emphasis"
              className="border border-secondary-subtle d-inline-flex align-items-center"
            >
              <i className="ti ti-world me-1"></i>All Campuses
            </Badge>
          ),
      },
      {
        accessorKey: 'is_paid',
        header: 'Pay Type',
        sortable: true,
        width: '110px',
        align: 'center',
        cell: ({ value }) =>
          Number(value) === 0 ? (
            <Badge
              bg="warning-subtle"
              text="warning-emphasis"
              className="border border-warning-subtle fw-semibold"
            >
              Non-Paid
            </Badge>
          ) : (
            <Badge
              bg="success-subtle"
              text="success-emphasis"
              className="border border-success-subtle fw-semibold"
            >
              Paid
            </Badge>
          ),
      },
      {
        accessorKey: 'no_leave',
        header: 'Allowed Days',
        sortable: true,
        width: '120px',
        align: 'center',
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border fw-bold">
            {value || 0}
          </Badge>
        ),
      },
      {
        accessorKey: 'need_document',
        header: 'Doc Required',
        sortable: true,
        width: '120px',
        align: 'center',
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border">
            {Number(value) === 1 ? 'Yes' : 'No'}
          </Badge>
        ),
      },
      {
        accessorKey: 'sort_order',
        header: 'Sort Order',
        sortable: true,
        width: '100px',
        align: 'center',
        cell: ({ value }) => <span className="text-muted">{value || 1}</span>,
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '120px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => {
          const isActive = Number(value) === 1;
          return (
            <Badge
              bg={isActive ? 'success-subtle' : 'danger-subtle'}
              text={isActive ? 'success-emphasis' : 'danger-emphasis'}
              className={`border ${
                isActive ? 'border-success-subtle' : 'border-danger-subtle'
              } d-inline-flex align-items-center`}
            >
              <i className={`ti ${isActive ? 'ti-circle-check' : 'ti-circle-x'} me-1`}></i>
              {isActive ? 'Active' : 'Inactive'}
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
        cell: ({ row }) => (
          <TableActionMenu
            items={[
              {
                label: 'Edit',
                icon: 'ti ti-edit-circle',
                to: `/admin/leaves/assign/edit/${encodeParam(row.id)}`,
              },
              {
                label: 'Delete',
                icon: 'ti ti-trash-x',
                variant: 'danger',
                onClick: () => handleDelete(row.id),
              },
            ]}
          />
        ),
      },
    ],
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Leave Types &amp; Assigns</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Leaves</Breadcrumb.Item>
            <Breadcrumb.Item active>Leave Assign</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          {selectedIds.length > 0 && (
            <Button
              type="button"
              variant="danger"
              className="d-inline-flex align-items-center"
              onClick={handleBulkDelete}
            >
              <i className="ti ti-trash me-1"></i>
              Delete Selected ({selectedIds.length})
            </Button>
          )}

          <Button
            type="button"
            variant="outline-primary"
            onClick={() => loadTypes()}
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
            as={Link}
            to="/admin/leaves/assign/add"
            variant="primary"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-square-rounded-plus me-2"></i>Add Leave Assign
          </Button>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="Leave Types & Quotas"
        subtitle="Manage leave categories and annual day allocations per category."
        columns={columns}
        data={types}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search by leave name or category..."
        emptyMessage="No leave assignments found in the system."
      />
    </div>
  );
};

export default LeaveTypes;
