import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, InputGroup, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchPeriodByIdApi,
  fetchShiftsApi,
  createPeriodApi,
  updatePeriodApi,
} from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const formatTime12h = (timeVal) => {
  if (!timeVal) return '';
  const match = String(timeVal).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(timeVal);
  let hours = Number(match[1]);
  const minutes = match[2];
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
};

const EditPeriod = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [shifts, setShifts] = useState([]);
  const [formData, setFormData] = useState({
    shift_id: '',
    period_name: '',
    start_time: '',
    end_time: '',
    status: '1',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadInitialData();
    const handleBranchChange = () => {
      loadInitialData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [rawId]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      const requests = [fetchShiftsApi()];
      if (isEdit) {
        requests.push(fetchPeriodByIdApi(id));
      }

      const [shiftRes, periodDetailRes] = await Promise.all(requests);

      const shiftList = Array.isArray(shiftRes?.data)
        ? shiftRes.data
        : Array.isArray(shiftRes)
        ? shiftRes
        : [];

      if (isEdit) {
        const periodData = periodDetailRes?.data || periodDetailRes || null;
        if (periodData && periodData.id) {
          const selectableShifts = shiftList.filter(
            (s) => Number(s.status) === 1 || String(s.id) === String(periodData.shift_id)
          );
          setShifts(selectableShifts);

          setFormData({
            shift_id: periodData.shift_id ? String(periodData.shift_id) : '',
            period_name: periodData.period_name || '',
            start_time: periodData.start_time ? String(periodData.start_time).slice(0, 5) : '',
            end_time: periodData.end_time ? String(periodData.end_time).slice(0, 5) : '',
            status: periodData.status === 2 || periodData.status === 0 ? '2' : '1',
          });
        } else {
          setShifts(shiftList.filter((s) => Number(s.status) === 1));
          toast.error('Period record not found.');
        }
      } else {
        setShifts(shiftList.filter((s) => Number(s.status) === 1));
        setFormData({
          shift_id: '',
          period_name: '',
          start_time: '',
          end_time: '',
          status: '1',
        });
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load period details.');
    } finally {
      setLoading(false);
    }
  };

  const selectedShift = useMemo(
    () => shifts.find((s) => String(s.id) === String(formData.shift_id)) || null,
    [shifts, formData.shift_id]
  );

  const shiftOptions = useMemo(
    () =>
      shifts.map((s) => ({
        value: String(s.id),
        label: s.shift_name || `Shift ${s.id}`,
      })),
    [shifts]
  );

  const selectedShiftSummary = useMemo(() => {
    if (!selectedShift?.start_time || !selectedShift?.end_time) return null;
    return {
      label: String(selectedShift.shift_name || '').trim() || 'Selected Shift',
      formattedStart: formatTime12h(selectedShift.start_time),
      formattedEnd: formatTime12h(selectedShift.end_time),
    };
  }, [selectedShift]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'shift_id') {
      setFormData((prev) => ({
        ...prev,
        shift_id: value,
        start_time: '',
        end_time: '',
      }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.shift_id) {
      return toast.warning('Please select a Shift.');
    }
    if (!formData.period_name.trim()) {
      return toast.warning('Please enter Period Name.');
    }
    if (!formData.start_time) {
      return toast.warning('Please select Start Time.');
    }
    if (!formData.end_time) {
      return toast.warning('Please select End Time.');
    }

    try {
      setSaving(true);
      let formattedStart = formData.start_time.trim();
      let formattedEnd = formData.end_time.trim();
      if (formattedStart.length === 5) formattedStart += ':00';
      if (formattedEnd.length === 5) formattedEnd += ':00';

      const payload = {
        shift_id: formData.shift_id,
        period_name: formData.period_name.trim(),
        start_time: formattedStart,
        end_time: formattedEnd,
        status: Number(formData.status),
      };

      if (isEdit) {
        await updatePeriodApi(id, payload);
        toast.success('Period updated successfully!');
      } else {
        await createPeriodApi(payload);
        toast.success('Period created successfully!');
      }
      navigate('/admin/academics/periods');
    } catch (err) {
      if (err?.response?.status === 400) {
        toast.warning(err.message || 'Unable to save period due to a timing conflict.');
      } else {
        toast.error(err.message || 'Failed to save period.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Period' : 'Add Period'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/periods">Period</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Period' : 'Add Period'}
              </li>
            </ol>
          </nav>
        </div>
      </div>
      {/* /Page Header */}

      {loading ? (
        <Card className="p-5 text-center shadow-sm">
          <Spinner animation="border" variant="primary" className="mx-auto" role="status" />
        </Card>
      ) : (
        <Form onSubmit={handleSubmit} noValidate>
          <Card className="shadow-sm">
            <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Period
              </Card.Title>
              {selectedShiftSummary && (
                <Badge bg="light" text="dark" className="border px-3 py-2 fw-medium">
                  <i className="ti ti-clock me-1 text-primary"></i>
                  {selectedShiftSummary.label}: {selectedShiftSummary.formattedStart} -{' '}
                  {selectedShiftSummary.formattedEnd}
                </Badge>
              )}
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={3}>
                  <Form.Group controlId="shift_id">
                    <Form.Label className="fw-semibold">
                      Shift <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="shift_id"
                      options={shiftOptions}
                      value={
                        shiftOptions.find(
                          (opt) => String(opt.value) === String(formData.shift_id)
                        ) || null
                      }
                      onChange={(opt) =>
                        setFormData((prev) => ({
                          ...prev,
                          shift_id: opt?.value ?? '',
                          start_time: '',
                          end_time: '',
                        }))
                      }
                      placeholder="Select Shift"
                      isDisabled={saving}
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="period_name">
                    <Form.Label className="fw-semibold">
                      Period Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="period_name"
                      value={formData.period_name}
                      onChange={handleChange}
                      placeholder="Enter period name"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="start_time">
                    <Form.Label className="fw-semibold">
                      Start Time <span className="text-danger">*</span>
                    </Form.Label>
                    <InputGroup>
                      <Form.Control
                        type="time"
                        className={!formData.shift_id ? 'bg-light' : ''}
                        value={String(formData.start_time || '').slice(0, 5)}
                        name="start_time"
                        placeholder="Select start time"
                        onChange={handleChange}
                        disabled={!formData.shift_id}
                        required
                      />
                      <InputGroup.Text className="bg-light">
                        <i className="ti ti-clock"></i>
                      </InputGroup.Text>
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="end_time">
                    <Form.Label className="fw-semibold">
                      End Time <span className="text-danger">*</span>
                    </Form.Label>
                    <InputGroup>
                      <Form.Control
                        type="time"
                        className={!formData.shift_id ? 'bg-light' : ''}
                        value={String(formData.end_time || '').slice(0, 5)}
                        name="end_time"
                        placeholder="Select end time"
                        onChange={handleChange}
                        disabled={!formData.shift_id}
                        required
                      />
                      <InputGroup.Text className="bg-light">
                        <i className="ti ti-clock"></i>
                      </InputGroup.Text>
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="status">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <AppSelect
                      id="status"
                      name="status"
                      options={STATUS_OPTIONS}
                      value={
                        STATUS_OPTIONS.find((opt) => opt.value === String(formData.status)) ||
                        STATUS_OPTIONS[0]
                      }
                      onChange={(opt) =>
                        handleChange({
                          target: { name: 'status', value: opt ? opt.value : '1' },
                        })
                      }
                      isSearchable={false}
                      isClearable={false}
                      isDisabled={saving}
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => navigate('/admin/academics/periods')}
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
                ) : (
                  'Submit'
                )}
              </Button>
            </Card.Footer>
          </Card>
        </Form>
      )}
    </div>
  );
};

export default EditPeriod;
