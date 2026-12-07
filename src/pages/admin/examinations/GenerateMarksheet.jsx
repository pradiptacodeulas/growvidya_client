import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import apiClient from '../../../api/axios.config';
import adminExaminationApi from '../../../api/adminExamination.api';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import { confirmAction } from '../../../utils/confirmModal';

const GenerateMarksheet = () => {
  const { teacher, isAuthenticated: isTeacherAuth } = useSelector((state) => state.teacherAuth);
  const isTeacher = Boolean(
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher')) ||
      (isTeacherAuth && teacher)
  );
  const basePath = isTeacher ? '/teacher' : '/admin';

  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);

  const [selectedYear, setSelectedYear] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');

  const [students, setStudents] = useState([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [mastersLoading, setMastersLoading] = useState(false);
  const [sectionsLoading, setSectionsLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const loadSections = async (classId) => {
    if (!classId) {
      setSections([]);
      setSelectedSection('');
      return;
    }
    try {
      setSectionsLoading(true);
      const res = await apiClient.get('/admin/academics/sections', {
        params: { classId, activeOnly: true },
      });
      const list = (Array.isArray(res.data?.data) ? res.data.data : []).filter(
        (s) => Number(s.status) === 1
      );
      setSections(list);
    } catch {
      setSections([]);
    } finally {
      setSectionsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    const loadMasters = async () => {
      try {
        setMastersLoading(true);
        const [yearsRes, classesRes] = await Promise.all([
          apiClient.get('/admin/academics/years'),
          apiClient.get('/admin/academics/classes', { params: { activeOnly: true } }),
        ]);
        if (!active) return;

        const years = (Array.isArray(yearsRes.data?.data) ? yearsRes.data.data : []).filter(
          (y) => Number(y.status) === 1
        );
        const clsList = (Array.isArray(classesRes.data?.data) ? classesRes.data.data : []).filter(
          (c) => Number(c.status) === 1
        );

        setAcademicYears(years);
        setClasses(clsList);

        const currentYear = years.find((y) => Number(y.is_current) === 1);
        if (currentYear) {
          setSelectedYear(String(currentYear.id));
        }
      } catch {
        if (active) toast.error('Unable to load academic years and classes.');
      } finally {
        if (active) setMastersLoading(false);
      }
    };

    loadMasters();
    const handleBranchChange = () => {
      setStudents([]);
      setSelectedStudentIds([]);
      setHasSearched(false);
      loadMasters();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      active = false;
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, []);

  const handleClassChange = async (classId) => {
    setSelectedClass(classId);
    setSelectedSection('');
    await loadSections(classId);
  };

  const handleFetchStudents = async (e) => {
    if (e) e.preventDefault();
    if (!selectedYear || !selectedClass) {
      return toast.warning('Please select Academic Year and Class.');
    }

    try {
      setLoading(true);
      setHasSearched(true);
      const res = await adminExaminationApi.getMarksheetStudents({
        academicYearId: selectedYear,
        classId: selectedClass,
        sectionId: selectedSection || undefined,
        page: 1,
        limit: 500,
      });

      const list = res?.data?.students || res?.students || [];
      setStudents(list);

      // Default select only passed students (result_status === 1) whose marksheet is not yet generated (is_marksheet_generated !== 1)
      const defaultSelected = list
        .filter(
          (s) => Number(s.result_status) === 1 && Number(s.is_marksheet_generated) !== 1
        )
        .map((s) => s.id);

      setSelectedStudentIds(defaultSelected);
    } catch {
      toast.error('Unable to load student records for the selected class.');
      setStudents([]);
      setSelectedStudentIds([]);
    } finally {
      setLoading(false);
    }
  };

  // Only students with numeric result_status === 1 (Pass) AND is_marksheet_generated !== 1 are eligible
  const eligiblePassStudents = useMemo(
    () =>
      students.filter(
        (s) => Number(s.result_status) === 1 && Number(s.is_marksheet_generated) !== 1
      ),
    [students]
  );

  const isAllEligibleSelected =
    eligiblePassStudents.length > 0 &&
    eligiblePassStudents.every((s) => selectedStudentIds.includes(s.id));

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedStudentIds(eligiblePassStudents.map((s) => s.id));
    } else {
      setSelectedStudentIds([]);
    }
  };

  const handleSelectStudent = (student) => {
    if (Number(student.result_status) !== 1 || Number(student.is_marksheet_generated) === 1) {
      return;
    }
    setSelectedStudentIds((prev) =>
      prev.includes(student.id)
        ? prev.filter((id) => id !== student.id)
        : [...prev, student.id]
    );
  };

  const handleGenerateMarksheets = async () => {
    if (!selectedYear || !selectedClass) {
      return toast.warning('Please select Academic Year and Class.');
    }

    // Strictly filter to only passed students (result_status === 1) whose marksheet is not yet generated
    const passedSelectedIds = selectedStudentIds.filter((id) =>
      eligiblePassStudents.some((s) => s.id === id)
    );

    if (passedSelectedIds.length === 0) {
      const hasAlreadyGeneratedPass = students.some(
        (s) => Number(s.result_status) === 1 && Number(s.is_marksheet_generated) === 1
      );
      if (eligiblePassStudents.length === 0 && hasAlreadyGeneratedPass) {
        return toast.warning(
          'Marksheets have already been generated for all passed students in this class.'
        );
      }
      return toast.warning(
        'Please select at least one passed student whose marksheet is not yet generated.'
      );
    }

    const confirmed = await confirmAction({
      title: 'Confirm Marksheet Generation',
      message: 'Are you sure you want to generate marksheets for the selected students?',
      confirmText: 'Yes, Generate',
      cancelText: 'Cancel',
      variant: 'primary',
    });

    if (!confirmed) return;

    try {
      setGenerating(true);
      const res = await adminExaminationApi.generateMarksheets({
        academicYearId: Number(selectedYear),
        classId: Number(selectedClass),
        studentIds: passedSelectedIds,
      });

      toast.success(res?.message || 'Marksheets generated successfully.');
      await handleFetchStudents();
    } catch (err) {
      toast.error(
        err?.response?.data?.message || err?.message || 'Unable to generate marksheets.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((y) => ({
        value: String(y.id),
        label: y.academic_year || y.name || `Year ${y.id}`,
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
      sections.map((s) => ({
        value: String(s.id),
        label: s.section_name,
      })),
    [sections]
  );

  const selectedYearOption = useMemo(
    () => academicYearOptions.find((o) => String(o.value) === String(selectedYear)) || null,
    [academicYearOptions, selectedYear]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => String(o.value) === String(selectedClass)) || null,
    [classOptions, selectedClass]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((o) => String(o.value) === String(selectedSection)) || null,
    [sectionOptions, selectedSection]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Generate Marksheet</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examinations</li>
              <li className="breadcrumb-item active" aria-current="page">
                Generate Marksheet
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Button
            as={Link}
            to={`${basePath}/examinations/results`}
            variant="outline-secondary"
          >
            <i className="ti ti-arrow-left me-2"></i>Back to Exam Results
          </Button>
        </Col>
      </Row>

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Select Class Criteria
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Form onSubmit={handleFetchStudents}>
            <Row className="g-3 align-items-end">
              <Col md={4}>
                <Form.Group controlId="marksheetAcademicYear">
                  <Form.Label className="fw-semibold">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="marksheetAcademicYear"
                    options={academicYearOptions}
                    value={selectedYearOption}
                    onChange={(opt) => setSelectedYear(opt ? opt.value : '')}
                    isLoading={mastersLoading}
                    isDisabled={mastersLoading || generating}
                    placeholder="Select Academic Year"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="marksheetClass">
                  <Form.Label className="fw-semibold">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="marksheetClass"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    isLoading={mastersLoading}
                    isDisabled={mastersLoading || generating}
                    placeholder="Select Class"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="marksheetSection">
                  <Form.Label className="fw-semibold">Section</Form.Label>
                  <AppSelect
                    inputId="marksheetSection"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={(opt) => setSelectedSection(opt ? opt.value : '')}
                    isLoading={sectionsLoading}
                    isDisabled={!selectedClass || sectionsLoading || generating}
                    placeholder="All Sections"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} className="text-end">
                <Button
                  type="submit"
                  variant="primary"
                  disabled={loading || generating}
                >
                  {loading ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <i className="ti ti-search me-2"></i>Get Students
                    </>
                  )}
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Students Table */}
      {hasSearched && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2">
            <div>
              <Card.Title as="h5" className="mb-0 fw-bold">
                Students List ({selectedStudentIds.length} of {eligiblePassStudents.length} Eligible
                Passed selected)
              </Card.Title>
              <span className="text-muted small">
                Only passed students whose marksheet has not yet been generated can be selected.
              </span>
            </div>

            {students.length > 0 && (
              <Button
                type="button"
                variant="success"
                size="sm"
                className="d-inline-flex align-items-center"
                onClick={handleGenerateMarksheets}
                disabled={generating}
              >
                {generating ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Generating...
                  </>
                ) : (
                  <>
                    <i className="ti ti-file-certificate me-1"></i>Generate Marksheet
                  </>
                )}
              </Button>
            )}
          </Card.Header>

          <Card.Body className="p-0">
            {loading ? (
              <div className="text-center py-5">
                <Spinner animation="border" variant="primary" role="status">
                  <span className="visually-hidden">Loading...</span>
                </Spinner>
              </div>
            ) : students.length === 0 ? (
              <NoData
                title="No Students Found"
                message="No student records found for the selected academic year and class."
                imageHeight={110}
                py={4}
              />
            ) : (
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th style={{ width: '48px' }} className="text-center">
                      <Form.Check
                        type="checkbox"
                        aria-label="Select all eligible students"
                        checked={isAllEligibleSelected}
                        disabled={eligiblePassStudents.length === 0}
                        onChange={handleSelectAll}
                      />
                    </th>
                    <th>Roll No</th>
                    <th>Admission No</th>
                    <th>Student Name</th>
                    <th>Class &amp; Section</th>
                    <th className="text-center">Total Marks</th>
                    <th className="text-center">Percentage</th>
                    <th className="text-center">Result Status</th>
                    <th className="text-center">Marksheet Status</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => {
                    const hasMarks = Number(student.has_marksheet) === 1;
                    const resCode = Number(student.result_status) || 0;
                    const isPassed = resCode === 1;
                    const isFailed = resCode === 2;
                    const isGenerated = Number(student.is_marksheet_generated) === 1;
                    const isSelected = selectedStudentIds.includes(student.id);
                    const fullName = `${student.first_name || ''} ${student.last_name || ''}`.trim();

                    return (
                      <tr key={student.id}>
                        <td className="text-center">
                          <Form.Check
                            type="checkbox"
                            aria-label={`Select ${fullName}`}
                            checked={isSelected && !isGenerated}
                            disabled={!isPassed || isGenerated}
                            onChange={() => handleSelectStudent(student)}
                          />
                        </td>
                        <td>
                          <span className="fw-medium">{student.roll_number || '—'}</span>
                        </td>
                        <td>
                          <span className="fw-semibold text-primary">
                            {student.admission_number || '—'}
                          </span>
                        </td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <Avatar
                              src={student.picture}
                              name={fullName}
                              size={36}
                              rounded={true}
                            />
                            <span className="fw-medium text-dark">{fullName}</span>
                          </div>
                        </td>
                        <td>
                          {student.class_name || '—'}{' '}
                          {student.section_name ? `(${student.section_name})` : ''}
                        </td>
                        <td className="text-center">
                          {hasMarks && Number(student.max_marks) > 0 ? (
                            <span className="fw-semibold text-dark">
                              {Number(student.total_marks || 0)} /{' '}
                              {Number(student.max_marks || 0)}
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="text-center">
                          {hasMarks && Number(student.max_marks) > 0 ? (
                            <span className="fw-semibold text-dark">
                              {Number(student.percentage || 0)}%
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                        <td className="text-center">
                          {!hasMarks ? (
                            <span className="text-muted">—</span>
                          ) : isPassed ? (
                            <Badge
                              bg="success-subtle"
                              text="success"
                              className="border border-success-subtle d-inline-flex align-items-center"
                            >
                              <i className="ti ti-check me-1"></i>Pass
                            </Badge>
                          ) : isFailed ? (
                            <Badge
                              bg="danger-subtle"
                              text="danger"
                              className="border border-danger-subtle d-inline-flex align-items-center"
                            >
                              <i className="ti ti-x me-1"></i>Fail
                            </Badge>
                          ) : (
                            <Badge
                              bg="warning-subtle"
                              text="dark"
                              className="border border-warning-subtle"
                            >
                              Pending
                            </Badge>
                          )}
                        </td>
                        <td className="text-center">
                          {isPassed && isGenerated ? (
                            <Badge
                              bg="success-subtle"
                              text="success"
                              className="border border-success-subtle"
                            >
                              Generated
                            </Badge>
                          ) : (
                            <Badge bg="light" text="secondary" className="border">
                              Not Generated
                            </Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card.Body>
        </Card>
      )}
    </div>
  );
};

export default GenerateMarksheet;
