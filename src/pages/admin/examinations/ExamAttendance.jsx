import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import { fetchTeacherClassesApi } from '../../../api/teacherAcademic.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';
import { encodeParam, decodeParam } from '../../../utils/idHelper';
import {
  sortAcademicYearsDesc,
  sortExamsDesc,
  sortClassesDesc,
  sortSectionsDesc,
} from '../../../utils/dropdownSort.util';

const ExamAttendance = () => {
  const { teacher, isAuthenticated: isTeacherAuth } = useSelector((state) => state.teacherAuth);
  const isTeacher = Boolean(
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher')) ||
    (isTeacherAuth && teacher)
  );
  const basePath = isTeacher ? '/teacher' : '/admin';

  const [searchParams] = useSearchParams();
  const queryExamId = decodeParam(searchParams.get('exam_id'));
  const queryClassId = decodeParam(searchParams.get('class_id'));
  const queryYearId = decodeParam(searchParams.get('academic_year_id'));
  const querySectionId = decodeParam(searchParams.get('section_id'));

  const [academicYears, setAcademicYears] = useState([]);
  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);

  // Filters
  const [selectedYear, setSelectedYear] = useState(queryYearId);
  const [selectedExam, setSelectedExam] = useState(queryExamId);
  const [selectedClass, setSelectedClass] = useState(queryClassId);
  const [selectedSection, setSelectedSection] = useState(querySectionId);

  // Results State
  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Server-level Pagination & Search State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const searchTimerRef = useRef(null);

  useEffect(() => {
    fetchInitialData();
    const handleBranchChange = () => {
      fetchInitialData();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, []);

  const fetchInitialData = async () => {
    try {
      setInitialLoading(true);
      const activeBranchId = isTeacher
        ? (teacher?.branch_id || teacher?.branchId || null)
        : localStorage.getItem('active_branch_id');
      const branchParam = activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {};
      const fetchClasses = isTeacher ? fetchTeacherClassesApi : adminAcademicApi.getAllClasses;
      const [exRes, clsRes, yrRes] = await Promise.all([
        adminExaminationApi.getAllExams({ status: 1, ...branchParam }),
        fetchClasses({ status: 1, ...branchParam }),
        adminAcademicApi.getAllAcademicYears(),
      ]);

      const examsList = Array.isArray(exRes?.data?.exams)
        ? exRes.data.exams
        : Array.isArray(exRes?.data)
        ? exRes.data
        : [];

      const classesList = Array.isArray(clsRes?.data)
        ? clsRes.data
        : Array.isArray(clsRes?.data?.classes)
        ? clsRes.data.classes
        : Array.isArray(clsRes)
        ? clsRes
        : [];

      const yearsList = Array.isArray(yrRes?.data)
        ? yrRes.data
        : Array.isArray(yrRes?.data?.academicYears)
        ? yrRes.data.academicYears
        : Array.isArray(yrRes?.data?.academic_years)
        ? yrRes.data.academic_years
        : Array.isArray(yrRes)
        ? yrRes
        : [];

      const sortedExams = sortExamsDesc(examsList);
      const sortedClasses = sortClassesDesc(classesList);
      const sortedYears = sortAcademicYearsDesc(yearsList);

      setExams(sortedExams);
      setClasses(sortedClasses);
      setAcademicYears(sortedYears);

      let defaultYear = selectedYear || queryYearId;
      // Auto-align defaultYear to the exam's academic year if exam_id was passed in URL
      if (!defaultYear && queryExamId) {
        const matchedExam = sortedExams.find((ex) => String(ex.id) === String(queryExamId));
        if (matchedExam && matchedExam.academic_year) {
          defaultYear = String(matchedExam.academic_year);
        }
      }
      if (!defaultYear && sortedYears.length > 0) {
        const currentYear =
          sortedYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
          sortedYears[0];
        defaultYear = currentYear ? String(currentYear.id) : '';
      }
      setSelectedYear(defaultYear);

      // Only pick default exam from exams matching the selected/default academic year
      const yearExams = defaultYear
        ? sortedExams.filter((ex) => String(ex.academic_year) === String(defaultYear))
        : sortedExams;

      let defaultExam = selectedExam || queryExamId;
      if (!defaultExam || !yearExams.some((ex) => String(ex.id) === String(defaultExam))) {
        defaultExam = yearExams.length > 0 ? String(yearExams[0].id) : (sortedExams.length > 0 ? String(sortedExams[0].id) : '');
      }
      setSelectedExam(defaultExam);

      let defaultClass = selectedClass;
      if (!defaultClass && sortedClasses.length > 0) {
        defaultClass = String(sortedClasses[0].id);
        setSelectedClass(defaultClass);
      }

      if (defaultClass) {
        await fetchSectionsForClass(defaultClass);
      }

      if (defaultExam && defaultClass) {
        fetchAttendance(defaultExam, defaultClass, querySectionId || '', defaultYear, 1, 10, '');
      }
    } catch (err) {
      toast.error('Failed to load initial exam filters');
    } finally {
      setInitialLoading(false);
    }
  };

  const handleYearChange = (yearId) => {
    setSelectedYear(yearId);

    // Filter exams strictly for this academic year
    const matchedExams = yearId
      ? exams.filter((ex) => String(ex.academic_year) === String(yearId))
      : exams;

    const isCurrentValid = matchedExams.some((ex) => String(ex.id) === String(selectedExam));
    const nextExam = isCurrentValid
      ? selectedExam
      : matchedExams.length > 0
      ? String(matchedExams[0].id)
      : !yearId && exams.length > 0
      ? String(exams[0].id)
      : '';
    setSelectedExam(nextExam);

    if (nextExam && selectedClass) {
      setCurrentPage(1);
      fetchAttendance(nextExam, selectedClass, selectedSection, yearId, 1, pageSize, searchTerm);
    } else {
      setStudents([]);
      setSubjects([]);
      setTotalRecords(0);
      setTotalPages(1);
    }
  };

  const fetchSectionsForClass = async (classId) => {
    if (!classId) {
      setSections([]);
      return;
    }
    try {
      setSectionsLoading(true);
      const activeBranchId = isTeacher
        ? (teacher?.branch_id || teacher?.branchId || null)
        : localStorage.getItem('active_branch_id');
      const branchParam = activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {};
      const res = await adminAcademicApi.fetchSectionsApi({ class_id: classId, status: 1, ...branchParam });
      const secList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.sections)
        ? res.data.sections
        : Array.isArray(res)
        ? res
        : [];
      setSections(sortSectionsDesc(secList));
    } catch (err) {
      console.error('Failed to load sections:', err);
      setSections([]);
    } finally {
      setSectionsLoading(false);
    }
  };

  const handleClassChange = async (classId) => {
    setSelectedClass(classId);
    setSelectedSection('');
    if (classId) {
      await fetchSectionsForClass(classId);
      if (selectedExam) {
        setCurrentPage(1);
        fetchAttendance(selectedExam, classId, '', selectedYear, 1, pageSize, searchTerm);
      }
    } else {
      setSections([]);
    }
  };

  const fetchAttendance = async (
    examId = selectedExam,
    classId = selectedClass,
    sectionId = selectedSection,
    yearId = undefined,
    page = currentPage,
    limit = pageSize,
    search = searchTerm
  ) => {
    if (!examId || !classId) {
      toast.warning('Please select Exam and Class');
      return;
    }

    try {
      setLoading(true);
      setHasSearched(true);
      const targetPage = Number(page) || 1;
      const targetLimit = Number(limit) || 10;
      setCurrentPage(targetPage);

      const effectiveYear = yearId !== undefined ? yearId : selectedYear;
      const activeBranchId = isTeacher
        ? (teacher?.branch_id || teacher?.branchId || null)
        : localStorage.getItem('active_branch_id');
      const params = {
        exam_id: examId,
        class_id: classId,
        section_id: sectionId || undefined,
        academic_year_id: effectiveYear || undefined,
        page: targetPage,
        limit: targetLimit,
        ...(activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {}),
      };
      if (typeof search === 'string' && search.trim()) {
        params.search = search.trim();
      }

      const res = await adminExaminationApi.getExamAttendanceList(params);

      if (res?.data) {
        setSubjects(res.data.subjects || []);
        const stList = res.data.students || [];
        setStudents(stList);
        const total = typeof res.data.total === 'number' ? res.data.total : stList.length;
        setTotalRecords(total);
        setTotalPages(
          typeof res.data.totalPages === 'number'
            ? res.data.totalPages
            : Math.ceil(total / targetLimit) || 1
        );
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to load exam attendance');
      setSubjects([]);
      setStudents([]);
      setTotalRecords(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    fetchAttendance(selectedExam, selectedClass, selectedSection, selectedYear, 1, pageSize, searchTerm);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages) return;
    setCurrentPage(newPage);
    fetchAttendance(selectedExam, selectedClass, selectedSection, selectedYear, newPage, pageSize, searchTerm);
  };

  const handlePageSizeChange = (newSize) => {
    const parsedSize = Number(newSize) || 10;
    setPageSize(parsedSize);
    setCurrentPage(1);
    fetchAttendance(selectedExam, selectedClass, selectedSection, selectedYear, 1, parsedSize, searchTerm);
  };

  const handleSearchChange = (e) => {
    const val = typeof e === 'string' ? e : (e?.target?.value ?? '');
    setSearchTerm(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setCurrentPage(1);
      fetchAttendance(selectedExam, selectedClass, selectedSection, selectedYear, 1, pageSize, val);
    }, 350);
  };


  const exportExcel = () => {
    if (!students || students.length === 0) {
      toast.info('No attendance data to export');
      return;
    }
    let csv = `Sl No,Admission No,Student Name,Class,${subjects.map((s) => s.subject_name).join(',')}\n`;
    students.forEach((st, idx) => {
      const subCols = subjects
        .map((s) => {
          const val = st.subjectAttendance?.[s.subject_id];
          return val === 1 || `${val}` === '1' ? 'Present' : 'Absent';
        })
        .join(',');
      csv += `"${idx + 1}","${st.admission_no || ''}","${st.first_name} ${st.last_name || ''}","${st.class_name || ''}",${subCols}\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Exam_Attendance_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.name || ay.academic_year || `Year ${ay.id}`,
      })),
    [academicYears]
  );

  const filteredExamOptions = useMemo(
    () =>
      exams
        .filter((ex) => !selectedYear || String(ex.academic_year) === String(selectedYear))
        .map((ex) => ({
          value: String(ex.id),
          label: ex.exam_name,
        })),
    [exams, selectedYear]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name,
      })),
    [classes]
  );

  const sectionOptions = useMemo(
    () =>
      sections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name,
      })),
    [sections]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Exam Attendance</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examinations</li>
              <li className="breadcrumb-item active" aria-current="page">
                Exam Attendance
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={() =>
                fetchAttendance(
                  selectedExam,
                  selectedClass,
                  selectedSection,
                  selectedYear,
                  currentPage,
                  pageSize,
                  searchTerm
                )
              }
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" />
              ) : (
                <i className="ti ti-refresh"></i>
              )}
            </Button>

            <TableActionMenu
              trigger={
                <Button variant="outline-secondary" className="d-inline-flex align-items-center">
                  <i className="ti ti-file-export me-2"></i>Export
                </Button>
              }
              items={[
                {
                  label: 'Export as Excel',
                  icon: 'ti ti-file-type-xls text-success',
                  onClick: exportExcel,
                },
              ]}
            />

            <Button
              as={Link}
              to={`${basePath}/examinations/attendance/add${
                selectedExam && selectedClass
                  ? `?exam_id=${encodeParam(selectedExam)}&class_id=${encodeParam(selectedClass)}${
                      selectedYear ? `&academic_year_id=${encodeParam(selectedYear)}` : ''
                    }${selectedSection ? `&section_id=${encodeParam(selectedSection)}` : ''}`
                  : ''
              }`}
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Attendance
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleSearch}>
            <Row className="g-3 align-items-end">
              <Col xs={12} sm={6} md={3}>
                <Form.Group controlId="examAttendanceYearFilter">
                  <Form.Label className="fw-semibold small mb-1">Academic Year</Form.Label>
                  <AppSelect
                    id="exam-attendance-year"
                    size="sm"
                    isClearable
                    isLoading={initialLoading}
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find((o) => String(o.value) === String(selectedYear)) ||
                      null
                    }
                    placeholder="All Academic Years"
                    onChange={(opt) => handleYearChange(opt ? opt.value : '')}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={3}>
                <Form.Group controlId="examAttendanceExamFilter">
                  <Form.Label className="fw-semibold small mb-1">
                    Exam <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="exam-attendance-exam"
                    size="sm"
                    isClearable
                    isLoading={initialLoading}
                    options={filteredExamOptions}
                    value={
                      filteredExamOptions.find((o) => String(o.value) === String(selectedExam)) ||
                      null
                    }
                    placeholder={
                      selectedYear && filteredExamOptions.length === 0
                        ? 'No Exams for Selected Year'
                        : 'Select Exam'
                    }
                    onChange={(opt) => {
                      const val = opt ? opt.value : '';
                      setSelectedExam(val);
                      if (val && selectedClass) {
                        setCurrentPage(1);
                        fetchAttendance(
                          val,
                          selectedClass,
                          selectedSection,
                          selectedYear,
                          1,
                          pageSize,
                          searchTerm
                        );
                      }
                    }}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={2}>
                <Form.Group controlId="examAttendanceClassFilter">
                  <Form.Label className="fw-semibold small mb-1">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="exam-attendance-class"
                    size="sm"
                    isClearable
                    isLoading={initialLoading}
                    options={classOptions}
                    value={
                      classOptions.find((o) => String(o.value) === String(selectedClass)) || null
                    }
                    placeholder="Select Class"
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={2}>
                <Form.Group controlId="examAttendanceSectionFilter">
                  <Form.Label className="fw-semibold small mb-1">Section</Form.Label>
                  <AppSelect
                    id="exam-attendance-section"
                    size="sm"
                    isClearable
                    isDisabled={!selectedClass}
                    isLoading={sectionsLoading}
                    options={sectionOptions}
                    value={
                      sectionOptions.find((o) => String(o.value) === String(selectedSection)) ||
                      null
                    }
                    placeholder="All Sections"
                    onChange={(opt) => setSelectedSection(opt ? opt.value : '')}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={12} md={2}>
                <Button
                  variant="outline-primary"
                  size="sm"
                  type="submit"
                  className="w-100"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-1" />
                      Searching...
                    </>
                  ) : (
                    <>
                      <i className="ti ti-search me-1"></i>Search Attendance
                    </>
                  )}
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Main Table Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Exam Attendance Sheet
              </Card.Title>
              <div className="text-muted small mt-1">
                Rollcall check per student and subject for the selected examination.
              </div>
            </Col>

            <Col xs={12} md="auto" className="ms-md-auto">
              <InputGroup size="sm" style={{ minWidth: '220px', maxWidth: '300px' }}>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  placeholder="Search student or roll..."
                  value={searchTerm}
                  onChange={handleSearchChange}
                />
                {searchTerm && (
                  <Button
                    variant="outline-secondary"
                    onClick={() => {
                      setSearchTerm('');
                      setCurrentPage(1);
                      fetchAttendance(
                        selectedExam,
                        selectedClass,
                        selectedSection,
                        selectedYear,
                        1,
                        pageSize,
                        ''
                      );
                    }}
                    title="Clear search"
                  >
                    <i className="ti ti-x"></i>
                  </Button>
                )}
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          {initialLoading || loading ? (
            <div className="text-center py-5">
              <Spinner animation="border" variant="primary" />
              <p className="mt-2 mb-0 text-muted">Loading exam attendance...</p>
            </div>
          ) : students.length === 0 ? (
            <NoData
              title="No Attendance Records Found"
              message="Please select exam and class filters and click Search to load attendance records."
              imageHeight={120}
              py={4}
            />
          ) : (
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th style={{ width: '70px' }} className="text-center">
                    Sl No.
                  </th>
                  <th style={{ width: '140px' }}>Admission No</th>
                  <th>Student Name</th>
                  <th style={{ width: '100px' }} className="text-center">
                    Class
                  </th>
                  {subjects.length > 0 ? (
                    subjects.map((sub) => (
                      <th key={sub.subject_id} style={{ width: '120px' }} className="text-center">
                        {sub.subject_name}
                      </th>
                    ))
                  ) : (
                    <th style={{ width: '120px' }} className="text-center">
                      Status
                    </th>
                  )}
                </tr>
              </thead>

              <tbody>
                {students.map((student, idx) => {
                  const globalIndex = (currentPage - 1) * pageSize + idx + 1;
                  const studentFullName = `${student.first_name || ''} ${
                    student.last_name || ''
                  }`.trim();
                  return (
                    <tr key={student.student_id || idx}>
                      <td className="text-center">
                        <span className="text-muted fw-medium">{globalIndex}</span>
                      </td>
                      <td>
                        <span className="fw-semibold text-primary">
                          {student.admission_no || 'N/A'}
                        </span>
                      </td>
                      <td>
                        <div className="d-flex align-items-center">
                          <Avatar
                            src={student.picture}
                            name={studentFullName}
                            size={32}
                            className="me-2"
                          />
                          <div>
                            <div className="text-dark fw-medium">{studentFullName || '—'}</div>
                            <small className="text-muted">Roll No: {student.roll_no || '—'}</small>
                          </div>
                        </div>
                      </td>
                      <td className="text-center">
                        <Badge bg="light" text="dark" className="border">
                          {student.class_name || '—'}
                        </Badge>
                      </td>

                      {subjects.length > 0 ? (
                        subjects.map((sub) => {
                          const status = student.subjectAttendance?.[sub.subject_id];
                          const isPresent = status === 1 || `${status}` === '1' || status === 'present';
                          const isAbsent =
                            status === 2 ||
                            `${status}` === '2' ||
                            status === 0 ||
                            `${status}` === '0' ||
                            status === 'absent';
                          return (
                            <td key={sub.subject_id} className="text-center">
                              {isPresent ? (
                                <Badge
                                  bg="success-subtle"
                                  text="success"
                                  className="border border-success-subtle"
                                >
                                  <i className="ti ti-circle-check me-1"></i>Present
                                </Badge>
                              ) : isAbsent ? (
                                <Badge
                                  bg="danger-subtle"
                                  text="danger"
                                  className="border border-danger-subtle"
                                >
                                  <i className="ti ti-circle-x me-1"></i>Absent
                                </Badge>
                              ) : (
                                <span className="text-muted">-</span>
                              )}
                            </td>
                          );
                        })
                      ) : (
                        <td className="text-center">
                          {student.attendance_status === 1 || `${student.attendance_status}` === '1' ? (
                            <Badge
                              bg="success-subtle"
                              text="success"
                              className="border border-success-subtle"
                            >
                              <i className="ti ti-circle-check me-1"></i>Present
                            </Badge>
                          ) : (
                            <Badge
                              bg="danger-subtle"
                              text="danger"
                              className="border border-danger-subtle"
                            >
                              <i className="ti ti-circle-x me-1"></i>Absent
                            </Badge>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card.Body>

        {!loading && totalRecords > 0 && (
          <TablePaginationFooter
            page={currentPage}
            limit={pageSize}
            total={totalRecords}
            totalPages={totalPages}
            onPageChange={handlePageChange}
            onLimitChange={handlePageSizeChange}
            pageSizeOptions={[10, 25, 50, 100]}
            itemLabel="entries"
            loading={loading}
          />
        )}
      </Card>
    </div>
  );
};

export default ExamAttendance;
