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
  fetchRoutesApi,
  deleteRouteApi,
} from '../../../api/adminTransport.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const formatCurrency = (val) => {
  const num = Number(val) || 0;
  return `₹${num.toLocaleString('en-IN')}`;
};

const RoutesList = () => {
  const [routes, setRoutes] = useState([]);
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
      const res = await fetchRoutesApi();
      setRoutes(res?.data?.routes || res?.routes || []);
    } catch (err) {
      if (err?.isFeatureNotInPlan || err?.response?.data?.errors?.code === 'FEATURE_NOT_IN_PLAN') {
        toast.warning(err);
      } else {
        toast.error('Failed to load routes list.');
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
      await deleteRouteApi(deleteModal.id);
      toast.success('Route deleted successfully!');
      setDeleteModal({ show: false, id: null, processing: false });
      loadData();
    } catch (err) {
      toast.error('Failed to delete route.');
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
        accessorKey: 'transport_route',
        header: 'Transport Route',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`/admin/transport/route/view/${encodeParam(row.id)}`}
            className="fw-semibold text-primary text-decoration-none"
          >
            {value}
          </Link>
        ),
      },
      {
        accessorKey: 'fare',
        header: 'Route Fee',
        sortable: true,
        cell: ({ value }) => (
          <span className="fw-bold text-success">{formatCurrency(value)}</span>
        ),
      },
      {
        accessorKey: 'vehicle_name',
        header: 'Bus Name',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'number_plate',
        header: 'Bus Number',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border fw-normal">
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
                label: 'View',
                icon: 'ti ti-eye',
                to: `/admin/transport/route/view/${encodeParam(row.id)}`,
              },
              {
                label: 'Edit',
                icon: 'ti ti-edit',
                to: `/admin/transport/route/edit/${encodeParam(row.id)}`,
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
          <h3 className="mb-1 fw-bold">Routes List</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span" className="text-muted">
              Transport
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Routes</Breadcrumb.Item>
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
          <Button as={Link} to="/admin/transport/routes/add" variant="primary">
            <i className="ti ti-square-rounded-plus me-2"></i>Add Route
          </Button>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="All Transport Routes"
        subtitle="Manage bus transit routes, stops, and monthly fares."
        columns={columns}
        data={routes}
        loading={loading}
        searchPlaceholder="Search routes, buses, or numbers..."
        emptyMessage="No transport routes registered."
      />

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() =>
          !deleteModal.processing && setDeleteModal({ show: false, id: null, processing: false })
        }
        centered
      >
        <Modal.Header closeButton={!deleteModal.processing}>
          <Modal.Title as="h5" className="fw-bold">
            Delete Transport Route
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete this route? This action cannot be undone.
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

export default RoutesList;
