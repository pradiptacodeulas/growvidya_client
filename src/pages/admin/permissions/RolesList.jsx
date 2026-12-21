import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import { Badge, Button, Modal, Spinner } from 'react-bootstrap';
import adminPermissionApi from '../../../api/adminPermission.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const isSuperAdminRole = (role) => {
  if (!role) return false;
  return Boolean(
    role.is_system_role ||
    String(role.role_name || '').toLowerCase().trim() === 'super admin'
  );
};

const RolesList = () => {
  const user = useSelector((state) => state.auth?.user);
  const isSuperAdmin = Boolean(
    user?.isSuperAdmin || Number(user?.adminType ?? user?.admin_type) === 1
  );
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [branchVersion, setBranchVersion] = useState(0);

  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedRole, setSelectedRole] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const onBranchChanged = () => setBranchVersion((v) => v + 1);
    window.addEventListener('branch_changed', onBranchChanged);
    return () => window.removeEventListener('branch_changed', onBranchChanged);
  }, []);

  useEffect(() => {
    fetchRoles();
  }, [branchVersion]);

  const fetchRoles = async () => {
    try {
      setLoading(true);
      const res = await adminPermissionApi.getAllRoles();
      if (res?.data?.roles) {
        setRoles(res.data.roles);
      }
    } catch (err) {
      console.error('Failed to load roles:', err);
      toast.error(err.message || 'Failed to load roles list');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClick = (role) => {
    if (isSuperAdminRole(role)) {
      toast.warning('The Super Admin role is system-protected and cannot be deleted.');
      return;
    }
    setSelectedRole(role);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!selectedRole) return;
    try {
      setIsDeleting(true);
      await adminPermissionApi.deleteRole(selectedRole.id);
      toast.success('Role deleted successfully');
      setShowDeleteModal(false);
      setSelectedRole(null);
      fetchRoles();
    } catch (err) {
      console.error('Failed to delete role:', err);
      toast.error(err.message || 'Failed to delete role');
    } finally {
      setIsDeleting(false);
    }
  };


  const handleExportCSV = () => {
    if (roles.length === 0) return toast.info('No roles to export');
    let csv = 'Sl No.,Role Name,Users Count,Created Date\n';
    roles.forEach((r, idx) => {
      csv += `"${idx + 1}","${r.role_name || ''}","${r.user_count || 0}","${r.created_on ? new Date(r.created_on).toLocaleDateString() : ''}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Roles_List_${new Date().toISOString().split('T')[0]}.csv`;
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
        accessorKey: 'role_name',
        header: 'Role Name',
        sortable: true,
        cell: ({ value, row }) => {
          const isSystem = isSuperAdminRole(row);
          return (
            <div className="d-flex align-items-center">
              <Link
                to={`/admin/roles-permissions/edit/${encodeParam(row.id)}`}
                className="fw-semibold text-primary text-decoration-none me-2"
              >
                {value}
              </Link>
              {isSystem && (
                <Badge bg="warning-subtle" text="warning-emphasis" className="border border-warning-subtle me-2 d-inline-flex align-items-center">
                  <i className="ti ti-lock me-1"></i>System Role
                </Badge>
              )}
              {row.user_count !== undefined && (
                <Badge bg="info-subtle" text="info-emphasis" className="border border-info-subtle">
                  {row.user_count} {row.user_count === 1 ? 'user' : 'users'}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'created_on',
        header: 'Created On',
        sortable: true,
        cell: ({ value }) => (
          <span className="text-muted small">
            {value
              ? new Date(value).toLocaleDateString('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })
              : 'N/A'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Action',
        width: '90px',
        align: 'center',
        sortable: false,
        cell: ({ row }) => {
          const isSystem = isSuperAdminRole(row);
          const canEditRole = isSuperAdmin && !isSystem;
          const actionItems = [
            {
              label: canEditRole ? 'Edit Permissions' : 'View Permissions',
              icon: canEditRole ? 'ti ti-edit-circle text-primary' : 'ti ti-eye text-primary',
              to: `/admin/roles-permissions/edit/${encodeParam(row.id)}`,
            },
          ];

          if (canEditRole) {
            actionItems.push({
              label: 'Delete',
              icon: 'ti ti-trash-x',
              variant: 'danger',
              onClick: () => handleDeleteClick(row),
            });
          }

          return <TableActionMenu items={actionItems} />;
        },
      },
    ],
    [isSuperAdmin]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-4">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Roles &amp; Permissions</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">User Management</li>
              <li className="breadcrumb-item active" aria-current="page">
                Roles &amp; Permissions
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            onClick={fetchRoles}
            title="Refresh"
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>

          <TableActionMenu
            trigger={
              <Button as="span" variant="light" className="border fw-medium d-inline-flex align-items-center">
                <i className="ti ti-file-export me-2"></i>Export
              </Button>
            }
            items={[
              {
                label: 'Export as Excel',
                icon: 'ti ti-file-type-xls text-success',
                onClick: handleExportCSV,
              },
            ]}
          />

          {isSuperAdmin && (
            <Button
              as={Link}
              to="/admin/roles-permissions/add"
              variant="primary"
              className="d-flex align-items-center"
            >
              <i className="ti ti-plus me-1"></i>Add
            </Button>
          )}
        </div>
      </div>

      {/* Main DataTable */}
      <DataTable
        title="Role Access Profiles"
        columns={columns}
        data={roles}
        loading={loading}
        searchPlaceholder="Search roles..."
        emptyMessage="No roles found matching your criteria."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={showDeleteModal}
        onHide={() => {
          if (!isDeleting) setShowDeleteModal(false);
        }}
        centered
      >
        <Modal.Header closeButton={!isDeleting} className="border-0 pb-0">
          <Modal.Title as="h5" className="fw-bold">
            Delete Role
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-3">
          <div className="text-danger mb-3">
            <i className="ti ti-trash-x fs-1"></i>
          </div>
          <p className="text-muted mb-0">
            Are you sure you want to delete role <strong>{selectedRole?.role_name}</strong>? This action cannot be undone.
          </p>
        </Modal.Body>
        <Modal.Footer className="border-0 justify-content-center gap-2 pt-0 pb-4">
          <Button
            type="button"
            variant="outline-secondary"
            className="px-4"
            onClick={() => setShowDeleteModal(false)}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            className="px-4"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Spinner animation="border" size="sm" className="me-1" />
                Deleting...
              </>
            ) : (
              'Delete'
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default RolesList;
