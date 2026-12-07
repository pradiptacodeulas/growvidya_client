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
  fetchVehiclesApi,
  deleteVehicleApi,
} from '../../../api/adminTransport.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';
import { resolveImageUrl } from '../../../utils/url.util';

const VehiclesList = () => {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(false);

  // Delete Modal State
  const [deleteModal, setDeleteModal] = useState({
    show: false,
    id: null,
    processing: false,
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchVehiclesApi();
      setVehicles(res?.data?.vehicles || res?.vehicles || []);
    } catch (err) {
      if (err?.isFeatureNotInPlan || err?.response?.data?.errors?.code === 'FEATURE_NOT_IN_PLAN') {
        toast.warning(err);
      } else {
        toast.error('Failed to load bus list.');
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
      await deleteVehicleApi(deleteModal.id);
      toast.success('Bus deleted successfully!');
      setDeleteModal({ show: false, id: null, processing: false });
      loadData();
    } catch (err) {
      toast.error('Failed to delete bus.');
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
        header: 'Bus Name',
        sortable: true,
        cell: ({ value, row }) => {
          const imgUrl = resolveImageUrl(row.image);
          return (
            <div className="d-flex align-items-center gap-2">
              {imgUrl ? (
                <img
                  src={imgUrl}
                  alt={value || 'Bus'}
                  className="rounded border"
                  style={{ width: '36px', height: '36px', objectFit: 'cover' }}
                  onError={(e) => {
                    e.target.style.display = 'none';
                  }}
                />
              ) : (
                <div
                  className="rounded bg-light border d-flex align-items-center justify-content-center text-muted flex-shrink-0"
                  style={{ width: '36px', height: '36px' }}
                >
                  <i className="ti ti-bus fs-5"></i>
                </div>
              )}
              <Link
                to={`/admin/transport/bus/edit/${encodeParam(row.id)}`}
                className="fw-semibold text-primary text-decoration-none"
              >
                {value}
              </Link>
            </div>
          );
        },
      },
      {
        accessorKey: 'number_plate',
        header: 'Number Plate',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border fw-normal">
            {value || '—'}
          </Badge>
        ),
      },
      {
        accessorKey: 'seat',
        header: 'Seat Capacity',
        sortable: true,
        width: '120px',
        align: 'center',
        cell: ({ value }) => <span className="text-dark fw-medium">{value || '—'}</span>,
      },
      {
        accessorKey: 'color',
        header: 'Color',
        sortable: true,
        width: '110px',
        align: 'center',
        cell: ({ value }) => (
          <Badge bg="light" text="secondary" className="border fw-normal">
            {value || '—'}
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
        cell: ({ row }) => (
          <TableActionMenu
            items={[
              {
                label: 'Edit',
                icon: 'ti ti-edit',
                to: `/admin/transport/bus/edit/${encodeParam(row.id)}`,
              },
              {
                label: 'Delete',
                icon: 'ti ti-trash',
                variant: 'danger',
                onClick: () => setDeleteModal({ show: true, id: row.id, processing: false }),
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
          <h3 className="mb-1 fw-bold">Bus List</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span" className="text-muted">
              Transport
            </Breadcrumb.Item>
            <Breadcrumb.Item active>All Buses</Breadcrumb.Item>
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
          <Button as={Link} to="/admin/transport/bus/add" variant="primary">
            <i className="ti ti-square-rounded-plus me-2"></i>Add Bus
          </Button>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="All Buses"
        subtitle="Manage fleet of buses and transport vehicles."
        columns={columns}
        data={vehicles}
        loading={loading}
        searchPlaceholder="Search by bus name or number plate..."
        emptyMessage="No buses registered in the system."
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
            Delete Bus
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete this bus? This action cannot be undone.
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

export default VehiclesList;
