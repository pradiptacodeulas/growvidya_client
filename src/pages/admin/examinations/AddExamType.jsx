import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import adminExaminationApi from '../../../api/adminExamination.api';
import { decodeParam } from '../../../utils/idHelper';
import { sortExamsDesc } from '../../../utils/dropdownSort.util';

const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

const AddExamType = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedExamId = searchParams.get('exam_id') ? decodeParam(searchParams.get('exam_id')) : null;

  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState(preselectedExamId || '');
  const [examNameDisplay, setExamNameDisplay] = useState('');

  // For Add mode: Dynamic array of exam type rows
  const [rows, setRows] = useState([
    { exam_type: '', sort_order: 1, status: 1 },
  ]);

  // For Edit mode: Single exam type object
  const [editFormData, setEditFormData] = useState({
    exam_id: '',
    exam_type: '',
    sort_order: 1,
    status: 1,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchInitialData();
  }, [id]);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const exParams = { status: 1 };
      if (activeBranchId && activeBranchId !== 'all') {
        exParams.branch_id = activeBranchId;
      }
      const exRes = await adminExaminationApi.getAllExams(exParams);
      if (exRes?.data?.exams) {
        const sortedExams = sortExamsDesc(exRes.data.exams);
        setExams(sortedExams);
        if (!isEdit && sortedExams.length > 0) {
          if (preselectedExamId && sortedExams.some((e) => String(e.id) === String(preselectedExamId))) {
            setSelectedExamId(preselectedExamId);
          } else if (!selectedExamId) {
            setSelectedExamId(sortedExams[0].id);
          }
        }
      }


      if (isEdit) {
        const etRes = await adminExaminationApi.getExamTypeById(id);
        if (etRes?.data?.examType) {
          const et = etRes.data.examType;
          setSelectedExamId(et.exam_id);
          setExamNameDisplay(et.exam_name || '');
          setEditFormData({
            exam_id: et.exam_id,
            exam_type: et.exam_type || '',
            sort_order: et.sort_order !== undefined ? et.sort_order : 1,
            status: et.status !== undefined ? et.status : 1,
          });
        } else {
          toast.error('Exam type not found.');
          navigate('/admin/examinations/exam-types');
        }
      }
    } catch (err) {
      console.error('Failed to load initial data:', err);
      toast.error(err.message || 'Failed to load exam type details');
      if (isEdit) navigate('/admin/examinations/exam-types');
    } finally {
      setLoading(false);
    }
  };

  // Add Row handlers (for Create mode)
  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      { exam_type: '', sort_order: prev.length + 1, status: 1 },
    ]);
  };

  const handleRemoveRow = (index) => {
    if (rows.length === 1) return;
    setRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleRowChange = (index, field, value) => {
    setRows((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        [field]:
          field === 'sort_order' || field === 'status'
            ? parseInt(value, 10) || 0
            : value,
      };
      return updated;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedExamId) {
      toast.warning('Please select an Exam.');
      return;
    }

    try {
      setSaving(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const branchPayload = activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {};

      if (isEdit) {
        if (!editFormData.exam_type.trim()) {
          toast.warning('Please enter Exam Type Name.');
          return;
        }
        await adminExaminationApi.updateExamType(id, {
          exam_id: selectedExamId,
          exam_type: editFormData.exam_type.trim(),
          sort_order: editFormData.sort_order,
          status: editFormData.status,
          ...branchPayload,
        });
        toast.success(`Exam type "${editFormData.exam_type}" updated successfully!`);
      } else {
        const validRows = rows.filter((r) => r.exam_type.trim() !== '');
        if (validRows.length === 0) {
          toast.warning('Please enter at least one Exam Type.');
          return;
        }

        await adminExaminationApi.createExamType({
          exam_id: selectedExamId,
          ...branchPayload,
          items: validRows,
        });
        toast.success(`${validRows.length} Exam Type(s) added successfully!`);
      }

      navigate('/admin/examinations/exam-types');
    } catch (err) {
      console.error('Error saving exam type:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save exam type.');
    } finally {
      setSaving(false);
    }
  };

  const examOptions = useMemo(
    () =>
      exams.map((ex) => ({
        value: String(ex.id),
        label: ex.exam_name,
      })),
    [exams]
  );

  const selectedExamOption = useMemo(
    () => examOptions.find((o) => String(o.value) === String(selectedExamId)) || null,
    [examOptions, selectedExamId]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Exam Type' : 'Add Exam Type'}</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/examinations/exam-types">Examination</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEdit ? 'Edit Exam Type' : 'Add Exam Type'}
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
                <p className="mt-2 mb-0 text-muted">Loading exam type details...</p>
              </Card.Body>
            </Card>
          ) : (
            <Form onSubmit={handleSubmit}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Exam Type
                  </Card.Title>
                </Card.Header>

                <Card.Body>
                  <Row className="g-3 mb-3">
                    <Col md={4}>
                      <Form.Group controlId="examSelect">
                        <Form.Label className="fw-semibold">
                          Exam <span className="text-danger">*</span>
                        </Form.Label>
                        {isEdit ? (
                          <Form.Control
                            type="text"
                            className="bg-light"
                            value={examNameDisplay || 'Exam'}
                            disabled
                          />
                        ) : (
                          <AppSelect
                            inputId="examSelect"
                            options={examOptions}
                            value={selectedExamOption}
                            onChange={(opt) => setSelectedExamId(opt ? opt.value : '')}
                            placeholder="Select Exam"
                            isClearable
                            isDisabled={saving}
                          />
                        )}
                      </Form.Group>
                    </Col>
                  </Row>

                  {isEdit ? (
                    /* Edit Single Row */
                    <div className="p-3 bg-light rounded border">
                      <Row className="g-3 align-items-end">
                        <Col md={4}>
                          <Form.Group controlId="editExamType">
                            <Form.Label className="fw-semibold">
                              Exam Type <span className="text-danger">*</span>
                            </Form.Label>
                            <Form.Control
                              type="text"
                              placeholder="e.g. Theory, Practical, Assessment"
                              value={editFormData.exam_type}
                              onChange={(e) =>
                                setEditFormData({
                                  ...editFormData,
                                  exam_type: e.target.value,
                                })
                              }
                              required
                            />
                          </Form.Group>
                        </Col>
                        <Col md={4}>
                          <Form.Group controlId="editSortOrder">
                            <Form.Label className="fw-semibold">
                              Sort Order <span className="text-danger">*</span>
                            </Form.Label>
                            <Form.Control
                              type="number"
                              value={editFormData.sort_order}
                              onChange={(e) =>
                                setEditFormData({
                                  ...editFormData,
                                  sort_order: parseInt(e.target.value, 10) || 1,
                                })
                              }
                              required
                            />
                          </Form.Group>
                        </Col>
                        <Col md={4}>
                          <Form.Group controlId="editStatus">
                            <Form.Label className="fw-semibold">Status</Form.Label>
                            <AppSelect
                              inputId="editStatus"
                              options={STATUS_OPTIONS}
                              value={
                                STATUS_OPTIONS.find(
                                  (o) => Number(o.value) === Number(editFormData.status)
                                ) || STATUS_OPTIONS[0]
                              }
                              onChange={(opt) =>
                                setEditFormData({
                                  ...editFormData,
                                  status: opt ? opt.value : 1,
                                })
                              }
                              isClearable={false}
                              isSearchable={false}
                              isDisabled={saving}
                            />
                          </Form.Group>
                        </Col>
                      </Row>
                    </div>
                  ) : (
                    /* Dynamic Rows for Add Mode */
                    <div id="leaveRows">
                      {rows.map((row, index) => (
                        <div
                          key={index}
                          className="p-3 bg-light rounded border mb-3"
                        >
                          <Row className="g-3 align-items-end">
                            <Col md={4}>
                              <Form.Group controlId={`examType-${index}`}>
                                <Form.Label className="fw-semibold">
                                  Exam Type <span className="text-danger">*</span>
                                </Form.Label>
                                <Form.Control
                                  type="text"
                                  placeholder="e.g. Theory, Practical, Assessment"
                                  value={row.exam_type}
                                  onChange={(e) =>
                                    handleRowChange(index, 'exam_type', e.target.value)
                                  }
                                  required
                                />
                              </Form.Group>
                            </Col>
                            <Col md={3}>
                              <Form.Group controlId={`sortOrder-${index}`}>
                                <Form.Label className="fw-semibold">
                                  Sort Order <span className="text-danger">*</span>
                                </Form.Label>
                                <Form.Control
                                  type="number"
                                  value={row.sort_order}
                                  onChange={(e) =>
                                    handleRowChange(index, 'sort_order', e.target.value)
                                  }
                                  required
                                />
                              </Form.Group>
                            </Col>
                            <Col md={3}>
                              <Form.Group controlId={`status-${index}`}>
                                <Form.Label className="fw-semibold">Status</Form.Label>
                                <AppSelect
                                  inputId={`status-${index}`}
                                  options={STATUS_OPTIONS}
                                  value={
                                    STATUS_OPTIONS.find(
                                      (o) => Number(o.value) === Number(row.status)
                                    ) || STATUS_OPTIONS[0]
                                  }
                                  onChange={(opt) =>
                                    handleRowChange(index, 'status', opt ? opt.value : 1)
                                  }
                                  isClearable={false}
                                  isSearchable={false}
                                  isDisabled={saving}
                                />
                              </Form.Group>
                            </Col>
                            <Col md={2} className="d-flex align-items-end">
                              {rows.length > 1 && (
                                <Button
                                  type="button"
                                  variant="outline-danger"
                                  className="w-100"
                                  onClick={() => handleRemoveRow(index)}
                                  title="Remove Row"
                                >
                                  <i className="ti ti-trash"></i>
                                </Button>
                              )}
                            </Col>
                          </Row>
                        </div>
                      ))}

                      <div className="pt-1">
                        <Button
                          type="button"
                          variant="outline-primary"
                          className="d-inline-flex align-items-center"
                          onClick={handleAddRow}
                        >
                          <i className="ti ti-circle-plus me-2"></i>Add New
                        </Button>
                      </div>
                    </div>
                  )}
                </Card.Body>

                <Card.Footer className="bg-white d-flex justify-content-end gap-2">
                  <Button
                    type="button"
                    variant="outline-secondary"
                    onClick={() => navigate('/admin/examinations/exam-types')}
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
            </Form>
          )}
        </Col>
      </Row>
    </div>
  );
};

export default AddExamType;
