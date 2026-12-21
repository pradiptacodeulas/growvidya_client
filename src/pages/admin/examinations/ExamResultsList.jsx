import { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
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
import {
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
  fetchTeacherAcademicYearsApi,
} from '../../../api/teacherAcademic.api';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';
import { confirmAction } from '../../../utils/confirmModal';
import {
  sortAcademicYearsDesc,
  sortExamsDesc,
  sortClassesDesc,
  sortSectionsDesc,
} from '../../../utils/dropdownSort.util';

const ExamResultsList = () => {
  const { teacher, isAuthenticated: isTeacherAuth } = useSelector((state) => state.teacherAuth || {});
  const isAdminPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
  const isTeacherPath = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const isTeacher = !isAdminPath && Boolean(isTeacherPath || (isTeacherAuth && teacher));
  const teacherBranchId = teacher?.branch_id || teacher?.branchId || null;
  const basePath = isTeacher ? '/teacher' : '/admin';

  const getEffectiveBranchParam = () => {
    if (isTeacher) {
      const parsed = parsePositiveBranchId(teacherBranchId);
      return parsed ? { branch_id: parsed } : {};
    }
    const parsed = parsePositiveBranchId(
      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null
    );
    return parsed ? { branch_id: parsed } : {};
  };

  const decodeParamId = (val) => {
    if (!val) return '';
    try {
      const unescaped = decodeURIComponent(val);
      const decoded = atob(unescaped);
      if (/^\d+$/.test(decoded)) return decoded;
    } catch {
      // ignore invalid base64
    }
    return val;
  };

  const [searchParams] = useSearchParams();
  const queryExamId = decodeParamId(searchParams.get('exam_id'));
  const queryClassId = decodeParamId(searchParams.get('class_id'));
  const querySectionId = decodeParamId(searchParams.get('section_id'));
  const queryYearId = decodeParamId(searchParams.get('academic_year_id'));

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  // Filter state
  const [selectedYear, setSelectedYear] = useState(queryYearId);
  const [selectedExam, setSelectedExam] = useState(queryExamId);
  const [selectedClass, setSelectedClass] = useState(queryClassId);
  const [selectedSection, setSelectedSection] = useState(querySectionId);

  // Result Matrix
  const [subjects, setSubjects] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  // Datatable Search & Pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const fetchSectionsForClass = async (classId) => {
    if (!classId) {
      setSections([]);
      return;
    }
    try {
      setSectionsLoading(true);
      const branchParam = getEffectiveBranchParam();
      const fetchSections = isTeacher
        ? fetchTeacherSectionsApi
        : adminAcademicApi.fetchSectionsApi;
      const res = await fetchSections({
        class_id: classId,
        status: 1,
        ...branchParam,
      });
      const secList = Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.sections)
        ? res.data.sections
        : Array.isArray(res)
        ? res
        : [];
      setSections(sortSectionsDesc(secList));
    } catch {
      setSections([]);
    } finally {
      setSectionsLoading(false);
    }
  };

  const fetchResults = async (yearId, examId, classId, sectionId = selectedSection) => {
    if (!yearId || !examId) {
      toast.warning('Please select Academic Year and Exam.');
      return;
    }

    try {
      setLoading(true);
      const branchParam = getEffectiveBranchParam();
      const res = await adminExaminationApi.getExamResultsList({
        academic_year_id: yearId,
        exam_id: examId,
        class_id: classId || undefined,
        section_id: sectionId || undefined,
        ...branchParam,
      });

      if (res?.data) {
        setSubjects(res.data.subjects || []);
        setResults(res.data.results || []);
        setCurrentPage(1);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to load exam results.');
      setSubjects([]);
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        setInitialLoading(true);
        const branchParam = getEffectiveBranchParam();
        const fetchClasses = isTeacher ? fetchTeacherClassesApi : adminAcademicApi.getAllClasses;
        const fetchYears = isTeacher
          ? fetchTeacherAcademicYearsApi
          : adminAcademicApi.getAllAcademicYears;
        const [exRes, clsRes, ayRes] = await Promise.all([
          adminExaminationApi.getAllExams({ status: 1, ...branchParam }),
          fetchClasses({ status: 1, ...branchParam }),
          fetchYears(),
        ]);
        if (!active) return;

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
        const ayList = Array.isArray(ayRes?.data)
          ? ayRes.data
          : Array.isArray(ayRes?.data?.academicYears)
          ? ayRes.data.academicYears
          : Array.isArray(ayRes?.data?.academic_years)
          ? ayRes.data.academic_years
          : Array.isArray(ayRes)
          ? ayRes
          : [];

        const sortedExams = sortExamsDesc(examsList);
        const sortedClasses = sortClassesDesc(classesList);
        const sortedYears = sortAcademicYearsDesc(ayList);

        setExams(sortedExams);
        setClasses(sortedClasses);
        setAcademicYears(sortedYears);

        let defaultYear = queryYearId;
        let defaultExam = queryExamId;
        let defaultClass = queryClassId;

        if (!defaultYear && defaultExam) {
          const matchedExam = sortedExams.find((ex) => String(ex.id) === String(defaultExam));
          if (matchedExam && matchedExam.academic_year) {
            defaultYear = String(matchedExam.academic_year);
          }
        }

        if (!defaultYear && sortedYears.length > 0) {
          const currentYear =
            sortedYears.find(
              (ay) =>
                Number(ay.is_current) === 1 || String(ay.is_current) === '1' || ay.isCurrent
            ) || sortedYears[0];
          defaultYear = currentYear ? String(currentYear.id) : '';
        }
        setSelectedYear(defaultYear || '');

        const yearExams = defaultYear
          ? sortedExams.filter((ex) => String(ex.academic_year) === String(defaultYear))
          : [];

        if (!defaultExam || !yearExams.some((ex) => String(ex.id) === String(defaultExam))) {
          defaultExam = yearExams.length > 0 ? String(yearExams[0].id) : '';
        }
        setSelectedExam(defaultExam || '');

        if (!defaultClass && sortedClasses.length > 0) {
          defaultClass = String(sortedClasses[0].id);
        }
        setSelectedClass(defaultClass || '');

        if (defaultClass) {
          await fetchSectionsForClass(defaultClass);
        }

        if (defaultYear && defaultExam && defaultClass) {
          await fetchResults(defaultYear, defaultExam, defaultClass, querySectionId || '');
        } else {
          setSubjects([]);
          setResults([]);
        }
      } catch {
        if (active) toast.error('Failed to load initial filters.');
      } finally {
        if (active) setInitialLoading(false);
      }
    };

    loadInitial();
    if (isTeacher) {
      return () => {
        active = false;
      };
    }
    const handleBranchChange = () => {
      loadInitial();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      active = false;
      window.removeEventListener('branch_changed', handleBranchChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTeacher, teacherBranchId]);

  const filteredExams = useMemo(() => {
    if (!selectedYear) return [];
    return exams.filter((ex) => String(ex.academic_year) === String(selectedYear));
  }, [exams, selectedYear]);

  const handleYearChange = (yearId) => {
    setSelectedYear(yearId);
    const matchedExams = yearId
      ? exams.filter((ex) => String(ex.academic_year) === String(yearId))
      : [];
    const isCurrentValid = matchedExams.some((ex) => String(ex.id) === String(selectedExam));
    const nextExam = isCurrentValid
      ? selectedExam
      : matchedExams.length > 0
      ? String(matchedExams[0].id)
      : '';
    setSelectedExam(nextExam);

    if (yearId && nextExam) {
      fetchResults(yearId, nextExam, selectedClass, selectedSection);
    } else {
      setSubjects([]);
      setResults([]);
      setCurrentPage(1);
    }
  };

  const handleClassChange = async (classId) => {
    setSelectedClass(classId);
    setSelectedSection('');
    if (classId) {
      await fetchSectionsForClass(classId);
    } else {
      setSections([]);
    }
  };

  const handleSearch = (e) => {
    e?.preventDefault?.();
    fetchResults(selectedYear, selectedExam, selectedClass, selectedSection);
  };

  const handleManualResultStatusChange = async (row, nextStatusValue) => {
    const numericNext = Number(nextStatusValue) || 0;
    const currentStatus = Number(row.computedResultStatus) || 0;
    if (currentStatus === numericNext) return;

    const confirmed = await confirmAction({
      title: 'Confirm Result Status',
      message: 'Are you sure you want to update the result status for this student?',
      confirmText: 'Yes, Update',
      cancelText: 'Cancel',
      variant: 'primary',
    });

    if (!confirmed) return;

    try {
      setUpdatingId(row.id);
      await adminExaminationApi.updateExamResultStatus(row.id, {
        result_status: numericNext,
      });

      setResults((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, result_status: numericNext } : item
        )
      );
      toast.success('Student result status updated successfully.');
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Unable to update result status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const computedResults = useMemo(() => {
    const totalSubjectMax =
      subjects.length > 0
        ? subjects.reduce((sum, s) => sum + (Number(s.max_marks) || 100), 0)
        : 100;

    return results.map((r) => {
      let obtained = 0;
      if (r.grandTotal !== undefined && r.grandTotal !== null) {
        obtained = Number(r.grandTotal);
      } else if (r.total_marks_obtained !== undefined && r.total_marks_obtained !== null) {
        obtained = Number(r.total_marks_obtained);
      } else if (r.total_marks !== undefined && r.total_marks !== null) {
        obtained = Number(r.total_marks);
      } else if (r.subjectTotals) {
        obtained = Object.values(r.subjectTotals).reduce(
          (sum, st) => sum + (parseFloat(st?.total_marks) || 0),
          0
        );
      }

      const maxMarks = Number(r.maxMarks || r.max_marks || totalSubjectMax || 100);
      const percentage =
        r.percentage !== undefined &&
        r.percentage !== null &&
        Number(r.max_marks || r.maxMarks) > 0
          ? Number(parseFloat(r.percentage).toFixed(1))
          : maxMarks > 0
          ? Number(((obtained / maxMarks) * 100).toFixed(1))
          : 0;

      // Strict numeric result status: 1 = Pass, 2 = Fail, 0 = Pending
      const numStatus = Number(r.result_status);
      const resultStatus = numStatus === 1 ? 1 : numStatus === 2 ? 2 : 0;
      const isPass = resultStatus === 1;

      return {
        ...r,
        computedObtained: obtained,
        computedMaxMarks: maxMarks,
        computedPercentage: percentage,
        computedResultStatus: resultStatus,
        computedIsPass: isPass,
      };
    });
  }, [results, subjects]);

  const filteredResults = useMemo(() => {
    if (!searchTerm.trim()) return computedResults;
    const term = searchTerm.toLowerCase();
    return computedResults.filter(
      (r) =>
        (r.first_name && r.first_name.toLowerCase().includes(term)) ||
        (r.last_name && r.last_name.toLowerCase().includes(term)) ||
        (r.admission_no && r.admission_no.toLowerCase().includes(term)) ||
        (r.class_name && r.class_name.toLowerCase().includes(term)) ||
        (r.section_name && r.section_name.toLowerCase().includes(term))
    );
  }, [computedResults, searchTerm]);

  const totalPages = Math.ceil(filteredResults.length / pageSize) || 1;
  const paginatedResults = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredResults.slice(start, start + pageSize);
  }, [filteredResults, currentPage, pageSize]);

  const exportExcel = () => {
    if (filteredResults.length === 0) {
      toast.info('No results to export');
      return;
    }

    let csv = `Sl No,Admission No,Student Name,Class,Section,${subjects
      .map((s) => s.subject_name)
      .join(',')},Total Marks,Percentage,Grade,Result\n`;
    filteredResults.forEach((r, idx) => {
      const marksCols = subjects
        .map((s) => {
          const val = r.subjectTotals?.[s.subject_id];
          return val !== undefined ? val.total_marks : '-';
        })
        .join(',');
      const statusLabel =
        r.computedResultStatus === 1
          ? 'Pass'
          : r.computedResultStatus === 2
          ? 'Fail'
          : 'Pending';
      csv += `"${idx + 1}","${r.admission_no || ''}","${r.first_name} ${r.last_name || ''}","${
        r.class_name || ''
      }","${r.section_name || ''}",${marksCols},"${r.computedObtained} / ${
        r.computedMaxMarks
      }","${r.computedPercentage}%","${r.grade_name || '-'}","${statusLabel}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Exam_Results_${new Date().toISOString().split('T')[0]}.csv`;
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

  const examOptions = useMemo(
    () =>
      filteredExams.map((ex) => ({
        value: String(ex.id),
        label: ex.exam_name,
      })),
    [filteredExams]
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
          <h3 className="mb-1 fw-bold">Exam Results</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examinations</li>
              <li className="breadcrumb-item active" aria-current="page">
                Exam Results
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={handleSearch}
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
              to={`${basePath}/examinations/results/add${
                selectedExam && selectedClass
                  ? `?exam_id=${btoa(String(selectedExam))}&class_id=${btoa(
                      String(selectedClass)
                    )}&academic_year_id=${btoa(String(selectedYear))}${
                      selectedSection ? `&section_id=${btoa(String(selectedSection))}` : ''
                    }`
                  : ''
              }`}
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add / Manage Marks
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
                <Form.Group controlId="examResultsYearFilter">
                  <Form.Label className="fw-semibold mb-1">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="exam-results-year"
                    isClearable
                    isLoading={initialLoading}
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find((o) => String(o.value) === String(selectedYear)) ||
                      null
                    }
                    placeholder="Select Year"
                    onChange={(opt) => handleYearChange(opt ? opt.value : '')}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={3}>
                <Form.Group controlId="examResultsExamFilter">
                  <Form.Label className="fw-semibold mb-1">
                    Exam <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="exam-results-exam"
                    isClearable
                    isDisabled={!selectedYear}
                    isLoading={initialLoading}
                    options={examOptions}
                    value={examOptions.find((o) => String(o.value) === String(selectedExam)) || null}
                    placeholder={
                      !selectedYear
                        ? 'Select Academic Year First'
                        : filteredExams.length === 0
                        ? 'No Exams for Selected Year'
                        : 'Select Exam'
                    }
                    onChange={(opt) => setSelectedExam(opt ? opt.value : '')}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={2}>
                <Form.Group controlId="examResultsClassFilter">
                  <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                  <AppSelect
                    id="exam-results-class"
                    isClearable
                    isLoading={initialLoading}
                    options={classOptions}
                    value={
                      classOptions.find((o) => String(o.value) === String(selectedClass)) || null
                    }
                    placeholder="All Classes"
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={2}>
                <Form.Group controlId="examResultsSectionFilter">
                  <Form.Label className="fw-semibold mb-1">Section</Form.Label>
                  <AppSelect
                    id="exam-results-section"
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
                      <i className="ti ti-search me-1"></i>Search Results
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
                Examination Results Matrix
              </Card.Title>
            </Col>
            <Col xs={12} md="auto" className="ms-md-auto">
              <InputGroup className="datatable-search-input">
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  placeholder="Search student..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
                {searchTerm && (
                  <Button
                    variant="outline-secondary"
                    onClick={() => {
                      setSearchTerm('');
                      setCurrentPage(1);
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
              <p className="mt-2 mb-0 text-muted">Loading exam results...</p>
            </div>
          ) : filteredResults.length === 0 ? (
            <NoData
              title="No Exam Results Found"
              message="Please select criteria and click Search to load exam score records."
              imageHeight={120}
              py={4}
            />
          ) : (
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th style={{ width: '55px' }} className="text-center">
                    #
                  </th>
                  <th style={{ minWidth: '125px' }}>Admission No</th>
                  <th style={{ minWidth: '210px' }}>Student Name</th>
                  <th style={{ minWidth: '115px' }} className="text-center">
                    Class &amp; Sec
                  </th>
                  {subjects.map((sub) => (
                    <th
                      key={sub.subject_id}
                      style={{ minWidth: '115px' }}
                      className="text-center text-nowrap"
                    >
                      <div className="fw-semibold text-dark">{sub.subject_name}</div>
                      <small className="text-muted fw-normal d-block">
                        Max: {sub.max_marks || 100}
                      </small>
                    </th>
                  ))}
                  <th style={{ minWidth: '135px' }} className="text-center">
                    Total Marks
                  </th>
                  <th style={{ minWidth: '105px' }} className="text-center">
                    Percentage
                  </th>
                  <th style={{ minWidth: '90px' }} className="text-center">
                    Grade
                  </th>
                  <th style={{ minWidth: '140px' }} className="text-center">
                    Result
                  </th>
                </tr>
              </thead>

              <tbody>
                {paginatedResults.map((row, idx) => {
                  const isPass = row.computedResultStatus === 1;
                  const isFail = row.computedResultStatus === 2;
                  const dotColor = isPass ? '#16a34a' : isFail ? '#dc2626' : '#f59e0b';
                  const textColor = isPass ? '#15803d' : isFail ? '#b91c1c' : '#475569';
                  const borderColor = isPass
                    ? '#bbf7d0'
                    : isFail
                    ? '#fecaca'
                    : '#e2e8f0';
                  const studentFullName = `${row.first_name || ''} ${row.last_name || ''}`.trim();

                  return (
                    <tr key={row.id || idx}>
                      <td className="text-center">
                        <span className="text-muted fw-medium small">
                          {(currentPage - 1) * pageSize + idx + 1}
                        </span>
                      </td>
                      <td>
                        <span className="fw-semibold text-primary small">
                          {row.admission_no || 'N/A'}
                        </span>
                      </td>
                      <td>
                        <div className="d-flex align-items-center">
                          <Avatar
                            src={row.picture}
                            name={studentFullName}
                            size={32}
                            className="me-2"
                          />
                          <div>
                            <div className="text-dark fw-semibold small">
                              {studentFullName || '—'}
                            </div>
                            <small className="text-muted">Roll No: {row.roll_no || '—'}</small>
                          </div>
                        </div>
                      </td>
                      <td className="text-center">
                        <Badge bg="light" text="dark" className="border">
                          {row.class_name || '—'}{' '}
                          {row.section_name ? `(${row.section_name})` : ''}
                        </Badge>
                      </td>

                      {subjects.map((sub) => {
                        const subResult = row.subjectTotals?.[sub.subject_id];
                        return (
                          <td key={sub.subject_id} className="text-center">
                            {subResult !== undefined ? (
                              <div className="d-inline-flex flex-column align-items-center">
                                <span className="fw-bold text-dark small">
                                  {subResult.total_marks}
                                </span>
                                {subResult.grade_name && (
                                  <Badge
                                    bg="primary-subtle"
                                    text="primary"
                                    className="border border-primary-subtle mt-1"
                                  >
                                    {subResult.grade_name}
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted small">—</span>
                            )}
                          </td>
                        );
                      })}

                      {/* Total Marks */}
                      <td className="text-center">
                        <div className="d-inline-flex align-items-baseline">
                          <span className="fw-bold text-dark">{row.computedObtained}</span>
                          <small className="text-muted ms-1">/ {row.computedMaxMarks}</small>
                        </div>
                      </td>

                      {/* Percentage */}
                      <td className="text-center">
                        <span className="fw-semibold text-dark small">
                          {row.computedPercentage}%
                        </span>
                      </td>

                      {/* Overall Grade */}
                      <td className="text-center">
                        {row.grade_name ? (
                          <Badge
                            bg="primary-subtle"
                            text="primary"
                            className="border border-primary-subtle fw-semibold"
                          >
                            {row.grade_name}
                          </Badge>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>

                      {/* Clean Manual Result Pill Select */}
                      <td className="text-center">
                        <div
                          className="d-inline-flex align-items-center position-relative bg-white"
                          style={{
                            border: `1px solid ${borderColor}`,
                            borderRadius: '6px',
                            width: '112px',
                            height: '30px',
                            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                          }}
                        >
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              borderRadius: '50%',
                              backgroundColor: dotColor,
                              position: 'absolute',
                              left: '10px',
                              pointerEvents: 'none',
                            }}
                          />
                          <Form.Select
                            size="sm"
                            aria-label="Result Status"
                            className="border-0 bg-transparent shadow-none"
                            style={{
                              paddingLeft: '24px',
                              paddingRight: '24px',
                              paddingTop: '2px',
                              paddingBottom: '2px',
                              height: '100%',
                              fontSize: '12.5px',
                              fontWeight: 600,
                              color: textColor,
                              cursor: updatingId === row.id ? 'wait' : 'pointer',
                            }}
                            value={row.computedResultStatus}
                            disabled={updatingId === row.id}
                            onChange={(e) =>
                              handleManualResultStatusChange(row, Number(e.target.value))
                            }
                          >
                            <option value={0} className="text-dark bg-white">
                              Pending
                            </option>
                            <option value={1} className="text-dark bg-white">
                              Pass
                            </option>
                            <option value={2} className="text-dark bg-white">
                              Fail
                            </option>
                          </Form.Select>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card.Body>

        {filteredResults.length > 0 && (
          <TablePaginationFooter
            page={currentPage}
            limit={pageSize}
            total={filteredResults.length}
            totalPages={totalPages}
            onPageChange={(newPage) => setCurrentPage(newPage)}
            onLimitChange={(newLimit) => {
              setPageSize(newLimit);
              setCurrentPage(1);
            }}
            pageSizeOptions={[10, 25, 50, 100]}
            itemLabel="entries"
            loading={loading}
          />
        )}
      </Card>
    </div>
  );
};

export default ExamResultsList;
