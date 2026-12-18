import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchSubjectByIdApi,
  fetchSubjectsApi,
  createSubjectApi,
  updateSubjectApi,
  fetchClassesApi,
} from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const EditSubject = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [classes, setClasses] = useState([]);
  const [formData, setFormData] = useState({
    class_id: '',
    class_ids: [],
    subject_name: '',
    sort_order: '1',
    status: '1',
    branch_id: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || `Class ${cls.id}`,
      })),
    [classes]
  );

  useEffect(() => {
    loadInitialData();

    const handleBranchChange = () => {
      loadInitialData();
    };

    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [rawId]);

  const loadInitialData = async () => {
    try {
      setLoading(true);

      const currentBranch = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') || 'all' : 'all';
      let classList = [];
      try {
        const clsParams = (currentBranch && currentBranch !== 'all') ? { branch_id: currentBranch } : {};
        const clsRes = await fetchClassesApi(clsParams);
        classList = Array.isArray(clsRes?.data) ? clsRes.data : Array.isArray(clsRes) ? clsRes : [];
        setClasses(classList);
      } catch (err) {
        console.error('Failed to load classes', err);
      }

      if (isEdit) {
        let subjectData = null;
        try {
          const res = await fetchSubjectByIdApi(id);
          subjectData = res?.data || res;
        } catch (e) {
          // Fallback to fetch all subjects and find matching id
          const allRes = await fetchSubjectsApi();
          const list = Array.isArray(allRes?.data) ? allRes.data : Array.isArray(allRes) ? allRes : [];
          subjectData = list.find((s) => String(s.id) === String(id));
        }

        if (subjectData) {
          setFormData({
            class_id: subjectData.class_id ? String(subjectData.class_id) : '',
            class_ids: subjectData.class_id ? [String(subjectData.class_id)] : [],
            subject_name: subjectData.subject_name || '',
            sort_order: subjectData.sort_order !== undefined && subjectData.sort_order !== null ? String(subjectData.sort_order) : '1',
            status: subjectData.status === 2 || subjectData.status === 0 ? '2' : '1',
            branch_id: subjectData.branch_id ? String(subjectData.branch_id) : '',
          });
        } else {
          toast.error('Subject record not found.');
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load subject details.');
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
    if (isEdit) {
      if (!formData.class_id) {
        return toast.warning('Please select a Class.');
      }
    } else {
      if (!formData.class_ids || formData.class_ids.length === 0) {
        return toast.warning('Please select at least one Class.');
      }
    }
    if (!formData.subject_name.trim()) {
      return toast.warning('Please enter Subject Name.');
    }

    try {
      setSaving(true);
      const activeBranch = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;

      if (isEdit) {
        const selectedClass = classes.find((c) => String(c.id) === String(formData.class_id));
        const resolvedBranch = selectedClass?.branch_id || (activeBranch && activeBranch !== 'all' ? Number(activeBranch) : null) || (formData.branch_id ? Number(formData.branch_id) : null);

        const payload = {
          class_id: formData.class_id,
          subject_name: formData.subject_name.trim(),
          sort_order: Number(formData.sort_order) || 0,
          status: Number(formData.status),
          ...(resolvedBranch ? { branch_id: resolvedBranch } : {}),
        };

        await updateSubjectApi(id, payload);
        toast.success('Subject updated successfully!');
      } else {
        let createdCount = 0;
        let lastError = null;

        for (const clsId of formData.class_ids) {
          const selectedClass = classes.find((c) => String(c.id) === String(clsId));
          const resolvedBranch = selectedClass?.branch_id || (activeBranch && activeBranch !== 'all' ? Number(activeBranch) : null) || (formData.branch_id ? Number(formData.branch_id) : null);

          const payload = {
            class_id: clsId,
            subject_name: formData.subject_name.trim(),
            sort_order: Number(formData.sort_order) || 0,
            status: Number(formData.status),
            ...(resolvedBranch ? { branch_id: resolvedBranch } : {}),
          };

          try {
            await createSubjectApi(payload);
            createdCount++;
          } catch (err) {
            lastError = err;
          }
        }

        if (createdCount === 0 && lastError) {
          throw lastError;
        }

        if (lastError) {
          toast.warning(`Subject created for ${createdCount} class(es), with some skipped: ${lastError.message}`);
        } else {
          toast.success(
            formData.class_ids.length > 1
              ? `Subject created for ${createdCount} classes successfully!`
              : 'Subject created successfully!'
          );
        }
      }
      navigate('/admin/academics/subjects');
    } catch (err) {
      toast.error(err.message || 'Failed to save subject.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Subject' : 'Add Subject'}</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/subjects">Subject</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Subject' : 'Add Subject'}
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
                Subject Details
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group controlId="class_id">
                    <Form.Label className="fw-semibold">
                      Class Name <span className="text-danger">*</span>
                    </Form.Label>
                    {isEdit ? (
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
                        isDisabled={loading || saving}
                        isClearable
                      />
                    ) : (
                      <AppSelect
                        id="class_id"
                        isMulti
                        options={classOptions}
                        value={classOptions.filter((opt) =>
                          (formData.class_ids || []).map(String).includes(String(opt.value))
                        )}
                        onChange={(selected) =>
                          setFormData((prev) => ({
                            ...prev,
                            class_ids: (selected || []).map((opt) => String(opt.value)),
                          }))
                        }
                        placeholder="Select Classes"
                        isDisabled={loading || saving}
                        isClearable
                      />
                    )}
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="subject_name">
                    <Form.Label className="fw-semibold">
                      Subject Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      name="subject_name"
                      value={formData.subject_name}
                      onChange={handleChange}
                      placeholder="e.g. Bengali, English, Math"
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
                      placeholder="e.g. 1"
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
                onClick={() => navigate('/admin/academics/subjects')}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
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

export default EditSubject;
