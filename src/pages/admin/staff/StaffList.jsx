import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Breadcrumb,
  Button,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import {
  fetchStaffApi,
  deleteStaffApi,
  downloadUserTemplateApi,
  uploadUsersCsvApi,
  downloadFailedUsersCsvApi,
} from '../../../api/adminStaff.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import Avatar from '../../../components/common/Avatar';
import AppSelect from '../../../components/common/AppSelect';
import { useBranch } from '../../../context/BranchContext';
import { encodeParam } from '../../../utils/idHelper';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';

const StaffList = () => {
  const {
    branches,
    activeBranchId,
    activeBranchName,
    isMultiBranch,
    isSuperAdmin,
  } = useBranch();
  const showCampusFilter = isSuperAdmin && isMultiBranch;

  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [search, setSearch] = useState('');
  const [branchFilterOverride, setBranchFilterOverride] = useState(null);
  const [pageLimit, setPageLimit] = useState(10);

  const effectiveBranchFilter = showCampusFilter
    ? (branchFilterOverride ?? (activeBranchId ? String(activeBranchId) : 'all'))
    : '';

  // Pagination
  const [pagination, setPagination] = useState({ page: 1, limit: 10, totalPages: 1, total: 0 });

  // Delete Modal State
  const [deleteModal, setDeleteModal] = useState({ show: false, id: null, name: '' });

  // Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [downloadingFailed, setDownloadingFailed] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const loadStaff = useCallback(
    async (
      targetPage = 1,
      targetLimit = pageLimit,
      targetSearch = search,
      targetBranchFilter = effectiveBranchFilter
    ) => {
      try {
        setLoading(true);
        const params = {
          page: targetPage,
          limit: targetLimit,
          search: targetSearch,
        };
        if (showCampusFilter && targetBranchFilter) {
          params.branch_id = targetBranchFilter;
        }
        const res = await fetchStaffApi(params);

        if (res && res.data && res.data.staff) {
          setStaffList(res.data.staff);
          setPagination({
            page: res.data.pagination.page,
            limit: res.data.pagination.limit,
            totalPages: res.data.pagination.totalPages,
            total: res.data.pagination.total,
          });
        }
      } catch (err) {
        console.error('Failed to load staff list:', err);
        toast.error('Failed to load staff list');
      } finally {
        setLoading(false);
      }
    },
    [pageLimit, search, effectiveBranchFilter, showCampusFilter]
  );

  useEffect(() => {
    const handler = setTimeout(() => {
      loadStaff(1, pageLimit, search, effectiveBranchFilter);
    }, 300);
    return () => clearTimeout(handler);
  }, [search, pageLimit, effectiveBranchFilter, loadStaff]);

  useEffect(() => {
    const handleBranchChange = () => {
      if (showCampusFilter) {
        setBranchFilterOverride(null);
      } else {
        loadStaff(1, pageLimit, search, '');
      }
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [showCampusFilter, pageLimit, search, loadStaff]);

  const handlePageChange = (page) => {
    loadStaff(page, pageLimit, search, effectiveBranchFilter);
  };

  const handleLimitChange = (limit) => {
    setPageLimit(limit);
  };

  const campusFilterOptions = useMemo(
    () => [
      { value: 'all', label: 'All Campuses' },
      ...(branches || []).map((b) => ({
        value: String(b.id),
        label: b.branch_name,
      })),
    ],
    [branches]
  );

  const selectedCampusName = useMemo(() => {
    if (!showCampusFilter || effectiveBranchFilter === 'all') return '';
    const matched = (branches || []).find(
      (b) => String(b.id) === String(effectiveBranchFilter)
    );
    return matched?.branch_name || activeBranchName || '';
  }, [showCampusFilter, effectiveBranchFilter, branches, activeBranchName]);

  const emptyMessage = useMemo(() => {
    if (search.trim()) {
      return 'No users found matching your search.';
    }
    if (showCampusFilter) {
      if (effectiveBranchFilter === 'all') {
        return 'No users registered across any campus.';
      }
      if (selectedCampusName) {
        return `No users assigned to ${selectedCampusName}. Switch campus or select 'All Campuses' to view users in other branches.`;
      }
      return "No users assigned to this campus. Switch campus or select 'All Campuses' to view users in other branches.";
    }
    return 'No users registered in the system.';
  }, [search, showCampusFilter, effectiveBranchFilter, selectedCampusName]);

  const handleDeleteClick = (id, name) => {
    setDeleteModal({ show: true, id, name });
  };

  const confirmDelete = async () => {
    if (!deleteModal.id) return;
    try {
      await deleteStaffApi(deleteModal.id);
      toast.success('Staff user deleted successfully');
      setDeleteModal({ show: false, id: null, name: '' });
      loadStaff(pagination.page, pageLimit, search, effectiveBranchFilter);
    } catch (err) {
      console.error('Failed to delete staff:', err);
      toast.error(err.response?.data?.message || 'Failed to delete staff member');
    }
  };


  const handleExportCSV = () => {
    if (staffList.length === 0) return toast.info('No staff to export');
    let csv = 'Sl No.,Name,Email,Phone,Role,Status\n';
    staffList.forEach((u, idx) => {
      const roleText = Number(u.admin_type) === 1 ? 'Super Admin' : (u.role_name || 'Staff');
      csv += `"${idx + 1}","${u.first_name} ${u.last_name || ''}","${u.email || ''}","${u.phone || ''}","${roleText}","${u.status === 1 ? 'Active' : 'Inactive'}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Staff_Users_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenImportModal = () => {
    setImportFile(null);
    setImportResult(null);
    setShowImportModal(true);
  };

  const handleDownloadTemplate = async () => {
    try {
      setDownloadingTemplate(true);
      const blob = await downloadUserTemplateApi();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'user_bulk_upload_template.xlsx';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Template downloaded successfully');
    } catch (err) {
      console.error('Failed to download template:', err);
      toast.error('Failed to download template');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleUploadCsv = async (e) => {
    e.preventDefault();
    if (!importFile) {
      return toast.warning('Please select an Excel or CSV file to upload');
    }

    try {
      setImporting(true);
      setImportResult(null);
      const formData = new FormData();
      formData.append('file', importFile);

      const activeBranchId = parsePositiveBranchId(localStorage.getItem('active_branch_id'));
      if (activeBranchId) {
        formData.append('branch_id', String(activeBranchId));
      }

      const res = await uploadUsersCsvApi(formData);
      const data = res?.data || {};
      setImportResult(data);

      if (Number(data.successfully_uploaded) > 0) {
        toast.success(res?.message || `${data.successfully_uploaded} user(s) imported successfully`);
        loadStaff(1, pageLimit, search, effectiveBranchFilter);
      } else {
        toast.warning(res?.message || 'Upload completed with failed records');
      }
    } catch (err) {
      console.error('Failed to upload users file:', err);
      toast.error(err.response?.data?.message || 'Failed to upload file');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadFailedCsv = async () => {
    try {
      setDownloadingFailed(true);
      const blob = await downloadFailedUsersCsvApi(importResult?.failed_batch_id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'failed_users_records.csv';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Failed records CSV downloaded');
    } catch (err) {
      console.error('Failed to download failed records CSV:', err);
      toast.error('Failed to download failed records CSV');
    } finally {
      setDownloadingFailed(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'index',
        header: 'Sl No.',
        width: '70px',
        align: 'center',
        sortable: false,
        cell: ({ index }) => (
          <span className="text-muted fw-medium">
            {index + 1}
          </span>
        ),
      },
      {
        accessorKey: 'first_name',
        header: 'Name',
        sortable: false,
        cell: ({ row }) => {
          const fullName = `${row.first_name || ''} ${row.last_name || ''}`.trim() || 'User';
          return (
            <div className="d-flex align-items-center gap-2">
              <Avatar
                src={row.picture}
                name={fullName}
                size={34}
                className="flex-shrink-0"
              />
              <Link
                to={`/admin/users/${encodeParam(row.id)}`}
                className="fw-semibold text-primary text-decoration-none"
                title="View User Details"
              >
                {fullName}
              </Link>
            </div>
          );
        },
      },
      {
        accessorKey: 'email',
        header: 'Email',
        sortable: false,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'phone',
        header: 'Phone Number',
        sortable: false,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'role_name',
        header: 'Role',
        sortable: false,
        cell: ({ row }) => {
          const roleText =
            Number(row.admin_type) === 1 ? 'Super Admin' : row.role_name || 'Staff';
          return (
            <Badge bg="light" text="dark" className="border fw-medium px-2 py-1">
              {roleText}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'branch_name',
        header: 'Campus / Branch',
        sortable: false,
        cell: ({ row }) =>
          row.branch_name ? (
            <Badge
              bg="primary-subtle"
              className="text-primary border border-primary-subtle px-2 py-1 fw-medium"
            >
              <i className="ti ti-building me-1"></i>
              {row.branch_name}
            </Badge>
          ) : (
            <span className="text-muted small">Main Campus</span>
          ),
      },
      {
        accessorKey: 'blood_group_name',
        header: 'Blood Group',
        sortable: false,
        width: '120px',
        align: 'center',
        cell: ({ value }) =>
          value ? (
            <Badge
              bg="danger-subtle"
              className="text-danger border border-danger-subtle px-2 py-1 fw-semibold"
            >
              {value}
            </Badge>
          ) : (
            <span className="text-muted">—</span>
          ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '120px',
        align: 'center',
        sortable: false,
        cell: ({ value }) => {
          const isActive = Number(value) === 1;
          return (
            <Badge
              bg={isActive ? 'success-subtle' : 'danger-subtle'}
              className={`${
                isActive
                  ? 'text-success border-success-subtle'
                  : 'text-danger border-danger-subtle'
              } border d-inline-flex align-items-center px-2 py-1`}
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
        cell: ({ row }) => {
          const menuItems = [
            {
              label: 'View',
              icon: 'ti ti-eye text-info',
              to: `/admin/users/${encodeParam(row.id)}`,
            },
            {
              label: 'Edit',
              icon: 'ti ti-edit-circle text-primary',
              to: `/admin/users/edit/${encodeParam(row.id)}`,
            },
            {
              label: 'Delete',
              icon: 'ti ti-trash-x',
              variant: 'danger',
              onClick: () =>
                handleDeleteClick(row.id, `${row.first_name} ${row.last_name || ''}`),
            },
          ];

          return <TableActionMenu items={menuItems} />;
        },
      },
    ],
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Users List</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span" className="text-muted">
              User Management
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Users</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => loadStaff(1, pageLimit, search, effectiveBranchFilter)}
            title="Refresh"
          >
            <i className="ti ti-refresh"></i>
          </Button>

          <Button
            type="button"
            variant="outline-secondary"
            className="d-inline-flex align-items-center"
            onClick={handleExportCSV}
          >
            <i className="ti ti-file-export me-2"></i>Export
          </Button>

          <Button
            type="button"
            variant="outline-secondary"
            className="d-inline-flex align-items-center"
            onClick={handleOpenImportModal}
          >
            <i className="ti ti-file-import me-2"></i>Import
          </Button>

          <Button
            as={Link}
            to="/admin/users/add"
            variant="primary"
            className="d-inline-flex align-items-center"
          >
            <i className="ti ti-plus me-1"></i>Add
          </Button>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="All Users"
        columns={columns}
        data={staffList}
        loading={loading}
        selectable={false}
        pagination={{
          page: pagination.page,
          limit: pagination.limit,
          total: pagination.total,
          totalPages: pagination.totalPages,
          onPageChange: handlePageChange,
          onLimitChange: handleLimitChange,
        }}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search users by name, email, or role..."
        headerActions={
          showCampusFilter ? (
            <AppSelect
              aria-label="Filter by campus"
              options={campusFilterOptions}
              value={
                campusFilterOptions.find(
                  (opt) => String(opt.value) === String(effectiveBranchFilter)
                ) || campusFilterOptions[0]
              }
              onChange={(opt) => setBranchFilterOverride(opt ? String(opt.value) : 'all')}
              isClearable={false}
              isSearchable={false}
              styles={{ container: (base) => ({ ...base, minWidth: 210 }) }}
            />
          ) : null
        }
        emptyMessage={emptyMessage}
      />

      {/* Delete User Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() => setDeleteModal({ show: false, id: null, name: '' })}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5">Delete User</Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-4">
          <div className="text-danger mb-3">
            <i className="ti ti-trash-x fs-1"></i>
          </div>
          <h5 className="mb-2">Delete User</h5>
          <p className="text-muted mb-0">
            Are you sure you want to delete <strong>{deleteModal.name}</strong>? This action cannot be undone.
          </p>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, name: '' })}
          >
            Cancel
          </Button>
          <Button type="button" variant="danger" onClick={confirmDelete}>
            Delete
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Import Users Modal */}
      <Modal
        show={showImportModal}
        onHide={() => setShowImportModal(false)}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Import Users
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleUploadCsv}>
          <Modal.Body className="p-4">
            <div className="d-flex align-items-center justify-content-between gap-3 bg-light border p-3 rounded-2 mb-3">
              <div>
                <h6 className="mb-1 fw-semibold">Download Sample Template</h6>
                <p className="text-muted small mb-0">
                  Download the Excel template to see required columns.
                </p>
              </div>
              <Button
                type="button"
                variant="outline-primary"
                size="sm"
                className="d-inline-flex align-items-center flex-shrink-0 text-nowrap"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
              >
                <i className="ti ti-download me-1"></i>
                {downloadingTemplate ? 'Downloading...' : 'Download Template'}
              </Button>
            </div>

            <div className="mb-2">
              <Form.Label className="fw-semibold">
                Upload Excel / CSV File <span className="text-danger">*</span>
              </Form.Label>
              <label
                htmlFor="import-users-file-input"
                className="d-flex flex-column align-items-center justify-content-center border rounded-2 p-4 text-center bg-light w-100 mb-0"
                style={{ borderStyle: 'dashed', cursor: 'pointer' }}
              >
                <i className="ti ti-cloud-upload fs-2 text-primary mb-2"></i>
                {importFile ? (
                  <div>
                    <span className="fw-semibold text-dark d-block">{importFile.name}</span>
                    <span className="text-muted small">
                      {(importFile.size / 1024).toFixed(1)} KB — Click to change file
                    </span>
                  </div>
                ) : (
                  <div>
                    <span className="fw-semibold text-dark d-block">
                      Click to choose a file
                    </span>
                    <span className="text-muted small">
                      Supports .xlsx, .xls, or .csv files
                    </span>
                  </div>
                )}
                <input
                  id="import-users-file-input"
                  type="file"
                  className="d-none"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            {importResult && (
              <div className="border rounded-2 p-3 bg-light mt-3">
                <div className="d-flex justify-content-around text-center">
                  <div>
                    <span className="text-muted small d-block">Total</span>
                    <strong className="fs-6">{importResult.total_users ?? 0}</strong>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Uploaded</span>
                    <strong className="text-success fs-6">
                      {importResult.successfully_uploaded ?? 0}
                    </strong>
                  </div>
                  <div>
                    <span className="text-muted small d-block">Failed</span>
                    <strong className="text-danger fs-6">
                      {importResult.remaining_failed ?? 0}
                    </strong>
                  </div>
                </div>

                {Number(importResult.remaining_failed) > 0 && (
                  <div className="text-end mt-3 pt-2 border-top">
                    <Button
                      type="button"
                      variant="outline-danger"
                      size="sm"
                      className="d-inline-flex align-items-center text-nowrap"
                      onClick={handleDownloadFailedCsv}
                      disabled={downloadingFailed}
                    >
                      <i className="ti ti-file-alert me-1"></i>
                      {downloadingFailed ? 'Downloading...' : 'Download Failed CSV'}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowImportModal(false)}
            >
              Close
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={importing || !importFile}
            >
              {importing && <Spinner animation="border" size="sm" className="me-2" />}
              {importing ? 'Uploading...' : 'Upload & Import'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default StaffList;
