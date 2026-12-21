import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Modal, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import adminAcademicApi, { deleteDayApi } from '../../../api/adminAcademic.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';

const DaysList = () => {
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [dayToDelete, setDayToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchDays();
    const handleBranchChange = () => fetchDays();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, []);

  const fetchDays = async () => {
    try {
      setLoading(true);
      const activeBranchId = parsePositiveBranchId(localStorage.getItem('active_branch_id'));
      const res = await adminAcademicApi.fetchDaysApi(
        activeBranchId ? { branch_id: activeBranchId } : {}
      );
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setDays(list);
    } catch {
      toast.error('Failed to load days.');
    } finally {
      setLoading(false);
    }
  };



  const confirmDelete = (day) => {
    setDayToDelete(day);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!dayToDelete) return;
    try {
      setDeleting(true);
      await deleteDayApi(dayToDelete.id);
      toast.success(`Day ${dayToDelete.day_name} deleted successfully.`);
      setDeleteModalOpen(false);
      setDayToDelete(null);
      fetchDays();
    } catch (err) {
      toast.error(err.message || 'Failed to delete day.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'index',
        header: 'Sl No.',
        width: '80px',
        align: 'center',
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'day_name',
        header: 'Day Name',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`/admin/academics/days/edit/${encodeParam(row.id)}`}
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
        cell: ({ row }) => (
          row.branch_name ? (
            <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
              <i className="ti ti-building me-1"></i>{row.branch_name}
            </Badge>
          ) : (
            <span className="text-muted">—</span>
          )
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '120px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => {
          const isActive = value === 1 || value === '1' || value === true;
          return (
            <Badge
              bg={isActive ? 'success-subtle' : 'danger-subtle'}
              text={isActive ? 'success-emphasis' : 'danger-emphasis'}
              className={`border ${isActive ? 'border-success-subtle' : 'border-danger-subtle'}`}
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
                to: `/admin/academics/days/edit/${encodeParam(row.id)}`,
              },
              {
                label: 'Delete',
                icon: 'ti ti-trash-x',
                variant: 'danger',
                onClick: () => confirmDelete(row),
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
      <div className="d-md-flex d-block align-items-center justify-content-between mb-4">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Days List</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Academic</li>
              <li className="breadcrumb-item active" aria-current="page">
                All Days
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button variant="outline-primary" onClick={fetchDays} disabled={loading} title="Refresh">
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>

          <Link
            to="/admin/academics/days/add"
            className="btn btn-primary d-flex align-items-center"
          >
            <i className="ti ti-plus me-1"></i>Add
          </Link>
        </div>
      </div>

      {/* Main DataTable */}
      <DataTable
        title="All Days"
        columns={columns}
        data={days}
        loading={loading}
        searchPlaceholder="Search by day name..."
        emptyMessage="No days configured in the system."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModalOpen}
        onHide={() => !deleting && setDeleteModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Day</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{dayToDelete?.day_name}</strong>? This action
          cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteModalOpen(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default DaysList;
