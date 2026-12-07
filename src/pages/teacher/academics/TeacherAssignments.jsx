import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { Badge, Card, Col, Row, Spinner } from 'react-bootstrap';
import { fetchTeacherClassesApi, fetchTeacherShiftsApi } from '../../../api/teacherAcademic.api';
import { encodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';

const TeacherAssignments = () => {
  const { teacher } = useSelector((state) => state.teacherAuth);
  const teacherId = teacher?.id || teacher?.teacherId;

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

  const [shifts, setShifts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchShiftsAndClasses();
  }, [teacherId, teacher?.branch_id, teacher?.branchId]);

  const fetchShiftsAndClasses = async () => {
    try {
      setLoading(true);
      const effectiveBranchId = getEffectiveBranchId();
      const branchQuery = effectiveBranchId ? { branch_id: effectiveBranchId } : {};

      const [shiftsRes, classesRes] = await Promise.all([
        fetchTeacherShiftsApi({ status: 1, ...branchQuery }).catch(() => ({ data: [] })),
        fetchTeacherClassesApi(branchQuery).catch(() => ({ data: [] })),
      ]);

      const shiftList = Array.isArray(shiftsRes?.data)
        ? shiftsRes.data
        : Array.isArray(shiftsRes)
        ? shiftsRes
        : [];
      const classList = Array.isArray(classesRes?.data)
        ? classesRes.data
        : Array.isArray(classesRes)
        ? classesRes
        : [];

      const activeShifts = shiftList.filter(
        (s) => Number(s.status) === 1 && (!effectiveBranchId || !s.branch_id || Number(s.branch_id) === Number(effectiveBranchId))
      );
      const activeClasses = classList.filter(
        (c) => Number(c.status) === 1 && (!effectiveBranchId || !c.branch_id || Number(c.branch_id) === Number(effectiveBranchId))
      );

      setShifts(activeShifts);
      setClasses(activeClasses);
    } catch (err) {
      console.error('Failed to load class assignment shifts:', err);
      toast.error('Failed to load class assignments.');
    } finally {
      setLoading(false);
    }
  };

  // Group classes by shift (only including shifts that have teacher-assigned classes)
  const groupedShifts = shifts
    .map((shift) => {
      const shiftClasses = classes.filter(
        (c) =>
          Number(c.shift_id) === Number(shift.id) ||
          (c.shift_name &&
            c.shift_name.trim().toLowerCase() === shift.shift_name.trim().toLowerCase())
      );
      return {
        ...shift,
        classes: shiftClasses,
      };
    })
    .filter((shift) => shift.classes.length > 0);

  // Handle any classes without an assigned shift
  const unassignedClasses = classes.filter(
    (c) =>
      !shifts.some(
        (s) =>
          Number(s.id) === Number(c.shift_id) ||
          (c.shift_name &&
            c.shift_name.trim().toLowerCase() === s.shift_name.trim().toLowerCase())
      )
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">My Class Assignments</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Class Assignment
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Shifts & Classes List */}
      <Row>
        {loading ? (
          <Col xs={12} className="text-center py-5">
            <Spinner animation="border" variant="primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </Spinner>
            <p className="mt-2 text-muted small">Loading class assignments...</p>
          </Col>
        ) : groupedShifts.length === 0 && unassignedClasses.length === 0 ? (
          <Col xs={12}>
            <NoData
              title="No Assigned Classes Found"
              message="You do not have any classes or shifts assigned yet."
              imageHeight={120}
              py={4}
            />
          </Col>
        ) : (
          <>
            {groupedShifts.map((shift) => {
              const shiftTitle = shift.shift_name
                ? shift.shift_name.trim().includes('Shift')
                  ? shift.shift_name.trim()
                  : `${shift.shift_name.trim()} Shift`
                : `Shift ${shift.id}`;

              return (
                <Col md={12} key={shift.id} className="mb-4">
                  <Card className="shadow-sm border">
                    <Card.Header className="bg-light d-flex align-items-center justify-content-between py-3 px-4 border-bottom">
                      <Card.Title as="h5" className="mb-0 text-dark fw-bold">
                        <i className="ti ti-clock me-2 text-primary"></i> {shiftTitle}
                      </Card.Title>
                      <Badge bg="white" text="primary" className="border px-3 py-2 fw-semibold">
                        {shift.classes.length} Class(es)
                      </Badge>
                    </Card.Header>
                    <Card.Body className="p-4 bg-light">
                      {shift.classes.length === 0 ? (
                        <NoData
                          title="No Classes Assigned"
                          message="No classes assigned to this shift."
                          imageHeight={80}
                          py={2}
                        />
                      ) : (
                        <Row className="g-3">
                          {shift.classes.map((cls) => (
                            <Col key={cls.id} md={6} lg={4} xl={3}>
                              <Card className="h-100 border-0 shadow-sm rounded-3 overflow-hidden">
                                <Card.Body className="p-3 text-center bg-white">
                                  <div
                                    className="bg-primary-subtle text-primary rounded-circle mb-3 mx-auto d-inline-flex align-items-center justify-content-center"
                                    style={{ width: '50px', height: '50px' }}
                                  >
                                    <i className="ti ti-chalkboard fs-5"></i>
                                  </div>
                                  <h5 className="fw-bold text-dark mb-1">
                                    {cls.class_name || cls.name}
                                  </h5>
                                  <p className="text-muted small mb-3">
                                    Manage assignments for this class
                                  </p>
                                  <Link
                                    to={`/teacher/academics/assignments/section/${encodeParam(cls.id)}`}
                                    className="btn btn-outline-primary btn-sm w-100 rounded-pill fw-semibold"
                                  >
                                    Select Class{' '}
                                    <i className="ti ti-arrow-right ms-1"></i>
                                  </Link>
                                </Card.Body>
                              </Card>
                            </Col>
                          ))}
                        </Row>
                      )}
                    </Card.Body>
                  </Card>
                </Col>
              );
            })}

            {unassignedClasses.length > 0 && (
              <Col md={12} className="mb-4">
                <Card className="shadow-sm border">
                  <Card.Header className="bg-light d-flex align-items-center justify-content-between py-3 px-4 border-bottom">
                    <Card.Title as="h5" className="mb-0 text-dark fw-bold">
                      <i className="ti ti-clock me-2 text-primary"></i> General Classes
                    </Card.Title>
                    <Badge bg="white" text="primary" className="border px-3 py-2 fw-semibold">
                      {unassignedClasses.length} Class(es)
                    </Badge>
                  </Card.Header>
                  <Card.Body className="p-4 bg-light">
                    <Row className="g-3">
                      {unassignedClasses.map((cls) => (
                        <Col key={cls.id} md={6} lg={4} xl={3}>
                          <Card className="h-100 border-0 shadow-sm rounded-3 overflow-hidden">
                            <Card.Body className="p-3 text-center bg-white">
                              <div
                                className="bg-primary-subtle text-primary rounded-circle mb-3 mx-auto d-inline-flex align-items-center justify-content-center"
                                style={{ width: '50px', height: '50px' }}
                              >
                                <i className="ti ti-chalkboard fs-5"></i>
                              </div>
                              <h5 className="fw-bold text-dark mb-1">
                                {cls.class_name || cls.name}
                              </h5>
                              <p className="text-muted small mb-3">
                                Manage assignments for this class
                              </p>
                              <Link
                                to={`/teacher/academics/assignments/section/${encodeParam(cls.id)}`}
                                className="btn btn-outline-primary btn-sm w-100 rounded-pill fw-semibold"
                              >
                                Select Class{' '}
                                <i className="ti ti-arrow-right ms-1"></i>
                              </Link>
                            </Card.Body>
                          </Card>
                        </Col>
                      ))}
                    </Row>
                  </Card.Body>
                </Card>
              </Col>
            )}
          </>
        )}
      </Row>
    </div>
  );
};

export default TeacherAssignments;
