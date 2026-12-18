import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Breadcrumb, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import {
  fetchHostelByIdApi,
  createHostelApi,
  updateHostelApi,
} from '../../../api/adminHostel.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditHostel = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [formData, setFormData] = useState({
    hostel_name: '',
    hostel_fee: '0.00',
    sort_order: '1',
    status: '1',
  });
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isEdit) {
      const loadHostel = async () => {
        try {
          setLoading(true);
          const res = await fetchHostelByIdApi(id);
          const h = res?.data || res;
          if (h) {
            setFormData({
              hostel_name: h.hostel_name || '',
              hostel_fee: h.hostel_fee !== undefined ? String(h.hostel_fee) : '0.00',
              sort_order: h.sort_order !== undefined ? String(h.sort_order) : '1',
              status: h.status !== undefined ? String(h.status) : '1',
            });
          }
        } catch (err) {
          console.error('Error fetching hostel:', err);
          toast.error('Failed to load hostel details.');
        } finally {
          setLoading(false);
        }
      };
      loadHostel();
    }
  }, [id, isEdit]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.hostel_name.trim()) {
      toast.error('Please enter a hostel name.');
      return;
    }

    try {
      setSubmitting(true);
      if (isEdit) {
        await updateHostelApi(id, formData);
        toast.success('Hostel updated successfully.');
      } else {
        await createHostelApi(formData);
        toast.success('Hostel created successfully.');
      }
      navigate('/admin/hostel/list');
    } catch (err) {
      console.error('Error saving hostel:', err);
      toast.error(err?.response?.data?.message || 'Failed to save hostel.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Hostel List' : 'Add Hostel List'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/hostel/list' }}>
              Hostel List
            </Breadcrumb.Item>
            <Breadcrumb.Item active>
              {isEdit ? 'Edit Hostel List' : 'Add Hostel List'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Row>
        <Col md={12}>
          <Form onSubmit={handleSubmit}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Hostel Details
                </Card.Title>
              </Card.Header>
              <Card.Body>
                {loading ? (
                  <div className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading hostel details...
                  </div>
                ) : (
                  <Row className="g-3">
                    <Col md={4}>
                      <Form.Group controlId="hostel_name">
                        <Form.Label className="fw-semibold">
                          Hostel Name <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="hostel_name"
                          value={formData.hostel_name}
                          onChange={handleChange}
                          disabled={submitting}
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
                          disabled={submitting}
                          required
                        />
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="hostel_fee">
                        <Form.Label className="fw-semibold">Hostel Fee (₹)</Form.Label>
                        <Form.Control
                          type="number"
                          step="0.01"
                          name="hostel_fee"
                          value={formData.hostel_fee}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={handleChange}
                          placeholder="0.00"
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
                          inputId="status"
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
                  onClick={() => navigate('/admin/hostel/list')}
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
        </Col>
      </Row>
    </div>
  );
};

export default EditHostel;
