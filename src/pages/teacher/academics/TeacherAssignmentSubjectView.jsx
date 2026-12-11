import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { Badge, Card, Col, Row, Spinner } from 'react-bootstrap';
import {
  fetchTeacherClassByIdApi,
  fetchTeacherSectionsApi,
  fetchTeacherSubjectsApi,
  fetchTeacherAssignmentsApi,
} from '../../../api/teacherAcademic.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';

const TeacherAssignmentSubjectView = () => {
  const { teacher } = useSelector((state) => state.teacherAuth);
  const teacherId = teacher?.id || teacher?.teacherId;
  const navigate = useNavigate();

  const getEffectiveBranchId = useCallback(() => {
    const tBranch = teacher?.branchId || teacher?.branch_id;
    if (tBranch && Number(tBranch) > 0) return Number(tBranch);
    try {
      const raw = localStorage.getItem('teacher_user') || localStorage.getItem('teacher');
      if (raw) {
        const parsed = JSON.parse(raw);
        const bId = parsed?.branchId || parsed?.branch_id;
        if (bId && Number(bId) > 0) return Number(bId);
      }
    } catch (e) {}
    return null;
  }, [teacher]);

  const { classId: rawClassId, sectionId: rawSectionId } = useParams();
  const classId = decodeParam(rawClassId);
  const sectionId = decodeParam(rawSectionId);

  const encodedClassId = encodeParam(classId);
  const encodedSectionId = encodeParam(sectionId);

  const [classInfo, setClassInfo] = useState(null);
  const [sectionInfo, setSectionInfo] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [rawClassId, rawSectionId, teacherId, teacher?.branch_id, teacher?.branchId]);

  const loadData = async () => {
    try {
      setLoading(true);
      const effectiveBranchId = getEffectiveBranchId();
      const branchQuery = effectiveBranchId ? { branch_id: effectiveBranchId } : {};

      const [clsRes, secRes, subRes, asgRes] = await Promise.all([
        fetchTeacherClassByIdApi(classId).catch(() => null),
        fetchTeacherSectionsApi({ classId, ...branchQuery }).catch(() => ({ data: [] })),
        fetchTeacherSubjectsApi({ classId, ...branchQuery }).catch(() => ({ data: [] })),
        fetchTeacherAssignmentsApi({ class_id: classId, section_id: sectionId, status: 1, ...branchQuery }).catch(() => ({ data: [] })),
      ]);

      const clsData = clsRes?.data || clsRes;
      if (!clsData || (effectiveBranchId && clsData.branch_id && Number(clsData.branch_id) !== Number(effectiveBranchId))) {
        toast.error('Selected class does not belong to your authorized branch.');
        navigate('/teacher/academics/assignments');
        return;
      }
      setClassInfo(clsData);

      const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
      const currentSec = secList.find((s) => String(s.id) === String(sectionId));
      if (!currentSec) {
        toast.error('Selected section does not belong to this class or branch.');
        navigate(`/teacher/academics/assignments/section/${encodedClassId}`);
        return;
      }
      setSectionInfo(currentSec);

      const subList = Array.isArray(subRes?.data) ? subRes.data : Array.isArray(subRes) ? subRes : [];
      const activeSubjects = subList.filter(
        (s) =>
          s.class_id != null &&
          Number(s.class_id) === Number(classId) &&
          Number(s.status) === 1 &&
          (!effectiveBranchId || !s.branch_id || Number(s.branch_id) === Number(effectiveBranchId))
      );
      setSubjects(activeSubjects);

      const asgList = Array.isArray(asgRes?.data)
        ? asgRes.data
        : Array.isArray(asgRes?.data?.assignments)
        ? asgRes.data.assignments
        : Array.isArray(asgRes)
        ? asgRes
        : [];
      setAssignments(
        asgList.filter(
          (a) =>
            Number(a.status) === 1 &&
            (!effectiveBranchId || !a.branch_id || Number(a.branch_id) === Number(effectiveBranchId))
        )
      );
    } catch (err) {
      console.error('Failed to load assignment subjects:', err);
      toast.error('Failed to load assigned subjects.');
    } finally {
      setLoading(false);
    }
  };

  const className = classInfo?.class_name || classId;
  const sectionName = sectionInfo?.section_name || sectionId;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Assigned Subjects</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/teacher/academics/assignments">Class Assignment</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to={`/teacher/academics/assignments/section/${encodedClassId}`}>
                  Sections
                </Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Subjects
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Link
            to={`/teacher/academics/assignments/section/${encodedClassId}`}
            className="btn btn-outline-secondary btn-sm"
          >
            <i className="ti ti-arrow-left me-1"></i> Back to Sections
          </Link>
        </Col>
      </Row>
      {/* /Page Header */}

      <Row>
        <Col md={12}>
          {/* Section Header Card */}
          <Card className="shadow-sm border mb-4">
            <Card.Header className="bg-light d-flex align-items-center justify-content-between flex-wrap gap-2 py-3 px-4 border-bottom-0">
              <Card.Title as="h5" className="mb-0 text-dark fw-bold d-flex align-items-center">
                <i className="ti ti-chalkboard me-2 text-primary fs-5"></i>
                Class : {className} - Section {sectionName}
              </Card.Title>
              <Badge bg="white" text="primary" className="border px-3 py-2 fw-semibold shadow-sm">
                <i className="ti ti-book me-1"></i> {subjects.length} Assigned Subject(s)
              </Badge>
            </Card.Header>
          </Card>

          {/* Subjects Grid */}
          {loading ? (
            <Card className="p-5 text-center shadow-sm border-0">
              <Spinner animation="border" variant="primary" className="mx-auto mb-3" role="status" />
              <p className="text-muted mb-0">Loading assigned subjects...</p>
            </Card>
          ) : subjects.length === 0 ? (
            <Card className="p-4 text-center shadow-sm border-0">
              <NoData
                title="No Assigned Subjects"
                message="There are no active subjects assigned for this class and section."
                imageHeight={110}
                py={2}
              />
            </Card>
          ) : (
            <Row className="g-3">
              {subjects.map((sub) => {
                const subjectAssignments = assignments.filter(
                  (a) => Number(a.subject_id) === Number(sub.id)
                );
                const count = subjectAssignments.length;

                return (
                  <Col key={sub.id} md={6} lg={4} xl={3}>
                    <Card className="border-0 shadow-sm rounded-3 overflow-hidden h-100">
                      <Card.Body className="p-4 bg-white d-flex flex-column justify-content-between">
                        <div>
                          <div className="d-flex align-items-center justify-content-between mb-3">
                            <div
                              className="bg-success-subtle text-success rounded-circle d-inline-flex align-items-center justify-content-center"
                              style={{ width: '45px', height: '45px' }}
                            >
                              <i className="ti ti-book fs-5"></i>
                            </div>
                            <Badge bg="warning" text="dark" className="fw-bold px-2 py-1">
                              {count} Assignment(s)
                            </Badge>
                          </div>
                          <h5 className="fw-bold text-dark mb-1">{sub.subject_name}</h5>
                          <p className="text-muted small mb-4">
                            Subject Code: {sub.subject_code || 'N/A'}
                          </p>
                        </div>

                        <div className="d-flex gap-2">
                          <Link
                            to={`/teacher/academics/assignments/addForm/${encodeParam(sub.id)}/${encodedClassId}/${encodedSectionId}`}
                            className="btn btn-sm btn-primary flex-fill rounded-pill fw-semibold"
                          >
                            <i className="ti ti-plus me-1"></i>Add
                          </Link>
                          <Link
                            to={`/teacher/academics/assignments/viewAssignment/${encodeParam(sub.id)}/${encodedClassId}/${encodedSectionId}`}
                            className="btn btn-sm btn-outline-dark flex-fill rounded-pill fw-semibold"
                          >
                            <i className="ti ti-list me-1"></i> View All
                          </Link>
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                );
              })}
            </Row>
          )}
        </Col>
      </Row>
    </div>
  );
};

export default TeacherAssignmentSubjectView;
