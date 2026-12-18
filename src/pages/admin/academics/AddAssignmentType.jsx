import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import { createAssignmentTypeApi } from '../../../api/adminAcademic.api';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const AddAssignmentType = () => {
  const navigate = useNavigate();

  const [typeName, setTypeName] = useState('');
  const [status, setStatus] = useState('1');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!typeName.trim()) {
      return toast.warning('Please enter the assignment type name.');
    }
    try {
      setSubmitting(true);
      await createAssignmentTypeApi({
        type_name: typeName.trim(),
        status: Number(status),
      });
      toast.success('Assignment type added successfully!');
      navigate('/admin/academics/assignment-types');
    } catch (err) {
      toast.error(err.message || 'Failed to add assignment type.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Add Assignment Type</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/assignment-types">Assignment Types</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Add Assignment Type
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
                  Saving...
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

export default AddAssignmentType;
