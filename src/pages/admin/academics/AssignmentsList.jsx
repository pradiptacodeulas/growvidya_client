import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Col, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchClassesApi, fetchSectionsApi, fetchShiftsApi } from '../../../api/adminAcademic.api';
import NoData from '../../../components/common/NoData';
import { encodeParam } from '../../../utils/idHelper';

const AssignmentsList = () => {
  const [shifts, setShifts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchShiftsAndClasses();
  }, []);

  const fetchShiftsAndClasses = async () => {
    try {
      setLoading(true);
      const [shiftsRes, classesRes, sectionsRes] = await Promise.all([
        fetchShiftsApi().catch(() => ({ data: [] })),
        fetchClassesApi().catch(() => ({ data: [] })),
        fetchSectionsApi().catch(() => ({ data: [] })),
      ]);

      const shiftList = Array.isArray(shiftsRes?.data) ? shiftsRes.data : Array.isArray(shiftsRes) ? shiftsRes : [];
      const classList = Array.isArray(classesRes?.data) ? classesRes.data : Array.isArray(classesRes) ? classesRes : [];
      const sectionList = Array.isArray(sectionsRes?.data) ? sectionsRes.data : Array.isArray(sectionsRes) ? sectionsRes : [];

      setShifts(shiftList.filter((s) => s.status === 1));
      setClasses(classList.filter((c) => c.status === 1));
      setSections(sectionList.filter((s) => s.status === 1 || (s.status !== 4 && s.status !== 0)));
    } catch (err) {
      toast.error('Failed to load class assignment shifts.');
    } finally {
      setLoading(false);
    }
  };

  const getClassSections = (classId) => {
    return sections.filter((s) => String(s.class_id) === String(classId));
  };

  const hasClasses = classes.length > 0;
  const hasSections = sections.length > 0;
  const hasClassWithSections = classes.some((cls) =>
    sections.some((s) => String(s.class_id) === String(cls.id))
  );

  // Group classes by shift
  const groupedShifts = shifts.map((shift) => {
    const shiftClasses = classes.filter(
      (c) =>
        Number(c.shift_id) === Number(shift.id) ||
        (c.shift_name && c.shift_name.trim().toLowerCase() === shift.shift_name.trim().toLowerCase())
    );
    return {
      ...shift,
      classes: shiftClasses,
    };
  });

  // Handle any classes without an assigned shift
  const unassignedClasses = classes.filter(
    (c) =>
      !shifts.some(
        (s) =>
          Number(s.id) === Number(c.shift_id) ||
          (c.shift_name && c.shift_name.trim().toLowerCase() === s.shift_name.trim().toLowerCase())
      )
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Class Assignment</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/assignments">Class Assignment</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Class Assignment
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button
            variant="outline-primary"
            onClick={fetchShiftsAndClasses}
            disabled={loading}
            title="Refresh"
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
        </div>
      </div>
      {/* /Page Header */}

      {/* Shifts & Classes Grid */}
      <div className="py-2">
        {loading ? (
          <Card className="p-5 text-center shadow-sm">
            <Spinner animation="border" variant="primary" className="mx-auto mb-3" role="status" />
            <p className="text-muted mb-0">Loading class assignments structure...</p>
          </Card>
        ) : !hasClasses ? (
          <Card className="shadow-sm p-5 text-center">
            <NoData
              title="No Classes Found"
              message="No active classes found. Please configure classes and sections in Academics to manage assignments."
              imageHeight={120}
              py={3}
              action={
                <div className="d-flex justify-content-center gap-2 flex-wrap">
                  <Link to="/admin/academics/classes" className="btn btn-primary">
                    <i className="ti ti-school me-1"></i> Add Classes
                  </Link>
                  <Link to="/admin/academics/sections" className="btn btn-outline-primary">
                    <i className="ti ti-layout-grid me-1"></i> Add Sections
                  </Link>
                </div>
              }
            />
          </Card>
        ) : !hasSections || !hasClassWithSections ? (
          <Card className="shadow-sm p-5 text-center">
            <NoData
              title="No Sections Found"
              message="No active sections configured for your classes. Please add sections in Academics to manage assignments."
              imageHeight={120}
              py={3}
              action={
                <Link to="/admin/academics/sections" className="btn btn-primary">
                  <i className="ti ti-layout-grid me-1"></i> Add Sections
                </Link>
              }
            />
          </Card>
        ) : groupedShifts.length === 0 && unassignedClasses.length === 0 ? (
          <Card className="shadow-sm p-5 text-center">
            <NoData
              title="No Classes Found"
              message="No classes or sections are available for assignments."
              imageHeight={120}
              py={3}
            />
          </Card>
        ) : (
          <>
            {groupedShifts.map((shift) => (
              <Card key={shift.id} className="mb-4 shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold d-flex align-items-center">
                    <i className="ti ti-clock me-2 text-primary fs-5"></i>
                    Shift : {shift.shift_name ? shift.shift_name.trim() : `Shift ${shift.id}`}
                  </Card.Title>
                </Card.Header>

                <Card.Body className="p-4">
                  {shift.classes.length === 0 ? (
                    <NoData
                      title="No Classes Assigned"
                      message="No classes assigned to this shift."
                      imageHeight={80}
                      py={2}
                    />
                  ) : (
                    <Row className="g-3">
                      {shift.classes.map((cls) => {
                        const clsSections = getClassSections(cls.id);
                        return (
                          <Col key={cls.id} xl={3} lg={4} md={6}>
                            <Link
                              to={`/admin/academics/assignments/section/${encodeParam(cls.id)}`}
                              className="text-decoration-none d-block h-100"
                            >
                              <Card className="h-100 text-center border shadow-sm">
                                <Card.Body className="p-4">
                                  <div
                                    className="mb-3 mx-auto bg-primary-subtle text-primary rounded-circle d-flex align-items-center justify-content-center"
                                    style={{ width: '56px', height: '56px' }}
                                  >
                                    <i className="ti ti-school fs-4"></i>
                                  </div>
                                  <h6 className="mb-1 text-dark fw-bold fs-6">{cls.class_name}</h6>
                                  <Badge
                                    bg={clsSections.length > 0 ? 'primary-subtle' : 'warning-subtle'}
                                    text={clsSections.length > 0 ? 'primary-emphasis' : 'warning-emphasis'}
                                    className={`border ${
                                      clsSections.length > 0
                                        ? 'border-primary-subtle'
                                        : 'border-warning-subtle'
                                    } fw-medium`}
                                  >
                                    {clsSections.length > 0
                                      ? `${clsSections.length} Section${clsSections.length > 1 ? 's' : ''}`
                                      : 'No Sections'}
                                  </Badge>
                                </Card.Body>
                              </Card>
                            </Link>
                          </Col>
                        );
                      })}
                    </Row>
                  )}
                </Card.Body>
              </Card>
            ))}

            {unassignedClasses.length > 0 && (
              <Card className="mb-4 shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold d-flex align-items-center">
                    <i className="ti ti-stack-2 me-2 text-secondary fs-5"></i>
                    Other Classes
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-4">
                  <Row className="g-3">
                    {unassignedClasses.map((cls) => {
                      const clsSections = getClassSections(cls.id);
                      return (
                        <Col key={cls.id} xl={3} lg={4} md={6}>
                          <Link
                            to={`/admin/academics/assignments/section/${encodeParam(cls.id)}`}
                            className="text-decoration-none d-block h-100"
                          >
                            <Card className="h-100 text-center border shadow-sm">
                              <Card.Body className="p-4">
                                <div
                                  className="mb-3 mx-auto bg-secondary-subtle text-secondary rounded-circle d-flex align-items-center justify-content-center"
                                  style={{ width: '56px', height: '56px' }}
                                >
                                  <i className="ti ti-school fs-4"></i>
                                </div>
                                <h6 className="mb-1 text-dark fw-bold fs-6">{cls.class_name}</h6>
                                <Badge
                                  bg={clsSections.length > 0 ? 'primary-subtle' : 'warning-subtle'}
                                  text={clsSections.length > 0 ? 'primary-emphasis' : 'warning-emphasis'}
                                  className={`border ${
                                    clsSections.length > 0
                                      ? 'border-primary-subtle'
                                      : 'border-warning-subtle'
                                  } fw-medium`}
                                >
                                  {clsSections.length > 0
                                    ? `${clsSections.length} Section${clsSections.length > 1 ? 's' : ''}`
                                    : 'No Sections'}
                                </Badge>
                              </Card.Body>
                            </Card>
                          </Link>
                        </Col>
                      );
                    })}
                  </Row>
                </Card.Body>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AssignmentsList;
