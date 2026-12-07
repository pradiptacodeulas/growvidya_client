import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Col,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import {
  fetchDriversApi,
  deleteDriverApi,
} from '../../../api/adminTransport.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';
import { resolveImageUrl } from '../../../utils/url.util';

const DriversList = () => {
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(false);

  // Delete Modal
  const [deleteModal, setDeleteModal] = useState({
    show: false,
    id: null,
    processing: false,
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchDriversApi();
      setDrivers(res?.data?.drivers || res?.drivers || []);
    } catch (err) {
      if (err?.isFeatureNotInPlan || err?.response?.data?.errors?.code === 'FEATURE_NOT_IN_PLAN') {
        toast.warning(err);
      } else {
        toast.error('Failed to load driver list.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDelete = async () => {
    try {
      setDeleteModal((prev) => ({ ...prev, processing: true }));
      await deleteDriverApi(deleteModal.id);
      toast.success('Driver deleted successfully!');
      setDeleteModal({ show: false, id: null, processing: false });
      loadData();
    } catch (err) {
      toast.error('Failed to delete driver.');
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
        accessorKey: 'first_name',
        header: 'Name',
        sortable: true,
        cell: ({ row }) => {
          const fullName = `${row.first_name || ''} ${row.last_name || ''}`.trim() || '—';
          return (
            <Link
              to={`/admin/transport/driver/edit/${encodeParam(row.id)}`}
              className="fw-semibold text-primary text-decoration-none"
            >
              {fullName}
            </Link>
          );
        },
      },
      {
        accessorKey: 'email',
        header: 'Email',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'phone',
        header: 'Phone',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'license_number',
        header: 'License Details',
        sortable: true,
        cell: ({ row }) => {
          const licNum = row.license_number || '—';
          return (
            <div className="d-flex align-items-center gap-2">
              <Badge bg="light" text="dark" className="border fw-normal">
                {licNum}
              </Badge>
              {row.lisence_doc && (
                <Button
                  as="a"
                  href={resolveImageUrl(row.lisence_doc)}
                  target="_blank"
                  rel="noreferrer"
                  variant="outline-primary"
                  size="sm"
                  title="View Driving License Document"
                >
                  <i className="ti ti-file-certificate"></i>
                </Button>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'id_proof_type',
        header: 'Govt ID Proof',
        sortable: true,
        cell: ({ row }) => {
          if (!row.id_proof_type && !row.id_proof_number && !row.id_proof_doc) {
            return <span className="text-muted">—</span>;
          }
          return (
            <div className="d-flex align-items-center gap-2">
              <div>
                <Badge bg="light" text="primary" className="border fw-normal d-inline-block mb-1">
                  {row.id_proof_type || 'Govt ID'}
                </Badge>
                {row.id_proof_number && (
                  <div className="text-muted small">{row.id_proof_number}</div>
                )}
              </div>
              {row.id_proof_doc && (
                <Button
                  as="a"
                  href={resolveImageUrl(row.id_proof_doc)}
                  target="_blank"
                  rel="noreferrer"
                  variant="outline-secondary"
                  size="sm"
                  title="View Government ID Document"
                >
                  <i className="ti ti-file-text"></i>
                </Button>
              )}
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
          const isActive = Number(value) === 1;
          return (
            <Badge bg={isActive ? 'success' : 'danger'}>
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
          const extraItems = [];
          if (row.lisence_doc) {
            extraItems.push({
              label: 'View License Doc',
              icon: 'ti ti-file-certificate',
              onClick: () => window.open(resolveImageUrl(row.lisence_doc), '_blank'),
            });
          }
          if (row.id_proof_doc) {
            extraItems.push({
              label: 'View ID Proof Doc',
              icon: 'ti ti-file-text',
              onClick: () => window.open(resolveImageUrl(row.id_proof_doc), '_blank'),
            });
          }

          return (
            <TableActionMenu
              items={[
                {
                  label: 'Edit',
                  icon: 'ti ti-edit',
                  to: `/admin/transport/driver/edit/${encodeParam(row.id)}`,
                },
                ...extraItems,
                {
                  label: 'Delete',
                  icon: 'ti ti-trash',
                  variant: 'danger',
                  onClick: () => setDeleteModal({ show: true, id: row.id, processing: false }),
                },
              ]}
            />
          );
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
          <h3 className="mb-1 fw-bold">Drivers List</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span" className="text-muted">
              Transport
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Drivers</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            onClick={loadData}
            disabled={loading}
            title="Refresh"
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
          <Button as={Link} to="/admin/transport/driver/add" variant="primary">
            <i className="ti ti-square-rounded-plus me-2"></i>Add Driver
          </Button>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="All Drivers"
        subtitle="Manage licensed vehicle drivers and transport staff."
        columns={columns}
        data={drivers}
        loading={loading}
        searchPlaceholder="Search by name, email, phone, or license..."
        emptyMessage="No drivers registered in the system."
      />

      {/* Delete Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() =>
          !deleteModal.processing && setDeleteModal({ show: false, id: null, processing: false })
        }
        centered
      >
        <Modal.Header closeButton={!deleteModal.processing}>
          <Modal.Title as="h5" className="fw-bold">
            Delete Driver
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete this driver? This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, processing: false })}
            disabled={deleteModal.processing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleDelete}
            disabled={deleteModal.processing}
          >
            {deleteModal.processing && <Spinner animation="border" size="sm" className="me-2" />}
            {deleteModal.processing ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default DriversList;
