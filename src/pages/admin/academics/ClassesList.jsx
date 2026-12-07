import React, { useEffect, useState, useMemo } from 'react';
import { confirmAction } from '../../../utils/confirmModal';
import { Link } from 'react-router-dom';
import { Badge, Button, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import adminAcademicApi from '../../../api/adminAcademic.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';
import usePermission from '../../../hooks/usePermission';

const ClassesList = () => {
  const { can } = usePermission();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    fetchClasses();
  }, []);

  const fetchClasses = async () => {
    try {
      setLoading(true);
      const clsRes = await adminAcademicApi.fetchClassesApi().catch(() => ({ data: [] }));
      setClasses(Array.isArray(clsRes?.data) ? clsRes.data : []);
    } catch (err) {
      toast.error('Failed to load classes.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!(await confirmAction({ title: 'Delete Class', message: 'Are you sure you want to delete this Class?', confirmText: 'Yes, Delete', variant: 'danger' }))) return;
    try {
      await adminAcademicApi.deleteClassApi(id);
      toast.success('Class deleted successfully.');
      fetchClasses();
    } catch (err) {
      toast.error(err.message || 'Failed to delete Class.');
    }
  };

  // Selection handlers
  const handleSelectAll = () => {
    if (selectedIds.length === classes.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(classes.map((r) => r.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };



  // Define Columns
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
        accessorKey: 'shift_name',
        header: 'Shift',
        sortable: true,
        cell: ({ value }) => (
          <span className="fw-medium text-dark">{value || 'Default Shift'}</span>
        ),
      },
      {
        accessorKey: 'class_name',
        header: 'Class Name',
        sortable: true,
        cell: ({ value, row }) => (
          can('academic/classes', 'edit') ? (
            <Link
              to={`/admin/academics/classes/edit/${encodeParam(row.id)}`}
              className="fw-semibold text-primary text-decoration-none"
            >
              {value}
            </Link>
          ) : (
            <span className="fw-semibold text-dark">{value}</span>
          )
        ),
      },
      {
        accessorKey: 'sort_order',
        header: 'Sort Order',
        width: '120px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border">
            {value ?? 0}
          </Badge>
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
              can('academic/classes', 'edit') && {
                label: 'Edit',
                icon: 'ti ti-edit-circle',
                to: `/admin/academics/classes/edit/${encodeParam(row.id)}`,
              },
              can('academic/classes', 'delete') && {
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
    [can]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-4">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Class List</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Class</li>
              <li className="breadcrumb-item active" aria-current="page">
                All Class
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button variant="outline-primary" onClick={fetchClasses} disabled={loading} title="Refresh">
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>

          {can('academic/classes', 'add') && (
            <Link
              to="/admin/academics/classes/add"
              className="btn btn-primary d-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Class
            </Link>
          )}
        </div>
      </div>

      {/* Main DataTable */}
      <DataTable
        title="All Classes"
        subtitle="Manage all active and inactive classes and assignments."
        columns={columns}
        data={classes}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search by class or shift name..."
        emptyMessage="No classes found in the system."
      />
    </div>
  );
};

export default ClassesList;
