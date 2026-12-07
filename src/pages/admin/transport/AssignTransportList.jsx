import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import {
  fetchAllocationsApi,
  createAllocationApi,
  updateAllocationApi,
  deleteAllocationApi,
  fetchRoutesApi,
  fetchVehiclesApi,
} from '../../../api/adminTransport.api';
import { fetchClassesApi } from '../../../api/adminAcademic.api';
import apiClient from '../../../api/axios.config';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';

const AssignTransportList = () => {
  const [allocations, setAllocations] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);

  const [loading, setLoading] = useState(false);
  const [filterRoute, setFilterRoute] = useState('');
  const [filterClass, setFilterClass] = useState('');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editId, setEditId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    student_id: '',
    route: '',
    vehicle_number: '',
    pickup_point: '',
    drop_point: '',
    status: '1',
  });

  // Delete Modal
  const [deleteModal, setDeleteModal] = useState({
    show: false,
    id: null,
    processing: false,
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [allocRes, routesRes, vehiclesRes, studentsRes, classesRes] =
        await Promise.all([
          fetchAllocationsApi().catch(() => ({ data: { allocations: [] } })),
          fetchRoutesApi().catch(() => ({ data: { routes: [] } })),
          fetchVehiclesApi().catch(() => ({ data: { vehicles: [] } })),
          apiClient
            .get('/admin/students?status=1&limit=500')
            .catch(() => ({ data: { data: { students: [] } } })),
          fetchClassesApi().catch(() => ({ data: [] })),
        ]);

      setAllocations(allocRes?.data?.allocations || allocRes?.allocations || []);
      setRoutes(routesRes?.data?.routes || routesRes?.routes || []);
      setVehicles(vehiclesRes?.data?.vehicles || vehiclesRes?.vehicles || []);
      setStudents(
        studentsRes?.data?.data?.students ||
          studentsRes?.data?.students ||
          studentsRes?.students ||
          []
      );
      setClasses(classesRes?.data || classesRes || []);
    } catch (err) {
      if (err?.isFeatureNotInPlan || err?.response?.data?.errors?.code === 'FEATURE_NOT_IN_PLAN') {
        toast.warning(err);
      } else {
        toast.error('Failed to load allocations data.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenAdd = () => {
    setIsEditing(false);
    setEditId(null);
    setFormData({
      student_id: '',
      route: '',
      vehicle_number: '',
      pickup_point: '',
      drop_point: '',
      status: '1',
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (alloc) => {
    setIsEditing(true);
    setEditId(alloc.id);
    setFormData({
      student_id: alloc.student_id || '',
      route: alloc.route_id || alloc.route || '',
      vehicle_number: alloc.vehicle_id || alloc.vehicle_number || '',
      pickup_point: alloc.pickup_point || '',
      drop_point: alloc.drop_point || '',
      status: String(alloc.status || 1),
    });
    setModalOpen(true);
  };

  const handleModalClose = () => {
    if (submitting) return;
    setModalOpen(false);
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const assignableRoutes = useMemo(() => {
    return routes.filter(
      (r) => Number(r.status) === 1 || (isEditing && String(r.id) === String(formData.route))
    );
  }, [routes, isEditing, formData.route]);

  const assignableVehicles = useMemo(() => {
    return vehicles.filter(
      (v) =>
        Number(v.status) === 1 || (isEditing && String(v.id) === String(formData.vehicle_number))
    );
  }, [vehicles, isEditing, formData.vehicle_number]);

  const routeFilterOptions = useMemo(
    () =>
      routes.map((r) => ({
        value: String(r.id),
        label: r.transport_route || `Route #${r.id}`,
      })),
    [routes]
  );

  const classFilterOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: c.class_name || `Class #${c.id}`,
      })),
    [classes]
  );

  const studentOptions = useMemo(
    () =>
      students.map((s) => ({
        value: String(s.id),
        label: `${s.first_name || ''} ${s.last_name || ''}`.trim() + ` (${s.admission_number || `ADM-${s.id}`})`,
      })),
    [students]
  );

  const assignableRouteOptions = useMemo(
    () =>
      assignableRoutes.map((r) => ({
        value: String(r.id),
        label: `${r.transport_route} (₹${Number(r.fare || 0).toFixed(2)})`,
      })),
    [assignableRoutes]
  );

  const assignableVehicleOptions = useMemo(
    () =>
      assignableVehicles.map((v) => ({
        value: String(v.id),
        label: `${v.name} (${v.number_plate || 'No plate'})`,
      })),
    [assignableVehicles]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.student_id || !formData.route) {
      toast.error('Please select both a student and a route.');
      return;
    }

    try {
      setSubmitting(true);
      if (isEditing) {
        await updateAllocationApi(editId, formData);
        toast.success('Allocation updated successfully!');
      } else {
        await createAllocationApi(formData);
        toast.success('Vehicle allocated successfully!');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Operation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    try {
      setDeleteModal((prev) => ({ ...prev, processing: true }));
      await deleteAllocationApi(deleteModal.id);
      toast.success('Allocation deleted successfully!');
      setDeleteModal({ show: false, id: null, processing: false });
      loadData();
    } catch (err) {
      toast.error('Failed to delete allocation.');
      setDeleteModal((prev) => ({ ...prev, processing: false }));
    }
  };

  // Filter allocations
  const filteredAllocations = useMemo(() => {
    return allocations.filter((a) => {
      const matchRoute = !filterRoute || String(a.route_id || a.route) === String(filterRoute);
      const matchClass = !filterClass || String(a.class_id) === String(filterClass);
      return matchRoute && matchClass;
    });
  }, [allocations, filterRoute, filterClass]);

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
        accessorKey: 'student_name',
        header: 'Student',
        sortable: true,
        cell: ({ row }) => (
          <div className="d-flex align-items-center">
            <Avatar
              src={row.student_picture}
              name={row.student_name || 'Student'}
              size={32}
              className="me-2"
            />
            <div>
              <p className="text-dark fw-semibold mb-0">{row.student_name || 'N/A'}</p>
              <span className="text-muted small">
                Adm: {row.admission_number || '—'}
              </span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'class_name',
        header: 'Class & Section',
        sortable: true,
        cell: ({ row }) => (
          <Badge bg="light" text="dark" className="border fw-normal">
            {row.class_name
              ? `${row.class_name}${row.section_name ? ` (${row.section_name})` : ''}`
              : '—'}
          </Badge>
        ),
      },
      {
        accessorKey: 'route_name',
        header: 'Assigned Route',
        sortable: true,
        cell: ({ value }) => <span className="fw-medium text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'vehicle_name',
        header: 'Vehicle',
        sortable: true,
        cell: ({ row }) =>
          row.vehicle_name ? (
            <Badge bg="light" text="dark" className="border fw-normal">
              <i className="ti ti-bus me-1 text-primary"></i>
              {row.vehicle_name} ({row.number_plate || 'No plate'})
            </Badge>
          ) : (
            '—'
          ),
      },
      {
        accessorKey: 'pickup_point',
        header: 'Pickup Point',
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'drop_point',
        header: 'Drop Point',
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'fare',
        header: 'Fare',
        sortable: true,
        width: '100px',
        align: 'center',
        cell: ({ value }) => (
          <span className="fw-bold text-success">
            ₹{Number(value || 0).toFixed(2)}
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
                icon: 'ti ti-edit',
                onClick: () => handleOpenEdit(row),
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
          <h3 className="mb-1 fw-bold">Assign Transport</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs="span" className="text-muted">
              Transport
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Assign Vehicle</Breadcrumb.Item>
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
          <Button type="button" variant="primary" onClick={handleOpenAdd}>
            <i className="ti ti-square-rounded-plus me-2"></i>Assign Vehicle
          </Button>
        </Col>
      </Row>

      {/* Filter Bar */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col md={3}>
              <Form.Label htmlFor="filter-route" className="small fw-semibold mb-1">
                Filter by Route
              </Form.Label>
              <AppSelect
                id="filter-route"
                size="sm"
                options={routeFilterOptions}
                value={routeFilterOptions.find((o) => String(o.value) === String(filterRoute)) || null}
                onChange={(opt) => setFilterRoute(opt ? opt.value : '')}
                placeholder="All Routes"
                isClearable
              />
            </Col>
            <Col md={3}>
              <Form.Label htmlFor="filter-class" className="small fw-semibold mb-1">
                Filter by Class
              </Form.Label>
              <AppSelect
                id="filter-class"
                size="sm"
                options={classFilterOptions}
                value={classFilterOptions.find((o) => String(o.value) === String(filterClass)) || null}
                onChange={(opt) => setFilterClass(opt ? opt.value : '')}
                placeholder="All Classes"
                isClearable
              />
            </Col>
            <Col md={6}>
              <Button
                type="button"
                variant="outline-secondary"
                size="sm"
                onClick={() => {
                  setFilterRoute('');
                  setFilterClass('');
                }}
              >
                <i className="ti ti-filter-off me-1"></i>Reset Filters
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Main DataTable */}
      <DataTable
        title="All Transport Allocations"
        subtitle="Manage student vehicle assignments and transit stops."
        columns={columns}
        data={filteredAllocations}
        loading={loading}
        searchPlaceholder="Search student name, route, or vehicle..."
        emptyMessage="No transport allocations found matching your filters."
      />

      {/* Add / Edit Modal */}
      <Modal show={modalOpen} onHide={handleModalClose} centered>
        <Modal.Header closeButton={!submitting}>
          <Modal.Title as="h5" className="fw-bold">
            {isEditing ? 'Edit Vehicle Assignment' : 'Assign Vehicle to Student'}
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSubmit}>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="allocStudent">
              <Form.Label className="fw-semibold">
                Student <span className="text-danger">*</span>
              </Form.Label>
              <AppSelect
                id="allocStudent"
                options={studentOptions}
                value={studentOptions.find((o) => String(o.value) === String(formData.student_id)) || null}
                onChange={(opt) =>
                  setFormData((prev) => ({ ...prev, student_id: opt ? opt.value : '' }))
                }
                placeholder="Select Student"
                isDisabled={submitting}
                isClearable
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="allocRoute">
              <Form.Label className="fw-semibold">
                Route <span className="text-danger">*</span>
              </Form.Label>
              <AppSelect
                id="allocRoute"
                options={assignableRouteOptions}
                value={
                  assignableRouteOptions.find((o) => String(o.value) === String(formData.route)) ||
                  null
                }
                onChange={(opt) =>
                  setFormData((prev) => ({ ...prev, route: opt ? opt.value : '' }))
                }
                placeholder="Select Route"
                isDisabled={submitting}
                isClearable
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="allocVehicle">
              <Form.Label className="fw-semibold">Vehicle</Form.Label>
              <AppSelect
                id="allocVehicle"
                options={assignableVehicleOptions}
                value={
                  assignableVehicleOptions.find(
                    (o) => String(o.value) === String(formData.vehicle_number)
                  ) || null
                }
                onChange={(opt) =>
                  setFormData((prev) => ({ ...prev, vehicle_number: opt ? opt.value : '' }))
                }
                placeholder="Select Vehicle"
                isDisabled={submitting}
                isClearable
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="allocPickup">
              <Form.Label className="fw-semibold">Pickup Point</Form.Label>
              <Form.Control
                type="text"
                name="pickup_point"
                placeholder="e.g. Sector 5 Gate"
                value={formData.pickup_point}
                onChange={handleFormChange}
                disabled={submitting}
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="allocDrop">
              <Form.Label className="fw-semibold">Drop Point</Form.Label>
              <Form.Control
                type="text"
                name="drop_point"
                placeholder="e.g. Main School Gate"
                value={formData.drop_point}
                onChange={handleFormChange}
                disabled={submitting}
              />
            </Form.Group>
          </Modal.Body>

          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={handleModalClose}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting && <Spinner animation="border" size="sm" className="me-2" />}
              {submitting
                ? 'Saving...'
                : isEditing
                ? 'Update Allocation'
                : 'Assign Vehicle'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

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
            Delete Transport Allocation
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to remove this transport assignment? This action cannot be undone.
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

export default AssignTransportList;
