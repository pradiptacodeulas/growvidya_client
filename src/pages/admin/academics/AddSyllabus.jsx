import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import AppSelect from '../../../components/common/AppSelect';
import RichTextEditor from '../../../components/common/RichTextEditor';
import { clearRichTextDraft, isRichTextEmpty } from '../../../utils/richText.util';
import {
  fetchAcademicYearsApi,
  fetchClassesApi,
  fetchSubjectsApi,
  createSyllabusApi,
} from '../../../api/adminAcademic.api';
import {
  fetchTeacherAcademicYearsApi,
  fetchTeacherClassesApi,
  fetchTeacherSubjectsApi,
  createTeacherSyllabusApi,
} from '../../../api/teacherAcademic.api';

const SYLLABUS_DRAFT_KEY = 'growvidya_richtext_draft_syllabus_create';

const SYLLABUS_STATUS_OPTIONS = [
  { value: '1', label: 'Pending' },
  { value: '2', label: 'Progress' },
  { value: '3', label: 'Complete' },
];

const formatAcademicYear = (ay) => {
  if (!ay) return '';
  if (ay.start_date && ay.end_date) {
    const sDate = new Date(ay.start_date);
    const eDate = new Date(ay.end_date);
    const sMonth = sDate.toLocaleString('default', { month: 'long', year: 'numeric' });
    const eMonth = eDate.toLocaleString('default', { month: 'long', year: 'numeric' });
    return `${sMonth} - ${eMonth}`;
  }
  return ay.academic_year || `Year ${ay.id}`;
};

const AddSyllabus = () => {
  const isTeacher = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';
  const navigate = useNavigate();

  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    academic_year: '',
    class_id: '',
    subject_id: '',
    status: '1',
    lession: '',
  });

  useEffect(() => {
    loadMasterData();
  }, []);

  const loadMasterData = async () => {
    try {
      setLoading(true);
      const fetchYears = isTeacher ? fetchTeacherAcademicYearsApi : fetchAcademicYearsApi;
      const fetchClasses = isTeacher ? fetchTeacherClassesApi : fetchClassesApi;
      const fetchSubjects = isTeacher ? fetchTeacherSubjectsApi : fetchSubjectsApi;

      const [ayRes, clsRes, subRes] = await Promise.all([
        fetchYears().catch(() => ({ data: [] })),
        fetchClasses().catch(() => ({ data: [] })),
        fetchSubjects().catch(() => ({ data: [] })),
      ]);

      const ayList = Array.isArray(ayRes?.data) ? ayRes.data : Array.isArray(ayRes) ? ayRes : [];
      const clsList = Array.isArray(clsRes?.data) ? clsRes.data : Array.isArray(clsRes) ? clsRes : [];
      const subList = Array.isArray(subRes?.data)
        ? subRes.data
        : Array.isArray(subRes?.data?.subjects)
        ? subRes.data.subjects
        : Array.isArray(subRes)
        ? subRes
        : [];

      setAcademicYears(ayList);
      setClasses(clsList);
      setSubjects(subList);

      const currentYear =
        ayList.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
        ayList[0];
      const defaultClass = clsList[0];

      setFormData((prev) => ({
        ...prev,
        academic_year: currentYear?.id ? String(currentYear.id) : '',
        class_id: defaultClass?.id ? String(defaultClass.id) : '',
      }));
    } catch (err) {
      toast.error('Failed to load master data.');
    } finally {
      setLoading(false);
    }
  };

  const filteredSubjects = useMemo(
    () =>
      formData.class_id
        ? subjects.filter((s) => String(s.class_id) === String(formData.class_id))
        : [],
    [formData.class_id, subjects]
  );

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: formatAcademicYear(ay),
      })),
    [academicYears]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || `Class ${cls.id}`,
      })),
    [classes]
  );

  const subjectOptions = useMemo(
    () =>
      filteredSubjects.map((sub) => ({
        value: String(sub.id),
        label: sub.subject_name || `Subject ${sub.id}`,
      })),
    [filteredSubjects]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.academic_year || !formData.class_id || !formData.subject_id || isRichTextEmpty(formData.lession)) {
      return toast.warning('Please fill in all required fields.');
    }

    try {
      setSubmitting(true);
      const createSyllabus = isTeacher ? createTeacherSyllabusApi : createSyllabusApi;
      await createSyllabus({
        academic_year: formData.academic_year,
        class_id: formData.class_id,
        subject_id: formData.subject_id,
        status: Number(formData.status),
        lession: formData.lession.trim(),
      });
      clearRichTextDraft(SYLLABUS_DRAFT_KEY);
      toast.success('Syllabus added successfully!');
      navigate(`${basePath}/academics/syllabus`);
    } catch (err) {
      toast.error(err.message || 'Failed to add syllabus.');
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
          <h3 className="mb-1 fw-bold">Add Syllabus</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to={`${basePath}/academics/syllabus`}>Syllabus</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Add Syllabus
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
              Syllabus Details
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Row className="g-3">
              <Col md={3}>
                <Form.Group controlId="academic_year">
                  <Form.Label className="fw-semibold">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="academic_year"
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find(
                        (opt) => String(opt.value) === String(formData.academic_year)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        academic_year: opt?.value ?? '',
                      }))
                    }
                    placeholder="Select Academic Year"
                    isDisabled={submitting}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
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
                        subject_id: '',
                      }))
                    }
                    placeholder="Select Class"
                    isDisabled={submitting}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="subject_id">
                  <Form.Label className="fw-semibold">
                    Subject <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="subject_id"
                    options={subjectOptions}
                    value={
                      subjectOptions.find(
                        (opt) => String(opt.value) === String(formData.subject_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        subject_id: opt?.value ?? '',
                      }))
                    }
                    placeholder={formData.class_id ? 'Select Subject' : 'Select Class first'}
                    isDisabled={!formData.class_id || submitting}
                    isClearable
                  />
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
                      SYLLABUS_STATUS_OPTIONS.find(
                        (opt) => opt.value === String(formData.status)
                      ) || SYLLABUS_STATUS_OPTIONS[0]
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        status: opt ? opt.value : '1',
                      }))
                    }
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
                    value={formData.lession}
                    onChange={(html) => setFormData((prev) => ({ ...prev, lession: html }))}
                    placeholder="e.g. Unit 1 : A Happy Child — add units, topics, or detailed syllabus outline..."
                    disabled={submitting}
                    draftKey={SYLLABUS_DRAFT_KEY}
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

export default AddSyllabus;
