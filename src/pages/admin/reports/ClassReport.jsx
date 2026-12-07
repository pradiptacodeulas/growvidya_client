import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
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
import { getClassReportOptionsApi, getClassReportApi } from '../../../api/adminReport.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';

const ClassReport = () => {
  const { user } = useSelector((state) => state.auth || {});

  // Filter options from backend
  const [options, setOptions] = useState({
    academicYears: [],
    shifts: [],
    classes: [],
    sections: [],
  });

  // Selected filters
  const [filters, setFilters] = useState({
    academicYear: '',
    shift: '',
    class: '',
    section: '',
  });

  // Active query parameters used when clicking "Show Report"
  const [activeParams, setActiveParams] = useState(null);

  // Table state
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(true);

  // Pagination & Search
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');

  // Row selection
  const [selectedIds, setSelectedIds] = useState([]);

  // Load filter options on mount & when active branch changes
  useEffect(() => {
    fetchOptions();

    const handleBranchChange = () => {
      fetchOptions();
    };

    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, [user?.schoolId, user?.school_id, user?.branchId, user?.branch_id]);

  const fetchOptions = async () => {
    try {
      setOptionsLoading(true);
      const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
      const resolvedSchoolId = user?.schoolId || user?.school_id || null;
      const resolvedBranchId =
        activeBranchId && activeBranchId !== 'all'
          ? Number(activeBranchId)
          : user?.branchId || user?.branch_id || null;

      const branchParams = {
        ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
        ...(resolvedSchoolId ? { school_id: Number(resolvedSchoolId) } : {}),
      };
      const res = await getClassReportOptionsApi(branchParams);
      if (res && res.data) {
        const filteredAcademicYears = (res.data.academicYears || []).filter((y) => {
          if (resolvedSchoolId && y.school_id != null && Number(y.school_id) !== Number(resolvedSchoolId)) {
            return false;
          }
          if (resolvedBranchId && y.branch_id != null && Number(y.branch_id) !== Number(resolvedBranchId)) {
            return false;
          }
          return true;
        });

        const updatedOptions = {
          ...res.data,
          academicYears: filteredAcademicYears,
        };
        setOptions(updatedOptions);

        // Default to active / current academic year by checking is_current
        const currentYear = filteredAcademicYears.find(
          (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
        );
        let defaultYear = '';
        if (currentYear) {
          defaultYear = String(currentYear.id);
        } else if (filteredAcademicYears.length > 0) {
          defaultYear = String(filteredAcademicYears[0].id);
        }

        let defaultShift = '';
        if (res.data.shifts.length > 0) {
          defaultShift = String(res.data.shifts[0].id);
        }

        const shiftClasses = defaultShift
          ? res.data.classes.filter((c) => String(c.shift_id) === String(defaultShift))
          : res.data.classes;
        const defaultClass = shiftClasses.length > 0 ? String(shiftClasses[0].id) : (res.data.classes.length > 0 ? String(res.data.classes[0].id) : '');

        const classSections = defaultClass
          ? res.data.sections.filter((s) => String(s.class_id) === String(defaultClass))
          : [];
        const defaultSection = classSections.length > 0 ? String(classSections[0].id) : '';

        setFilters({
          academicYear: defaultYear,
          shift: defaultShift,
          class: defaultClass,
          section: defaultSection,
        });

        if (defaultYear && defaultShift && defaultClass && defaultSection) {
          const params = {
            academicYearId: defaultYear,
            shiftId: defaultShift,
            classId: defaultClass,
            sectionId: defaultSection,
          };
          setActiveParams(params);
          fetchReport(params, 1, pageSize, '');
        } else {
          setActiveParams(null);
          setStudents([]);
          setSummary(null);
          setTotalRecords(0);
          setTotalPages(1);
        }
      }
    } catch (err) {
      console.error('Error fetching filter options:', err);
      toast.error('Failed to load filter options.');
    } finally {
      setOptionsLoading(false);
    }
  };

  // Dynamically filtered classes based on selected shift
  const availableClasses = useMemo(() => {
    if (!filters.shift) return options.classes;
    return options.classes.filter((c) => String(c.shift_id) === String(filters.shift));
  }, [options.classes, filters.shift]);

  // Dynamically filtered sections based on selected class
  const availableSections = useMemo(() => {
    if (!filters.class) return [];
    return options.sections.filter((s) => String(s.class_id) === String(filters.class));
  }, [options.sections, filters.class]);

  // When shift changes, update available class
  const handleShiftChange = (shiftVal) => {
    const shiftClasses = shiftVal
      ? options.classes.filter((c) => String(c.shift_id) === String(shiftVal))
      : options.classes;
    const defaultClass = shiftClasses.length > 0 ? String(shiftClasses[0].id) : '';
    const classSections = defaultClass
      ? options.sections.filter((s) => String(s.class_id) === String(defaultClass))
      : [];
    const defaultSection = classSections.length > 0 ? String(classSections[0].id) : '';

    setFilters((prev) => ({
      ...prev,
      shift: shiftVal,
      class: defaultClass,
      section: defaultSection,
    }));
  };

  // When class changes, reset section
  const handleClassChange = (classVal) => {
    const classSections = classVal
      ? options.sections.filter((s) => String(s.class_id) === String(classVal))
      : [];
    const defaultSection = classSections.length > 0 ? String(classSections[0].id) : '';

    setFilters((prev) => ({
      ...prev,
      class: classVal,
      section: defaultSection,
    }));
  };

  // Handle form submission to show report
  const handleShowReport = (e) => {
    if (e) e.preventDefault();
    if (!filters.academicYear) {
      toast.warning('Please select an Academic Year.');
      return;
    }
    if (!filters.shift) {
      toast.warning('Please select a Shift.');
      return;
    }
    if (!filters.class) {
      toast.warning('Please select a Class.');
      return;
    }
    if (!filters.section) {
      toast.warning('Please select a Section.');
      return;
    }

    setCurrentPage(1);
    const params = {
      academicYearId: filters.academicYear,
      shiftId: filters.shift,
      classId: filters.class,
      sectionId: filters.section,
    };
    setActiveParams(params);
    fetchReport(params, 1, pageSize, searchTerm);
  };

  // Fetch report data
  const fetchReport = async (params, page = 1, limit = 10, search = '') => {
    if (!params) return;
    try {
      setLoading(true);
      const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
      const branchParam = activeBranchId && activeBranchId !== 'all' ? { branch_id: Number(activeBranchId) } : {};
      const res = await getClassReportApi({
        ...params,
        ...branchParam,
        page,
        limit,
        search,
      });

      if (res && res.data) {
        setStudents(res.data.students || []);
        setSummary(res.data.summary || null);
        setTotalRecords(res.data.pagination?.total || 0);
        setTotalPages(res.data.pagination?.totalPages || 1);
        setCurrentPage(res.data.pagination?.page || page);
      }
    } catch (err) {
      console.error('Error fetching class report:', err);
      toast.error('Failed to load class report data.');
    } finally {
      setLoading(false);
    }
  };

  // Refetch when page size or search term changes
  const handlePageSizeChange = (newSizeVal) => {
    const newSize = Number(newSizeVal);
    setPageSize(newSize);
    setCurrentPage(1);
    if (activeParams) {
      fetchReport(activeParams, 1, newSize, searchTerm);
    }
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchTerm(val);
    setCurrentPage(1);
    if (activeParams) {
      fetchReport(activeParams, 1, pageSize, val);
    }
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
    if (activeParams) {
      fetchReport(activeParams, page, pageSize, searchTerm);
    }
  };

  // Select all checkboxes
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      const allIds = students.map((s) => s.student_id);
      setSelectedIds(allIds);
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // AppSelect options
  const academicYearOptions = useMemo(
    () => options.academicYears.map((y) => ({ value: String(y.id), label: y.label })),
    [options.academicYears]
  );

  const shiftOptions = useMemo(
    () => options.shifts.map((s) => ({ value: String(s.id), label: s.shift_name })),
    [options.shifts]
  );

  const classOptions = useMemo(
    () => availableClasses.map((c) => ({ value: String(c.id), label: c.class_name })),
    [availableClasses]
  );

  const sectionOptions = useMemo(
    () => availableSections.map((sec) => ({ value: String(sec.id), label: sec.section_name })),
    [availableSections]
  );

  const selectedAcademicYearOption = useMemo(
    () => academicYearOptions.find((o) => o.value === String(filters.academicYear)) || null,
    [academicYearOptions, filters.academicYear]
  );

  const selectedShiftOption = useMemo(
    () => shiftOptions.find((o) => o.value === String(filters.shift)) || null,
    [shiftOptions, filters.shift]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => o.value === String(filters.class)) || null,
    [classOptions, filters.class]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((o) => o.value === String(filters.section)) || null,
    [sectionOptions, filters.section]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Class Report</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                Class Report
              </li>
            </ol>
          </nav>
        </Col>
      </Row>

      {/* Filter Section */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleShowReport}>
            <Row className="g-3 align-items-end">
              {/* Academic Year */}
              <Col xs={12} sm={6} md={4} lg={3}>
                <Form.Group controlId="academic_year">
                  <Form.Label className="fw-semibold small mb-1">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="academic_year"
                    size="sm"
                    options={academicYearOptions}
                    value={selectedAcademicYearOption}
                    onChange={(opt) =>
                      setFilters((prev) => ({
                        ...prev,
                        academicYear: opt ? opt.value : '',
                      }))
                    }
                    placeholder="Select"
                    isLoading={optionsLoading}
                    isDisabled={optionsLoading}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Shift */}
              <Col xs={12} sm={6} md={4} lg={2}>
                <Form.Group controlId="shift">
                  <Form.Label className="fw-semibold small mb-1">
                    Shift <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="shift"
                    size="sm"
                    options={shiftOptions}
                    value={selectedShiftOption}
                    onChange={(opt) => handleShiftChange(opt ? opt.value : '')}
                    placeholder="Select"
                    isLoading={optionsLoading}
                    isDisabled={optionsLoading}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Class */}
              <Col xs={12} sm={6} md={4} lg={3}>
                <Form.Group controlId="class">
                  <Form.Label className="fw-semibold small mb-1">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="class"
                    size="sm"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    placeholder="Select"
                    isLoading={optionsLoading}
                    isDisabled={optionsLoading || availableClasses.length === 0}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Section */}
              <Col xs={12} sm={6} md={4} lg={2}>
                <Form.Group controlId="section">
                  <Form.Label className="fw-semibold small mb-1">
                    Section <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="section"
                    size="sm"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={(opt) =>
                      setFilters((prev) => ({
                        ...prev,
                        section: opt ? opt.value : '',
                      }))
                    }
                    placeholder="Select"
                    isLoading={optionsLoading}
                    isDisabled={optionsLoading || availableSections.length === 0}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Submit Button */}
              <Col xs={12} sm={6} md={4} lg={2}>
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  className="w-100"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-1" /> Loading...
                    </>
                  ) : (
                    'Show Report'
                  )}
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Report Content Section */}
      {optionsLoading ? (
        <Card className="shadow-sm mb-4">
          <Card.Body className="p-5 text-center">
            <Spinner animation="border" variant="primary" className="mb-3" />
            <p className="text-muted mb-0">Loading class report...</p>
          </Card.Body>
        </Card>
      ) : options.classes.length === 0 ? (
        <Card className="shadow-sm mb-4">
          <Card.Body className="p-5 text-center">
            <NoData
              title="No Classes Found"
              message="No classes are available to generate a class report. Please configure classes in Academics."
              imageHeight={120}
              py={3}
              action={
                <Stack direction="horizontal" gap={2} className="justify-content-center flex-wrap">
                  <Button as={Link} to="/admin/academics/classes" variant="primary" size="sm">
                    <i className="ti ti-school me-1"></i> Add Classes
                  </Button>
                  <Button
                    as={Link}
                    to="/admin/academics/sections"
                    variant="outline-primary"
                    size="sm"
                  >
                    <i className="ti ti-layout-grid me-1"></i> Add Sections
                  </Button>
                </Stack>
              }
            />
          </Card.Body>
        </Card>
      ) : options.sections.length === 0 ? (
        <Card className="shadow-sm mb-4">
          <Card.Body className="p-5 text-center">
            <NoData
              title="No Sections Found"
              message="No sections are available to generate a class report. Please configure sections in Academics."
              imageHeight={120}
              py={3}
              action={
                <Button as={Link} to="/admin/academics/sections" variant="primary" size="sm">
                  <i className="ti ti-layout-grid me-1"></i> Add Sections
                </Button>
              }
            />
          </Card.Body>
        </Card>
      ) : loading ? (
        <Card className="shadow-sm mb-4">
          <Card.Body className="p-5 text-center">
            <Spinner animation="border" variant="primary" className="mb-3" />
            <p className="text-muted mb-0">Loading class report data...</p>
          </Card.Body>
        </Card>
      ) : !summary ? (
        <Card className="shadow-sm mb-4">
          <Card.Body className="p-5 text-center">
            <NoData
              title="No Report Generated"
              message="Please select an Academic Year, Shift, Class, and Section, then click 'Show Report' to view the class report."
              imageHeight={120}
              py={3}
            />
          </Card.Body>
        </Card>
      ) : (
        <Row>
          <Col id="classTableBody" xs={12}>
            {/* Basic Information Card */}
            <Card className="shadow-sm mb-4">
              <Card.Body>
                <dl className="row mb-0 g-2">
                  <dt className="col-6 col-sm-4 col-md-3 fw-medium text-dark mb-2">
                    Academic Year
                  </dt>
                  <dd className="col-6 col-sm-8 col-md-3 text-dark mb-2">
                    {summary.academicYear || '—'}
                  </dd>
                  <dt className="col-6 col-sm-4 col-md-3 fw-medium text-dark mb-2">Shift</dt>
                  <dd className="col-6 col-sm-8 col-md-3 text-dark mb-2">
                    {summary.shift || '—'}
                  </dd>
                  <dt className="col-6 col-sm-4 col-md-3 fw-medium text-dark mb-2">Class</dt>
                  <dd className="col-6 col-sm-8 col-md-3 text-dark mb-2">
                    {summary.className || '—'}
                  </dd>
                  <dt className="col-6 col-sm-4 col-md-3 fw-medium text-dark mb-2">Section</dt>
                  <dd className="col-6 col-sm-8 col-md-3 text-dark mb-2">
                    {summary.sectionName || '—'}
                  </dd>
                  <dt className="col-6 col-sm-4 col-md-3 fw-medium text-dark mb-0">
                    No of Students
                  </dt>
                  <dd className="col-6 col-sm-8 col-md-3 text-dark fw-bold mb-0">
                    {summary.totalStudents}
                  </dd>
                </dl>
              </Card.Body>
            </Card>

            {/* Students Table Card */}
            <Card className="shadow-sm mb-4">
              {students.length === 0 && !searchTerm ? (
                <Card.Body className="p-5 text-center">
                  <NoData
                    title="No Students Found"
                    message="No students found for the selected class and section."
                    imageHeight={120}
                    py={3}
                  />
                </Card.Body>
              ) : (
                <>
                  <Card.Header className="bg-white">
                    <Row className="align-items-center justify-content-between g-2">
                      <Col xs="auto">
                        <Card.Title as="h5" className="mb-0 fw-bold">
                          Class Students
                        </Card.Title>
                      </Col>
                      <Col xs={12} sm={6} md={4} lg={3}>
                        <InputGroup size="sm">
                          <InputGroup.Text className="bg-white">
                            <i className="ti ti-search text-muted"></i>
                          </InputGroup.Text>
                          <Form.Control
                            type="search"
                            placeholder="Search students..."
                            value={searchTerm}
                            onChange={handleSearchChange}
                          />
                        </InputGroup>
                      </Col>
                    </Row>
                  </Card.Header>

                  <Card.Body className="p-0">
                    <Table
                      striped
                      bordered
                      hover
                      responsive
                      className="align-middle text-nowrap mb-0"
                    >
                      <thead className="table-light">
                        <tr>
                          <th className="text-center" style={{ width: '50px' }}>
                            <Form.Check
                              type="checkbox"
                              id="select-all"
                              aria-label="Select all students"
                              className="d-flex justify-content-center m-0"
                              checked={
                                students.length > 0 &&
                                students.every((s) => selectedIds.includes(s.student_id))
                              }
                              onChange={handleSelectAll}
                            />
                          </th>
                          <th className="text-center" style={{ width: '80px' }}>
                            Sl No.
                          </th>
                          <th className="text-center" style={{ width: '150px' }}>
                            Admission No.
                          </th>
                          <th className="text-center" style={{ width: '100px' }}>
                            Roll No.
                          </th>
                          <th style={{ minWidth: '220px' }}>Name</th>
                          <th className="text-center" style={{ minWidth: '140px' }}>
                            Phone
                          </th>
                          <th className="text-center" style={{ minWidth: '180px' }}>
                            Email
                          </th>
                          <th className="text-center" style={{ width: '90px' }}>
                            Gender
                          </th>
                          <th className="text-center" style={{ width: '85px' }}>
                            Marks
                          </th>
                          <th className="text-center" style={{ width: '110px' }}>
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {loading ? (
                          <tr>
                            <td colSpan={10} className="text-center py-5 text-muted">
                              <Spinner
                                animation="border"
                                size="sm"
                                variant="primary"
                                className="me-2"
                              />
                              Loading class report data...
                            </td>
                          </tr>
                        ) : students.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="text-center py-4">
                              <NoData
                                title="No Students Found"
                                message="No students found for the selected criteria."
                                imageHeight={100}
                                py={2}
                              />
                            </td>
                          </tr>
                        ) : (
                          students.map((student, idx) => {
                            const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                            const isSelected = selectedIds.includes(student.student_id);
                            const isActive = student.status === 1 || student.status === '1';

                            return (
                              <tr
                                key={`class-report-student-${student.student_id || 'row'}-${idx}`}
                                className={isSelected ? 'table-primary' : ''}
                              >
                                <td className="text-center">
                                  <Form.Check
                                    type="checkbox"
                                    aria-label={`Select ${student.full_name || 'student'}`}
                                    className="d-flex justify-content-center m-0"
                                    checked={isSelected}
                                    onChange={() => handleSelectRow(student.student_id)}
                                  />
                                </td>
                                <td className="text-center text-dark">{globalIdx}</td>
                                <td className="text-center text-dark fw-medium">
                                  {student.admission_number || '—'}
                                </td>
                                <td className="text-center text-dark">
                                  {student.roll_number || '—'}
                                </td>
                                <td>
                                  <div className="d-flex align-items-center gap-2">
                                    <Avatar
                                      src={student.picture}
                                      name={student.full_name}
                                      size={36}
                                      rounded={true}
                                    />
                                    <div className="fw-semibold">
                                      <Link
                                        to={`/admin/students/${encodeParam(student.student_id)}`}
                                        className="text-dark text-decoration-none"
                                      >
                                        {student.full_name}
                                      </Link>
                                    </div>
                                  </div>
                                </td>
                                <td className="text-center text-dark">{student.phone || '—'}</td>
                                <td className="text-center text-dark">{student.email || '—'}</td>
                                <td className="text-center text-dark">{student.gender || '—'}</td>
                                <td className="text-center text-dark">{student.marks || ''}</td>
                                <td className="text-center">
                                  <Badge
                                    bg={isActive ? 'success-subtle' : 'danger-subtle'}
                                    text={isActive ? 'success' : 'danger'}
                                    className="d-inline-flex align-items-center gap-1"
                                  >
                                    <i
                                      className="ti ti-circle-filled"
                                      style={{ fontSize: '0.45rem' }}
                                    ></i>
                                    {isActive ? 'Active' : 'Inactive'}
                                  </Badge>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </Table>
                  </Card.Body>

                  <TablePaginationFooter
                    page={currentPage}
                    limit={pageSize}
                    total={totalRecords}
                    totalPages={totalPages}
                    onPageChange={handlePageChange}
                    onLimitChange={handlePageSizeChange}
                    pageSizeOptions={[10, 25, 50, 100]}
                    itemLabel="students"
                    loading={loading}
                  />
                </>
              )}
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default ClassReport;
