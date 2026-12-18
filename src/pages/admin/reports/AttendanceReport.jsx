import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Button,
  Card,
  Col,
  Dropdown,
  Form,
  InputGroup,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import { getClassReportOptionsApi, getAttendanceReportApi } from '../../../api/adminReport.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';

const AttendanceReport = () => {
  // Tab state: 'student', 'teacher', 'user'
  const [activeTab, setActiveTab] = useState('student');

  // Filter options from backend
  const [options, setOptions] = useState({
    academicYears: [],
    shifts: [],
    classes: [],
    sections: [],
  });

  const currentDate = new Date();
  const currentMonthNum = currentDate.getMonth() + 1;
  const currentYearNum = currentDate.getFullYear();

  // Selected filters
  const [filters, setFilters] = useState({
    academicYear: '',
    shift: '',
    class: '',
    section: '',
    month: String(currentMonthNum),
    year: String(currentYearNum),
    monthYear: '',
  });

  // Active query parameters used when clicking "Show Report"
  const [activeParams, setActiveParams] = useState(null);

  // Table state
  const [reportResult, setReportResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(true);

  // Pagination & Search
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');

  // Month names
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  // Selected Academic Year Object
  const selectedYearObj = useMemo(() => {
    return options.academicYears.find((y) => String(y.id) === String(filters.academicYear)) || null;
  }, [options.academicYears, filters.academicYear]);

  // Dynamically calculate months belonging to the selected academic year
  const availableMonths = useMemo(() => {
    if (!selectedYearObj) return [];
    const sDate = selectedYearObj.start_date;
    const eDate = selectedYearObj.end_date;

    let startYear, startMonth, endYear, endMonth;
    if (sDate && eDate) {
      const sMatch = String(sDate).match(/^(\d{4})-(\d{1,2})/);
      const eMatch = String(eDate).match(/^(\d{4})-(\d{1,2})/);
      if (sMatch && eMatch) {
        startYear = parseInt(sMatch[1], 10);
        startMonth = parseInt(sMatch[2], 10);
        endYear = parseInt(eMatch[1], 10);
        endMonth = parseInt(eMatch[2], 10);
      }
    }

    if (!startYear || !endYear) {
      const match = String(selectedYearObj.rawYear || selectedYearObj.label || selectedYearObj.academic_year || '').match(/(\d{4})/g);
      if (match && match.length >= 2) {
        startYear = parseInt(match[0], 10);
        startMonth = 1;
        endYear = parseInt(match[1], 10);
        endMonth = 12;
      } else if (match && match.length === 1) {
        startYear = parseInt(match[0], 10);
        startMonth = 1;
        endYear = startYear;
        endMonth = 12;
      } else {
        return [];
      }
    }

    const list = [];
    let curYear = startYear;
    let curMonth = startMonth;

    while (curYear < endYear || (curYear === endYear && curMonth <= endMonth)) {
      list.push({
        month: curMonth,
        year: curYear,
        value: `${curYear}-${String(curMonth).padStart(2, '0')}`,
        label: `${monthNames[curMonth - 1]} ${curYear}`,
      });

      curMonth++;
      if (curMonth > 12) {
        curMonth = 1;
        curYear++;
      }
    }

    return list;
  }, [selectedYearObj]);



  // Sync selected month & year when availableMonths changes
  useEffect(() => {
    if (availableMonths.length > 0) {
      const currentVal = `${currentYearNum}-${String(currentMonthNum).padStart(2, '0')}`;
      const found = availableMonths.find((m) => m.value === currentVal) || availableMonths[0];
      setFilters((prev) => ({
        ...prev,
        monthYear: found.value,
        month: String(found.month),
        year: String(found.year),
      }));
    } else {
      setFilters((prev) => ({
        ...prev,
        monthYear: '',
        month: '',
        year: '',
      }));
    }
  }, [availableMonths]);

  // Load filter options on mount
  useEffect(() => {
    fetchOptions();
  }, []);

  const fetchOptions = async () => {
    try {
      setOptionsLoading(true);
      const res = await getClassReportOptionsApi();
      if (res && res.data) {
        setOptions(res.data);
        const currentYear = res.data.academicYears.find(
          (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
        );
        if (currentYear) {
          setFilters((prev) => ({ ...prev, academicYear: String(currentYear.id) }));
        } else if (res.data.academicYears.length > 0) {
          setFilters((prev) => ({ ...prev, academicYear: String(res.data.academicYears[0].id) }));
        }

        if (res.data.shifts.length > 0) {
          const firstShift = res.data.shifts[0];
          setFilters((prev) => ({ ...prev, shift: String(firstShift.id) }));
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
    setFilters((prev) => ({
      ...prev,
      shift: shiftVal,
      class: '',
      section: '',
    }));
  };

  // When class changes, reset section
  const handleClassChange = (classVal) => {
    setFilters((prev) => ({
      ...prev,
      class: classVal,
      section: '',
    }));
  };

  // Switch tab (student, teacher, user)
  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    setReportResult(null);
    setActiveParams(null);
    setCurrentPage(1);
    setSearchTerm('');
  };

  // Handle form submission to show report
  const handleShowReport = (e) => {
    if (e) e.preventDefault();

    if (!filters.academicYear) {
      toast.warning('Please select an Academic Year.');
      return;
    }

    if (activeTab === 'student') {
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
    }

    if (!filters.month) {
      toast.warning('Please select a Month.');
      return;
    }

    setCurrentPage(1);
    const params = {
      type: activeTab,
      academicYearId: filters.academicYear,
      shiftId: filters.shift,
      classId: filters.class,
      sectionId: filters.section,
      month: filters.month,
      year: filters.year,
    };
    setActiveParams(params);
    fetchReport(params, 1, pageSize, searchTerm);
  };

  // Fetch report data
  const fetchReport = async (params, page = 1, limit = 10, search = '') => {
    if (!params) return;
    try {
      setLoading(true);
      const res = await getAttendanceReportApi({
        ...params,
        page,
        limit,
        search,
      });

      if (res && res.data) {
        setReportResult(res.data);
        setTotalRecords(res.data.pagination?.total || 0);
        setTotalPages(res.data.pagination?.totalPages || 1);
        setCurrentPage(res.data.pagination?.page || page);
      }
    } catch (err) {
      console.error('Error fetching attendance report:', err);
      toast.error('Failed to load attendance report data.');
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


  // Refresh
  const handleRefresh = () => {
    if (activeParams) {
      fetchReport(activeParams, currentPage, pageSize, searchTerm);
    } else {
      fetchOptions();
    }
  };

  // AppSelect memoized options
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

  const selectedMonthOption = useMemo(() => {
    const activeVal =
      filters.monthYear || (availableMonths.length > 0 ? availableMonths[0].value : '');
    return availableMonths.find((m) => m.value === activeVal) || null;
  }, [availableMonths, filters.monthYear]);

  const handleExportExcel = () => {
    const rows = reportResult?.entities || reportResult?.records || [];
    if (!rows.length) return toast.info('No attendance records to export.');
    const isStudentTab = activeTab === 'student';
    let csv = isStudentTab
      ? 'Sl No,Name,Admission/ID,Class/Role,Present,Absent,Holiday,Percentage\n'
      : 'Sl No,Name,Admission/ID,Class/Role,Present,Late,Absent,Halfday,Holiday,Percentage\n';
    rows.forEach((r, i) => {
      const name = (r.full_name || r.name || '').replace(/"/g, '""');
      const code = (r.admissionNumber || r.admission_number || r.teacher_id || r.entity_id || '').replace(/"/g, '""');
      const cls = (
        r.className || r.class_name
          ? `${r.className || r.class_name}${r.sectionName || r.section_name ? ' (' + (r.sectionName || r.section_name) + ')' : ''}`
          : r.role_name || ''
      ).replace(/"/g, '""');
      csv += isStudentTab
        ? `"${i + 1}","${name}","${code}","${cls}","${r.p || 0}","${r.a || 0}","${r.f || 0}","${r.percentage || 0}%"\n`
        : `"${i + 1}","${name}","${code}","${cls}","${r.p || 0}","${r.l || 0}","${r.a || 0}","${r.h || 0}","${r.f || 0}","${r.percentage || 0}%"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Attendance_Report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Render attendance badge in cell
  const renderAttendanceCell = (status) => {
    const iconBadgeStyle = { width: '24px', height: '24px', fontSize: '0.75rem' };
    switch (status) {
      case 'P':
        return (
          <Badge
            bg="success-subtle"
            text="success"
            pill
            className="d-inline-flex align-items-center justify-content-center p-0"
            style={iconBadgeStyle}
            title="Present"
          >
            <i className="ti ti-checks"></i>
          </Badge>
        );
      case 'A':
        return (
          <Badge
            bg="danger-subtle"
            text="danger"
            pill
            className="d-inline-flex align-items-center justify-content-center p-0"
            style={iconBadgeStyle}
            title="Absent"
          >
            <i className="ti ti-x"></i>
          </Badge>
        );
      case 'L':
        return (
          <Badge
            bg="warning-subtle"
            text="warning"
            pill
            className="d-inline-flex align-items-center justify-content-center p-0"
            style={iconBadgeStyle}
            title="Late"
          >
            <i className="ti ti-clock-x"></i>
          </Badge>
        );
      case 'H':
        return (
          <Badge
            bg="dark"
            text="white"
            pill
            className="d-inline-flex align-items-center justify-content-center p-0"
            style={iconBadgeStyle}
            title="Halfday"
          >
            <i className="ti ti-calendar-event"></i>
          </Badge>
        );
      case 'F':
        return (
          <Badge
            bg="info-subtle"
            text="info"
            pill
            className="d-inline-flex align-items-center justify-content-center p-0"
            style={iconBadgeStyle}
            title="Holiday"
          >
            <i className="ti ti-clock-up"></i>
          </Badge>
        );
      default:
        return <span className="text-muted small">-</span>;
    }
  };

  const legendIconStyle = { width: '22px', height: '22px', fontSize: '0.75rem' };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Attendance Report</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                {activeTab === 'student'
                  ? "Student's Report"
                  : activeTab === 'teacher'
                  ? "Teacher's Report"
                  : "User's Report"}
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-primary"
              size="sm"
              onClick={handleRefresh}
              disabled={loading || optionsLoading}
              title="Refresh"
            >
              {loading || optionsLoading ? (
                <Spinner animation="border" size="sm" className="me-1" />
              ) : (
                <i className="ti ti-refresh me-1"></i>
              )}
              Refresh
            </Button>

            <Dropdown align="end">
              <Dropdown.Toggle
                variant="outline-secondary"
                size="sm"
                id="attendance-export-dropdown"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-file-export me-2"></i>Export
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item onClick={handleExportExcel}>
                  <i className="ti ti-file-type-xls me-2 text-success"></i>Export as Excel
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </Stack>
        </Col>
      </Row>

      {/* Report Type Tabs */}
      <Tabs
        id="attendance-report-tabs"
        activeKey={activeTab}
        onSelect={(key) => key && handleTabChange(key)}
        className="mb-3"
      >
        <Tab eventKey="student" title="Student Report" />
        <Tab eventKey="teacher" title="Teacher Report" />
        <Tab eventKey="user" title="User Report" />
      </Tabs>

      {/* Attendance Legend */}
      <Stack direction="horizontal" gap={3} className="justify-content-end flex-wrap mb-3">
        <div className="d-flex align-items-center gap-2">
          <span
            className="bg-success text-white rounded-circle d-inline-flex align-items-center justify-content-center"
            style={legendIconStyle}
          >
            <i className="ti ti-checks"></i>
          </span>
          <span className="small text-dark fw-medium">Present</span>
        </div>
        <div className="d-flex align-items-center gap-2">
          <span
            className="bg-danger text-white rounded-circle d-inline-flex align-items-center justify-content-center"
            style={legendIconStyle}
          >
            <i className="ti ti-x"></i>
          </span>
          <span className="small text-dark fw-medium">Absent</span>
        </div>
        {activeTab !== 'student' && (
          <>
            <div className="d-flex align-items-center gap-2">
              <span
                className="bg-warning text-dark rounded-circle d-inline-flex align-items-center justify-content-center"
                style={legendIconStyle}
              >
                <i className="ti ti-clock-x"></i>
              </span>
              <span className="small text-dark fw-medium">Late</span>
            </div>
            <div className="d-flex align-items-center gap-2">
              <span
                className="bg-dark text-white rounded-circle d-inline-flex align-items-center justify-content-center"
                style={legendIconStyle}
              >
                <i className="ti ti-calendar-event"></i>
              </span>
              <span className="small text-dark fw-medium">Halfday</span>
            </div>
          </>
        )}
        <div className="d-flex align-items-center gap-2">
          <span
            className="bg-info text-white rounded-circle d-inline-flex align-items-center justify-content-center"
            style={legendIconStyle}
          >
            <i className="ti ti-clock-up"></i>
          </span>
          <span className="small text-dark fw-medium">Holiday</span>
        </div>
      </Stack>

      {/* Filter Card */}
      <div id="attendanceCardDiv">
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              {activeTab === 'student'
                ? 'Student Attendance Report'
                : activeTab === 'teacher'
                ? 'Teacher Attendance Report'
                : 'Staff / User Attendance Report'}
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleShowReport}>
              <Row className="g-3 align-items-end">
                {/* Academic Year */}
                <Col xs={12} sm={6} md={3} lg={2}>
                  <Form.Group controlId="academic_year">
                    <Form.Label className="fw-semibold mb-1">
                      Academic Year <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="academic_year"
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

                {/* Student specific fields */}
                {activeTab === 'student' && (
                  <>
                    {/* Shift */}
                    <Col xs={12} sm={6} md={3} lg={2}>
                      <Form.Group controlId="shift">
                        <Form.Label className="fw-semibold mb-1">
                          Shift <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="shift"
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
                    <Col xs={12} sm={6} md={3} lg={2}>
                      <Form.Group controlId="class">
                        <Form.Label className="fw-semibold mb-1">
                          Class <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="class"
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
                    <Col xs={12} sm={6} md={3} lg={2}>
                      <Form.Group controlId="section">
                        <Form.Label className="fw-semibold mb-1">
                          Section <span className="text-danger">*</span>
                        </Form.Label>
                        <AppSelect
                          inputId="section"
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
                  </>
                )}

                {/* Attendance Month */}
                <Col xs={12} sm={6} md={3} lg={2}>
                  <Form.Group controlId="month">
                    <Form.Label className="fw-semibold mb-1">
                      Month <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      inputId="month"
                      name="month"
                      options={availableMonths}
                      value={selectedMonthOption}
                      onChange={(opt) => {
                        if (opt) {
                          setFilters((prev) => ({
                            ...prev,
                            monthYear: opt.value,
                            month: String(opt.month),
                            year: String(opt.year),
                          }));
                        }
                      }}
                      placeholder={availableMonths.length === 0 ? 'No months' : 'Select Month'}
                      isLoading={optionsLoading}
                      isDisabled={optionsLoading || availableMonths.length === 0}
                      isClearable={false}
                    />
                  </Form.Group>
                </Col>

                {/* Submit Button */}
                <Col xs={12} sm={6} md={3} lg={2}>
                  <Button
                    variant="primary"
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

        {/* Matrix Table Card */}
        {reportResult && (
          <Card className="shadow-sm mb-4">
            <Card.Header className="bg-white">
              <Row className="align-items-center justify-content-between g-2">
                <Col xs="auto">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Attendance Matrix
                  </Card.Title>
                </Col>
                <Col xs={12} sm={6} md={4} lg={3}>
                  <InputGroup>
                    <InputGroup.Text className="bg-white">
                      <i className="ti ti-search text-muted"></i>
                    </InputGroup.Text>
                    <Form.Control
                      type="search"
                      placeholder="Search..."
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
                    <th style={{ minWidth: '220px' }}>
                      {activeTab === 'student'
                        ? 'Student / Date'
                        : activeTab === 'teacher'
                        ? 'Teacher / Date'
                        : 'Staff / Date'}
                    </th>
                    <th className="text-center" style={{ width: '60px' }}>
                      %
                    </th>
                    <th className="text-center" style={{ width: '45px' }}>
                      P
                    </th>
                    {activeTab !== 'student' && (
                      <th className="text-center" style={{ width: '45px' }}>
                        L
                      </th>
                    )}
                    <th className="text-center" style={{ width: '45px' }}>
                      A
                    </th>
                    {activeTab !== 'student' && (
                      <th className="text-center" style={{ width: '45px' }}>
                        H
                      </th>
                    )}
                    <th className="text-center" style={{ width: '45px' }}>
                      F
                    </th>
                    {reportResult.daysMeta.map((day) => (
                      <th
                        key={day.dayNumber}
                        className="text-center px-1"
                        style={{ minWidth: '34px' }}
                      >
                        <div className="text-center">
                          <span className="d-block small fw-bold">{day.dayString}</span>
                          <small className="text-muted" style={{ fontSize: '0.78rem' }}>
                            {day.dayOfWeek}
                          </small>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={(activeTab === 'student' ? 5 : 7) + reportResult.daysMeta.length}
                        className="text-center py-5 text-muted"
                      >
                        <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                        Loading attendance matrix...
                      </td>
                    </tr>
                  ) : reportResult.entities.length === 0 ? (
                    <tr>
                      <td colSpan={(activeTab === 'student' ? 5 : 7) + reportResult.daysMeta.length} className="text-center py-4">
                        <NoData
                          title="No Attendance Records Found"
                          message="No records found for the selected criteria."
                          imageHeight={100}
                          py={2}
                        />
                      </td>
                    </tr>
                  ) : (
                    reportResult.entities.map((item, idx) => (
                      <tr key={item.id || idx}>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <Avatar
                              src={item.picture}
                              name={item.name}
                              size={36}
                              rounded={true}
                            />
                            <div>
                              <div className="text-dark fw-semibold">{item.name}</div>
                              {activeTab === 'student' && item.rollNumber && (
                                <small className="text-muted">Roll: {item.rollNumber}</small>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="text-center">
                          <Badge
                            bg={
                              item.percentage >= 75
                                ? 'success-subtle'
                                : item.percentage >= 50
                                ? 'warning-subtle'
                                : 'danger-subtle'
                            }
                            text={
                              item.percentage >= 75
                                ? 'success'
                                : item.percentage >= 50
                                ? 'warning'
                                : 'danger'
                            }
                          >
                            {item.percentage}%
                          </Badge>
                        </td>
                        <td className="text-center text-success fw-semibold">{item.p}</td>
                        {activeTab !== 'student' && (
                          <td className="text-center text-warning fw-semibold">{item.l}</td>
                        )}
                        <td className="text-center text-danger fw-semibold">{item.a}</td>
                        {activeTab !== 'student' && (
                          <td className="text-center text-dark fw-semibold">{item.h}</td>
                        )}
                        <td className="text-center text-info fw-semibold">{item.f}</td>
                        {reportResult.daysMeta.map((day) => (
                          <td key={day.dayNumber} className="text-center px-1">
                            {renderAttendanceCell(item.days[day.dayNumber])}
                          </td>
                        ))}
                      </tr>
                    ))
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
              itemLabel="entries"
              loading={loading}
            />
          </Card>
        )}
      </div>
    </div>
  );
};

export default AttendanceReport;
