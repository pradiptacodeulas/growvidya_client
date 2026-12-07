import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import adminFeesApi from '../../../api/adminFees.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';

const FeesComponents = () => {
  const [components, setComponents] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState('add'); // 'add' | 'edit'
  const [saving, setSaving] = useState(false);
  const [currentId, setCurrentId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    account_code: '',
    description: '',
    status: 1,
  });

  // Delete modal state
  const [deleteModal, setDeleteModal] = useState({
    show: false,
    id: null,
    name: '',
    processing: false,
  });

  const fetchComponents = async () => {
    try {
      setLoading(true);
      const res = await adminFeesApi.getAllComponents();
      const list = res?.data?.components || [];
      setComponents(list);
    } catch (err) {
      toast.error(err.message || 'Failed to load fee components');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchComponents();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleOpenAddModal = () => {
    setModalMode('add');
    setCurrentId(null);
    setFormData({
      name: '',
      code: '',
      account_code: '',
      description: '',
      status: 1,
    });
    setShowModal(true);
  };

  const handleOpenEditModal = (comp) => {
    setModalMode('edit');
    setCurrentId(comp.id);
    setFormData({
      name: comp.name || '',
      code: comp.code || '',
      account_code: comp.account_code || '',
      description: comp.description || '',
      status: comp.status !== undefined ? comp.status : 1,
    });
    setShowModal(true);
  };

  const handleFormChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? (checked ? 1 : 0) : value,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error('Component Name is required.');
      return;
    }

    try {
      setSaving(true);
      await adminFeesApi.saveComponent({ ...formData, id: currentId });
      toast.success(
        modalMode === 'add'
          ? 'Fee component created successfully.'
          : 'Fee component updated successfully.'
      );
      setShowModal(false);
      fetchComponents();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to save component.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModal.id) return;
    try {
      setDeleteModal((prev) => ({ ...prev, processing: true }));
      await adminFeesApi.deleteComponent(deleteModal.id);
      toast.success('Fee component deleted successfully.');
      setDeleteModal({ show: false, id: null, name: '', processing: false });
      fetchComponents();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to delete component.');
      setDeleteModal((prev) => ({ ...prev, processing: false }));
    }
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
        accessorKey: 'name',
        header: 'Component Name',
        sortable: true,
        cell: ({ value, row }) => (
          <Button
            variant="link"
            onClick={() => handleOpenEditModal(row)}
            className="p-0 fw-semibold text-primary text-decoration-none text-start"
          >
            {value}
          </Button>
        ),
      },
      {
        accessorKey: 'code',
        header: 'Code',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border px-2 py-1">
            {value || '—'}
          </Badge>
        ),
      },
      {
        accessorKey: 'account_code',
        header: 'Account Code',
        sortable: true,
        cell: ({ value }) => <code className="text-secondary">{value || '—'}</code>,
      },
      {
        accessorKey: 'description',
        header: 'Description',
        cell: ({ value }) => <span className="text-muted small">{value || '—'}</span>,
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
                icon: 'ti ti-edit-circle text-primary',
                onClick: () => handleOpenEditModal(row),
              },
              {
                label: 'Delete',
                icon: 'ti ti-trash-x',
                variant: 'danger',
                onClick: () =>
                  setDeleteModal({
                    show: true,
                    id: row.id,
                    name: row.name,
                    processing: false,
                  }),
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
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Fee Components</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Fee Components</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={fetchComponents}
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

            <Button type="button" variant="primary" onClick={handleOpenAddModal}>
              <i className="ti ti-square-rounded-plus me-2"></i>Add Fee Head
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="Fee Heads & Components"
        subtitle="Manage master fee line items (Tuition, Library, Exam, Sports, etc.)."
        columns={columns}
        data={components}
        loading={loading}
        searchPlaceholder="Search fee components..."
        emptyMessage="No fee components configured yet. Click 'Add Fee Head' to create one."
      />

      {/* Modal for Add / Edit */}
      <Modal show={showModal} onHide={() => !saving && setShowModal(false)} centered>
        <Modal.Header closeButton={!saving}>
          <Modal.Title as="h5" className="fw-bold">
            {modalMode === 'add' ? 'Add Fee Component' : 'Edit Fee Component'}
          </Modal.Title>
        </Modal.Header>

        <Form onSubmit={handleSave}>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="feeComponentName">
              <Form.Label className="fw-semibold">
                Component Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                name="name"
                placeholder="e.g. Tuition Fee, Library Fee, Lab Fee"
                value={formData.name}
                onChange={handleFormChange}
                required
              />
            </Form.Group>

            <Row className="g-2 mb-3">
              <Col xs={6}>
                <Form.Group controlId="feeComponentCode">
                  <Form.Label className="fw-semibold">Short Code</Form.Label>
                  <Form.Control
                    type="text"
                    name="code"
                    className="text-uppercase"
                    placeholder="e.g. TF, LF"
                    value={formData.code}
                    onChange={handleFormChange}
                  />
                </Form.Group>
              </Col>
              <Col xs={6}>
                <Form.Group controlId="feeComponentAccountCode">
                  <Form.Label className="fw-semibold">Ledger / Account Code</Form.Label>
                  <Form.Control
                    type="text"
                    name="account_code"
                    placeholder="e.g. ACC-101"
                    value={formData.account_code}
                    onChange={handleFormChange}
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3" controlId="feeComponentDesc">
              <Form.Label className="fw-semibold">Description</Form.Label>
              <Form.Control
                as="textarea"
                name="description"
                rows={3}
                placeholder="Optional notes or details..."
                value={formData.description}
                onChange={handleFormChange}
              />
            </Form.Group>

            <Form.Check
              type="switch"
              name="status"
              id="statusSwitch"
              label={<span className="fw-semibold">Active Component</span>}
              checked={Number(formData.status) === 1}
              onChange={handleFormChange}
            />
          </Modal.Body>

          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowModal(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? (
                <>
                  <Spinner animation="border" size="sm" className="me-1" />
                  Saving...
                </>
              ) : modalMode === 'add' ? (
                'Create Component'
              ) : (
                'Save Changes'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() =>
          !deleteModal.processing &&
          setDeleteModal({ show: false, id: null, name: '', processing: false })
        }
        centered
      >
        <Modal.Header closeButton={!deleteModal.processing}>
          <Modal.Title as="h5" className="fw-bold">
            Delete Fee Component
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-4">
          <div className="text-danger mb-3">
            <i className="ti ti-trash-x" style={{ fontSize: '3rem' }}></i>
          </div>
          <p className="text-muted mb-0">
            Are you sure you want to delete <strong className="text-dark">{deleteModal.name}</strong>?
            This action cannot be undone.
          </p>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, name: '', processing: false })}
            disabled={deleteModal.processing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleDeleteConfirm}
            disabled={deleteModal.processing}
          >
            {deleteModal.processing ? (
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

export default FeesComponents;
