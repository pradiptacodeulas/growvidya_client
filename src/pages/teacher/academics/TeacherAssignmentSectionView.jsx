import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { Badge, Card, Col, Row, Spinner } from 'react-bootstrap';
import {
  fetchTeacherClassByIdApi,
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
} from '../../../api/teacherAcademic.api';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';

const TeacherAssignmentSectionView = () => {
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

  const { classId: rawClassId } = useParams();
  const classId = decodeParam(rawClassId);
  const encodedClassId = encodeParam(classId);

  const [classInfo, setClassInfo] = useState(null);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadClassAndSections();
  }, [rawClassId, teacherId, teacher?.branch_id, teacher?.branchId]);

  const loadClassAndSections = async () => {
    try {
      setLoading(true);
      const effectiveBranchId = getEffectiveBranchId();
      const branchQuery = effectiveBranchId ? { branch_id: effectiveBranchId } : {};

      const [clsRes, secRes] = await Promise.all([
        fetchTeacherClassByIdApi(classId).catch(() => null),
        fetchTeacherSectionsApi({ classId, ...branchQuery }).catch(() => ({ data: [] })),
      ]);

      let clsData = clsRes?.data || clsRes;
      if (!clsData) {
        const allClasses = await fetchTeacherClassesApi({ teacher_id: teacherId, status: 1, activeOnly: true, ...branchQuery });
        const list = Array.isArray(allClasses?.data) ? allClasses.data : Array.isArray(allClasses) ? allClasses : [];
        clsData = list.find((c) => String(c.id) === String(classId));
      }
      if (!clsData || (effectiveBranchId && clsData.branch_id && Number(clsData.branch_id) !== Number(effectiveBranchId))) {
        toast.error('Selected class does not belong to your authorized branch.');
        navigate('/teacher/academics/assignments');
        return;
      }
      setClassInfo(clsData);

      const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
      const classSections = secList.filter(
        (s) =>
          String(s.class_id) === String(classId) &&
          Number(s.status) === 1 &&
          (!effectiveBranchId || !s.branch_id || Number(s.branch_id) === Number(effectiveBranchId))
      );
      setSections(classSections);
    } catch (err) {
      console.error('Failed to load class sections:', err);
      toast.error('Failed to load class sections.');
    } finally {
      setLoading(false);
    }
  };

  const className = classInfo?.class_name || classId;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Class Sections</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/teacher/academics/assignments">Class Assignment</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Sections
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Link
            to="/teacher/academics/assignments"
            className="btn btn-outline-secondary btn-sm"
          >
            <i className="ti ti-arrow-left me-1"></i> Back to Classes
          </Link>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Class Banner */}
      <Row>
        <Col md={12}>
          {/* Class Header Card */}
          <Card className="shadow-sm border mb-4">
            <Card.Header className="bg-light d-flex align-items-center justify-content-between flex-wrap gap-2 py-3 px-4 border-bottom-0">
              <Card.Title as="h5" className="mb-0 text-dark fw-bold d-flex align-items-center">
                <i className="ti ti-chalkboard me-2 text-primary fs-5"></i>
                Class {className}
              </Card.Title>
              <Badge bg="white" text="primary" className="border px-3 py-2 fw-semibold shadow-sm">
                Select a section to manage assignments
              </Badge>
            </Card.Header>
          </Card>

          {/* Sections Grid */}
          {loading ? (
            <Card className="p-5 text-center shadow-sm border-0">
              <Spinner animation="border" variant="primary" className="mx-auto mb-3" role="status" />
              <p className="text-muted mb-0">Loading sections...</p>
            </Card>
          ) : sections.length === 0 ? (
            <Card className="p-4 text-center shadow-sm border-0">
              <NoData
                title="No Active Sections Found"
                message={`No active sections are configured for Class ${className}.`}
                imageHeight={110}
                py={2}
              />
            </Card>
          ) : (
            <Row className="g-3">
              {sections.map((sec) => (
                <Col key={sec.id} md={6} lg={4} xl={3}>
                  <Card className="border-0 shadow-sm rounded-3 overflow-hidden h-100">
                    <Card.Body className="p-4 bg-white text-center">
                      <div
                        className="bg-primary-subtle text-primary rounded-circle mb-3 mx-auto d-inline-flex align-items-center justify-content-center"
                        style={{ width: '50px', height: '50px' }}
                      >
                        <i className="ti ti-stack-2 fs-5"></i>
                      </div>
                      <h5 className="fw-bold text-dark mb-1">
                        Section {sec.section_name}
                      </h5>
                      <p className="text-muted small mb-3">
                        Manage assignments for Section {sec.section_name}
                      </p>
                      <Link
                        to={`/teacher/academics/assignments/subject/${encodedClassId}/${encodeParam(sec.id)}`}
                        className="btn btn-outline-primary btn-sm w-100 rounded-pill fw-semibold"
                      >
                        Select Section <i className="ti ti-arrow-right ms-1"></i>
                      </Link>
                    </Card.Body>
                  </Card>
                </Col>
              ))}
            </Row>
          )}
        </Col>
      </Row>
    </div>
  );
};

export default TeacherAssignmentSectionView;
