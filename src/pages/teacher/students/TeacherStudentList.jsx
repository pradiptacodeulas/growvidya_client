import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { fetchStudentsApi } from '../../../api/adminStudent.api';
import { fetchTeacherClassesApi, fetchTeacherSectionsApi } from '../../../api/teacherAcademic.api';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import AppSelect from '../../../components/common/AppSelect';
import { encodeParam } from '../../../utils/idHelper';

const PAGE_SIZE = 12;

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const TeacherStudentList = () => {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalStudents, setTotalStudents] = useState(0);

  // Filter States (All non-deleted by default)
  const [name, setName] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [status, setStatus] = useState('1');
  const [admissionDate, setAdmissionDate] = useState('');

  // Ref for Infinite Scroll Sentinel & search debouncing
  const observerTargetRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || cls.name || `Class ${cls.id}`,
      })),
    [classes]
  );

  const sectionOptions = useMemo(
    () =>
      sections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || sec.name || `Section ${sec.id}`,
      })),
    [sections]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((opt) => String(opt.value) === String(selectedClass)) || null,
    [classOptions, selectedClass]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((opt) => String(opt.value) === String(selectedSection)) || null,
    [sectionOptions, selectedSection]
  );

  // Load Classes on mount
  useEffect(() => {
    const loadClasses = async () => {
      try {
        const res = await fetchTeacherClassesApi();
        const data = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.classes)
          ? res.data.classes
          : Array.isArray(res)
          ? res
          : [];
        setClasses(data);
      } catch (err) {
        console.error('Failed to load classes:', err);
      }
    };
    loadClasses();
  }, []);

  // Load Sections when selectedClass changes
  useEffect(() => {
    if (!selectedClass) {
      setSections([]);
      setSelectedSection('');
      return;
    }
    const loadSections = async () => {
      try {
        const res = await fetchTeacherSectionsApi(selectedClass);
        const data = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.sections)
          ? res.data.sections
          : Array.isArray(res)
          ? res
          : [];
        setSections(data);
      } catch (err) {
        console.error('Failed to load sections:', err);
        setSections([]);
      }
    };
    loadSections();
  }, [selectedClass]);

  // Server-level Fetch Function
  const fetchStudentBatch = async (pageToFetch, isAppend = false, customFilters = null) => {
    try {
      if (isAppend) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      const activeName = customFilters?.name !== undefined ? customFilters.name : name;
      const activeClass = customFilters?.classId !== undefined ? customFilters.classId : selectedClass;
      const activeSection = customFilters?.sectionId !== undefined ? customFilters.sectionId : selectedSection;
      const activeStatus = customFilters?.status !== undefined ? customFilters.status : status;
      const activeDate = customFilters?.admissionDate !== undefined ? customFilters.admissionDate : admissionDate;

      const params = {
        page: pageToFetch,
        limit: PAGE_SIZE,
        search: (activeName || '').trim(),
        classId: activeClass || '',
        sectionId: activeSection || '',
        status: activeStatus !== undefined ? activeStatus : '',
        admissionDate: activeDate || '',
      };

      const res = await fetchStudentsApi(params);
      const studentList = Array.isArray(res?.data?.students)
        ? res.data.students
        : Array.isArray(res?.students)
        ? res.students
        : Array.isArray(res?.data)
        ? res.data
        : [];

      const total = res?.data?.pagination?.total !== undefined
        ? Number(res.data.pagination.total)
        : studentList.length;

      setTotalStudents(total);

      if (isAppend) {
        setStudents((prev) => {
          const combined = [...prev, ...studentList];
          setHasMore(combined.length < total);
          return combined;
        });
      } else {
        setStudents(studentList);
        setHasMore(studentList.length < total);
      }
      setPage(pageToFetch);
    } catch (err) {
      console.error('Failed to load student batch:', err);
      if (!isAppend) {
        setStudents([]);
        setHasMore(false);
      }
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  // Initial Load
  useEffect(() => {
    fetchStudentBatch(1, false);
  }, []);

  const handleSearchSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    fetchStudentBatch(1, false);
  };

  // Handler for class change (also updates section state & triggers batch refresh)
  const handleClassChange = (selectedOpt) => {
    const newClass = selectedOpt ? String(selectedOpt.value) : '';
    setSelectedClass(newClass);
    setSelectedSection('');
    fetchStudentBatch(1, false, { classId: newClass, sectionId: '' });
  };

  // Handler for section change
  const handleSectionChange = (selectedOpt) => {
    const newSection = selectedOpt ? String(selectedOpt.value) : '';
    setSelectedSection(newSection);
    fetchStudentBatch(1, false, { sectionId: newSection });
  };

  // Handler for status change
  const handleStatusChange = (e) => {
    const newStatus = e.target.value;
    setStatus(newStatus);
    fetchStudentBatch(1, false, { status: newStatus });
  };

  // Handler for admission date change
  const handleDateChange = (e) => {
    const newDate = e.target.value;
    setAdmissionDate(newDate);
    fetchStudentBatch(1, false, { admissionDate: newDate });
  };

  // Handler for Name typing with debounce search
  const handleNameChange = (e) => {
    const newName = e.target.value;
    setName(newName);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      fetchStudentBatch(1, false, { name: newName });
    }, 400);
  };

  // Server-Level Infinite Scroll Intersection Observer
  useEffect(() => {
    const target = observerTargetRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !loadingMore) {
          fetchStudentBatch(page + 1, true);
        }
      },
      { threshold: 0.1, rootMargin: '150px' }
    );

    observer.observe(target);

    return () => {
      observer.unobserve(target);
    };
  }, [hasMore, loading, loadingMore, page, name, selectedClass, selectedSection, status, admissionDate]);

  const formatDate = (dateStr) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <div className="d-flex align-items-center gap-2">
            <h3 className="mb-1 fw-bold">Students</h3>
            {!loading && totalStudents > 0 && (
              <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
                {totalStudents}
              </Badge>
            )}
          </div>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Ward</li>
              <li className="breadcrumb-item active" aria-current="page">
                Students Grid
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Link
            to="/teacher/students/activities"
            className="btn btn-primary d-inline-flex align-items-center fw-semibold"
          >
            <i className="ti ti-activity-heartbeat me-2"></i>Student Activities
          </Link>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Filter */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleSearchSubmit}>
            <Row className="g-3 align-items-end">
              {/* Name / ID / Roll Search */}
              <Col md={2}>
                <Form.Group controlId="studentFilterName">
                  <Form.Label>Name</Form.Label>
                  <Form.Control
                    type="text"
                    name="name"
                    value={name}
                    onChange={handleNameChange}
                    placeholder="Student Name"
                    autoComplete="off"
                  />
                </Form.Group>
              </Col>

              {/* Class Dropdown */}
              <Col md={2}>
                <Form.Group controlId="class">
                  <Form.Label>Class</Form.Label>
                  <AppSelect
                    id="class"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={handleClassChange}
                    placeholder="Select"
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Section Dropdown */}
              <Col md={2}>
                <Form.Group controlId="section">
                  <Form.Label>Section</Form.Label>
                  <AppSelect
                    id="section"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={handleSectionChange}
                    placeholder="Select"
                    isDisabled={!selectedClass}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Status Dropdown */}
              <Col md={2}>
                <Form.Group controlId="studentFilterStatus">
                  <Form.Label>Status</Form.Label>
                  <AppSelect
                    id="studentFilterStatus"
                    name="status"
                    options={STATUS_OPTIONS}
                    value={
                      STATUS_OPTIONS.find((opt) => opt.value === String(status)) ||
                      STATUS_OPTIONS[0]
                    }
                    onChange={(opt) =>
                      handleStatusChange({
                        target: { name: 'status', value: opt ? opt.value : '' },
                      })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                </Form.Group>
              </Col>

              {/* Admission Date Picker */}
              <Col md={2}>
                <Form.Group controlId="date">
                  <Form.Label>Admission Date</Form.Label>
                  <Form.Control
                    type="date"
                    name="date"
                    value={admissionDate}
                    onChange={handleDateChange}
                  />
                </Form.Group>
              </Col>

              {/* Search Button */}
              <Col md={2}>
                <Button type="submit" variant="outline-primary" className="w-100">
                  Search
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>
      {/* /Filter */}

      {/* Student Card Grid */}
      <Row className="g-3" id="studentCardDiv">
        {loading ? (
          <Col xs={12} className="text-center py-5">
            <Spinner animation="border" variant="primary" role="status">
              <span className="visually-hidden">Loading...</span>
            </Spinner>
            <p className="mt-2 text-muted small">Loading students...</p>
          </Col>
        ) : students.length === 0 ? (
          <Col xs={12}>
            <NoData
              title="No Students Found"
              message="No student records matched the search criteria."
              imageHeight={120}
              py={4}
            />
          </Col>
        ) : (
          students.map((student, idx) => {
            const isActive = Number(student.status) === 1;
            const studentName =
              student.full_name ||
              `${student.first_name || ''} ${student.last_name || ''}`.trim() ||
              'Student';
            const admissionNo = student.admission_number || (student.id ? `STU-${student.id}` : '-');
            const className = student.class_name || student.class || '';
            const sectionName = student.section_name || student.section || '';
            const classSectionLabel = className
              ? `${className}${sectionName ? `, ${sectionName}` : ''}`
              : '-';
            const rollNo = student.roll_number || student.roll_no || '-';
            const genderLabel =
              student.gender_name ||
              (String(student.gender) === '1'
                ? 'Male'
                : String(student.gender) === '2'
                ? 'Female'
                : student.gender || '-');
            const joinedOn = formatDate(student.admission_date || student.created_at);

            return (
              <Col
                key={`${student.id}-${idx}`}
                xxl={3}
                xl={4}
                md={6}
                className="d-flex"
              >
                <input
                  type="hidden"
                  name="student"
                  className="studentId"
                  value={student.id}
                />
                <Card className="flex-fill shadow-sm mb-0">
                  <Card.Header className="bg-white d-flex align-items-center justify-content-between">
                    <Link
                      to={`/teacher/students/details/${encodeParam(student.id)}`}
                      className="link-primary fw-semibold text-decoration-none"
                    >
                      {admissionNo}
                    </Link>
                    <div className="d-flex align-items-center">
                      <Badge
                        bg={isActive ? 'success-subtle' : 'danger-subtle'}
                        text={isActive ? 'success' : 'danger'}
                        className={`border ${
                          isActive ? 'border-success-subtle' : 'border-danger-subtle'
                        } d-inline-flex align-items-center`}
                      >
                        <i
                          className="ti ti-circle-filled me-1"
                          style={{ fontSize: '0.45rem' }}
                        ></i>
                        {isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                  </Card.Header>
                  <Card.Body>
                    <div className="bg-light rounded-2 p-3 mb-3">
                      <div className="d-flex align-items-center">
                        <Link
                          to={`/teacher/students/details/${encodeParam(student.id)}`}
                          className="flex-shrink-0 text-decoration-none"
                        >
                          <Avatar
                            src={student.picture}
                            name={studentName}
                            size={48}
                            rounded
                            alt={studentName}
                          />
                        </Link>
                        <div className="ms-2 overflow-hidden">
                          <h6 className="mb-0 text-truncate">
                            <Link
                              to={`/teacher/students/details/${encodeParam(student.id)}`}
                              className="text-dark fw-bold text-decoration-none"
                            >
                              {studentName}
                            </Link>
                          </h6>
                          <p className="text-muted small mb-0">
                            {classSectionLabel}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="d-flex align-items-center justify-content-between gap-2 small">
                      <div>
                        <p className="text-muted mb-0">Roll No</p>
                        <p className="text-dark fw-medium mb-0">{rollNo}</p>
                      </div>
                      <div>
                        <p className="text-muted mb-0">Gender</p>
                        <p className="text-dark fw-medium mb-0">{genderLabel}</p>
                      </div>
                      <div>
                        <p className="text-muted mb-0">Joined On</p>
                        <p className="text-dark fw-medium mb-0">{joinedOn}</p>
                      </div>
                    </div>
                  </Card.Body>
                  <Card.Footer className="bg-white d-flex align-items-center justify-content-end">
                    <Link
                      to={`/teacher/students/details/${encodeParam(student.id)}`}
                      className="btn btn-outline-success btn-sm fw-semibold"
                    >
                      Details
                    </Link>
                  </Card.Footer>
                </Card>
              </Col>
            );
          })
        )}

        {/* Infinite Scroll Bottom Sentinel & Loader */}
        <Col
          xs={12}
          ref={observerTargetRef}
          id="loadingDiv"
          className={`text-center ${loadingMore ? '' : hasMore ? 'py-2' : 'd-none'}`}
          style={{ margin: '20px auto', width: '100%' }}
        >
          {loadingMore && (
            <div className="d-flex flex-column align-items-center">
              <Spinner animation="border" variant="primary" size="sm" className="mb-1" role="status">
                <span className="visually-hidden">Loading more...</span>
              </Spinner>
              <span className="text-muted small">Loading more students...</span>
            </div>
          )}
        </Col>
      </Row>
    </div>
  );
};

export default TeacherStudentList;
