import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Breadcrumb, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchHostelRoomByIdApi,
  createHostelRoomApi,
  updateHostelRoomApi,
  fetchHostelsApi,
} from '../../../api/adminHostel.api';
import { decodeParam } from '../../../utils/idHelper';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditHostelRoom = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [hostels, setHostels] = useState([]);
  const [formData, setFormData] = useState({
    hostel_id: '',
    room_number: '',
    sort_order: '1',
    status: '1',
  });
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const initData = async () => {
      try {
        setLoading(true);
        // Load hostels dropdown
        const hRes = await fetchHostelsApi().catch(() => null);
        const hostelList = Array.isArray(hRes?.data) ? hRes.data : [];
        setHostels(hostelList);

        if (isEdit) {
          const roomRes = await fetchHostelRoomByIdApi(id);
          const r = roomRes?.data || roomRes;
          if (r) {
            setFormData({
              hostel_id: r.hostel_id ? String(r.hostel_id) : '',
              room_number:
                r.room_number !== undefined && r.room_number !== null ? String(r.room_number) : '',
              sort_order: r.sort_order !== undefined ? String(r.sort_order) : '1',
              status: r.status !== undefined ? String(r.status) : '1',
            });
          }
        } else if (Array.isArray(hostelList) && hostelList.length > 0) {
          setFormData((prev) => ({ ...prev, hostel_id: String(hostelList[0].id) }));
        }
      } catch (err) {
        console.error('Error initializing hostel room form:', err);
        toast.error('Failed to load form details.');
      } finally {
        setLoading(false);
      }
    };
    initData();
  }, [id, isEdit]);

  const hostelOptions = useMemo(
    () =>
      hostels.map((h) => ({
        value: String(h.id),
        label: h.hostel_name || `Hostel #${h.id}`,
      })),
    [hostels]
  );

  const selectedHostelOption = useMemo(
    () => hostelOptions.find((opt) => String(opt.value) === String(formData.hostel_id)) || null,
    [hostelOptions, formData.hostel_id]
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.hostel_id) {
      toast.error('Please select a hostel.');
      return;
    }
    const trimmedRoomNumber = String(formData.room_number ?? '').trim();
    if (!trimmedRoomNumber) {
      toast.error('Please enter a room number.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = { ...formData, room_number: trimmedRoomNumber };
      if (isEdit) {
        await updateHostelRoomApi(id, payload);
        toast.success('Hostel room updated successfully.');
      } else {
        await createHostelRoomApi(payload);
        toast.success('Hostel room created successfully.');
      }
      navigate('/admin/hostel/rooms');
    } catch (err) {
      console.error('Error saving hostel room:', err);
      toast.error(err?.response?.data?.message || 'Failed to save hostel room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Hostel Rooms' : 'Add Hostel Rooms'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/hostel/rooms' }}>
              Hostel Rooms
            </Breadcrumb.Item>
            <Breadcrumb.Item active>
              {isEdit ? 'Edit Hostel Rooms' : 'Add Hostel Rooms'}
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
                  Hostel Room Details
                </Card.Title>
              </Card.Header>
              <Card.Body>
                {loading ? (
                  <div className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading room details...
                  </div>
                ) : (
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="hostel_id">
                        <Form.Label className="fw-semibold">
                          Hostel Name <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          id="hostel_id"
                          options={hostelOptions}
                          value={selectedHostelOption}
                          onChange={(opt) =>
                            setFormData((prev) => ({
                              ...prev,
                              hostel_id: opt ? String(opt.value) : '',
                            }))
                          }
                          placeholder="Select Hostel"
                          isDisabled={loading || submitting}
                          isClearable
                        />
                      </Form.Group>
                    </Col>

                    <Col md={6}>
                      <Form.Group controlId="room_number">
                        <Form.Label className="fw-semibold">
                          Room Number <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="room_number"
                          value={formData.room_number}
                          onChange={handleChange}
                          placeholder="e.g. 101, 102"
                          disabled={submitting}
                          required
                        />
                      </Form.Group>
                    </Col>

                    <Col md={6}>
                      <Form.Group controlId="sort_order">
                        <Form.Label className="fw-semibold">
                          Sort Order <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="number"
                          name="sort_order"
                          value={formData.sort_order}
                          onChange={handleChange}
                          placeholder="1"
                          disabled={submitting}
                          required
                        />
                      </Form.Group>
                    </Col>

                    <Col md={6}>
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
                  onClick={() => navigate('/admin/hostel/rooms')}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={submitting || loading}>
                  {submitting && <Spinner animation="border" size="sm" className="me-2" />}
                  {submitting ? 'Saving...' : 'Submit'}
                </Button>
              </Card.Footer>
            </Card>
          </Form>
        </Col>
      </Row>
    </div>
  );
};

export default EditHostelRoom;
