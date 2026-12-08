import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
} from 'react-bootstrap';
import {
  fetchVehicleByIdApi,
  createVehicleApi,
  updateVehicleApi,
  checkVehicleDuplicateApi,
} from '../../../api/adminTransport.api';
import { decodeParam } from '../../../utils/idHelper';
import { resolveImageUrl } from '../../../utils/url.util';
import AppSelect from '../../../components/common/AppSelect';

const MAX_IMAGE_SIZE_BYTES = 1 * 1024 * 1024; // 1 MB limit
const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditBus = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEditing = Boolean(id);

  const [formData, setFormData] = useState({
    name: '',
    number_plate: '',
    seat: '',
    color: '',
    status: '1',
  });

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [, setExistingImage] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [fileSizeInfo, setFileSizeInfo] = useState('');
  const [numberPlateError, setNumberPlateError] = useState('');

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadBusData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await fetchVehicleByIdApi(id);
      const data = res?.data?.vehicle || res?.data || res?.vehicle;
      if (data) {
        setFormData({
          name: data.name || '',
          number_plate: data.number_plate || '',
          seat: data.seat !== undefined ? String(data.seat) : '',
          color: data.color || '',
          status: String(data.status !== undefined ? data.status : 1),
        });
        if (data.image) {
          setExistingImage(data.image);
          setImagePreview(resolveImageUrl(data.image));
          setRemoveImage(false);
        }
      } else {
        toast.error('Bus details not found.');
        navigate('/admin/transport/bus');
      }
    } catch (err) {
      console.error('Error fetching bus details:', err);
      toast.error('Failed to load bus details.');
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    loadBusData();
  }, [loadBusData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === 'number_plate' && numberPlateError) {
      setNumberPlateError('');
    }
  };

  const handleNumberPlateBlur = async (e) => {
    const val = (e.target.value || '').trim();
    if (!val) {
      setNumberPlateError('');
      return;
    }
    try {
      const res = await checkVehicleDuplicateApi({
        number_plate: val,
        exclude_id: id || undefined,
      });
      if (res?.data?.isNumberPlateDuplicate) {
        setNumberPlateError(res?.data?.message || 'A bus with this number plate already exists.');
      } else {
        setNumberPlateError('');
      }
    } catch {
      // ignore error on live blur check
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.warning('Please select a valid image file (JPG, PNG, WEBP, SVG).');
      e.target.value = '';
      return;
    }

    const formattedSize =
      file.size < 1024 * 1024
        ? `${(file.size / 1024).toFixed(1)} KB`
        : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;

    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      toast.error(
        `Image size is ${formattedSize}, which exceeds the 1 MB limit. Please upload an image under 1 MB.`
      );
      e.target.value = '';
      return;
    }

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setFileSizeInfo(formattedSize);
    setRemoveImage(false);
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
    setFileSizeInfo('');
    setRemoveImage(true);
    const input = document.getElementById('bus_image_input');
    if (input) input.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.warning('Please enter Bus Name.');
      return;
    }
    if (!formData.number_plate.trim()) {
      toast.warning('Please enter Bus Number Plate.');
      return;
    }
    if (!formData.seat) {
      toast.warning('Please enter Seat Capacity.');
      return;
    }
    if (!formData.color.trim()) {
      toast.warning('Please enter Bus Color.');
      return;
    }
    if (numberPlateError) {
      toast.warning(numberPlateError);
      return;
    }

    try {
      setSubmitting(true);
      const dupRes = await checkVehicleDuplicateApi({
        number_plate: formData.number_plate.trim(),
        exclude_id: id || undefined,
      });
      if (dupRes?.data?.isNumberPlateDuplicate) {
        const msg = dupRes?.data?.message || 'A bus with this number plate already exists.';
        setNumberPlateError(msg);
        toast.error(msg);
        setSubmitting(false);
        return;
      }

      const payload = new FormData();
      payload.append('name', formData.name.trim());
      payload.append('number_plate', formData.number_plate.trim());
      payload.append('seat', formData.seat);
      payload.append('color', formData.color.trim());
      payload.append('status', formData.status);

      if (imageFile) {
        payload.append('image', imageFile);
      } else if (removeImage) {
        payload.append('remove_image', 'true');
      }

      if (isEditing) {
        await updateVehicleApi(id, payload);
        toast.success('Bus updated successfully!');
      } else {
        await createVehicleApi(payload);
        toast.success('Bus added successfully!');
      }
      navigate('/admin/transport/bus');
    } catch (err) {
      console.error('Error saving bus:', err);
      const errMsg = err.response?.data?.message || err.message || 'Failed to save bus.';
      if (errMsg.toLowerCase().includes('number plate')) {
        setNumberPlateError(errMsg);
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
          <h3 className="mb-1 fw-bold">{isEditing ? 'Edit Bus' : 'Add Bus'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/transport/bus' }}>
              Bus List
            </Breadcrumb.Item>
            <Breadcrumb.Item active>{isEditing ? 'Edit Bus' : 'Add Bus'}</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Form onSubmit={handleSubmit}>
        <Card className="shadow-sm">
          <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between">
            <Card.Title as="h5" className="mb-0 fw-bold">
              {isEditing ? 'Edit Bus' : 'Add Bus'}
            </Card.Title>
          </Card.Header>

          <Card.Body>
            {loading ? (
              <div className="text-center py-5 text-muted">
                <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                Loading bus details...
              </div>
            ) : (
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="name">
                    <Form.Label className="fw-semibold">
                      Bus Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="name"
                      value={formData.name}
                      onChange={handleChange}
                      placeholder="e.g. Tata Marcopolo"
                      required
                      disabled={submitting}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="number_plate">
                    <Form.Label className="fw-semibold">
                      Bus Number Plate <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="number_plate"
                      value={formData.number_plate}
                      onChange={handleChange}
                      onBlur={handleNumberPlateBlur}
                      placeholder="e.g. WB-01-AB-1234"
                      isInvalid={Boolean(numberPlateError)}
                      required
                      disabled={submitting}
                    />
                    {numberPlateError && (
                      <Form.Control.Feedback type="invalid">
                        {numberPlateError}
                      </Form.Control.Feedback>
                    )}
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="seat">
                    <Form.Label className="fw-semibold">
                      Seat (Total Number) <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="number"
                      min="1"
                      max="150"
                      name="seat"
                      value={formData.seat}
                      onChange={handleChange}
                      placeholder="e.g. 35"
                      required
                      disabled={submitting}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="color">
                    <Form.Label className="fw-semibold">
                      Color <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="color"
                      value={formData.color}
                      onChange={handleChange}
                      placeholder="e.g. Yellow"
                      required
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

                <Col md={4}>
                  <Form.Group controlId="bus_image_input">
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <Form.Label className="fw-semibold mb-0">
                        Bus Image <small className="text-muted fw-normal">(Optional, Max 1 MB)</small>
                      </Form.Label>
                      {fileSizeInfo && (
                        <Badge bg="light" text="primary" className="border fw-normal">
                          {fileSizeInfo}
                        </Badge>
                      )}
                    </div>
                    <Form.Control
                      type="file"
                      accept="image/*"
                      onChange={handleImageChange}
                      disabled={submitting}
                    />
                    {imagePreview && (
                      <div className="d-flex align-items-center gap-2 mt-2 p-2 bg-light rounded border">
                        <img
                          src={imagePreview}
                          alt="Bus Preview"
                          className="rounded border flex-shrink-0"
                          style={{ width: '48px', height: '48px', objectFit: 'cover' }}
                        />
                        <div className="flex-grow-1 overflow-hidden">
                          <span className="small text-truncate d-block fw-medium">
                            {imageFile ? imageFile.name : 'Current Image'}
                          </span>
                          <span className="small text-success">
                            <i className="ti ti-check me-1"></i>Within 1 MB limit
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="outline-danger"
                          size="sm"
                          onClick={handleRemoveImage}
                          title="Remove Image"
                          disabled={submitting}
                        >
                          <i className="ti ti-trash"></i>
                        </Button>
                      </div>
                    )}
                  </Form.Group>
                </Col>
              </Row>
            )}
          </Card.Body>

          <Card.Footer className="bg-white d-flex justify-content-end gap-2 py-3">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate('/admin/transport/bus')}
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

export default EditBus;
