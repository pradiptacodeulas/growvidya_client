import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import adminAcademicApi, { deleteSectionApi } from '../../../api/adminAcademic.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';
import usePermission from '../../../hooks/usePermission';

const SectionsList = () => {
  const { can } = usePermission();
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [sectionToDelete, setSectionToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchSections();
  }, []);

  const fetchSections = async () => {
    try {
      setLoading(true);
      const res = await adminAcademicApi.fetchSectionsApi();
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setSections(list);
    } catch (err) {
      toast.error('Failed to load sections.');
    } finally {
      setLoading(false);
    }
  };

  // Selection handlers
  const handleSelectAll = () => {
    if (selectedIds.length === sections.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(sections.map((s) => s.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };



  const confirmDelete = (section) => {
    setSectionToDelete(section);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!sectionToDelete) return;
    try {
      setDeleting(true);
      await deleteSectionApi(sectionToDelete.id);
      toast.success(`Section ${sectionToDelete.section_name} deleted successfully.`);
      setDeleteModalOpen(false);
      setSectionToDelete(null);
      fetchSections();
    } catch (err) {
      toast.error(err.message || 'Failed to delete section.');
    } finally {
      setDeleting(false);
    }
  };

  // Column definitions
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
        accessorKey: 'section_name',
        header: 'Section Name',
        sortable: true,
        cell: ({ value, row }) => (
          can('academic/sections', 'edit') ? (
            <Link
              to={`/admin/academics/sections/edit/${encodeParam(row.id)}`}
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
        accessorKey: 'class_name',
        header: 'Class Name',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border px-2 py-1">
            {value || 'N/A'}
          </Badge>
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
              can('academic/sections', 'edit') && {
                label: 'Edit',
                icon: 'ti ti-edit-circle',
                to: `/admin/academics/sections/edit/${encodeParam(row.id)}`,
              },
              can('academic/sections', 'delete') && {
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
    [can]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-4">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Section List</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Section</li>
              <li className="breadcrumb-item active" aria-current="page">
                All Sections
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button
            variant="outline-primary"
            onClick={fetchSections}
            disabled={loading}
            title="Refresh"
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>

          {can('academic/sections', 'add') && (
            <Link
              to="/admin/academics/sections/add"
              className="btn btn-primary d-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Section
            </Link>
          )}
        </div>
      </div>

      {/* Main DataTable */}
      <DataTable
        title="All Sections"
        subtitle="Manage section distributions across all classes."
        columns={columns}
        data={sections}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search by section, class, or order..."
        emptyMessage="No sections found in the system."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModalOpen}
        onHide={() => !deleting && setDeleteModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Section</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{sectionToDelete?.section_name}</strong>? This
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

export default SectionsList;
