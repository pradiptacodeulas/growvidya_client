import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Breadcrumb,
  Button,
  Card,
  Col,
  Dropdown,
  Form,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import {
  fetchTeachersForAttendanceApi,
  saveTeacherAttendanceApi,
} from '../../../api/adminAttendance.api';
import Avatar from '../../../components/common/Avatar';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';
import { formatCheckInTime } from '../../../utils/attendanceTime.util';
import NoData from '../../../components/common/NoData';

const AddTeacherAttendance = () => {
  const navigate = useNavigate();
  const todayStr = new Date().toISOString().split('T')[0];

  const [targetDate, setTargetDate] = useState(todayStr);
  const [teachers, setTeachers] = useState([]);
  const [attendanceData, setAttendanceData] = useState({});
  const [notesData, setNotesData] = useState({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Server-level Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const loadTeachers = useCallback(
    async (selectedDate = targetDate, targetPage = 1) => {
      try {
        setLoading(true);
        const res = await fetchTeachersForAttendanceApi({
          date: selectedDate,
          page: targetPage,
          limit: pageSize,
        });

        const list = res?.data?.teachers || [];
        setTeachers(list);

        if (res?.data?.pagination) {
          setTotalRecords(res.data.pagination.total || 0);
          setTotalPages(res.data.pagination.totalPages || 1);
          setCurrentPage(res.data.pagination.page || 1);
        } else {
          setTotalRecords(list.length);
          setTotalPages(1);
          setCurrentPage(1);
        }

        // Initialize / preserve attendance records (Default to Present = 1)
        setAttendanceData((prev) => {
          const next = { ...prev };
          list.forEach((t) => {
            if (next[t.id] === undefined) {
              next[t.id] =
                t.attendance !== null && t.attendance !== undefined ? Number(t.attendance) : 1;
            }
          });
          return next;
        });

        setNotesData((prev) => {
          const next = { ...prev };
          list.forEach((t) => {
            if (next[t.id] === undefined) {
              next[t.id] = t.notes || '';
            }
          });
          return next;
        });
      } catch (err) {
        console.error('Error fetching teachers for attendance:', err);
        toast.error('Failed to load teachers roster.');
      } finally {
        setLoading(false);
      }
    },
    [targetDate, pageSize]
  );

  useEffect(() => {
    loadTeachers(targetDate, 1);

    const handleBranchChange = () => {
      loadTeachers(targetDate, 1);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [targetDate, loadTeachers]);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages && newPage !== currentPage) {
      setCurrentPage(newPage);
      loadTeachers(targetDate, newPage);
    }
  };

  const handleStatusChange = (teacherId, val) => {
    setAttendanceData((prev) => ({
      ...prev,
      [teacherId]: Number(val),
    }));
  };

  const handleNoteChange = (teacherId, val) => {
    setNotesData((prev) => ({
      ...prev,
      [teacherId]: val,
    }));
  };

  // Submit Attendance
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (Object.keys(attendanceData).length === 0 && teachers.length === 0) {
      toast.warning('No teacher records to save.');
      return;
    }

    try {
      setSubmitting(true);
      const attendanceRecords = Object.keys(attendanceData).map((id) => ({
        teacher_id: id,
        attendance: attendanceData[id] !== undefined ? attendanceData[id] : 1,
        notes: notesData[id] || '',
      }));

      await saveTeacherAttendanceApi({
        attendanceDate: targetDate,
        attendanceRecords,
      });

      toast.success('Teacher attendance recorded successfully!');
      navigate('/admin/attendance/teacher');
    } catch (err) {
      console.error('Error saving teacher attendance:', err);
      toast.error('Failed to save teacher attendance.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLimitChange = (newLimit) => {
    setPageSize(newLimit);
    setCurrentPage(1);
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Add Attendance</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/attendance/teacher' }}>
              Teacher Attendance
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Add Attendance</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              onClick={() => loadTeachers(targetDate, currentPage)}
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>

            <Dropdown align="end">
              <Dropdown.Toggle variant="outline-secondary" id="teacher-attendance-export-dropdown">
                <i className="ti ti-file-export me-2"></i>Export
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item onClick={() => toast.info('Export as Excel')}>
                  <i className="ti ti-file-type-xls me-2"></i>Export as Excel
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Teacher List Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Add Teacher Attendance
          </Card.Title>
        </Card.Header>

        {loading ? (
          <Card.Body className="text-center py-5">
            <Spinner animation="border" variant="primary" />
            <p className="mt-2 mb-0 text-muted">Fetching teachers...</p>
          </Card.Body>
        ) : teachers.length === 0 ? (
          <Card.Body className="py-4">
            <NoData title="No Teachers Found" message="No active teachers found in the system." />
          </Card.Body>
        ) : (
          <Form onSubmit={handleSubmit}>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Teacher Id</th>
                    <th>Name</th>
                    <th>Class</th>
                    <th>Section</th>
                    <th>Attendance</th>
                    <th style={{ minWidth: '200px' }}>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {teachers.map((t) => {
                    return (
                      <tr key={t.id}>
                        <td>
                          <Link
                            to={`/admin/teachers/${encodeParam(t.id)}`}
                            className="link-primary fw-semibold text-decoration-none"
                          >
                            {t.teacher_code || t.id}
                          </Link>
                        </td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <Avatar
                              src={t.picture}
                              name={`${t.first_name} ${t.last_name || ''}`}
                              size={32}
                              rounded={true}
                              className="flex-shrink-0"
                            />
                            <div>
                              <div className="fw-medium text-dark">
                                {t.first_name} {t.last_name}
                              </div>
                              {String(t.source || '').toLowerCase() === 'app' && (
                                <small
                                  className="text-success d-inline-flex align-items-center"
                                  title="Teacher marked this attendance from the Teacher App. You can still change it."
                                >
                                  <i className="ti ti-device-mobile me-1"></i>
                                  Self check-in{formatCheckInTime(t.check_in_time) ? ` ${formatCheckInTime(t.check_in_time)}` : ''}
                                  {t.distance_m !== null && t.distance_m !== undefined && t.distance_m !== ''
                                    ? ` · ${Math.round(Number(t.distance_m))} m`
                                    : ''}
                                  {t.check_out_time ? ` · Out ${formatCheckInTime(t.check_out_time)}` : ''}
                                </small>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>{t.class_name || '—'}</td>
                        <td>{t.section_name || '—'}</td>
                        <td>
                          <Stack direction="horizontal" gap={3} className="flex-nowrap">
                            <Form.Check
                              inline
                              type="radio"
                              id={`teacher-att-${t.id}-1`}
                              name={`teacher[${t.id}]`}
                              value="1"
                              label="Present"
                              checked={attendanceData[t.id] === 1}
                              onChange={() => handleStatusChange(t.id, 1)}
                              disabled={submitting}
                              className="mb-0"
                            />
                            <Form.Check
                              inline
                              type="radio"
                              id={`teacher-att-${t.id}-2`}
                              name={`teacher[${t.id}]`}
                              value="2"
                              label="Late"
                              checked={attendanceData[t.id] === 2}
                              onChange={() => handleStatusChange(t.id, 2)}
                              disabled={submitting}
                              className="mb-0"
                            />
                            <Form.Check
                              inline
                              type="radio"
                              id={`teacher-att-${t.id}-0`}
                              name={`teacher[${t.id}]`}
                              value="0"
                              label="Absent"
                              checked={attendanceData[t.id] === 0}
                              onChange={() => handleStatusChange(t.id, 0)}
                              disabled={submitting}
                              className="mb-0"
                            />
                            <Form.Check
                              inline
                              type="radio"
                              id={`teacher-att-${t.id}-3`}
                              name={`teacher[${t.id}]`}
                              value="3"
                              label="Halfday"
                              checked={attendanceData[t.id] === 3}
                              onChange={() => handleStatusChange(t.id, 3)}
                              disabled={submitting}
                              className="mb-0"
                            />
                          </Stack>
                        </td>
                        <td>
                          <Form.Control
                            type="text"
                            name={`notes[${t.id}]`}
                            value={notesData[t.id] || ''}
                            placeholder="Notes"
                            onChange={(e) => handleNoteChange(t.id, e.target.value)}
                            disabled={submitting}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </Card.Body>

            {/* Pagination Footer */}
            {totalRecords > 0 && (
              <TablePaginationFooter
                page={currentPage}
                limit={pageSize}
                total={totalRecords}
                totalPages={totalPages}
                onPageChange={handlePageChange}
                onLimitChange={handleLimitChange}
                itemLabel="entries"
                loading={loading}
              />
            )}

            <Card.Footer className="bg-white d-flex justify-content-end py-3">
              <input
                type="hidden"
                name="attendanceDate"
                id="attendanceDate"
                value={targetDate}
              />
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Submitting...
                  </>
                ) : (
                  'Submit'
                )}
              </Button>
            </Card.Footer>
          </Form>
        )}
      </Card>
    </div>
  );
};

export default AddTeacherAttendance;
