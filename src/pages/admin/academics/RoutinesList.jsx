import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchClassesApi, fetchShiftsApi } from '../../../api/adminAcademic.api';
import { encodeParam } from '../../../utils/idHelper';

const RoutinesList = () => {
  const [shifts, setShifts] = useState([]);
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchShiftsAndClasses();
  }, []);

  const fetchShiftsAndClasses = async () => {
    try {
      setLoading(true);
      const [shiftsRes, classesRes] = await Promise.all([
        fetchShiftsApi().catch(() => ({ data: [] })),
        fetchClassesApi().catch(() => ({ data: [] })),
      ]);

      const shiftList = Array.isArray(shiftsRes?.data) ? shiftsRes.data : Array.isArray(shiftsRes) ? shiftsRes : [];
      const classList = Array.isArray(classesRes?.data) ? classesRes.data : Array.isArray(classesRes) ? classesRes : [];

      setShifts(shiftList.filter((s) => s.status === 1));
      setClasses(classList.filter((c) => c.status === 1));
    } catch (err) {
      toast.error('Failed to load class routine shifts.');
    } finally {
      setLoading(false);
    }
  };

  // Group classes by shift
  const groupedShifts = shifts.map((shift) => {
    const shiftClasses = classes.filter(
      (c) => Number(c.shift_id) === Number(shift.id) || (c.shift_name && c.shift_name.trim() === shift.shift_name.trim())
    );
    return {
      ...shift,
      classes: shiftClasses,
    };
  });

  // Handle any classes without an assigned shift
  const unassignedClasses = classes.filter(
    (c) => !shifts.some((s) => Number(s.id) === Number(c.shift_id) || (c.shift_name && c.shift_name.trim() === s.shift_name.trim()))
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Class Routine</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/routines">Academic</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Class Routine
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

      {/* Routine Content */}
      <div className="py-2">
        {loading ? (
          <Card className="p-5 text-center shadow-sm">
            <Spinner animation="border" variant="primary" className="mx-auto mb-3" role="status" />
            <p className="text-muted mb-0">Loading class routine structure...</p>
          </Card>
        ) : shifts.length === 0 && classes.length === 0 ? (
          <Card className="shadow-sm p-5 text-center">
            <div className="py-4">
              <div
                className="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle bg-primary-subtle text-primary"
                style={{ width: '72px', height: '72px', fontSize: '32px' }}
              >
                <i className="ti ti-calendar-time"></i>
              </div>
              <h5 className="fw-bold text-dark mb-2">No Class Routines Configured</h5>
              <p className="text-muted mb-4 mx-auto" style={{ maxWidth: '460px' }}>
                No shifts or classes have been set up yet. Create shifts and classes in Academics to start scheduling routines.
              </p>
              <div className="d-flex justify-content-center gap-2 flex-wrap">
                <Link to="/admin/academics/classes" className="btn btn-primary">
                  <i className="ti ti-school me-1"></i> Add Classes
                </Link>
                <Link to="/admin/academics/shifts" className="btn btn-outline-primary">
                  <i className="ti ti-clock me-1"></i> Add Shifts
                </Link>
              </div>
            </div>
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
                  <Row className="g-3">
                    {shift.classes.length > 0 ? (
                      shift.classes.map((cls) => (
                        <Col key={cls.id} xl={3} lg={4} md={6}>
                          <Link
                            to={`/admin/academics/routines/section/${encodeParam(cls.id)}`}
                            className="text-decoration-none d-block h-100"
                          >
                            <Card className="h-100 text-center shadow-sm border">
                              <Card.Body className="p-4">
                                <div
                                  className="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle bg-primary-subtle text-primary"
                                  style={{ width: '56px', height: '56px', fontSize: '24px' }}
                                >
                                  <i className="ti ti-school"></i>
                                </div>
                                <h6 className="mb-0 text-dark fw-bold fs-6">{cls.class_name}</h6>
                              </Card.Body>
                            </Card>
                          </Link>
                        </Col>
                      ))
                    ) : (
                      <Col xs={12} className="py-3 text-muted text-center">
                        <p className="mb-2">No classes currently mapped to this shift.</p>
                        <Link to="/admin/academics/classes" className="btn btn-sm btn-outline-primary">
                          <i className="ti ti-plus me-1"></i> Add / Map Classes
                        </Link>
                      </Col>
                    )}
                  </Row>
                </Card.Body>
              </Card>
            ))}

            {unassignedClasses.length > 0 && (
              <Card className="mb-4 shadow-sm">
                <Card.Header className="bg-white py-3">
                  <Card.Title as="h5" className="mb-0 fw-bold d-flex align-items-center">
                    <i className="ti ti-clock me-2 text-primary fs-5"></i>
                    Other Classes
                  </Card.Title>
                </Card.Header>

                <Card.Body className="p-4">
                  <Row className="g-3">
                    {unassignedClasses.map((cls) => (
                      <Col key={cls.id} xl={3} lg={4} md={6}>
                        <Link
                          to={`/admin/academics/routines/section/${encodeParam(cls.id)}`}
                          className="text-decoration-none d-block h-100"
                        >
                          <Card className="h-100 text-center shadow-sm border">
                            <Card.Body className="p-4">
                              <div
                                className="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle bg-primary-subtle text-primary"
                                style={{ width: '56px', height: '56px', fontSize: '24px' }}
                              >
                                <i className="ti ti-school"></i>
                              </div>
                              <h6 className="mb-0 text-dark fw-bold fs-6">{cls.class_name}</h6>
                            </Card.Body>
                          </Card>
                        </Link>
                      </Col>
                    ))}
                  </Row>
                </Card.Body>
              </Card>
            )}
          </>
        )}
      </div>
      {/* /Routine Content */}
    </div>
  );
};

export default RoutinesList;
