import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import { fetchShiftByIdApi, updateShiftApi, createShiftApi } from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditShift = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();
  const isEdit = Boolean(id);

  const [formData, setFormData] = useState({
    shift_name: '',
    start_time: '08:00',
    end_time: '10:00',
    status: '1',
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit) {
      fetchShiftDetails();
    }
  }, [id]);

  const fetchShiftDetails = async () => {
    try {
      setLoading(true);
      const res = await fetchShiftByIdApi(id);
      const data = res?.data || res;
      if (data) {
        setFormData({
          shift_name: data.shift_name || '',
          start_time: data.start_time ? String(data.start_time).slice(0, 5) : '08:00',
          end_time: data.end_time ? String(data.end_time).slice(0, 5) : '10:00',
          status: data.status === 2 || data.status === 0 ? '2' : '1',
        });
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load shift details.');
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
    if (!formData.shift_name.trim()) {
      return toast.warning('Please enter Shift Name.');
    }

    try {
      setSaving(true);
      const payload = {
        shift_name: formData.shift_name,
        start_time: formData.start_time,
        end_time: formData.end_time,
        status: Number(formData.status),
      };

      if (isEdit) {
        await updateShiftApi(id, payload);
        toast.success('Shift updated successfully!');
      } else {
        await createShiftApi(payload);
        toast.success('Shift added successfully!');
      }
      navigate('/admin/academics/shifts');
    } catch (err) {
      toast.error(err.message || 'Failed to save shift.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Shift' : 'Add Shift'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/shifts">Shift</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Shift' : 'Add Shift'}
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
                Shift
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={3}>
                  <Form.Group controlId="shift_name">
                    <Form.Label className="fw-semibold">
                      Shift Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="shift_name"
                      value={formData.shift_name}
                      onChange={handleChange}
                      placeholder="e.g. Morning, Day, Evening"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="start_time">
                    <Form.Label className="fw-semibold">
                      Start Time <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="time"
                      value={formData.start_time}
                      name="start_time"
                      onChange={handleChange}
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="end_time">
                    <Form.Label className="fw-semibold">
                      End Time <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="time"
                      value={formData.end_time}
                      name="end_time"
                      onChange={handleChange}
                      required
                    />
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
                onClick={() => navigate('/admin/academics/shifts')}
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

export default EditShift;
