import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Button, Col, Dropdown, Modal, Row, Spinner, Stack } from 'react-bootstrap';
import {
  fetchCertificateCategoriesApi,
  deleteCertificateCategoryApi,
} from '../../../api/adminCertificate.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const CertificateCategory = () => {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteModal, setDeleteModal] = useState({ show: false, id: null, name: '' });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchCertificateCategoriesApi().catch(() => null);
      if (res?.data && Array.isArray(res.data)) {
        setCategories(res.data);
      } else if (Array.isArray(res)) {
        setCategories(res);
      } else {
        setCategories([]);
      }
    } catch (err) {
      console.error('Error loading certificate categories:', err);
      toast.error('Failed to load certificate categories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const [deleting, setDeleting] = useState(false);

  const handleOpenDelete = (cat) => {
    setDeleteModal({ show: true, id: cat.id, name: cat.category_name });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.id) return;
    try {
      setDeleting(true);
      await deleteCertificateCategoryApi(deleteModal.id);
      toast.success('Certificate category deleted successfully.');
      setDeleteModal({ show: false, id: null, name: '' });
      loadData();
    } catch (err) {
      console.error('Error deleting category:', err);
      toast.error(err.response?.data?.message || 'Failed to delete category.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === categories.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(categories.map((c) => c.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };


  const handleExportCSV = () => {
    if (categories.length === 0) return toast.info('No categories to export');
    let csv = 'Sl No.,Category Name,Sort Order,Status,Created Date\n';
    categories.forEach((c, idx) => {
      csv += `"${idx + 1}","${c.category_name || ''}","${c.sort_order || 0}","${Number(c.status) === 1 ? 'Active' : 'Inactive'}","${c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Certificate_Categories_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleOpenEdit = useCallback(
    (row) => {
      navigate(`/admin/certificates/category/edit/${encodeParam(row.id)}`);
    },
    [navigate]
  );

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
        accessorKey: 'category_name',
        header: 'Category Name',
        sortable: true,
        cell: ({ value, row }) => (
          <span
            onClick={() => handleOpenEdit(row)}
            className="fw-semibold text-primary text-decoration-none"
            style={{ cursor: 'pointer' }}
          >
            {value || '—'}
          </span>
        ),
      },
      {
        accessorKey: 'sort_order',
        header: 'Sort Order',
        sortable: true,
        width: '120px',
        align: 'center',
        cell: ({ value }) => <span className="text-dark fw-medium">{value !== undefined ? value : 0}</span>,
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
              text={isActive ? 'success' : 'danger'}
              className="d-inline-flex align-items-center fw-semibold px-2 py-1"
            >
              <i className={`ti ${isActive ? 'ti-circle-check' : 'ti-circle-x'} me-1`}></i>
              {isActive ? 'Active' : 'Inactive'}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'created_at',
        header: 'Created On',
        sortable: true,
        cell: ({ value }) => (
          <span className="text-muted small">
            {value ? new Date(value).toLocaleDateString('en-GB') : '—'}
          </span>
        ),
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
                icon: 'ti ti-edit-circle text-primary',
                onClick: () => navigate(`/admin/certificates/category/edit/${encodeParam(row.id)}`),
              },
              {
                label: 'Delete',
                icon: 'ti ti-trash-x',
                variant: 'danger',
                onClick: () => handleOpenDelete(row),
              },
            ]}
          />
        ),
      },
    ],
    [navigate, handleOpenEdit]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Certificate Categories</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Certificates</li>
              <li className="breadcrumb-item active" aria-current="page">
                Categories
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={loadData}
              disabled={loading}
              title="Refresh"
              aria-label="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" />
              ) : (
                <i className="ti ti-refresh"></i>
              )}
            </Button>

            <Dropdown align="end">
              <Dropdown.Toggle
                variant="outline-secondary"
                id="export-categories-dropdown"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-file-export me-2"></i>Export
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item onClick={handleExportCSV}>
                  <i className="ti ti-file-type-xls text-success me-2"></i>Export as Excel
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>

            <Button
              as={Link}
              to="/admin/certificates/category/add"
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Category
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="All Certificate Categories"
        subtitle="Manage classification groups for school certificates and awards."
        columns={columns}
        data={categories}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search categories..."
        emptyMessage="No certificate categories found."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() => !deleting && setDeleteModal({ show: false, id: null, name: '' })}
        centered
        size="sm"
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5" className="fw-bold">
            Delete Category
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-4">
          <div className="text-danger mb-3">
            <i className="ti ti-trash-x display-5"></i>
          </div>
          <p className="text-muted mb-0">
            Are you sure you want to delete <strong>&quot;{deleteModal.name}&quot;</strong>?
          </p>
        </Modal.Body>
        <Modal.Footer className="justify-content-center">
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, name: '' })}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default CertificateCategory;
