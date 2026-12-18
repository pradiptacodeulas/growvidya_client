import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import adminExaminationApi from '../../../api/adminExamination.api';
import { fetchBranchesApi } from '../../../api/branch.api';
import { decodeParam } from '../../../utils/idHelper';

const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

const AddGradeSetting = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [formData, setFormData] = useState({
    grade_name: '',
    min_percentage: '',
    max_percentage: '',
    status: 1,
    branch_id: '',
  });
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadBranches();
    if (isEdit) {
      fetchGradeDetails();
    }
  }, [id]);

  const loadBranches = async () => {
    try {
      setBranchesLoading(true);
      const res = await fetchBranchesApi({ status: 1 });
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setBranches(list);

      if (!isEdit) {
        const activeBranchId = localStorage.getItem('active_branch_id');
        if (activeBranchId && activeBranchId !== 'all') {
          setFormData((prev) => ({
            ...prev,
            branch_id: prev.branch_id || String(activeBranchId),
          }));
        }
      }
    } catch (e) {
      console.error('Failed to load branches:', e);
    } finally {
      setBranchesLoading(false);
    }
  };

  const fetchGradeDetails = async () => {
    try {
      setLoading(true);
      const res = await adminExaminationApi.getGradeById(id);
      if (res?.data?.grade) {
        const g = res.data.grade;
        setFormData({
          grade_name: g.grade_name || '',
          min_percentage: g.min_percentage !== undefined ? g.min_percentage : '',
          max_percentage: g.max_percentage !== undefined ? g.max_percentage : '',
          status: g.status !== undefined ? g.status : 1,
          branch_id: g.branch_id ? String(g.branch_id) : '',
        });
      } else {
        toast.error('Grade setting not found.');
        navigate('/admin/examinations/grades');
      }
    } catch (err) {
      console.error('Error fetching grade details:', err);
      toast.error(err.message || 'Failed to fetch grade details.');
      navigate('/admin/examinations/grades');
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

    if (!formData.grade_name.trim()) {
      toast.warning('Please enter Grade Name.');
      return;
    }
    if (formData.min_percentage === '' || formData.max_percentage === '') {
      toast.warning('Please enter Minimum and Maximum percentages.');
      return;
    }

    const min = parseInt(formData.min_percentage, 10);
    const max = parseInt(formData.max_percentage, 10);

    if (min < 0 || max > 100 || min > max) {
      toast.warning('Please enter valid percentage values (0 - 100 with Min <= Max).');
      return;
    }

    const activeBranchId = localStorage.getItem('active_branch_id');
    const branchVal = formData.branch_id || (activeBranchId && activeBranchId !== 'all' ? activeBranchId : null);
    const payload = {
      ...formData,
      branch_id: branchVal ? Number(branchVal) : null,
    };

    try {
      setSaving(true);
      if (isEdit) {
        await adminExaminationApi.updateGrade(id, payload);
        toast.success(`Grade "${formData.grade_name}" updated successfully!`);
      } else {
        await adminExaminationApi.createGrade(payload);
        toast.success(`Grade "${formData.grade_name}" created successfully!`);
      }
      navigate('/admin/examinations/grades');
    } catch (err) {
      console.error('Error saving grade setting:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save grade setting.');
    } finally {
      setSaving(false);
    }
  };

  const branchOptions = useMemo(
    () =>
      branches.map((b) => ({
        value: String(b.id),
        label: `${b.branch_name}${b.is_main_branch === 1 ? ' (Main Campus)' : ''}`,
      })),
    [branches]
  );

  const selectedBranchOption = useMemo(
    () => branchOptions.find((o) => String(o.value) === String(formData.branch_id)) || null,
    [branchOptions, formData.branch_id]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Grade' : 'Add Grade'}</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/examinations/grades">Grade</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Grade' : 'Add Grade'}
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
                <p className="mt-2 mb-0 text-muted">Loading grade details...</p>
              </Card.Body>
            </Card>
          ) : (
            <Form onSubmit={handleSubmit}>
              {/* Grade Card */}
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Grade
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Row className="g-3">
                    <Col md={4}>
                      <Form.Group controlId="grade_name">
                        <Form.Label className="fw-semibold">
                          Grade <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="text"
                          name="grade_name"
                          value={formData.grade_name}
                          onChange={handleChange}
                          placeholder="e.g. A+, A, B"
                          required
                        />
                      </Form.Group>
                    </Col>
                    <Col md={4}>
                      <Form.Group controlId="branch_id">
                        <Form.Label className="fw-semibold">
                          Campus / Branch
                        </Form.Label>
                        <AppSelect
                          inputId="branch_id"
                          options={branchOptions}
                          value={selectedBranchOption}
                          onChange={(opt) =>
                            setFormData((prev) => ({
                              ...prev,
                              branch_id: opt ? opt.value : '',
                            }))
                          }
                          isLoading={branchesLoading}
                          isDisabled={saving}
                          placeholder="All Campuses (School-wide)"
                          isClearable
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
                    <Col md={6}>
                      <Form.Group controlId="min_percentage">
                        <Form.Label className="fw-semibold">
                          Minimum Percentage <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="number"
                          min="0"
                          max="100"
                          name="min_percentage"
                          value={formData.min_percentage}
                          onChange={handleChange}
                          placeholder="Minimum Percentage"
                          required
                        />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group controlId="max_percentage">
                        <Form.Label className="fw-semibold">
                          Maximum Percentage <span className="text-danger">*</span>
                        </Form.Label>
                        <Form.Control
                          type="number"
                          min="0"
                          max="100"
                          name="max_percentage"
                          value={formData.max_percentage}
                          onChange={handleChange}
                          placeholder="Maximum Percentage"
                          required
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </Card.Body>

                <Card.Footer className="bg-white d-flex justify-content-end gap-2">
                  <Button
                    type="button"
                    variant="outline-secondary"
                    onClick={() => navigate('/admin/examinations/grades')}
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
              {/* /Grade Card */}
            </Form>
          )}
        </Col>
      </Row>
    </div>
  );
};

export default AddGradeSetting;
