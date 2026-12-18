import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchHouseByIdApi,
  fetchHousesApi,
  createHouseApi,
  updateHouseApi,
} from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditHouse = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [formData, setFormData] = useState({
    house_name: '',
    sort_order: '1',
    status: '1',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, [rawId]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      if (isEdit) {
        let houseData = null;
        try {
          const res = await fetchHouseByIdApi(id);
          houseData = res?.data || res;
        } catch (e) {
          // Fallback to fetch all houses and find matching id
          const allRes = await fetchHousesApi();
          const list = Array.isArray(allRes?.data) ? allRes.data : Array.isArray(allRes) ? allRes : [];
          houseData = list.find((h) => String(h.id) === String(id));
        }

        if (houseData) {
          setFormData({
            house_name: houseData.house_name || '',
            sort_order: houseData.sort_order !== undefined && houseData.sort_order !== null ? String(houseData.sort_order) : '1',
            status: houseData.status === 2 || houseData.status === 0 ? '2' : '1',
          });
        } else {
          toast.error('House record not found.');
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load house details.');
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
    if (!formData.house_name.trim()) {
      return toast.warning('Please enter House Name.');
    }

    try {
      setSaving(true);
      const payload = {
        house_name: formData.house_name.trim(),
        sort_order: Number(formData.sort_order) || 1,
        status: Number(formData.status),
      };

      if (isEdit) {
        await updateHouseApi(id, payload);
        toast.success('House updated successfully!');
      } else {
        await createHouseApi(payload);
        toast.success('House created successfully!');
      }
      navigate('/admin/academics/houses');
    } catch (err) {
      toast.error(err.message || 'Failed to save house.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit House' : 'Add House'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/houses">House</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit House' : 'Add House'}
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
                House
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="house_name">
                    <Form.Label className="fw-semibold">
                      House Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="house_name"
                      value={formData.house_name}
                      onChange={handleChange}
                      placeholder="e.g. Red, Green, Blue"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="sort_order">
                    <Form.Label className="fw-semibold">
                      Sort Order <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="sort_order"
                      value={formData.sort_order}
                      onChange={handleChange}
                      placeholder="1"
                      required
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
                onClick={() => navigate('/admin/academics/houses')}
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

export default EditHouse;
