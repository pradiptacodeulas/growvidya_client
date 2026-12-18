import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Alert, Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import { decodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';
import {
  sortExamsDesc,
  sortClassesDesc,
  sortSubjectsDesc,
  sortExamTypesDesc,
} from '../../../utils/dropdownSort.util';

const AddExamSubject = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const rawExamParam = searchParams.get('exam_id') || searchParams.get('examId') || '';
  const rawClassParam = searchParams.get('class_id') || searchParams.get('classId') || '';

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);

  const [selectedExamId, setSelectedExamId] = useState(decodeParam(rawExamParam) || '');
  const [selectedClassId, setSelectedClassId] = useState(decodeParam(rawClassParam) || '');

  const [loading, setLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [matrixData, setMatrixData] = useState({
    subjects: [],
    examTypes: [],
    configuredMarks: [],
    examSubjectMasterId: null,
  });
  const [matrixState, setMatrixState] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchExamsAndClasses();
  }, []);

  const fetchExamsAndClasses = async () => {
    try {
      setOptionsLoading(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const examParams = {};
      const classParams = {};
      if (activeBranchId && activeBranchId !== 'all') {
        examParams.branch_id = activeBranchId;
        classParams.branch_id = activeBranchId;
      }
      const [exRes, clsRes] = await Promise.all([
        adminExaminationApi.getAllExams(examParams),
        adminAcademicApi.getAllClasses(classParams),
      ]);

      const examsList = Array.isArray(exRes?.data?.exams)
        ? exRes.data.exams
        : Array.isArray(exRes?.data)
        ? exRes.data
        : [];

      const classesList = Array.isArray(clsRes?.data)
        ? clsRes.data
        : Array.isArray(clsRes?.data?.classes)
        ? clsRes.data.classes
        : Array.isArray(clsRes)
        ? clsRes
        : [];

      const sortedExams = sortExamsDesc(examsList);
      const sortedClasses = sortClassesDesc(classesList);

      setExams(sortedExams);
      setClasses(sortedClasses);

      const targetExam = selectedExamId || (sortedExams.length > 0 ? sortedExams[0].id : '');
      const targetClass = selectedClassId || (sortedClasses.length > 0 ? sortedClasses[0].id : '');

      setSelectedExamId(targetExam);
      setSelectedClassId(targetClass);

      if (targetExam && targetClass) {
        loadConfigMatrix(targetExam, targetClass);
      }
    } catch (err) {
      console.error('Failed to load initial data:', err);
      toast.error(err.message || 'Failed to load exams and classes');
    } finally {
      setOptionsLoading(false);
    }
  };

  const loadConfigMatrix = async (examId, classId) => {
    if (!examId || !classId) return;

    try {
      setLoading(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const res = await adminExaminationApi.getExamSubjectConfig({
        exam_id: examId,
        class_id: classId,
        ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {}),
      });

      if (res?.data) {
        const d = res.data;
        const rawExamTypes = Array.isArray(d.examTypes) ? d.examTypes : [];
        const visibleExamTypes = d.isLocked
          ? rawExamTypes
          : rawExamTypes.filter((et) => et.status === undefined || Number(et.status) === 1);
        const sortedData = {
          ...d,
          subjects: sortSubjectsDesc(d.subjects || []),
          examTypes: sortExamTypesDesc(visibleExamTypes),
        };
        setMatrixData(sortedData);

        // Build state mapping: `${subject_id}_${exam_type_id}`
        const initial = {};
        (res.data.configuredMarks || []).forEach((item) => {
          const key = `${item.subject_id}_${item.exam_type_id}`;
          initial[key] = {
            isCheck: item.is_check === 1,
            mark: item.mark !== undefined ? item.mark : '',
          };
        });
        setMatrixState(initial);
      }
    } catch (err) {
      console.error('Failed to load subject marks matrix:', err);
      toast.error(err.message || 'Failed to load subject marks matrix');
    } finally {
      setLoading(false);
    }
  };

  const handleExamChange = (opt) => {
    const val = opt ? opt.value : '';
    setSelectedExamId(val);
    if (val && selectedClassId) {
      loadConfigMatrix(val, selectedClassId);
    } else {
      setMatrixData({
        subjects: [],
        examTypes: [],
        configuredMarks: [],
        examSubjectMasterId: null,
      });
      setMatrixState({});
    }
  };

  const handleClassChange = (opt) => {
    const val = opt ? opt.value : '';
    setSelectedClassId(val);
    if (selectedExamId && val) {
      loadConfigMatrix(selectedExamId, val);
    } else {
      setMatrixData({
        subjects: [],
        examTypes: [],
        configuredMarks: [],
        examSubjectMasterId: null,
      });
      setMatrixState({});
    }
  };

  const handleMatrixCellChange = (subjectId, examTypeId, field, value) => {
    const key = `${subjectId}_${examTypeId}`;
    setMatrixState((prev) => {
      const current = prev[key] || { isCheck: false, mark: '' };
      if (field === 'isCheck') {
        const isChecked = Boolean(value);
        return {
          ...prev,
          [key]: {
            ...current,
            isCheck: isChecked,
            mark: isChecked ? current.mark : '',
          },
        };
      }
      return {
        ...prev,
        [key]: {
          ...current,
          [field]: value,
        },
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedExamId || !selectedClassId) {
      toast.warning('Please select an Exam and Class.');
      return;
    }

    if (matrixData.isLocked) {
      toast.error(matrixData.lockReason || 'This exam pattern is locked and cannot be modified.');
      return;
    }

    const items = [];
    let hasIncompleteMark = false;
    let firstIncompleteDetail = '';

    matrixData.subjects.forEach((sub) => {
      matrixData.examTypes.forEach((et) => {
        const key = `${sub.subject_id}_${et.exam_type_id}`;
        const cell = matrixState[key];
        if (cell && cell.isCheck) {
          const numMark = parseInt(cell.mark, 10);
          if (!cell.mark || isNaN(numMark) || numMark <= 0) {
            hasIncompleteMark = true;
            if (!firstIncompleteDetail) {
              firstIncompleteDetail = `${sub.subject_name} (${et.exam_type})`;
            }
          } else {
            items.push({
              subjectId: sub.subject_id,
              examTypeId: et.exam_type_id,
              isCheck: 1,
              mark: numMark,
            });
          }
        }
      });
    });

    if (hasIncompleteMark) {
      toast.warning(`Please enter marks greater than 0 for selected subject: ${firstIncompleteDetail}`);
      return;
    }

    if (items.length === 0) {
      toast.warning('Please select at least one subject and enter its marks (greater than 0).');
      return;
    }

    try {
      setSaving(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      await adminExaminationApi.saveExamSubjectConfig({
        exam_id: selectedExamId,
        class_id: selectedClassId,
        ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {}),
        items,
      });

      toast.success('Exam subject marks configuration saved successfully!');
      navigate('/admin/examinations/exam-subjects');
    } catch (err) {
      console.error('Failed to save exam subject marks:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save configuration.');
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

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name,
      })),
    [classes]
  );

  const selectedExamOption = useMemo(
    () => examOptions.find((o) => String(o.value) === String(selectedExamId)) || null,
    [examOptions, selectedExamId]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => String(o.value) === String(selectedClassId)) || null,
    [classOptions, selectedClassId]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold d-flex align-items-center flex-wrap gap-2">
            {matrixData.isLocked ? (
              <>
                <span>View Exam Subject Configuration</span>
                <Badge bg="warning" text="dark" className="fw-normal small">
                  <i className="ti ti-lock me-1"></i>Locked (Exam Done)
                </Badge>
              </>
            ) : matrixData.examSubjectMasterId ? (
              'Edit Exam Subject'
            ) : (
              'Add Exam Subject'
            )}
          </h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/examinations/exam-subjects">Examination</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {matrixData.isLocked ? 'View Exam Subject' : matrixData.examSubjectMasterId ? 'Edit Exam Subject' : 'Add Exam Subject'}
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row>
        <Col md={12}>
          <Form onSubmit={handleSubmit}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Exam Subject Configuration
                </Card.Title>
              </Card.Header>

              {/* Filter Top Controls */}
              <Card.Body className="border-bottom">
                <Row className="g-3">
                  <Col md={3}>
                    <Form.Group controlId="exam_id">
                      <Form.Label className="fw-semibold">
                        Exam <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        inputId="exam_id"
                        options={examOptions}
                        value={selectedExamOption}
                        onChange={handleExamChange}
                        isLoading={optionsLoading}
                        isDisabled={optionsLoading || saving}
                        placeholder="Select Exam"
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
                        inputId="class_id"
                        options={classOptions}
                        value={selectedClassOption}
                        onChange={handleClassChange}
                        isLoading={optionsLoading}
                        isDisabled={optionsLoading || saving}
                        placeholder="Select Class"
                        isClearable
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </Card.Body>

              {/* Subject Marks Matrix */}
              <Card.Body>
                {matrixData.isLocked ? (
                  <Alert variant="warning" className="d-flex align-items-start gap-2 mb-4">
                    <i className="ti ti-lock fs-5 mt-1 text-warning"></i>
                    <div>
                      <Alert.Heading as="h6" className="fw-bold mb-1">
                        Exam Pattern Locked (Read Only)
                      </Alert.Heading>
                      <p className="mb-1 small">{matrixData.lockReason}</p>
                      <div className="small text-muted">
                        To protect academic data integrity and previously recorded student results, subject marks and exam type allocations cannot be edited for this exam.
                      </div>
                    </div>
                  </Alert>
                ) : matrixData.examSubjectMasterId ? (
                  <Alert variant="info" className="d-flex align-items-center gap-2 mb-4">
                    <i className="ti ti-info-circle fs-5"></i>
                    <div>
                      Exam subject configuration is already configured for this Class and Exam. You
                      can modify marks below and click <strong>Submit</strong> to update.
                    </div>
                  </Alert>
                ) : null}

                {loading ? (
                  <div className="text-center py-5">
                    <Spinner animation="border" variant="primary" role="status">
                      <span className="visually-hidden">Loading...</span>
                    </Spinner>
                    <p className="mt-2 mb-0 text-muted">Loading subject marks matrix...</p>
                  </div>
                ) : matrixData.subjects.length === 0 ? (
                  <div className="py-4">
                    <NoData
                      title="No Subjects Configured"
                      message={selectedExamId && selectedClassId ? 'No subjects found for the selected exam and class.' : 'Please select an Exam and Class to configure subjects.'}
                    />
                  </div>
                ) : matrixData.examTypes.length === 0 ? (
                  <div className="py-4">
                    <NoData
                      title="No Active Exam Types"
                      message="No active exam types found for the selected exam. Please activate or add an exam type first."
                    />
                  </div>
                ) : (
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: '30%' }}>Subject</th>
                        {matrixData.examTypes.map((et) => (
                          <th
                            key={et.exam_type_id}
                            className="text-center"
                            style={{ minWidth: '150px' }}
                          >
                            {et.exam_type} (Marks)
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {matrixData.subjects.map((sub) => (
                        <tr key={sub.subject_id}>
                          <td className="fw-semibold text-dark">
                            {sub.subject_name}
                          </td>
                          {matrixData.examTypes.map((et) => {
                            const key = `${sub.subject_id}_${et.exam_type_id}`;
                            const cell = matrixState[key] || { isCheck: false, mark: '' };
                            return (
                              <td key={et.exam_type_id} className="text-center">
                                <div className="d-flex align-items-center justify-content-center gap-2">
                                  <Form.Check
                                    type="checkbox"
                                    checked={cell.isCheck}
                                    disabled={Boolean(matrixData.isLocked)}
                                    aria-label={`${sub.subject_name} ${et.exam_type}`}
                                    onChange={(e) =>
                                      handleMatrixCellChange(
                                        sub.subject_id,
                                        et.exam_type_id,
                                        'isCheck',
                                        e.target.checked
                                      )
                                    }
                                  />
                                  <Form.Control
                                    type="number"
                                    min="0"
                                    className={`text-center ${!cell.isCheck ? 'bg-light text-muted' : ''}`}
                                    style={{ width: '80px' }}
                                    placeholder="Marks"
                                    value={cell.mark}
                                    disabled={Boolean(matrixData.isLocked) || !cell.isCheck}
                                    onChange={(e) =>
                                      handleMatrixCellChange(
                                        sub.subject_id,
                                        et.exam_type_id,
                                        'mark',
                                        e.target.value
                                      )
                                    }
                                  />
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card.Body>

              <Card.Footer className="bg-white d-flex justify-content-end gap-2">
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={() => navigate('/admin/examinations/exam-subjects')}
                  disabled={saving}
                >
                  Cancel
                </Button>
                {matrixData.isLocked ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled
                    title="Configuration is locked because the exam is done or marks are recorded."
                  >
                    <i className="ti ti-lock me-1"></i> Locked (Read Only)
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={saving || matrixData.subjects.length === 0 || matrixData.examTypes.length === 0}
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
                )}
              </Card.Footer>
            </Card>
          </Form>
        </Col>
      </Row>
    </div>
  );
};

export default AddExamSubject;
