import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchSectionByIdApi,
  fetchSectionsApi,
  fetchClassesApi,
  createSectionApi,
  updateSectionApi,
} from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditSection = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [classes, setClasses] = useState([]);
  const [formData, setFormData] = useState({
    class_id: '',
    section_name: '',
    capacity: '100',
    note: '',
    sort_order: '1',
    status: '1',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: c.class_name || `Class ${c.id}`,
      })),
    [classes]
  );

  useEffect(() => {
    loadInitialData();
  }, [rawId]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      const clsRes = await fetchClassesApi().catch(() => ({ data: [] }));
      const clsList = Array.isArray(clsRes?.data) ? clsRes.data : Array.isArray(clsRes) ? clsRes : [];
      setClasses(clsList);

      if (isEdit) {
        let secData = null;
        try {
          const res = await fetchSectionByIdApi(id);
          secData = res?.data || res;
        } catch (e) {
          // Fallback to fetch all sections and find matching id
          const allRes = await fetchSectionsApi();
          const list = Array.isArray(allRes?.data) ? allRes.data : Array.isArray(allRes) ? allRes : [];
          secData = list.find((s) => String(s.id) === String(id));
        }

        if (secData) {
          setFormData({
            class_id: secData.class_id ? String(secData.class_id) : (clsList[0]?.id ? String(clsList[0].id) : ''),
            section_name: secData.section_name || '',
            capacity: secData.capacity !== undefined && secData.capacity !== null ? String(secData.capacity) : '100',
            note: secData.note || '',
            sort_order: secData.sort_order !== undefined && secData.sort_order !== null ? String(secData.sort_order) : '1',
            status: secData.status === 2 || secData.status === 0 ? '2' : '1',
          });
        } else {
          toast.error('Section record not found.');
        }
      } else {
        if (clsList.length > 0) {
          setFormData((prev) => ({
            ...prev,
            class_id: String(clsList[0].id),
          }));
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load section details.');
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
    if (!formData.class_id) {
      return toast.warning('Please select a Class.');
    }
    if (!formData.section_name.trim()) {
      return toast.warning('Please enter Section Name.');
    }

    try {
      setSaving(true);
      const payload = {
        class_id: formData.class_id,
        section_name: formData.section_name.trim(),
        capacity: Number(formData.capacity) || 0,
        note: (formData.note || '').trim(),
        sort_order: Number(formData.sort_order) || 1,
        status: Number(formData.status),
      };

      if (isEdit) {
        await updateSectionApi(id, payload);
        toast.success('Section updated successfully!');
      } else {
        await createSectionApi(payload);
        toast.success('Section created successfully!');
      }
      navigate('/admin/academics/sections');
    } catch (err) {
      toast.error(err.message || 'Failed to save section.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Section' : 'Add Section'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/sections">Sections</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Section' : 'Add Section'}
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
                Section
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="class_id">
                    <Form.Label className="fw-semibold">
                      Class <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="class_id"
                      options={classOptions}
                      value={
                        classOptions.find(
                          (opt) => String(opt.value) === String(formData.class_id)
                        ) || null
                      }
                      onChange={(opt) =>
                        setFormData((prev) => ({
                          ...prev,
                          class_id: opt?.value ?? '',
                        }))
                      }
                      placeholder="Select Class"
                      isDisabled={saving}
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="section_name">
                    <Form.Label className="fw-semibold">
                      Section Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="section_name"
                      value={formData.section_name}
                      onChange={handleChange}
                      placeholder="e.g. A, B, C"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="capacity">
                    <Form.Label className="fw-semibold">
                      Capacity <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="capacity"
                      value={formData.capacity}
                      onChange={handleChange}
                      placeholder="100"
                      required
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="note">
                    <Form.Label className="fw-semibold">Note</Form.Label>
                    <Form.Control
                      type="text"
                      name="note"
                      value={formData.note}
                      onChange={handleChange}
                      placeholder="Note"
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
                onClick={() => navigate('/admin/academics/sections')}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" id="submitBtn" variant="primary" disabled={saving}>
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

export default EditSection;
