import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchSyllabusByIdApi,
  updateSyllabusApi,
} from '../../../api/adminAcademic.api';
import {
  fetchTeacherSyllabusByIdApi,
  updateTeacherSyllabusApi,
} from '../../../api/teacherAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';
import RichTextEditor from '../../../components/common/RichTextEditor';
import { isRichTextEmpty } from '../../../utils/richText.util';

const SYLLABUS_STATUS_OPTIONS = [
  { value: '1', label: 'Pending' },
  { value: '2', label: 'Progress' },
  { value: '3', label: 'Complete' },
];

const EditSyllabus = () => {
  const isTeacher = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';

  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const navigate = useNavigate();

  const [syllabus, setSyllabus] = useState(null);
  const [status, setStatus] = useState('1');
  const [lession, setLession] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (id) {
      loadSyllabusData();
    }
  }, [id]);

  const loadSyllabusData = async () => {
    try {
      setLoading(true);
      const fetchSyllabusById = isTeacher ? fetchTeacherSyllabusByIdApi : fetchSyllabusByIdApi;
      const res = await fetchSyllabusById(id);
      const data = res?.data || res;
      if (!data) {
        toast.error('Syllabus item not found.');
        return navigate(`${basePath}/academics/syllabus`);
      }
      setSyllabus(data);
      setStatus(String(data.status || '1'));
      setLession(data.lession || '');
    } catch (err) {
      toast.error('Failed to load syllabus details.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isRichTextEmpty(lession)) {
      return toast.warning('Please enter the lesson content.');
    }
    try {
      setSubmitting(true);
      const updateSyllabus = isTeacher ? updateTeacherSyllabusApi : updateSyllabusApi;
      await updateSyllabus(id, {
        academic_year: syllabus.academic_year,
        class_id: syllabus.class_id,
        subject_id: syllabus.subject_id,
        lession: lession.trim(),
        status: Number(status),
      });
      toast.success('Syllabus updated successfully!');
      navigate(`${basePath}/academics/syllabus`);
    } catch (err) {
      toast.error(err.message || 'Failed to update syllabus.');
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
          <h3 className="mb-1 fw-bold">Edit Syllabus</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to={`${basePath}/academics/syllabus`}>Syllabus</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Edit Syllabus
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
              Syllabus
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Row className="g-3">
              <Col md={3}>
                <Form.Group>
                  <Form.Label className="fw-semibold">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <div className="form-control bg-light text-dark fw-medium">
                    {syllabus?.academic_year_name || `Academic Year ${syllabus?.academic_year || ''}`}
                  </div>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group>
                  <Form.Label className="fw-semibold">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <div className="form-control bg-light text-dark fw-medium">
                    {syllabus?.class_name || syllabus?.class_id || ''}
                  </div>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group>
                  <Form.Label className="fw-semibold">
                    Subject <span className="text-danger">*</span>
                  </Form.Label>
                  <div className="form-control bg-light text-dark fw-medium">
                    {syllabus?.subject_name || syllabus?.subject_id || ''}
                  </div>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="status">
                  <Form.Label className="fw-semibold">
                    Status <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="status"
                    name="status"
                    options={SYLLABUS_STATUS_OPTIONS}
                    value={
                      SYLLABUS_STATUS_OPTIONS.find((opt) => opt.value === String(status)) ||
                      SYLLABUS_STATUS_OPTIONS[0]
                    }
                    onChange={(opt) => setStatus(opt ? opt.value : '1')}
                    isSearchable={false}
                    isClearable={false}
                    isDisabled={submitting}
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="lession">
                  <Form.Label className="fw-semibold">
                    Lession <span className="text-danger">*</span>
                  </Form.Label>
                  <RichTextEditor
                    value={lession}
                    onChange={setLession}
                    placeholder="Enter lesson unit or topic..."
                    disabled={submitting}
                    minHeight={220}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Card.Body>

          <Card.Footer className="bg-white d-flex justify-content-end gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate(`${basePath}/academics/syllabus`)}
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

export default EditSyllabus;
