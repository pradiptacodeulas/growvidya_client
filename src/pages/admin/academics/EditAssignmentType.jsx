import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchAssignmentTypeByIdApi,
  updateAssignmentTypeApi,
} from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditAssignmentType = () => {
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();

  const [typeName, setTypeName] = useState('');
  const [status, setStatus] = useState('1');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await fetchAssignmentTypeByIdApi(id);
      const data = res?.data || res;
      if (!data) {
        toast.error('Assignment type not found.');
        return navigate('/admin/academics/assignment-types');
      }
      setTypeName(data.type_name || '');
      setStatus(String(data.status || '1'));
    } catch (err) {
      toast.error('Failed to load assignment type details.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!typeName.trim()) {
      return toast.warning('Please enter the assignment type name.');
    }
    try {
      setSubmitting(true);
      await updateAssignmentTypeApi(id, {
        type_name: typeName.trim(),
        status: Number(status),
      });
      toast.success('Assignment type updated successfully!');
      navigate('/admin/academics/assignment-types');
    } catch (err) {
      toast.error(err.message || 'Failed to update assignment type.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="content">
        <div className="d-flex justify-content-center align-items-center py-5">
          <Spinner animation="border" variant="primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </Spinner>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Edit Assignment Types</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/assignment-types">Assignment Types</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Edit Assignment Types
              </li>
            </ol>
          </nav>
        </div>
      </div>
      {/* /Page Header */}

      <Form onSubmit={handleSubmit}>
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Assignment Types
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Row className="g-3">
              <Col md={6}>
                <Form.Group controlId="type_name">
                  <Form.Label className="fw-semibold">
                    Type <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    name="type_name"
                    value={typeName}
                    onChange={(e) => setTypeName(e.target.value)}
                    placeholder="e.g. Homework, Classwork"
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
                      STATUS_OPTIONS.find((opt) => opt.value === String(status)) ||
                      STATUS_OPTIONS[0]
                    }
                    onChange={(opt) => setStatus(opt ? opt.value : '1')}
                    isSearchable={false}
                    isClearable={false}
                    isDisabled={submitting}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Card.Body>

          <Card.Footer className="bg-white d-flex justify-content-end gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate('/admin/academics/assignment-types')}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? (
                <>
                  <Spinner animation="border" size="sm" className="me-1" />
                  Updating...
                </>
              ) : (
                'Submit'
              )}
            </Button>
          </Card.Footer>
        </Card>
      </Form>
    </div>
  );
};

export default EditAssignmentType;
