import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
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
  Table,
} from 'react-bootstrap';
import {
  getAcademicReportOptionsApi,
  getAcademicReportApi,
} from '../../../api/adminReport.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';
import { exportAcademicReportToExcel } from '../../../utils/excelExport.util';

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
  { value: '3', label: 'Promoted' },
  { value: '5', label: 'Graduated' },
];

const getStudentStatusMeta = (status) => {
  const code = Number(status);
  if (code === 1) return { label: 'Active', bg: 'success-subtle', text: 'success' };
  if (code === 3) return { label: 'Promoted', bg: 'info-subtle', text: 'info' };
  if (code === 5) return { label: 'Graduated', bg: 'primary-subtle', text: 'primary' };
  return { label: 'Inactive', bg: 'danger-subtle', text: 'danger' };
};

const formatDate = (dateStr) => {
  if (!dateStr || String(dateStr).startsWith('0000')) return '—';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const AcademicReport = () => {
  const { user } = useSelector((state) => state.auth || {});

  // Filter options from backend
  const [options, setOptions] = useState({
    academicYears: [],
    shifts: [],
    classes: [],
    sections: [],
  });
  const [defaultAcademicYear, setDefaultAcademicYear] = useState('');
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsReady, setOptionsReady] = useState(false);
  const [branchVersion, setBranchVersion] = useState(0);

  // Dynamic optional filters
  const [filters, setFilters] = useState({
    academicYear: '',
    shift: '',
    class: '',
    section: '',
    status: '',
  });

  // Table & export state
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Pagination & debounced search
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Row selection
  const [selectedIds, setSelectedIds] = useState([]);

  // Guards against stale async responses
  const optionsReqIdRef = useRef(0);
  const reportReqIdRef = useRef(0);

  const resolveBranchContext = useCallback(() => {
    const activeBranchId =
      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
    const resolvedSchoolId = user?.schoolId || user?.school_id || null;
    const resolvedBranchId =
      activeBranchId && activeBranchId !== 'all'
        ? Number(activeBranchId)
        : user?.branchId || user?.branch_id || null;

    return { resolvedSchoolId, resolvedBranchId };
  }, [user?.schoolId, user?.school_id, user?.branchId, user?.branch_id]);

  // Fetch dropdown options for the active branch
  const fetchOptions = useCallback(async () => {
    const reqId = ++optionsReqIdRef.current;
    try {
      setOptionsLoading(true);
      setOptionsReady(false);

      const { resolvedSchoolId, resolvedBranchId } = resolveBranchContext();
      const branchParams = {
        ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
        ...(resolvedSchoolId ? { school_id: Number(resolvedSchoolId) } : {}),
      };

      const res = await getAcademicReportOptionsApi(branchParams);
      if (reqId !== optionsReqIdRef.current) return;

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
          academicYears: filteredAcademicYears,
          shifts: res.data.shifts || [],
          classes: res.data.classes || [],
          sections: res.data.sections || [],
        };
        setOptions(updatedOptions);

        // Default to active / current academic year
        const currentYear = filteredAcademicYears.find(
          (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
        );
        const initialYear = currentYear
          ? String(currentYear.id)
          : filteredAcademicYears.length > 0
          ? String(filteredAcademicYears[0].id)
          : '';

        setDefaultAcademicYear(initialYear);
        setFilters({
          academicYear: initialYear,
          shift: '',
          class: '',
          section: '',
          status: '',
        });
        setSearchTerm('');
        setDebouncedSearch('');
        setCurrentPage(1);
        setSelectedIds([]);
        setBranchVersion((v) => v + 1);
        setOptionsReady(true);
      }
    } catch (err) {
      if (reqId !== optionsReqIdRef.current) return;
      console.error('Error fetching academic report options:', err);
      toast.error('Failed to load filter options.');
    } finally {
      if (reqId === optionsReqIdRef.current) {
        setOptionsLoading(false);
      }
    }
  }, [resolveBranchContext]);

  // Load filter options on mount & whenever active branch changes
  useEffect(() => {
    fetchOptions();

    const handleBranchChange = () => {
      fetchOptions();
    };

    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
    };
  }, [fetchOptions]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Automatically fetch report whenever filters, search, pagination, or branch changes
  useEffect(() => {
    if (!optionsReady) return;

    const reqId = ++reportReqIdRef.current;

    const loadReport = async () => {
      try {
        setLoading(true);
        const { resolvedBranchId } = resolveBranchContext();
        const res = await getAcademicReportApi({
          ...(filters.academicYear ? { academicYearId: filters.academicYear } : {}),
          ...(filters.shift ? { shiftId: filters.shift } : {}),
          ...(filters.class ? { classId: filters.class } : {}),
          ...(filters.section ? { sectionId: filters.section } : {}),
          ...(filters.status ? { status: filters.status } : {}),
          ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          page: currentPage,
          limit: pageSize,
        });

        if (reqId !== reportReqIdRef.current) return;

        if (res && res.data) {
          setStudents(res.data.students || []);
          setSummary(res.data.summary || null);
          setTotalRecords(res.data.pagination?.total || 0);
          setTotalPages(res.data.pagination?.totalPages || 1);
          setSelectedIds([]);
        }
      } catch (err) {
        if (reqId !== reportReqIdRef.current) return;
        console.error('Error fetching academic report:', err);
        toast.error('Failed to load academic report data.');
      } finally {
        if (reqId === reportReqIdRef.current) {
          setLoading(false);
        }
      }
    };

    loadReport();
  }, [
    optionsReady,
    branchVersion,
    filters.academicYear,
    filters.shift,
    filters.class,
    filters.section,
    filters.status,
    debouncedSearch,
    currentPage,
    pageSize,
    resolveBranchContext,
  ]);

  // Cascading options based on selected shift & class
  const availableClasses = useMemo(() => {
    if (!filters.shift) return options.classes;
    return options.classes.filter((c) => String(c.shift_id) === String(filters.shift));
  }, [options.classes, filters.shift]);

  const availableSections = useMemo(() => {
    if (!filters.class) return [];
    return options.sections.filter((s) => String(s.class_id) === String(filters.class));
  }, [options.sections, filters.class]);

  // Dynamic filter change handlers (auto-fetch via effect)
  const handleAcademicYearChange = (val) => {
    setCurrentPage(1);
    setFilters((prev) => ({ ...prev, academicYear: val }));
  };

  const handleShiftChange = (shiftVal) => {
    setCurrentPage(1);
    setFilters((prev) => {
      const nextClasses = shiftVal
        ? options.classes.filter((c) => String(c.shift_id) === String(shiftVal))
        : options.classes;
      const keepClass =
        prev.class && nextClasses.some((c) => String(c.id) === String(prev.class));
      return {
        ...prev,
        shift: shiftVal,
        class: keepClass ? prev.class : '',
        section: keepClass ? prev.section : '',
      };
    });
  };

  const handleClassChange = (classVal) => {
    setCurrentPage(1);
    setFilters((prev) => ({
      ...prev,
      class: classVal,
      section: '',
    }));
  };

  const handleSectionChange = (sectionVal) => {
    setCurrentPage(1);
    setFilters((prev) => ({ ...prev, section: sectionVal }));
  };

  const handleStatusChange = (statusVal) => {
    setCurrentPage(1);
    setFilters((prev) => ({ ...prev, status: statusVal }));
  };

  const handleResetFilters = () => {
    setCurrentPage(1);
    setSearchTerm('');
    setDebouncedSearch('');
    setSelectedIds([]);
    setFilters({
      academicYear: defaultAcademicYear,
      shift: '',
      class: '',
      section: '',
      status: '',
    });
  };

  const handlePageSizeChange = (newSizeVal) => {
    setPageSize(Number(newSizeVal));
    setCurrentPage(1);
  };

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  // Row selection
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(students.map((s) => s.student_id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Export all matching students in the current Academic Report to Excel (.xlsx)
  const handleExportExcel = async () => {
    if (!optionsReady || exporting) return;
    try {
      setExporting(true);
      const { resolvedBranchId } = resolveBranchContext();
      const res = await getAcademicReportApi({
        ...(filters.academicYear ? { academicYearId: filters.academicYear } : {}),
        ...(filters.shift ? { shiftId: filters.shift } : {}),
        ...(filters.class ? { classId: filters.class } : {}),
        ...(filters.section ? { sectionId: filters.section } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
        ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        page: 1,
        limit: Math.max(totalRecords || 0, 1000),
      });

      const exportRows = res?.data?.students || [];
      if (exportRows.length === 0) {
        toast.info('No student records to export.');
        return;
      }

      exportAcademicReportToExcel({
        summary: res?.data?.summary || summary || {},
        students: exportRows,
        searchTerm: searchTerm.trim(),
      });
      toast.success(`Exported ${exportRows.length} student record(s) to Excel.`);
    } catch (err) {
      console.error('Error exporting academic report to Excel:', err);
      toast.error('Failed to export academic report to Excel.');
    } finally {
      setExporting(false);
    }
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

  const selectedStatusOption = useMemo(
    () => STATUS_OPTIONS.find((o) => o.value === String(filters.status)) || STATUS_OPTIONS[0],
    [filters.status]
  );

  const hasCustomFilters = Boolean(
    filters.shift ||
      filters.class ||
      filters.section ||
      filters.status ||
      searchTerm.trim() ||
      filters.academicYear !== defaultAcademicYear
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Academic Report</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                Academic Report
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Button
            variant="success"
            size="sm"
            onClick={handleExportExcel}
            disabled={exporting || loading || optionsLoading || !optionsReady || totalRecords === 0}
          >
            {exporting ? (
              <>
                <Spinner animation="border" size="sm" className="me-1" /> Exporting...
              </>
            ) : (
              <>
                <i className="ti ti-file-type-xls me-1"></i> Export to Excel
              </>
            )}
          </Button>
        </Col>
      </Row>

      {/* Dynamic Filter Section (Auto-Fetches on Change) */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            {/* Academic Year */}
            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="academic_report_year">
                <Form.Label className="fw-semibold mb-1">Academic Year</Form.Label>
                <AppSelect
                  inputId="academic_report_year"
                  options={academicYearOptions}
                  value={selectedAcademicYearOption}
                  onChange={(opt) => handleAcademicYearChange(opt ? opt.value : '')}
                  placeholder="All Years"
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading}
                  isClearable
                />
              </Form.Group>
            </Col>

            {/* Shift */}
            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="academic_report_shift">
                <Form.Label className="fw-semibold mb-1">Shift</Form.Label>
                <AppSelect
                  inputId="academic_report_shift"
                  options={shiftOptions}
                  value={selectedShiftOption}
                  onChange={(opt) => handleShiftChange(opt ? opt.value : '')}
                  placeholder="All Shifts"
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading}
                  isClearable
                />
              </Form.Group>
            </Col>

            {/* Class */}
            <Col xs={12} sm={6} md={4} lg={3}>
              <Form.Group controlId="academic_report_class">
                <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                <AppSelect
                  inputId="academic_report_class"
                  options={classOptions}
                  value={selectedClassOption}
                  onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                  placeholder="All Classes"
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading || availableClasses.length === 0}
                  isClearable
                />
              </Form.Group>
            </Col>

            {/* Section */}
            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="academic_report_section">
                <Form.Label className="fw-semibold mb-1">Section</Form.Label>
                <AppSelect
                  inputId="academic_report_section"
                  options={sectionOptions}
                  value={selectedSectionOption}
                  onChange={(opt) => handleSectionChange(opt ? opt.value : '')}
                  placeholder={filters.class ? 'All Sections' : 'Select Class first'}
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading || !filters.class || availableSections.length === 0}
                  isClearable
                />
              </Form.Group>
            </Col>

            {/* Status */}
            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="academic_report_status">
                <Form.Label className="fw-semibold mb-1">Status</Form.Label>
                <AppSelect
                  inputId="academic_report_status"
                  options={STATUS_OPTIONS}
                  value={selectedStatusOption}
                  onChange={(opt) => handleStatusChange(opt ? opt.value : '')}
                  placeholder="All Statuses"
                  isDisabled={optionsLoading}
                />
              </Form.Group>
            </Col>

            {/* Reset Button */}
            <Col xs={12} sm={6} md={4} lg={1}>
              <Button
                variant="outline-secondary"
                type="button"
                className="w-100"
                title="Reset Filters"
                aria-label="Reset Filters"
                onClick={handleResetFilters}
                disabled={optionsLoading || !hasCustomFilters}
              >
                <i className="ti ti-refresh"></i>
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Report Table Section */}
      {optionsLoading ? (
        <Card className="shadow-sm mb-4">
          <Card.Body className="p-5 text-center">
            <Spinner animation="border" variant="primary" className="mb-3" />
            <p className="text-muted mb-0">Loading academic report...</p>
          </Card.Body>
        </Card>
      ) : (
        <Row>
          <Col id="academicReportTableBody" xs={12}>
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col xs="auto" className="d-flex align-items-center gap-2">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Students
                    </Card.Title>
                    
                  </Col>
                  <Col xs={12} sm={6} md={4} lg={3}>
                    <InputGroup size="sm">
                      <InputGroup.Text className="bg-white">
                        <i className="ti ti-search text-muted"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="search"
                        placeholder="Search student or parent..."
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
                          id="select-all-academic-report"
                          aria-label="Select all students"
                          className="d-flex justify-content-center m-0"
                          checked={
                            students.length > 0 &&
                            students.every((s) => selectedIds.includes(s.student_id))
                          }
                          onChange={handleSelectAll}
                        />
                      </th>
                      <th className="text-center" style={{ width: '75px' }}>
                        Sl No.
                      </th>
                      <th className="text-center" style={{ width: '150px' }}>
                        Admission No.
                      </th>
                      <th className="text-center" style={{ width: '100px' }}>
                        Roll No.
                      </th>
                      <th style={{ minWidth: '220px' }}>Name</th>
                      <th className="text-center" style={{ width: '100px' }}>
                        Class
                      </th>
                      <th className="text-center" style={{ width: '95px' }}>
                        Section
                      </th>
                      <th className="text-center" style={{ width: '90px' }}>
                        Gender
                      </th>
                      <th style={{ minWidth: '180px' }}>Parent Name</th>
                      <th className="text-center" style={{ minWidth: '140px' }}>
                        Phone
                      </th>
                      <th className="text-center" style={{ minWidth: '180px' }}>
                        Email
                      </th>
                      <th className="text-center" style={{ width: '130px' }}>
                        Admission Date
                      </th>
                      <th className="text-center" style={{ width: '120px' }}>
                        DOB
                      </th>
                      <th className="text-center" style={{ width: '110px' }}>
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={14} className="text-center py-5 text-muted">
                          <Spinner
                            animation="border"
                            size="sm"
                            variant="primary"
                            className="me-2"
                          />
                          Loading academic report data...
                        </td>
                      </tr>
                    ) : students.length === 0 ? (
                      <tr>
                        <td colSpan={14} className="text-center py-4">
                          <NoData
                            title="No Students Found"
                            message="No students match the selected filters."
                            imageHeight={100}
                            py={2}
                          />
                        </td>
                      </tr>
                    ) : (
                      students.map((student, idx) => {
                        const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                        const isSelected = selectedIds.includes(student.student_id);
                        const statusMeta = getStudentStatusMeta(student.status);

                        return (
                          <tr
                            key={`academic-report-student-${student.student_id || 'row'}-${idx}`}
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
                            <td className="text-center text-dark">
                              {student.class_name || '—'}
                            </td>
                            <td className="text-center text-dark">
                              {student.section_name || '—'}
                            </td>
                            <td className="text-center text-dark">
                              {student.gender || '—'}
                            </td>
                            <td>
                              <div>
                                <div className="text-dark fw-medium">
                                  {student.parent_name || '—'}
                                </div>
                                {student.parent_phone && (
                                  <small className="text-muted">{student.parent_phone}</small>
                                )}
                              </div>
                            </td>
                            <td className="text-center text-dark">
                              {student.phone || '—'}
                            </td>
                            <td className="text-center text-dark">
                              {student.email || '—'}
                            </td>
                            <td className="text-center text-dark">
                              {formatDate(student.admission_date)}
                            </td>
                            <td className="text-center text-dark">
                              {formatDate(student.date_of_birth)}
                            </td>
                            <td className="text-center">
                              <Badge
                                bg={statusMeta.bg}
                                text={statusMeta.text}
                                className="d-inline-flex align-items-center gap-1"
                              >
                                <i
                                  className="ti ti-circle-filled"
                                  style={{ fontSize: '0.45rem' }}
                                ></i>
                                {statusMeta.label}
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
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default AcademicReport;
