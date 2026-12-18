import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import {
  fetchCertificateCategoryByIdApi,
  createCertificateCategoryApi,
  updateCertificateCategoryApi,
} from '../../../api/adminCertificate.api';
import AppSelect from '../../../components/common/AppSelect';
import { decodeParam } from '../../../utils/idHelper';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditCertificateCategory = () => {
  const { id: rawId } = useParams();
  const parsedId = decodeParam(rawId);
  const id = parsedId;
  const navigate = useNavigate();

  const isEdit = Boolean(parsedId);

  const [formData, setFormData] = useState({
    category_name: '',
    sort_order: '0',
    status: '1',
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isEdit) {
      const loadDetails = async () => {
        try {
          setLoading(true);
          const res = await fetchCertificateCategoryByIdApi(parsedId);
          const data = res?.data || res;
          if (data) {
            setFormData({
              category_name: data.category_name || '',
              sort_order: data.sort_order !== undefined && data.sort_order !== null ? String(data.sort_order) : '0',
              status: data.status !== undefined && data.status !== null ? String(data.status) : '1',
            });
          }
        } catch (err) {
          console.error('Failed to load category details:', err);
          toast.error(err.response?.data?.message || 'Failed to load category details.');
        } finally {
          setLoading(false);
        }
      };
      loadDetails();
    }
  }, [isEdit, parsedId]);

  // Client validation rules
  const validateField = (name, value) => {
    let error = '';
    const strVal = String(value ?? '').trim();

    if (name === 'category_name') {
      if (!strVal) {
        error = 'Category Name is required.';
      } else if (strVal.length < 2) {
        error = 'Category Name must be at least 2 characters.';
      } else if (strVal.length > 100) {
        error = 'Category Name cannot exceed 100 characters.';
      } else if (!/[a-zA-Z]/.test(strVal)) {
        error = 'Category Name must contain at least one alphabet letter.';
      }
    } else if (name === 'sort_order') {
      if (strVal !== '') {
        const num = Number(strVal);
        if (isNaN(num) || !Number.isInteger(num) || num < 0) {
          error = 'Sort Order must be a valid whole number (0 or higher).';
        } else if (num > 99999) {
          error = 'Sort Order cannot exceed 99,999.';
        }
      }
    } else if (name === 'status') {
      if (!['1', '2'].includes(String(value))) {
        error = 'Status must be either Active or Inactive.';
      }
    }

    return error;
  };

  const validateAll = (data) => {
    const newErrors = {};
    const nameErr = validateField('category_name', data.category_name);
    if (nameErr) newErrors.category_name = nameErr;

    const sortErr = validateField('sort_order', data.sort_order);
    if (sortErr) newErrors.sort_order = sortErr;

    const statusErr = validateField('status', data.status);
    if (statusErr) newErrors.status = statusErr;

    return newErrors;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (touched[name]) {
      const err = validateField(name, value);
      setErrors((prev) => ({
        ...prev,
        [name]: err,
      }));
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({
      ...prev,
      [name]: true,
    }));
    const err = validateField(name, value);
    setErrors((prev) => ({
      ...prev,
      [name]: err,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationErrors = validateAll(formData);
    setTouched({
      category_name: true,
      sort_order: true,
      status: true,
    });
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      const firstKey = Object.keys(validationErrors)[0];
      const el = document.getElementById(firstKey);
      if (el) el.focus();
      toast.error(validationErrors[firstKey] || 'Please fix the errors in the form.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        category_name: formData.category_name.trim(),
        sort_order: formData.sort_order !== '' ? Number(formData.sort_order) : 0,
        status: Number(formData.status),
      };

      if (isEdit) {
        await updateCertificateCategoryApi(parsedId, payload);
        toast.success('Certificate category updated successfully.');
      } else {
        await createCertificateCategoryApi(payload);
        toast.success('Certificate category created successfully.');
      }
      navigate('/admin/certificates/category');
    } catch (err) {
      console.error('Error saving category:', err);
      const serverErrors = err.response?.data?.errors;
      if (serverErrors && typeof serverErrors === 'object') {
        setErrors((prev) => ({
          ...prev,
          ...serverErrors,
        }));
      }
      const message =
        err.response?.data?.message ||
        (serverErrors && typeof serverErrors === 'object'
          ? Object.values(serverErrors)[0]
          : 'Failed to save certificate category.');
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Category' : 'Add Category'}</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/certificates/category">Category</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Category' : 'Add Category'}
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row>
        <Col md={12}>
          <Form onSubmit={handleSubmit} noValidate>
            {/* Category Card */}
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Category
                </Card.Title>
              </Card.Header>
              <Card.Body>
                {loading ? (
                  <div className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading category details...
                  </div>
                ) : (
                  <Row className="g-3">
                    <Col md={4}>
                      <Form.Group controlId="category_name">
                        <Form.Label className="fw-semibold">
                          Category Name <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="category_name"
                          placeholder="Category Name"
                          value={formData.category_name}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          isInvalid={Boolean(touched.category_name && errors.category_name)}
                          isValid={Boolean(touched.category_name && !errors.category_name)}
                          required
                        />
                        <Form.Control.Feedback type="invalid">
                          {errors.category_name}
                        </Form.Control.Feedback>
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="sort_order">
                        <Form.Label className="fw-semibold">Sort Order</Form.Label>
                        <Form.Control
                          type="number"
                          name="sort_order"
                          placeholder="Sort Order"
                          value={formData.sort_order}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          isInvalid={Boolean(touched.sort_order && errors.sort_order)}
                        />
                        <Form.Control.Feedback type="invalid">
                          {errors.sort_order}
                        </Form.Control.Feedback>
                      </Form.Group>
                    </Col>

                    <Col md={4}>
                      <Form.Group controlId="status">
                        <Form.Label className="fw-semibold">Status</Form.Label>
                        <AppSelect
                          inputId="status"
                          name="status"
                          options={STATUS_OPTIONS}
                          value={
                            STATUS_OPTIONS.find((o) => String(o.value) === String(formData.status)) ||
                            STATUS_OPTIONS[0]
                          }
                          onChange={(opt) =>
                            handleChange({ target: { name: 'status', value: opt ? opt.value : '1' } })
                          }
                          onBlur={() =>
                            handleBlur({ target: { name: 'status', value: formData.status } })
                          }
                          isInvalid={Boolean(touched.status && errors.status)}
                          className={touched.status && errors.status ? 'is-invalid' : ''}
                          isClearable={false}
                          isSearchable={false}
                          isDisabled={submitting}
                        />
                        <Form.Control.Feedback type="invalid">
                          {errors.status}
                        </Form.Control.Feedback>
                      </Form.Group>
                    </Col>
                  </Row>
                )}
              </Card.Body>

              <Card.Footer className="bg-white d-flex justify-content-end gap-2">
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={() => navigate('/admin/certificates/category')}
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
            {/* /Category Card */}
          </Form>
        </Col>
      </Row>
    </div>
  );
};

export default EditCertificateCategory;
