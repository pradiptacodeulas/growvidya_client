import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchRouteByIdApi,
  createRouteApi,
  updateRouteApi,
  fetchVehiclesApi,
  fetchDriversApi,
  fetchHelpersApi,
} from '../../../api/adminTransport.api';
import { decodeParam } from '../../../utils/idHelper';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditRoute = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEditing = Boolean(id);

  const [formData, setFormData] = useState({
    transport_route: '',
    bus: '',
    driver: '',
    helper: [],
    fare: '',
    status: '1',
  });

  const [buses, setBuses] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [helpersList, setHelpersList] = useState([]);
  const [errors, setErrors] = useState({
    transport_route: '',
    bus: '',
    driver: '',
    helper: '',
  });

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Load dropdown master data
  const loadMasterData = useCallback(async () => {
    try {
      const params = isEditing ? {} : { status: 1 };
      const [busesRes, driversRes, helpersRes] = await Promise.all([
        fetchVehiclesApi(params).catch(() => ({ data: { vehicles: [] } })),
        fetchDriversApi(params).catch(() => ({ data: { drivers: [] } })),
        fetchHelpersApi(params).catch(() => ({ data: { helpers: [] } })),
      ]);
      setBuses(busesRes?.data?.vehicles || busesRes?.vehicles || []);
      setDrivers(driversRes?.data?.drivers || driversRes?.drivers || []);
      setHelpersList(helpersRes?.data?.helpers || helpersRes?.helpers || []);
    } catch (err) {
      console.error('Error loading route master dropdowns:', err);
    }
  }, [isEditing]);

  const loadRouteData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetchRouteByIdApi(id);
      const data = res?.data?.route || res?.data || res?.route;
      if (data) {
        setFormData({
          transport_route: data.transport_route || '',
          bus: data.bus_id ? String(data.bus_id) : data.bus ? String(data.bus) : '',
          driver: data.driver_id ? String(data.driver_id) : data.driver ? String(data.driver) : '',
          helper: Array.isArray(data.helper)
            ? data.helper.map(String)
            : Array.isArray(data.helpers)
            ? data.helpers.map(String)
            : data.helper
            ? [String(data.helper)]
            : [],
          fare: data.fare !== undefined && data.fare !== null ? String(data.fare) : '',
          status: String(data.status !== undefined ? data.status : 1),
        });
      } else {
        toast.error('Route details not found.');
        navigate('/admin/transport/route');
      }
    } catch (err) {
      console.error('Error fetching route details:', err);
      toast.error('Failed to load route details.');
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    loadMasterData();
    loadRouteData();
  }, [loadMasterData, loadRouteData]);

  const isAssignedToAnotherRoute = useCallback(
    (item) => {
      if (!item || !item.assigned_route_id) return false;
      if (isEditing && id && String(item.assigned_route_id) === String(id)) return false;
      return true;
    },
    [isEditing, id]
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (name === 'transport_route') {
      setErrors((prev) => ({ ...prev, transport_route: '' }));
    } else if (name === 'bus') {
      const selectedBus = buses.find((b) => String(b.id) === String(value));
      if (selectedBus && isAssignedToAnotherRoute(selectedBus)) {
        const busLabel = `${selectedBus.name || 'Bus'}${
          selectedBus.number_plate ? ` (${selectedBus.number_plate})` : ''
        }`;
        setErrors((prev) => ({
          ...prev,
          bus: `${busLabel} is already assigned to route "${selectedBus.assigned_route}". A bus cannot be assigned to multiple routes.`,
        }));
      } else {
        setErrors((prev) => ({ ...prev, bus: '' }));
      }
    } else if (name === 'driver') {
      const selectedDriver = drivers.find((d) => String(d.id) === String(value));
      if (selectedDriver && isAssignedToAnotherRoute(selectedDriver)) {
        const drvName = (
          selectedDriver.driver_name ||
          `${selectedDriver.first_name || ''} ${selectedDriver.last_name || ''}`
        ).trim();
        setErrors((prev) => ({
          ...prev,
          driver: `Driver "${drvName}" is already assigned to route "${selectedDriver.assigned_route}". A driver cannot be assigned to multiple routes.`,
        }));
      } else {
        setErrors((prev) => ({ ...prev, driver: '' }));
      }
    }
  };

  // Only active items (status = 1) should appear in Add Route dropdowns.
  // In Edit mode, allow currently selected bus/driver/helper so existing saved selections remain visible.
  const filteredBuses = useMemo(() => {
    return buses.filter(
      (b) => Number(b.status) === 1 || (isEditing && String(b.id) === String(formData.bus))
    );
  }, [buses, isEditing, formData.bus]);

  const filteredDrivers = useMemo(() => {
    return drivers.filter(
      (d) => Number(d.status) === 1 || (isEditing && String(d.id) === String(formData.driver))
    );
  }, [drivers, isEditing, formData.driver]);

  const filteredHelpers = useMemo(() => {
    const selectedHelpers = Array.isArray(formData.helper) ? formData.helper.map(String) : [];
    return helpersList.filter(
      (h) => Number(h.status) === 1 || (isEditing && selectedHelpers.includes(String(h.id)))
    );
  }, [helpersList, isEditing, formData.helper]);

  const busOptions = useMemo(() => {
    return filteredBuses.map((b) => ({
      value: String(b.id),
      label: `${b.name}${b.number_plate ? ` (${b.number_plate})` : ''}`,
    }));
  }, [filteredBuses]);

  const driverOptions = useMemo(() => {
    return filteredDrivers.map((d) => ({
      value: String(d.id),
      label: (d.driver_name || `${d.first_name || ''} ${d.last_name || ''}`).trim(),
    }));
  }, [filteredDrivers]);

  const helperOptions = useMemo(() => {
    return filteredHelpers.map((h) => ({
      value: String(h.id),
      label: (h.helper_name || `${h.first_name || ''} ${h.last_name || ''}`).trim(),
      subtitle: h.phone ? `Phone: ${h.phone}` : null,
      badge: isAssignedToAnotherRoute(h) && h.assigned_route ? `Route: ${h.assigned_route}` : null,
    }));
  }, [filteredHelpers, isAssignedToAnotherRoute]);

  const handleHelpersChange = (selectedValues) => {
    setFormData((prev) => ({ ...prev, helper: selectedValues }));

    const conflictHelper = (selectedValues || [])
      .map((val) => helpersList.find((h) => String(h.id) === String(val)))
      .find((h) => h && isAssignedToAnotherRoute(h));

    if (conflictHelper) {
      const hName = (
        conflictHelper.helper_name ||
        `${conflictHelper.first_name || ''} ${conflictHelper.last_name || ''}`
      ).trim();
      setErrors((prev) => ({
        ...prev,
        helper: `Helper "${hName}" is already assigned to route "${conflictHelper.assigned_route}". A helper cannot be assigned to multiple routes.`,
      }));
    } else {
      setErrors((prev) => ({ ...prev, helper: '' }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {
      transport_route: '',
      bus: '',
      driver: '',
      helper: '',
    };

    if (!formData.transport_route.trim()) {
      nextErrors.transport_route = 'Please enter Transport Route name.';
    }

    if (!formData.bus) {
      nextErrors.bus = 'Please select a Bus.';
    } else {
      const selectedBus = buses.find((b) => String(b.id) === String(formData.bus));
      if (selectedBus && isAssignedToAnotherRoute(selectedBus)) {
        const busLabel = `${selectedBus.name || 'Bus'}${
          selectedBus.number_plate ? ` (${selectedBus.number_plate})` : ''
        }`;
        nextErrors.bus = `${busLabel} is already assigned to route "${selectedBus.assigned_route}". A bus cannot be assigned to multiple routes.`;
      }
    }

    if (!formData.driver) {
      nextErrors.driver = 'Please select a Driver.';
    } else {
      const selectedDriver = drivers.find((d) => String(d.id) === String(formData.driver));
      if (selectedDriver && isAssignedToAnotherRoute(selectedDriver)) {
        const drvName = (
          selectedDriver.driver_name ||
          `${selectedDriver.first_name || ''} ${selectedDriver.last_name || ''}`
        ).trim();
        nextErrors.driver = `Driver "${drvName}" is already assigned to route "${selectedDriver.assigned_route}". A driver cannot be assigned to multiple routes.`;
      }
    }

    const selectedHelperIds = Array.isArray(formData.helper)
      ? formData.helper.filter(Boolean)
      : [];
    if (selectedHelperIds.length === 0) {
      nextErrors.helper = 'Please select at least one Helper.';
    } else {
      const conflictHelper = selectedHelperIds
        .map((val) => helpersList.find((h) => String(h.id) === String(val)))
        .find((h) => h && isAssignedToAnotherRoute(h));
      if (conflictHelper) {
        const hName = (
          conflictHelper.helper_name ||
          `${conflictHelper.first_name || ''} ${conflictHelper.last_name || ''}`
        ).trim();
        nextErrors.helper = `Helper "${hName}" is already assigned to route "${conflictHelper.assigned_route}". A helper cannot be assigned to multiple routes.`;
      }
    }

    setErrors(nextErrors);
    const firstErr =
      nextErrors.transport_route || nextErrors.bus || nextErrors.driver || nextErrors.helper;
    if (firstErr) {
      toast.warning(firstErr);
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        transport_route: formData.transport_route.trim(),
        bus_id: formData.bus,
        bus: formData.bus,
        driver_id: formData.driver,
        driver: formData.driver,
        helpers: selectedHelperIds,
        helper: selectedHelperIds,
        fare: formData.fare || 0,
        status: formData.status,
      };

      if (isEditing) {
        await updateRouteApi(id, payload);
        toast.success('Route updated successfully!');
      } else {
        await createRouteApi(payload);
        toast.success('Route created successfully!');
      }
      navigate('/admin/transport/route');
    } catch (err) {
      console.error('Error saving route:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to save route.';
      const errField = err.response?.data?.errors?.field;
      if (errField && Object.prototype.hasOwnProperty.call(nextErrors, errField)) {
        setErrors((prev) => ({ ...prev, [errField]: errMsg }));
      } else if (errMsg.toLowerCase().includes('bus')) {
        setErrors((prev) => ({ ...prev, bus: errMsg }));
      } else if (errMsg.toLowerCase().includes('driver')) {
        setErrors((prev) => ({ ...prev, driver: errMsg }));
      } else if (errMsg.toLowerCase().includes('helper')) {
        setErrors((prev) => ({ ...prev, helper: errMsg }));
      }
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEditing ? 'Edit Route' : 'Add Route'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/transport/route' }}>
              Route List
            </Breadcrumb.Item>
            <Breadcrumb.Item active>{isEditing ? 'Edit Route' : 'Add Route'}</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Form onSubmit={handleSubmit}>
        <Card className="shadow-sm">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 fw-bold">
              {isEditing ? 'Edit Route' : 'Add Route'}
            </Card.Title>
          </Card.Header>

          <Card.Body>
            {loading ? (
              <div className="text-center py-5 text-muted">
                <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                Loading route details...
              </div>
            ) : (
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="transport_route">
                    <Form.Label className="fw-semibold">
                      Transport Route <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="transport_route"
                      value={formData.transport_route}
                      onChange={handleChange}
                      placeholder="e.g. MADANPUR-SIMURALI (MAIN)"
                      isInvalid={Boolean(errors.transport_route)}
                      disabled={submitting}
                    />
                    {errors.transport_route && (
                      <Form.Control.Feedback type="invalid">
                        {errors.transport_route}
                      </Form.Control.Feedback>
                    )}
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="bus">
                    <Form.Label className="fw-semibold">
                      Bus <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="bus"
                      options={busOptions}
                      value={
                        busOptions.find((opt) => String(opt.value) === String(formData.bus)) || null
                      }
                      onChange={(selected) =>
                        handleChange({
                          target: { name: 'bus', value: selected ? String(selected.value) : '' },
                        })
                      }
                      placeholder="-- Select Bus --"
                      isDisabled={loading || submitting}
                      isInvalid={Boolean(errors.bus)}
                      isClearable
                    />
                    {errors.bus && <div className="invalid-feedback d-block">{errors.bus}</div>}
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="driver">
                    <Form.Label className="fw-semibold">
                      Driver <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="driver"
                      options={driverOptions}
                      value={
                        driverOptions.find(
                          (opt) => String(opt.value) === String(formData.driver)
                        ) || null
                      }
                      onChange={(selected) =>
                        handleChange({
                          target: {
                            name: 'driver',
                            value: selected ? String(selected.value) : '',
                          },
                        })
                      }
                      placeholder="-- Select Driver --"
                      isDisabled={loading || submitting}
                      isInvalid={Boolean(errors.driver)}
                      isClearable
                    />
                    {errors.driver && (
                      <div className="invalid-feedback d-block">{errors.driver}</div>
                    )}
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="route-helpers">
                    <Form.Label className="fw-semibold">
                      Helpers <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="route-helpers"
                      isMulti
                      options={helperOptions}
                      value={helperOptions.filter((opt) =>
                        (formData.helper || []).map(String).includes(String(opt.value))
                      )}
                      onChange={(selected) =>
                        handleHelpersChange((selected || []).map((opt) => String(opt.value)))
                      }
                      placeholder="-- Select Helpers --"
                      isDisabled={loading || submitting}
                      isInvalid={Boolean(errors.helper)}
                      isClearable
                    />
                    {errors.helper ? (
                      <div className="invalid-feedback d-block">{errors.helper}</div>
                    ) : (
                      <Form.Text className="text-muted d-block mt-1">
                        Select one or multiple helpers assigned to this route.
                      </Form.Text>
                    )}
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="fare">
                    <Form.Label className="fw-semibold">Route Fee / Fare (₹)</Form.Label>
                    <Form.Control
                      type="number"
                      step="0.01"
                      name="fare"
                      placeholder="0.00"
                      value={formData.fare}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={handleChange}
                      disabled={submitting}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="status">
                    <Form.Label className="fw-semibold">
                      Status <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="status"
                      name="status"
                      options={STATUS_OPTIONS}
                      value={
                        STATUS_OPTIONS.find(
                          (o) => String(o.value) === String(formData.status)
                        ) || null
                      }
                      onChange={(opt) =>
                        handleChange({
                          target: { name: 'status', value: opt ? opt.value : '1' },
                        })
                      }
                      isDisabled={submitting}
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Form.Group>
                </Col>
              </Row>
            )}
          </Card.Body>

          <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate('/admin/transport/route')}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting || loading}>
              {submitting && <Spinner animation="border" size="sm" className="me-2" />}
              {submitting ? 'Submitting...' : 'Submit'}
            </Button>
          </Card.Footer>
        </Card>
      </Form>
    </div>
  );
};

export default EditRoute;
