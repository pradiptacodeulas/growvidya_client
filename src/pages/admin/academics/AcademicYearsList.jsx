import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import adminAcademicApi, { deleteAcademicYearApi, updateAcademicYearApi } from '../../../api/adminAcademic.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const AcademicYearsList = () => {
  const [years, setYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [updatingCurrentId, setUpdatingCurrentId] = useState(null);

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [yearToDelete, setYearToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchYears();
    const handleBranchChange = () => {
      fetchYears();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, []);

  const fetchYears = async () => {
    try {
      setLoading(true);
      const res = await adminAcademicApi.fetchAcademicYearsApi();
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setYears(list);
    } catch (err) {
      toast.error('Failed to load academic years.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleCurrent = async (row) => {
    const isCurr =
      Number(row?.is_current) === 1 ||
      row?.is_current === true ||
      row?.is_current === '1' ||
      row?.isCurrent;

    if (isCurr) {
      toast.warning(
        'At least one academic year must remain marked as current. Please select another academic year to set as current.'
      );
      return;
    }

    try {
      setUpdatingCurrentId(row.id);
      const cleanYearName =
        row.raw_academic_year ||
        String(row.academic_year || '').replace(/\s*\(current\)\s*$/i, '').trim();

      await updateAcademicYearApi(row.id, {
        academic_year: cleanYearName,
        start_date: row.start_date ? String(row.start_date).split('T')[0] : '',
        end_date: row.end_date ? String(row.end_date).split('T')[0] : '',
        status: row.status === 2 || row.status === 0 ? 2 : 1,
        is_current: 1,
        ...(row.branch_id ? { branch_id: row.branch_id } : {}),
      });
      toast.success(`"${cleanYearName}" is now set as the current academic year.`);
      await fetchYears();
    } catch (err) {
      toast.error(err.message || 'Failed to update current academic year.');
    } finally {
      setUpdatingCurrentId(null);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === years.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(years.map((y) => y.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const confirmDelete = (year) => {
    if (Number(year?.is_current) === 1 || year?.is_current === true || year?.is_current === '1' || year?.isCurrent) {
      toast.warning('Current academic year cannot be deleted.');
      return;
    }
    setYearToDelete(year);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!yearToDelete) return;
    if (Number(yearToDelete?.is_current) === 1 || yearToDelete?.is_current === true || yearToDelete?.is_current === '1' || yearToDelete?.isCurrent) {
      toast.warning('Current academic year cannot be deleted.');
      setDeleteModalOpen(false);
      setYearToDelete(null);
      return;
    }
    try {
      setDeleting(true);
      await deleteAcademicYearApi(yearToDelete.id);
      toast.success(`Academic Year ${yearToDelete.academic_year} deleted successfully.`);
      setDeleteModalOpen(false);
      setYearToDelete(null);
      fetchYears();
    } catch (err) {
      toast.error(err.message || 'Failed to delete academic year.');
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
        accessorKey: 'academic_year',
        header: 'Academic Year',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`/admin/academics/academic-years/edit/${encodeParam(row.id)}`}
            className="fw-semibold text-primary text-decoration-none"
          >
            {value}
          </Link>
        ),
      },
      {
        accessorKey: 'start_date',
        header: 'Start Date',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || 'N/A'}</span>,
      },
      {
        accessorKey: 'end_date',
        header: 'End Date',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || 'N/A'}</span>,
      },
      {
        accessorKey: 'is_current',
        header: 'Current Session',
        width: '160px',
        align: 'center',
        sortable: true,
        cell: ({ value, row }) => {
          const isCurr = Number(value) === 1;
          const isUpdating = updatingCurrentId === row.id;
          return (
            <div className="d-inline-flex align-items-center justify-content-center gap-2">
              <input
                type="checkbox"
                className="form-check-input mt-0"
                style={{ cursor: 'pointer' }}
                checked={isCurr}
                disabled={isUpdating}
                title={
                  isCurr
                    ? 'Current academic year (select another academic year to change)'
                    : 'Set as current academic year'
                }
                onChange={() => handleToggleCurrent(row)}
              />
              <Badge
                bg={isCurr ? 'info-subtle' : 'secondary-subtle'}
                text={isCurr ? 'info-emphasis' : 'secondary-emphasis'}
                className={`border ${isCurr ? 'border-info-subtle' : 'border-secondary-subtle'}`}
              >
                <i className={`ti ${isCurr ? 'ti-check' : 'ti-minus'} me-1`}></i>
                {isCurr ? 'Yes' : 'No'}
              </Badge>
            </div>
          );
        },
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
        cell: ({ row }) => {
          const isCurrent = Number(row?.is_current) === 1 || row?.is_current === true || row?.is_current === '1' || row?.isCurrent;
          return (
            <TableActionMenu
              items={[
                {
                  label: 'Edit',
                  icon: 'ti ti-edit-circle',
                  to: `/admin/academics/academic-years/edit/${encodeParam(row.id)}`,
                },
                {
                  label: 'Delete',
                  icon: 'ti ti-trash-x',
                  variant: 'danger',
                  disabled: isCurrent,
                  title: isCurrent ? 'Current academic year cannot be deleted' : 'Delete',
                  onClick: () => {
                    if (isCurrent) {
                      toast.warning('Current academic year cannot be deleted.');
                      return;
                    }
                    confirmDelete(row);
                  },
                },
              ]}
            />
          );
        },
      },
    ],
    [updatingCurrentId, years]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-4">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Academic Year List</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Academic Year</li>
              <li className="breadcrumb-item active" aria-current="page">
                All Academic Years
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button variant="outline-primary" onClick={fetchYears} disabled={loading} title="Refresh">
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>

          <Link
            to="/admin/academics/academic-years/add"
            className="btn btn-primary d-flex align-items-center"
          >
            <i className="ti ti-square-rounded-plus me-2"></i>Add Academic Year
          </Link>
        </div>
      </div>

      {/* Main DataTable */}
      <DataTable
        title="All Academic Years"
        subtitle="Manage academic calendar years and active session markers."
        columns={columns}
        data={years}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search by year or date..."
        emptyMessage="No academic years found in the system."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModalOpen}
        onHide={() => !deleting && setDeleteModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Academic Year</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{yearToDelete?.academic_year}</strong>? This
          action cannot be undone.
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

export default AcademicYearsList;
