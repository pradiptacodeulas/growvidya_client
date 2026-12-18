import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import { fetchClassByIdApi, createClassApi, updateClassApi, fetchShiftsApi } from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditClass = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [shifts, setShifts] = useState([]);
  const [formData, setFormData] = useState({
    shift_id: '',
    class_name: '',
    sort_order: '1',
    status: '1',
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  const shiftOptions = useMemo(
    () =>
      shifts
        .filter((s) => Number(s.status) === 1 || String(s.id) === String(formData.shift_id))
        .map((s) => ({
          value: String(s.id),
          label: s.shift_name || `Shift ${s.id}`,
        })),
    [shifts, formData.shift_id]
  );

  useEffect(() => {
    loadShifts();
    if (isEdit) {
      fetchClassDetails();
    }
  }, [id]);

  const loadShifts = async () => {
    try {
      const res = await fetchShiftsApi();
      const shiftsList = Array.isArray(res?.data) ? res.data : [];
      setShifts(shiftsList);
      if (!isEdit && shiftsList.length > 0 && !formData.shift_id) {
        const firstActive = shiftsList.find((s) => Number(s.status) === 1);
        if (firstActive) {
          setFormData((prev) => ({ ...prev, shift_id: String(firstActive.id) }));
        }
      }
    } catch (err) {
      console.error('Failed to load shifts', err);
    }
  };

  const fetchClassDetails = async () => {
    try {
      setLoading(true);
      const res = await fetchClassByIdApi(id);
      const data = res?.data || res;
      if (data) {
        setFormData({
          shift_id: data.shift_id ? String(data.shift_id) : '',
          class_name: data.class_name || '',
          sort_order: data.sort_order !== undefined && data.sort_order !== null ? String(data.sort_order) : '1',
          status: data.status === 2 || data.status === 0 ? '2' : '1',
        });
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load class details.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.class_name.trim()) {
      return toast.warning('Please enter Class Name.');
    }
    if (!formData.shift_id) {
      return toast.warning('Please select a Shift.');
    }

    try {
      setSaving(true);
      const payload = {
        shift_id: formData.shift_id,
        class_name: formData.class_name.trim(),
        sort_order: Number(formData.sort_order) || 0,
        status: Number(formData.status),
      };

      if (isEdit) {
        await updateClassApi(id, payload);
        toast.success('Class updated successfully!');
      } else {
        await createClassApi(payload);
        toast.success('Class added successfully!');
      }
      navigate('/admin/academics/classes');
    } catch (err) {
      toast.error(err.message || 'Failed to save class.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Class' : 'Add Class'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/classes">Class</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Class' : 'Add Class'}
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
        <Form onSubmit={handleSubmit}>
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Class
              </Card.Title>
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
                        }))
                      }
                      placeholder="Select Shift"
                      isDisabled={saving}
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="class_name">
                    <Form.Label className="fw-semibold">
                      Class Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="class_name"
                      value={formData.class_name}
                      onChange={handleChange}
                      placeholder="e.g. I, II, Class 1"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="sort_order">
                    <Form.Label className="fw-semibold">
                      Sort Order <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="number"
                      name="sort_order"
                      value={formData.sort_order}
                      onChange={handleChange}
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="status">
                    <Form.Label className="fw-semibold">
                      Status <span className="text-danger">*</span>
                    </Form.Label>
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
                onClick={() => navigate('/admin/academics/classes')}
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

export default EditClass;
