import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  Modal,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import NoData from '../../../components/common/NoData';
import { encodeParam, decodeParam } from '../../../utils/idHelper';
import { sortExamsDesc, sortClassesDesc } from '../../../utils/dropdownSort.util';

const ExamSubjectList = () => {
  const [searchParams] = useSearchParams();
  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);

  const rawExamParam = searchParams.get('exam_id') || searchParams.get('examId') || '';
  const rawClassParam = searchParams.get('class_id') || searchParams.get('classId') || '';

  const [selectedExamId, setSelectedExamId] = useState(decodeParam(rawExamParam) || '');
  const [selectedClassId, setSelectedClassId] = useState(decodeParam(rawClassParam) || '');

  const [loading, setLoading] = useState(false);
  const [filtersLoading, setFiltersLoading] = useState(false);
  const [matrixData, setMatrixData] = useState({
    subjects: [],
    examTypes: [],
    configuredMarks: [],
    examSubjectMasterId: null,
  });

  useEffect(() => {
    fetchInitialExamsAndClasses();
    const handleBranchChange = () => fetchInitialExamsAndClasses();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, []);

  const fetchInitialExamsAndClasses = async () => {
    try {
      setFiltersLoading(true);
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

      const examStillValid = sortedExams.some((e) => String(e.id) === String(selectedExamId));
      const classStillValid = sortedClasses.some((c) => String(c.id) === String(selectedClassId));

      const targetExam = examStillValid ? selectedExamId : (sortedExams.length > 0 ? sortedExams[0].id : '');
      const targetClass = classStillValid ? selectedClassId : (sortedClasses.length > 0 ? sortedClasses[0].id : '');

      setSelectedExamId(targetExam);
      setSelectedClassId(targetClass);

      if (targetExam && targetClass) {
        fetchExamSubjectMatrix(targetExam, targetClass);
      } else {
        setMatrixData({
          subjects: [],
          examTypes: [],
          configuredMarks: [],
          examSubjectMasterId: null,
          status: null,
          hasConfig: false,
        });
      }
    } catch (err) {
      toast.error('Failed to load initial exam or class filters');
    } finally {
      setFiltersLoading(false);
    }
  };

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchExamSubjectMatrix = async (examId, classId) => {
    if (!examId || !classId) {
      setMatrixData({
        subjects: [],
        examTypes: [],
        configuredMarks: [],
        examSubjectMasterId: null,
        status: null,
        hasConfig: false,
      });
      return;
    }

    try {
      setLoading(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const res = await adminExaminationApi.getExamSubjectConfig({
        exam_id: examId,
        class_id: classId,
        configured_only: 1,
        ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {}),
      });

      const data = res?.data || res || {};
      setMatrixData({
        subjects: data.subjects || [],
        examTypes: data.examTypes || [],
        configuredMarks: data.configuredMarks || [],
        examSubjectMasterId: data.examSubjectMasterId || null,
        status: data.status !== undefined ? data.status : null,
        hasConfig: Boolean(data.hasConfig),
        isLocked: Boolean(data.isLocked),
        lockReason: data.lockReason || null,
      });
    } catch (err) {
      toast.error(err.message || 'Failed to load exam subjects matrix');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConfig = async () => {
    if (!matrixData.examSubjectMasterId) return;
    if (matrixData.isLocked) {
      toast.error(matrixData.lockReason || 'Cannot delete locked exam configuration.');
      setDeleteModalOpen(false);
      return;
    }
    try {
      setDeleting(true);
      await adminExaminationApi.deleteExamSubject(matrixData.examSubjectMasterId);
      toast.success('Exam subjects configuration deleted successfully.');
      setDeleteModalOpen(false);
      fetchExamSubjectMatrix(selectedExamId, selectedClassId);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to delete exam subjects configuration.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExamChange = (val) => {
    setSelectedExamId(val);
    fetchExamSubjectMatrix(val, selectedClassId);
  };

  const handleClassChange = (val) => {
    setSelectedClassId(val);
    fetchExamSubjectMatrix(selectedExamId, val);
  };

  const marksMap = useMemo(() => {
    const map = {};
    if (matrixData.configuredMarks && Array.isArray(matrixData.configuredMarks)) {
      matrixData.configuredMarks.forEach((m) => {
        const key = `${m.subject_id}_${m.exam_type_id}`;
        map[key] = m.mark !== undefined ? m.mark : m.full_mark;
      });
    }
    return map;
  }, [matrixData.configuredMarks]);

  const selectedExamName = useMemo(() => {
    const match = exams.find((e) => String(e.id) === String(selectedExamId));
    return match?.exam_name || '—';
  }, [exams, selectedExamId]);

  const selectedClassName = useMemo(() => {
    const match = classes.find((c) => String(c.id) === String(selectedClassId));
    return match?.class_name || '—';
  }, [classes, selectedClassId]);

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

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Exam Subjects</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examinations</li>
              <li className="breadcrumb-item active" aria-current="page">
                Exam Subjects
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={() => fetchExamSubjectMatrix(selectedExamId, selectedClassId)}
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" />
              ) : (
                <i className="ti ti-refresh"></i>
              )}
            </Button>
            <Button
              as={Link}
              to={`/admin/examinations/exam-subjects/add${
                selectedExamId && selectedClassId
                  ? `?exam_id=${encodeParam(selectedExamId)}&class_id=${encodeParam(selectedClassId)}`
                  : ''
              }`}
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Exam Subject
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3">
            <Col md={3}>
              <Form.Group controlId="examSubjectExamFilter">
                <Form.Label className="fw-semibold small mb-1">
                  Exam <span className="text-danger">*</span>
                </Form.Label>
                <AppSelect
                  id="exam-subject-exam"
                  size="sm"
                  isClearable
                  isLoading={filtersLoading}
                  options={examOptions}
                  value={
                    examOptions.find((o) => String(o.value) === String(selectedExamId)) || null
                  }
                  placeholder="Select Exam"
                  onChange={(opt) => handleExamChange(opt ? opt.value : '')}
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="examSubjectClassFilter">
                <Form.Label className="fw-semibold small mb-1">
                  Class <span className="text-danger">*</span>
                </Form.Label>
                <AppSelect
                  id="exam-subject-class"
                  size="sm"
                  isClearable
                  isLoading={filtersLoading}
                  options={classOptions}
                  value={
                    classOptions.find((o) => String(o.value) === String(selectedClassId)) || null
                  }
                  placeholder="Select Class"
                  onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                />
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Table Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3">
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Subject Marks Matrix
            </Card.Title>
            {matrixData.isLocked && (
              <Badge bg="warning" text="dark" title={matrixData.lockReason}>
                <i className="ti ti-lock me-1"></i>Locked (Exam Done)
              </Badge>
            )}
          </div>
          <div className="text-muted small mt-1">
            Marks allocation across evaluation types for {selectedExamName} ({selectedClassName}).
          </div>
        </Card.Header>

        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" />
              <p className="mt-2 mb-0 text-muted">Loading exam subjects matrix...</p>
            </div>
          ) : matrixData.subjects.length > 0 && matrixData.examTypes.length > 0 ? (
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th style={{ width: '70px' }} className="text-center">
                    Sl No.
                  </th>
                  <th>Exam</th>
                  <th>Class</th>
                  <th>Subject</th>
                  {matrixData.examTypes.map((et) => (
                    <th key={et.exam_type_id} className="text-center">
                      {et.exam_type}
                    </th>
                  ))}
                  <th style={{ width: '90px' }} className="text-center">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {matrixData.subjects.map((sub, idx) => (
                  <tr key={sub.subject_id}>
                    <td className="text-center">
                      <span className="text-muted fw-medium">{idx + 1}</span>
                    </td>
                    <td className="fw-medium text-dark">{selectedExamName}</td>
                    <td>
                      <Badge bg="light" text="dark" className="border">
                        {selectedClassName}
                      </Badge>
                    </td>
                    <td className="fw-semibold text-primary">{sub.subject_name}</td>

                    {matrixData.examTypes.map((et) => {
                      const markVal = marksMap[`${sub.subject_id}_${et.exam_type_id}`];
                      return (
                        <td key={et.exam_type_id} className="text-center">
                          {markVal !== undefined && markVal !== '' ? (
                            <Badge bg="light" text="dark" className="border">
                              {markVal}
                            </Badge>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>
                      );
                    })}

                    <td className="text-center">
                      <TableActionMenu
                        items={[
                          {
                            label: matrixData.isLocked ? 'View Marks (Locked)' : 'Edit Marks',
                            icon: matrixData.isLocked
                              ? 'ti ti-lock text-warning'
                              : 'ti ti-edit-circle text-primary',
                            to: `/admin/examinations/exam-subjects/add?exam_id=${encodeParam(
                              selectedExamId
                            )}&class_id=${encodeParam(selectedClassId)}`,
                          },
                          ...(!matrixData.isLocked
                            ? [
                                {
                                  label: 'Delete Config',
                                  icon: 'ti ti-trash-x text-danger',
                                  variant: 'danger',
                                  onClick: () => setDeleteModalOpen(true),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <NoData
              title="No Exam Subjects Configured"
              message={`No active exam subject configuration found for ${selectedExamName} (${selectedClassName}).`}
              imageHeight={120}
              py={4}
              action={
                selectedExamId && selectedClassId ? (
                  <Button
                    as={Link}
                    to={`/admin/examinations/exam-subjects/add?exam_id=${encodeParam(
                      selectedExamId
                    )}&class_id=${encodeParam(selectedClassId)}`}
                    variant="primary"
                    size="sm"
                    className="d-inline-flex align-items-center"
                  >
                    <i className="ti ti-square-rounded-plus me-1"></i>Configure Exam Subjects
                  </Button>
                ) : null
              }
            />
          )}
        </Card.Body>
      </Card>

      {/* Delete Modal */}
      <Modal
        show={deleteModalOpen}
        onHide={() => !deleting && setDeleteModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Exam Subject Configuration</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete all configured subject marks for{' '}
          <strong>
            {selectedExamName} ({selectedClassName})
          </strong>
          ? This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteModalOpen(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteConfig} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ExamSubjectList;
