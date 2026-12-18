import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from '../../../utils/toast';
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
import { encodeParam } from '../../../utils/idHelper';
import { formatCheckInTime } from '../../../utils/attendanceTime.util';
import NoData from '../../../components/common/NoData';

const PAGE_SIZE = 20;

const AddTeacherAttendance = () => {
  const navigate = useNavigate();
  const todayStr = new Date().toISOString().split('T')[0];

  const [targetDate] = useState(todayStr);
  const [teachers, setTeachers] = useState([]);
  const [attendanceData, setAttendanceData] = useState({});
  const [notesData, setNotesData] = useState({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const requestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const scrollContainerRef = useRef(null);
  const sentinelRef = useRef(null);

  // Server-side Infinite Scroll State
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const loadTeachers = useCallback(
    async (selectedDate = targetDate, targetPage = 1, append = false) => {
      if (append) {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      } else {
        requestIdRef.current += 1;
        loadingMoreRef.current = false;
        setLoadingMore(false);
        setHasMore(false);
        setLoading(true);
      }

      const activeReqId = requestIdRef.current;

      try {
        const res = await fetchTeachersForAttendanceApi({
          date: selectedDate,
          page: targetPage,
          limit: PAGE_SIZE,
        });

        // Ignore stale out-of-order responses
        if (activeReqId !== requestIdRef.current) return;

        const incomingList = res?.data?.teachers || [];
        const pagination = res?.data?.pagination;
        const resolvedPage = pagination?.page ? Number(pagination.page) : targetPage;
        const resolvedTotal =
          pagination?.total !== undefined ? Number(pagination.total) : incomingList.length;
        const resolvedTotalPages = pagination?.totalPages
          ? Number(pagination.totalPages)
          : Math.max(1, Math.ceil(resolvedTotal / PAGE_SIZE));

        if (append) {
          setTeachers((prev) => {
            const existingIds = new Set(prev.map((item) => item.id));
            const uniqueNew = incomingList.filter((item) => !existingIds.has(item.id));
            return [...prev, ...uniqueNew];
          });
        } else {
          setTeachers(incomingList);
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
          }
        }

        setCurrentPage(resolvedPage);
        setTotalRecords(resolvedTotal);
        setHasMore(resolvedPage < resolvedTotalPages && incomingList.length > 0);

        // Initialize / preserve attendance records (Default to Present = 1)
        setAttendanceData((prev) => {
          const next = append ? { ...prev } : {};
          incomingList.forEach((t) => {
            if (next[t.id] === undefined) {
              next[t.id] =
                t.attendance !== null && t.attendance !== undefined ? Number(t.attendance) : 1;
            }
          });
          return next;
        });

        setNotesData((prev) => {
          const next = append ? { ...prev } : {};
          incomingList.forEach((t) => {
            if (next[t.id] === undefined) {
              next[t.id] = t.notes || '';
            }
          });
          return next;
        });
      } catch (err) {
        if (activeReqId !== requestIdRef.current) return;
        console.error('Error fetching teachers for attendance:', err);
        toast.error('Failed to load teachers roster.');
      } finally {
        if (activeReqId === requestIdRef.current) {
          if (append) {
            loadingMoreRef.current = false;
            setLoadingMore(false);
          } else {
            setLoading(false);
          }
        }
      }
    },
    [targetDate]
  );

  useEffect(() => {
    loadTeachers(targetDate, 1, false);

    const handleBranchChange = () => {
      loadTeachers(targetDate, 1, false);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [targetDate, loadTeachers]);

  const loadMoreTeachers = useCallback(() => {
    if (loading || loadingMoreRef.current || !hasMore) return;
    loadTeachers(targetDate, currentPage + 1, true);
  }, [loading, hasMore, targetDate, currentPage, loadTeachers]);

  // IntersectionObserver on scrollable container to automatically load next page
  useEffect(() => {
    const rootEl = scrollContainerRef.current;
    const sentinelEl = sentinelRef.current;
    if (!rootEl || !sentinelEl || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreTeachers();
        }
      },
      {
        root: rootEl,
        rootMargin: '120px',
        threshold: 0,
      }
    );

    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [hasMore, loading, loadMoreTeachers, teachers.length]);

  const handleTableScroll = useCallback(
    (e) => {
      if (loading || loadingMoreRef.current || !hasMore) return;
      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
      if (scrollHeight - scrollTop - clientHeight <= 120) {
        loadMoreTeachers();
      }
    },
    [loading, hasMore, loadMoreTeachers]
  );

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
              onClick={() => loadTeachers(targetDate, 1, false)}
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
              <div
                ref={scrollContainerRef}
                onScroll={handleTableScroll}
                style={{ maxHeight: '60vh', overflowY: 'auto', overflowX: 'auto' }}
              >
                <Table striped bordered hover className="align-middle mb-0">
                  <thead className="table-light" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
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

                {/* Infinite scroll sentinel & status */}
                <div
                  ref={sentinelRef}
                  className={loadingMore || hasMore ? 'text-center py-2 text-muted small' : ''}
                >
                  {loadingMore ? (
                    <span className="d-inline-flex align-items-center gap-2">
                      <Spinner animation="border" size="sm" variant="primary" />
                      Loading more teachers...
                    </span>
                  ) : hasMore ? (
                    <span>Scroll down to load more teachers...</span>
                  ) : null}
                </div>
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-3">
              <span className="text-muted small">
                Loaded <strong>{teachers.length}</strong> of{' '}
                <strong>{totalRecords || teachers.length}</strong>{' '}
                {(totalRecords || teachers.length) === 1 ? 'teacher' : 'teachers'}
              </span>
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
