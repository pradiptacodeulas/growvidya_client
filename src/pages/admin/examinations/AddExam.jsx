import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import adminExaminationApi from '../../../api/adminExamination.api';
import AppSelect from '../../../components/common/AppSelect';
import { decodeParam } from '../../../utils/idHelper';

const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

const AddExam = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [formData, setFormData] = useState({
    exam_name: '',
    status: 1,
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit) {
      fetchExamDetails();
    }
  }, [id]);

  const fetchExamDetails = async () => {
    try {
      setLoading(true);
      const res = await adminExaminationApi.getExamById(id);
      if (res?.data?.exam) {
        const ex = res.data.exam;
        setFormData({
          exam_name: ex.exam_name || '',
          status: ex.status !== undefined ? ex.status : 1,
        });
      } else {
        toast.error('Exam not found.');
        navigate('/admin/examinations/exams');
      }
    } catch (err) {
      console.error('Error fetching exam details:', err);
      toast.error(err.message || 'Failed to fetch exam details.');
      navigate('/admin/examinations/exams');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'status' ? parseInt(value, 10) : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.exam_name.trim()) {
      toast.warning('Please enter Exam Name.');
      return;
    }

    try {
      setSaving(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const payload = {
        ...formData,
        ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
      };

      if (isEdit) {
        await adminExaminationApi.updateExam(id, payload);
        toast.success(`Exam "${formData.exam_name}" updated successfully!`);
      } else {
        await adminExaminationApi.createExam(payload);
        toast.success(`Exam "${formData.exam_name}" created successfully!`);
      }
      navigate('/admin/examinations/exams');
    } catch (err) {
      console.error('Error saving exam:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save exam.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Exam' : 'Add Exam'}</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/examinations/exams">Exam</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Exam' : 'Add Exam'}
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row>
        <Col md={12}>
          {loading ? (
            <Card className="shadow-sm">
              <Card.Body className="p-5 text-center">
                <Spinner animation="border" variant="primary" role="status">
                  <span className="visually-hidden">Loading...</span>
                </Spinner>
                <p className="mt-2 mb-0 text-muted">Loading exam details...</p>
              </Card.Body>
            </Card>
          ) : (
            <Form onSubmit={handleSubmit}>
              {/* Exam Card */}
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Exam
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    <Col md={6}>
                      <Form.Group controlId="exam">
                        <Form.Label className="fw-semibold">
                          Exam <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="exam_name"
                          value={formData.exam_name}
                          onChange={handleChange}
                          placeholder="e.g. Term-1, Half-Yearly Exam"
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
                          inputId="status"
                          name="status"
                          options={STATUS_OPTIONS}
                          value={
                            STATUS_OPTIONS.find((o) => Number(o.value) === Number(formData.status)) ||
                            STATUS_OPTIONS[0]
                          }
                          onChange={(opt) =>
                            handleChange({ target: { name: 'status', value: opt ? opt.value : 1 } })
                          }
                          isClearable={false}
                          isSearchable={false}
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
                    onClick={() => navigate('/admin/examinations/exams')}
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={saving}
                  >
                    {saving ? (
                      <>
                        <Spinner animation="border" size="sm" className="me-2" />
                        Submitting...
                      </>
                    ) : (
                      'Submit'
                    )}
                  </Button>
                </Card.Footer>
              </Card>
              {/* /Exam Card */}
            </Form>
          )}
        </Col>
      </Row>
    </div>
  );
};

export default AddExam;
