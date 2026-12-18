import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Alert,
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
  fetchAttendanceMetaApi,
  fetchStudentsForAttendanceApi,
  saveStudentAttendanceApi,
} from '../../../api/adminAttendance.api';
import {
  fetchTeacherAttendanceMetaApi,
  fetchTeacherStudentsForAttendanceApi,
  saveTeacherStudentAttendanceApi,
} from '../../../api/teacherAttendance.api';
import Avatar from '../../../components/common/Avatar';
import AppSelect from '../../../components/common/AppSelect';
import ManualCheckOutModal from '../../../components/attendance/ManualCheckOutModal';
import { encodeParam } from '../../../utils/idHelper';
import { formatAttendanceTime } from '../../../utils/attendanceTime.util';
import NoData from '../../../components/common/NoData';

const PAGE_SIZE = 20;

const AddStudentAttendance = () => {
  const { teacher, isAuthenticated: isTeacherAuth } = useSelector((state) => state.teacherAuth);
  const isTeacher = Boolean(
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher')) ||
    (isTeacherAuth && teacher)
  );
  const basePath = isTeacher ? '/teacher' : '/admin';

  const navigate = useNavigate();
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const todayStr = `${yyyy}-${mm}-${dd}`;

  const [classes, setClasses] = useState([]);
  const [allSections, setAllSections] = useState([]);
  const [filteredSections, setFilteredSections] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  const [filter, setFilter] = useState({
    class_id: '',
    section_id: '',
    date: todayStr,
    academic_year: '',
  });

  const isPastDate = isTeacher && filter.date && filter.date < todayStr;
  const isLockedForTeacher = isPastDate;

  const [students, setStudents] = useState([]);
  const [attendanceData, setAttendanceData] = useState({});
  const [notesData, setNotesData] = useState({});
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [metaReady, setMetaReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkOutTarget, setCheckOutTarget] = useState(null);
  const requestIdRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const scrollContainerRef = useRef(null);
  const sentinelRef = useRef(null);

  // Server-side Infinite Scroll State
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  // Load Meta Options
  useEffect(() => {
    const loadMeta = async () => {
      try {
        setMetaReady(false);
        setStudents([]);
        setAttendanceData({});
        setNotesData({});
        setCurrentPage(1);
        setTotalRecords(0);
        setHasMore(false);

        const fetchMeta = isTeacher ? fetchTeacherAttendanceMetaApi : fetchAttendanceMetaApi;
        const res = await fetchMeta();
        if (res?.data) {
          const cls = res.data.classes || [];
          const secs = res.data.sections || [];
          const acYears = res.data.academicYears || [];

          setClasses(cls);
          setAllSections(secs);
          setAcademicYears(acYears);
          setFilteredSections([]);

          const currentYrObj =
            acYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
            acYears[0];
          const defaultYear = currentYrObj ? String(currentYrObj.id) : '';

          setFilter((prev) => ({
            ...prev,
            class_id: '',
            section_id: '',
            academic_year: defaultYear,
          }));
        }
      } catch (err) {
        console.error('Error loading attendance meta:', err);
      } finally {
        setMetaReady(true);
      }
    };

    loadMeta();

    const handleBranchChange = () => {
      loadMeta();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [isTeacher]);

  const handleAcademicYearChange = (academicYearId) => {
    setAttendanceData({});
    setNotesData({});
    setCurrentPage(1);
    setHasMore(false);
    setFilter((prev) => ({
      ...prev,
      academic_year: academicYearId,
    }));
  };

  // Handle Class Change to cascade Sections
  const handleClassChange = (classId) => {
    const matched = classId ? allSections.filter((s) => String(s.class_id) === String(classId)) : [];
    setFilteredSections(matched);
    setAttendanceData({});
    setNotesData({});
    setCurrentPage(1);
    setHasMore(false);
    setFilter((prev) => ({
      ...prev,
      class_id: classId,
      section_id: '',
    }));
  };

  const handleSectionChange = (sectionId) => {
    setAttendanceData({});
    setNotesData({});
    setCurrentPage(1);
    setHasMore(false);
    setFilter((prev) => ({
      ...prev,
      section_id: sectionId,
    }));
  };

  // Fetch Student Roster with Server-Side Infinite Scrolling
  const loadStudents = useCallback(
    async (targetPage = 1, append = false) => {
      if (!filter.academic_year && academicYears.length > 0) {
        return;
      }

      if (append) {
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
      } else {
        requestIdRef.current += 1;
        loadingMoreRef.current = false;
        setLoadingMore(false);
        setLoading(true);
      }

      const activeReqId = requestIdRef.current;

      try {
        const fetchRoster = isTeacher ? fetchTeacherStudentsForAttendanceApi : fetchStudentsForAttendanceApi;
        const res = await fetchRoster({
          class_id: filter.class_id,
          section_id: filter.section_id,
          academic_year: filter.academic_year,
          date: filter.date,
          page: targetPage,
          limit: PAGE_SIZE,
        });

        // Ignore stale out-of-order responses from previous filter selections
        if (activeReqId !== requestIdRef.current) return;

        const incomingList = res?.data?.students || [];
        const pagination = res?.data?.pagination;
        const resolvedPage = pagination?.page ? Number(pagination.page) : targetPage;
        const resolvedTotal = pagination?.total !== undefined ? Number(pagination.total) : incomingList.length;
        const resolvedTotalPages = pagination?.totalPages ? Number(pagination.totalPages) : 1;

        if (append) {
          setStudents((prev) => {
            const existingIds = new Set(prev.map((item) => item.id));
            const uniqueNew = incomingList.filter((item) => !existingIds.has(item.id));
            return [...prev, ...uniqueNew];
          });
        } else {
          setStudents(incomingList);
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
          }
        }

        setCurrentPage(resolvedPage);
        setTotalRecords(resolvedTotal);
        setHasMore(resolvedPage < resolvedTotalPages && incomingList.length > 0);

        // Initialize / preserve attendance records (Students: strictly Present = 1 or Absent = 0)
        setAttendanceData((prev) => {
          const next = append ? { ...prev } : {};
          incomingList.forEach((st) => {
            if (next[st.id] === undefined) {
              const raw =
                st.attendance !== null && st.attendance !== undefined ? Number(st.attendance) : 1;
              next[st.id] = raw === 0 ? 0 : 1;
            }
          });
          return next;
        });

        setNotesData((prev) => {
          const next = append ? { ...prev } : {};
          incomingList.forEach((st) => {
            if (next[st.id] === undefined) {
              next[st.id] = st.notes || '';
            }
          });
          return next;
        });
      } catch (err) {
        if (activeReqId !== requestIdRef.current) return;
        console.error('Error fetching students for attendance:', err);
        toast.error('Failed to load students roster.');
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
    [filter.class_id, filter.section_id, filter.academic_year, filter.date, isTeacher, academicYears.length]
  );

  // Automatically fetch initial page once academic year meta is loaded and whenever filter criteria change
  useEffect(() => {
    if (!metaReady) return;
    loadStudents(1, false);
  }, [metaReady, filter.class_id, filter.section_id, filter.academic_year, filter.date, loadStudents]);

  const loadMoreStudents = useCallback(() => {
    if (loading || loadingMoreRef.current || !hasMore) return;
    loadStudents(currentPage + 1, true);
  }, [loading, hasMore, currentPage, loadStudents]);

  // IntersectionObserver on scrollable container to automatically load next page
  useEffect(() => {
    const rootEl = scrollContainerRef.current;
    const sentinelEl = sentinelRef.current;
    if (!rootEl || !sentinelEl || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreStudents();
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
  }, [hasMore, loading, loadMoreStudents, students.length]);

  const handleTableScroll = useCallback(
    (e) => {
      if (loading || loadingMoreRef.current || !hasMore) return;
      const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
      if (scrollHeight - scrollTop - clientHeight <= 120) {
        loadMoreStudents();
      }
    },
    [loading, hasMore, loadMoreStudents]
  );

  const handleSearch = (e) => {
    if (e) e.preventDefault();
    setCurrentPage(1);
    loadStudents(1, false);
  };

  const handleStatusChange = (studentId, val) => {
    setAttendanceData((prev) => ({
      ...prev,
      [studentId]: Number(val),
    }));
  };

  const handleNoteChange = (studentId, val) => {
    setNotesData((prev) => ({
      ...prev,
      [studentId]: val,
    }));
  };

  // Submit Attendance
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isTeacher && isLockedForTeacher) {
      toast.error('Forbidden: Teachers cannot record or edit attendance for previous or future dates.');
      return;
    }

    if (Object.keys(attendanceData).length === 0 && students.length === 0) {
      toast.warning('No student records to save.');
      return;
    }

    try {
      setSubmitting(true);
      const attendanceRecords = Object.keys(attendanceData).map((id) => ({
        student_id: id,
        attendance: attendanceData[id] !== undefined ? attendanceData[id] : 1,
        notes: notesData[id] || '',
      }));

      const saveAttendance = isTeacher ? saveTeacherStudentAttendanceApi : saveStudentAttendanceApi;
      await saveAttendance({
        attendanceDate: filter.date,
        academic_year: filter.academic_year,
        attendanceRecords,
      });

      toast.success('Student attendance recorded successfully!');
      navigate(`${basePath}/attendance/student`);
    } catch (err) {
      console.error('Error saving student attendance:', err);
      toast.error('Failed to save student attendance.');
    } finally {
      setSubmitting(false);
    }
  };

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((y) => ({
        value: String(y.id),
        label: y.title || y.academic_year,
      })),
    [academicYears]
  );

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: c.class_name,
      })),
    [classes]
  );

  const sectionOptions = useMemo(
    () =>
      filteredSections.map((s) => ({
        value: String(s.id),
        label: s.section_name,
      })),
    [filteredSections]
  );

  const selectedAcademicYearOption = useMemo(
    () =>
      academicYearOptions.find((opt) => String(opt.value) === String(filter.academic_year)) || null,
    [academicYearOptions, filter.academic_year]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((opt) => String(opt.value) === String(filter.class_id)) || null,
    [classOptions, filter.class_id]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((opt) => String(opt.value) === String(filter.section_id)) || null,
    [sectionOptions, filter.section_id]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Add Attendance</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/attendance/student` }}>
              Student Attendance
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Add Attendance</Breadcrumb.Item>
          </Breadcrumb>
        </Col>

        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              onClick={() => handleSearch()}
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
              <Dropdown.Toggle variant="outline-secondary" id="student-attendance-export-dropdown">
                <i className="ti ti-file-export me-2"></i>Export
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item
                  onClick={() => {
                    if (!students || students.length === 0) return toast.info('No student attendance records to export.');
                    const statusLabel = (v) => (Number(v) === 1 ? 'Present' : Number(v) === 2 ? 'Late' : Number(v) === 3 ? 'Absent' : Number(v) === 4 ? 'Holiday' : 'Halfday');
                    let csv = 'Sl No,Admission No,Roll No,Student Name,Class,Section,Attendance,Notes\n';
                    students.forEach((s, i) => {
                      const name = `${s.first_name || ''} ${s.last_name || ''}`.trim().replace(/"/g, '""');
                      const att = statusLabel(attendanceData[s.id]);
                      const note = String(notesData[s.id] || '').replace(/"/g, '""');
                      csv += `"${i + 1}","${s.admission_number || ''}","${s.roll_number || ''}","${name}","${s.class_name || ''}","${s.section_name || ''}","${att}","${note}"\n`;
                    });
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `Student_Attendance_${filter.date || new Date().toISOString().split('T')[0]}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <i className="ti ti-file-type-xls me-2"></i>Export as Excel
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Student Attendance Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Add Student Attendance
          </Card.Title>
          <Badge
            bg="primary-subtle"
            text="primary"
            className="border border-primary-subtle px-3 py-2 fw-medium"
          >
            <i className="ti ti-calendar me-1"></i>
            Today: {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
          </Badge>
        </Card.Header>

        {/* Filter Bar */}
        <Card.Body className="border-bottom">
          <Form onSubmit={handleSearch}>
            <Row className="g-3 align-items-end">
              <Col md={3}>
                <Form.Group controlId="academic_year">
                  <Form.Label className="fw-semibold">Academic Year</Form.Label>
                  <AppSelect
                    inputId="academic_year"
                    options={academicYearOptions}
                    value={selectedAcademicYearOption}
                    onChange={(opt) => handleAcademicYearChange(opt ? opt.value : '')}
                    placeholder="Select Academic Year"
                    isClearable={false}
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="section_class">
                  <Form.Label className="fw-semibold">Class</Form.Label>
                  <AppSelect
                    inputId="section_class"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    placeholder="All Classes"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="section_student">
                  <Form.Label className="fw-semibold">Section</Form.Label>
                  <AppSelect
                    inputId="section_student"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={(opt) => handleSectionChange(opt ? opt.value : '')}
                    placeholder={filter.class_id ? 'All Sections' : 'Select class first'}
                    isDisabled={!filter.class_id}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={2}>
                <Button variant="outline-primary" className="w-100" type="submit" disabled={loading}>
                  <i className="ti ti-search me-1"></i>Search
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>

        {isTeacher && isLockedForTeacher && (
          <div className="px-3 pt-3">
            <Alert variant="warning" className="d-flex align-items-center mb-0">
              <i className="ti ti-lock fs-5 me-2 text-warning"></i>
              <div>
                <strong>Attendance Locked:</strong> Previous and future day attendance cannot be modified by teachers. Past records are displayed in read-only mode.
              </div>
            </Alert>
          </div>
        )}

        {/* Student List & Attendance Form */}
        {loading ? (
          <Card.Body className="text-center py-5">
            <Spinner animation="border" variant="primary" />
            <p className="mt-2 mb-0 text-muted">Fetching students...</p>
          </Card.Body>
        ) : students.length === 0 ? (
          <Card.Body className="py-4">
            <NoData
              title={filter.class_id ? 'No Students Found' : 'No Students Loaded'}
              message={filter.class_id ? 'No students found matching the selected class and criteria.' : 'Select Class and click Search to load students roster.'}
            />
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
                      <th>Admission No</th>
                      <th>Roll No</th>
                      <th>Name</th>
                      <th>Class</th>
                      <th>Section</th>
                      <th>Attendance</th>
                      <th>Check-out</th>
                      <th style={{ minWidth: '200px' }}>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((st) => {
                      const isSavedPresent = [1, 2, 3].includes(Number(st.attendance));
                      const canCheckOutRow =
                        !isLockedForTeacher &&
                        isSavedPresent &&
                        !st.check_out_time &&
                        !submitting;
                      return (
                        <tr key={st.id}>
                          <td>
                            <Link
                              to={`${basePath}/students/${encodeParam(st.id)}`}
                              className="link-primary fw-semibold text-decoration-none"
                            >
                              {st.admission_number || 'N/A'}
                            </Link>
                          </td>
                          <td>{st.roll_number || '—'}</td>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              <Avatar
                                src={st.picture}
                                name={`${st.first_name} ${st.last_name || ''}`}
                                size={32}
                                rounded={true}
                                className="flex-shrink-0"
                              />
                              <span className="fw-medium text-dark">
                                {st.first_name} {st.last_name}
                              </span>
                            </div>
                          </td>
                          <td>{st.class_name || '—'}</td>
                          <td>{st.section_name || '—'}</td>
                          <td>
                            <Stack direction="horizontal" gap={3} className="flex-nowrap">
                              <Form.Check
                                inline
                                type="radio"
                                id={`student-att-${st.id}-1`}
                                name={`student[${st.id}]`}
                                value="1"
                                label="Present"
                                checked={attendanceData[st.id] === 1}
                                onChange={() => handleStatusChange(st.id, 1)}
                                disabled={isLockedForTeacher || submitting}
                                className="mb-0"
                              />
                              <Form.Check
                                inline
                                type="radio"
                                id={`student-att-${st.id}-0`}
                                name={`student[${st.id}]`}
                                value="0"
                                label="Absent"
                                checked={attendanceData[st.id] === 0}
                                onChange={() => handleStatusChange(st.id, 0)}
                                disabled={isLockedForTeacher || submitting}
                                className="mb-0"
                              />
                            </Stack>
                          </td>
                          <td className="text-nowrap">
                            {st.check_out_time ? (
                              <span className="d-inline-flex align-items-center gap-1 small text-dark">
                                <Badge bg="success-subtle" text="success" className="border border-success-subtle fw-medium">
                                  Out {formatAttendanceTime(st.check_out_time)}
                                </Badge>
                                {!isTeacher && !submitting && (
                                  <Button
                                    type="button"
                                    variant="link"
                                    size="sm"
                                    className="p-0 text-muted"
                                    onClick={() => setCheckOutTarget(st)}
                                    title="Edit check-out time"
                                    aria-label="Edit check-out time"
                                  >
                                    <i className="ti ti-edit" style={{ fontSize: '0.85rem' }}></i>
                                  </Button>
                                )}
                              </span>
                            ) : canCheckOutRow ? (
                              <Button
                                type="button"
                                variant="outline-warning"
                                size="sm"
                                className="py-0 px-2"
                                onClick={() => setCheckOutTarget(st)}
                                title="Record manual check-out"
                              >
                                <i className="ti ti-logout me-1"></i>Check Out
                              </Button>
                            ) : (
                              <span className="text-muted small">—</span>
                            )}
                          </td>
                          <td>
                            <Form.Control
                              type="text"
                              name={`notes[${st.id}]`}
                              value={notesData[st.id] || ''}
                              placeholder={isLockedForTeacher ? 'No notes' : 'Note'}
                              onChange={(e) => handleNoteChange(st.id, e.target.value)}
                              disabled={isLockedForTeacher || submitting}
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
                      Loading more students...
                    </span>
                  ) : hasMore ? (
                    <span>Scroll down to load more students...</span>
                  ) : null}
                </div>
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-3">
              <span className="text-muted small">
                Loaded <strong>{students.length}</strong> of{' '}
                <strong>{totalRecords || students.length}</strong>{' '}
                {(totalRecords || students.length) === 1 ? 'student' : 'students'}
              </span>
              <input
                type="hidden"
                name="attendanceDate"
                id="attendanceDate"
                value={filter.date}
              />
              {isTeacher && isLockedForTeacher ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled
                  title="Attendance is locked for previous/future dates"
                >
                  <i className="ti ti-lock me-1"></i>Attendance Locked
                </Button>
              ) : (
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
              )}
            </Card.Footer>
          </Form>
        )}
      </Card>

      <ManualCheckOutModal
        show={Boolean(checkOutTarget)}
        onHide={() => setCheckOutTarget(null)}
        entityType="student"
        record={checkOutTarget}
        date={filter.date}
        isTeacher={isTeacher}
        onSuccess={(result) => {
          if (result?.check_out_time && checkOutTarget) {
            const targetId = checkOutTarget.student_id ?? checkOutTarget.id;
            setStudents((prev) =>
              prev.map((s) =>
                String(s.student_id ?? s.id) === String(targetId)
                  ? {
                      ...s,
                      check_out_time: result.check_out_time,
                      check_out_source: result.check_out_source,
                      working_minutes: result.working_minutes,
                      is_checked_out: true,
                      can_check_out: false,
                    }
                  : s
              )
            );
          } else {
            loadStudents(1, false);
          }
        }}
      />
    </div>
  );
};

export default AddStudentAttendance;
