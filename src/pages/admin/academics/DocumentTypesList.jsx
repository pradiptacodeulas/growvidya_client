import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Modal, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import adminAcademicApi, { deleteDocumentTypeApi } from '../../../api/adminAcademic.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const DocumentTypesList = () => {
  const [documentTypes, setDocumentTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [docToDelete, setDocToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchDocumentTypes();
  }, []);

  const fetchDocumentTypes = async () => {
    try {
      setLoading(true);
      const res = await adminAcademicApi.fetchDocumentTypesApi();
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setDocumentTypes(list);
    } catch (err) {
      toast.error('Failed to load document types.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === documentTypes.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(documentTypes.map((d) => d.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };



  const confirmDelete = (doc) => {
    setDocToDelete(doc);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!docToDelete) return;
    try {
      setDeleting(true);
      await deleteDocumentTypeApi(docToDelete.id);
      toast.success(`Document Type ${docToDelete.document_type_name} deleted successfully.`);
      setDeleteModalOpen(false);
      setDocToDelete(null);
      fetchDocumentTypes();
    } catch (err) {
      toast.error(err.message || 'Failed to delete document type.');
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
        accessorKey: 'document_type_name',
        header: 'Document Type Name',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`/admin/academics/document-types/edit/${encodeParam(row.id)}`}
            className="fw-semibold text-primary text-decoration-none"
          >
            {value}
          </Link>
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
                to: `/admin/academics/document-types/edit/${encodeParam(row.id)}`,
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
          <h3 className="mb-1 fw-bold">Document Types</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Academic</li>
              <li className="breadcrumb-item active" aria-current="page">
                Document Types
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button
            variant="outline-primary"
            onClick={fetchDocumentTypes}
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

          <Link
            to="/admin/academics/document-types/add"
            className="btn btn-primary d-flex align-items-center"
          >
            <i className="ti ti-square-rounded-plus me-2"></i>Add Document Type
          </Link>
        </div>
      </div>

      {/* Main DataTable */}
      <DataTable
        title="All Document Types"
        subtitle="Manage student and staff mandatory document categories."
        columns={columns}
        data={documentTypes}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search by document type..."
        emptyMessage="No document types found in the system."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModalOpen}
        onHide={() => !deleting && setDeleteModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Document Type</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{docToDelete?.document_type_name}</strong>? This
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

export default DocumentTypesList;
