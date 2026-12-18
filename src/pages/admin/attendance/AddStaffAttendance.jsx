import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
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
  fetchStaffForAttendanceApi,
  saveStaffAttendanceApi,
} from '../../../api/adminAttendance.api';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';

const PAGE_SIZE = 20;

const AddStaffAttendance = () => {
  const navigate = useNavigate();
  const todayStr = new Date().toISOString().split('T')[0];

  const [targetDate] = useState(todayStr);
  const [staffs, setStaffs] = useState([]);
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

  const loadStaffs = useCallback(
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
        const res = await fetchStaffForAttendanceApi({
          date: selectedDate,
          page: targetPage,
          limit: PAGE_SIZE,
        });

        // Ignore stale out-of-order responses
        if (activeReqId !== requestIdRef.current) return;

        const incomingList = res?.data?.staffs || [];
        const pagination = res?.data?.pagination;
        const resolvedPage = pagination?.page ? Number(pagination.page) : targetPage;
        const resolvedTotal =
          pagination?.total !== undefined ? Number(pagination.total) : incomingList.length;
        const resolvedTotalPages = pagination?.totalPages
          ? Number(pagination.totalPages)
          : Math.max(1, Math.ceil(resolvedTotal / PAGE_SIZE));

        if (append) {
          setStaffs((prev) => {
            const existingIds = new Set(prev.map((item) => item.id));
            const uniqueNew = incomingList.filter((item) => !existingIds.has(item.id));
            return [...prev, ...uniqueNew];
          });
        } else {
          setStaffs(incomingList);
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
          incomingList.forEach((s) => {
            if (next[s.id] === undefined) {
              next[s.id] =
                s.attendance !== null && s.attendance !== undefined ? Number(s.attendance) : 1;
            }
          });
          return next;
        });

        setNotesData((prev) => {
          const next = append ? { ...prev } : {};
          incomingList.forEach((s) => {
            if (next[s.id] === undefined) {
              next[s.id] = s.notes || '';
            }
          });
          return next;
        });
      } catch (err) {
        if (activeReqId !== requestIdRef.current) return;
        console.error('Error fetching staff for attendance:', err);
        toast.error('Failed to load staff roster.');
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
    loadStaffs(targetDate, 1, false);

    const handleBranchChange = () => {
      loadStaffs(targetDate, 1, false);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [targetDate, loadStaffs]);

  const loadMoreStaffs = useCallback(() => {
    if (loading || loadingMoreRef.current || !hasMore) return;
    loadStaffs(targetDate, currentPage + 1, true);
  }, [loading, hasMore, targetDate, currentPage, loadStaffs]);

  // IntersectionObserver on scrollable container to automatically load next page
  useEffect(() => {
    const rootEl = scrollContainerRef.current;
    const sentinelEl = sentinelRef.current;
    if (!rootEl || !sentinelEl || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreStaffs();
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
  }, [hasMore, loading, loadMoreStaffs, staffs.length]);

  const handleTableScroll = useCallback(
    (e) => {
      if (loading || loadingMoreRef.current || !hasMore) return;
      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
      if (scrollHeight - scrollTop - clientHeight <= 120) {
        loadMoreStaffs();
      }
    },
    [loading, hasMore, loadMoreStaffs]
  );

  const handleStatusChange = (staffId, val) => {
    setAttendanceData((prev) => ({
      ...prev,
      [staffId]: Number(val),
    }));
  };

  const handleNoteChange = (staffId, val) => {
    setNotesData((prev) => ({
      ...prev,
      [staffId]: val,
    }));
  };

  // Submit Attendance
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (Object.keys(attendanceData).length === 0 && staffs.length === 0) {
      toast.warning('No staff records to save.');
      return;
    }

    try {
      setSubmitting(true);
      const attendanceRecords = Object.keys(attendanceData).map((id) => ({
        user_id: id,
        attendance: attendanceData[id] !== undefined ? attendanceData[id] : 1,
        notes: notesData[id] || '',
      }));

      await saveStaffAttendanceApi({
        attendanceDate: targetDate,
        attendanceRecords,
      });

      toast.success('Staff attendance submitted successfully!');
      navigate('/admin/attendance/staff');
    } catch (err) {
      console.error('Error saving staff attendance:', err);
      toast.error('Failed to save staff attendance.');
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
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/attendance/staff' }}>
              Staff Attendance
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Add Attendance</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              onClick={() => loadStaffs(targetDate, 1, false)}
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
              <Dropdown.Toggle variant="outline-secondary" id="staff-attendance-export-dropdown">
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

      {/* Staff List Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Add Staff Attendance
          </Card.Title>
        </Card.Header>

        {loading ? (
          <Card.Body className="text-center py-5">
            <Spinner animation="border" variant="primary" />
            <p className="mt-2 mb-0 text-muted">Fetching staff members...</p>
          </Card.Body>
        ) : staffs.length === 0 ? (
          <Card.Body className="py-4">
            <NoData title="No Staff Found" message="No active staff members found in the system." />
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
                      <th style={{ width: '80px' }} className="text-center">
                        Sl No.
                      </th>
                      <th>Name</th>
                      <th>Role</th>
                      <th>Email</th>
                      <th>Phone Number</th>
                      <th>Attendance</th>
                      <th style={{ minWidth: '180px' }}>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffs.map((s, idx) => {
                      const displayIndex = idx + 1;
                      return (
                        <tr key={s.id}>
                          <td className="text-center">{displayIndex}</td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <Avatar
                                src={s.picture}
                                name={`${s.first_name} ${s.last_name || ''}`}
                                size={32}
                                rounded={true}
                                className="flex-shrink-0"
                              />
                              <span className="fw-medium text-dark">
                                {s.first_name} {s.last_name}
                              </span>
                            </div>
                          </td>
                          <td>
                            <Badge bg="light" text="dark" className="border fw-medium">
                              {s.role_name || 'Staff'}
                            </Badge>
                          </td>
                          <td>{s.email || '—'}</td>
                          <td>{s.phone || '—'}</td>
                          <td>
                            <Stack direction="horizontal" gap={3} className="flex-nowrap">
                              <Form.Check
                                inline
                                type="radio"
                                id={`staff-att-${s.id}-1`}
                                name={`staff[${s.id}]`}
                                value="1"
                                label="Present"
                                checked={attendanceData[s.id] === 1}
                                onChange={() => handleStatusChange(s.id, 1)}
                                disabled={submitting}
                                className="mb-0"
                              />
                              <Form.Check
                                inline
                                type="radio"
                                id={`staff-att-${s.id}-2`}
                                name={`staff[${s.id}]`}
                                value="2"
                                label="Late"
                                checked={attendanceData[s.id] === 2}
                                onChange={() => handleStatusChange(s.id, 2)}
                                disabled={submitting}
                                className="mb-0"
                              />
                              <Form.Check
                                inline
                                type="radio"
                                id={`staff-att-${s.id}-0`}
                                name={`staff[${s.id}]`}
                                value="0"
                                label="Absent"
                                checked={attendanceData[s.id] === 0}
                                onChange={() => handleStatusChange(s.id, 0)}
                                disabled={submitting}
                                className="mb-0"
                              />
                              <Form.Check
                                inline
                                type="radio"
                                id={`staff-att-${s.id}-3`}
                                name={`staff[${s.id}]`}
                                value="3"
                                label="Halfday"
                                checked={attendanceData[s.id] === 3}
                                onChange={() => handleStatusChange(s.id, 3)}
                                disabled={submitting}
                                className="mb-0"
                              />
                            </Stack>
                          </td>
                          <td>
                            <Form.Control
                              type="text"
                              name={`notes[${s.id}]`}
                              value={notesData[s.id] || ''}
                              placeholder="Notes"
                              onChange={(e) => handleNoteChange(s.id, e.target.value)}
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
                      Loading more staff...
                    </span>
                  ) : hasMore ? (
                    <span>Scroll down to load more staff...</span>
                  ) : null}
                </div>
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-3">
              <span className="text-muted small">
                Loaded <strong>{staffs.length}</strong> of{' '}
                <strong>{totalRecords || staffs.length}</strong>{' '}
                {(totalRecords || staffs.length) === 1 ? 'staff member' : 'staff members'}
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

export default AddStaffAttendance;
