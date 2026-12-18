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
  getExamReportOptionsApi,
  getExamReportApi,
} from '../../../api/adminReport.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';
import { exportExamReportToExcel } from '../../../utils/excelExport.util';

const RESULT_STATUS_OPTIONS = [
  { value: '', label: 'All Results' },
  { value: '1', label: 'Pass' },
  { value: '2', label: 'Fail' },
  { value: '0', label: 'Pending' },
];

const getResultBadgeMeta = (code) => {
  const num = Number(code);
  if (num === 1) return { label: 'Pass', bg: 'success-subtle', text: 'success' };
  if (num === 2) return { label: 'Fail', bg: 'danger-subtle', text: 'danger' };
  return { label: 'Pending', bg: 'warning-subtle', text: 'warning' };
};

const ExamReport = () => {
  const { user } = useSelector((state) => state.auth || {});

  const [options, setOptions] = useState({
    academicYears: [],
    exams: [],
    classes: [],
    sections: [],
  });
  const [defaultAcademicYear, setDefaultAcademicYear] = useState('');
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsReady, setOptionsReady] = useState(false);
  const [branchVersion, setBranchVersion] = useState(0);

  const [filters, setFilters] = useState({
    academicYear: '',
    examId: '',
    classId: '',
    sectionId: '',
    resultStatus: '',
  });

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({
    totalAppeared: 0,
    passedCount: 0,
    failedCount: 0,
    pendingCount: 0,
    passPercentage: 0,
    averagePercentage: 0,
    highestPercentage: 0,
    lowestPercentage: 0,
  });
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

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

  const fetchOptions = useCallback(async () => {
    const reqId = ++optionsReqIdRef.current;
    try {
      setOptionsLoading(true);
      setOptionsReady(false);
      const { resolvedSchoolId, resolvedBranchId } = resolveBranchContext();
      const res = await getExamReportOptionsApi({
        ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
        ...(resolvedSchoolId ? { school_id: Number(resolvedSchoolId) } : {}),
      });
      if (reqId !== optionsReqIdRef.current) return;

      if (res?.data) {
        const years = (res.data.academicYears || []).filter((y) => {
          if (resolvedSchoolId && y.school_id != null && Number(y.school_id) !== Number(resolvedSchoolId)) {
            return false;
          }
          if (resolvedBranchId && y.branch_id != null && Number(y.branch_id) !== Number(resolvedBranchId)) {
            return false;
          }
          return true;
        });

        setOptions({
          academicYears: years,
          exams: res.data.exams || [],
          classes: res.data.classes || [],
          sections: res.data.sections || [],
        });

        const currentYear = years.find(
          (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
        );
        const initialYear = currentYear
          ? String(currentYear.id)
          : years.length > 0
          ? String(years[0].id)
          : '';

        setDefaultAcademicYear(initialYear);
        setFilters({
          academicYear: initialYear,
          examId: '',
          classId: '',
          sectionId: '',
          resultStatus: '',
        });
        setSearchTerm('');
        setDebouncedSearch('');
        setCurrentPage(1);
        setBranchVersion((v) => v + 1);
        setOptionsReady(true);
      }
    } catch (err) {
      if (reqId !== optionsReqIdRef.current) return;
      console.error('Error loading exam report options:', err);
      toast.error('Failed to load filter options.');
    } finally {
      if (reqId === optionsReqIdRef.current) {
        setOptionsLoading(false);
      }
    }
  }, [resolveBranchContext]);

  useEffect(() => {
    fetchOptions();
    const handleBranchChange = () => fetchOptions();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [fetchOptions]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (!optionsReady) return;
    const reqId = ++reportReqIdRef.current;

    const loadReport = async () => {
      try {
        setLoading(true);
        const { resolvedBranchId } = resolveBranchContext();
        const res = await getExamReportApi({
          ...(filters.academicYear ? { academicYearId: filters.academicYear } : {}),
          ...(filters.examId ? { examId: filters.examId } : {}),
          ...(filters.classId ? { classId: filters.classId } : {}),
          ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
          ...(filters.resultStatus !== '' ? { resultStatus: filters.resultStatus } : {}),
          ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          page: currentPage,
          limit: pageSize,
        });

        if (reqId !== reportReqIdRef.current) return;

        if (res?.data) {
          setRecords(res.data.records || []);
          if (res.data.summary) setSummary(res.data.summary);
          setTotalRecords(res.data.pagination?.total || 0);
          setTotalPages(res.data.pagination?.totalPages || 1);
        }
      } catch (err) {
        if (reqId !== reportReqIdRef.current) return;
        console.error('Error fetching exam report:', err);
        toast.error('Failed to load exam result report.');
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
    filters.examId,
    filters.classId,
    filters.sectionId,
    filters.resultStatus,
    debouncedSearch,
    currentPage,
    pageSize,
    resolveBranchContext,
  ]);

  const availableExams = useMemo(() => {
    if (!filters.academicYear) return options.exams;
    return options.exams.filter(
      (e) => !e.academic_year_id || String(e.academic_year_id) === String(filters.academicYear)
    );
  }, [options.exams, filters.academicYear]);

  const availableSections = useMemo(() => {
    if (!filters.classId) return [];
    return options.sections.filter((s) => String(s.class_id) === String(filters.classId));
  }, [options.sections, filters.classId]);

  const academicYearOptions = useMemo(
    () => options.academicYears.map((y) => ({ value: String(y.id), label: y.label })),
    [options.academicYears]
  );
  const examOptions = useMemo(
    () => availableExams.map((e) => ({ value: String(e.id), label: e.exam_name })),
    [availableExams]
  );
  const classOptions = useMemo(
    () => options.classes.map((c) => ({ value: String(c.id), label: c.class_name })),
    [options.classes]
  );
  const sectionOptions = useMemo(
    () => availableSections.map((s) => ({ value: String(s.id), label: s.section_name })),
    [availableSections]
  );

  const selectedExamOption = useMemo(
    () => examOptions.find((o) => o.value === String(filters.examId)) || null,
    [examOptions, filters.examId]
  );

  const handleResetFilters = () => {
    setCurrentPage(1);
    setSearchTerm('');
    setDebouncedSearch('');
    setFilters({
      academicYear: defaultAcademicYear,
      examId: '',
      classId: '',
      sectionId: '',
      resultStatus: '',
    });
  };

  const handleExportExcel = async () => {
    if (!optionsReady || exporting) return;
    try {
      setExporting(true);
      const { resolvedBranchId } = resolveBranchContext();
      const res = await getExamReportApi({
        ...(filters.academicYear ? { academicYearId: filters.academicYear } : {}),
        ...(filters.examId ? { examId: filters.examId } : {}),
        ...(filters.classId ? { classId: filters.classId } : {}),
        ...(filters.sectionId ? { sectionId: filters.sectionId } : {}),
        ...(filters.resultStatus !== '' ? { resultStatus: filters.resultStatus } : {}),
        ...(resolvedBranchId ? { branch_id: Number(resolvedBranchId) } : {}),
        ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        page: 1,
        limit: Math.max(totalRecords || 0, 1000),
      });

      const exportRows = res?.data?.records || [];
      if (exportRows.length === 0) {
        toast.info('No exam result records to export.');
        return;
      }

      exportExamReportToExcel({
        summary: res?.data?.summary || summary,
        records: exportRows,
        filters: {
          ...filters,
          examLabel: selectedExamOption?.label || '',
        },
      });
      toast.success(`Exported ${exportRows.length} exam result record(s) to Excel.`);
    } catch (err) {
      console.error('Error exporting exam report:', err);
      toast.error('Failed to export exam result report.');
    } finally {
      setExporting(false);
    }
  };

  const hasCustomFilters = Boolean(
    filters.examId ||
      filters.classId ||
      filters.sectionId ||
      filters.resultStatus !== '' ||
      searchTerm.trim() ||
      filters.academicYear !== defaultAcademicYear
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Exam Result Report</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                Exam Report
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

      {/* Dynamic Auto-Fetching Filters */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="exam_report_year">
                <Form.Label className="fw-semibold mb-1">Academic Year</Form.Label>
                <AppSelect
                  inputId="exam_report_year"
                  options={academicYearOptions}
                  value={
                    academicYearOptions.find((o) => o.value === String(filters.academicYear)) ||
                    null
                  }
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({
                      ...prev,
                      academicYear: opt ? opt.value : '',
                      examId: '',
                    }));
                  }}
                  placeholder="All Years"
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={3}>
              <Form.Group controlId="exam_report_exam">
                <Form.Label className="fw-semibold mb-1">Exam</Form.Label>
                <AppSelect
                  inputId="exam_report_exam"
                  options={examOptions}
                  value={selectedExamOption}
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, examId: opt ? opt.value : '' }));
                  }}
                  placeholder="All Exams"
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading || examOptions.length === 0}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="exam_report_class">
                <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                <AppSelect
                  inputId="exam_report_class"
                  options={classOptions}
                  value={classOptions.find((o) => o.value === String(filters.classId)) || null}
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({
                      ...prev,
                      classId: opt ? opt.value : '',
                      sectionId: '',
                    }));
                  }}
                  placeholder="All Classes"
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading || classOptions.length === 0}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="exam_report_section">
                <Form.Label className="fw-semibold mb-1">Section</Form.Label>
                <AppSelect
                  inputId="exam_report_section"
                  options={sectionOptions}
                  value={
                    sectionOptions.find((o) => o.value === String(filters.sectionId)) || null
                  }
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, sectionId: opt ? opt.value : '' }));
                  }}
                  placeholder={filters.classId ? 'All Sections' : 'Select Class'}
                  isLoading={optionsLoading}
                  isDisabled={optionsLoading || !filters.classId || sectionOptions.length === 0}
                  isClearable
                />
              </Form.Group>
            </Col>

            <Col xs={12} sm={6} md={4} lg={2}>
              <Form.Group controlId="exam_report_result_status">
                <Form.Label className="fw-semibold mb-1">Result</Form.Label>
                <AppSelect
                  inputId="exam_report_result_status"
                  options={RESULT_STATUS_OPTIONS}
                  value={
                    RESULT_STATUS_OPTIONS.find((o) => o.value === String(filters.resultStatus)) ||
                    RESULT_STATUS_OPTIONS[0]
                  }
                  onChange={(opt) => {
                    setCurrentPage(1);
                    setFilters((prev) => ({ ...prev, resultStatus: opt ? opt.value : '' }));
                  }}
                  placeholder="All Results"
                />
              </Form.Group>
            </Col>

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

      {/* Results Table */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto" className="d-flex align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Student Results
              </Card.Title>
            </Col>
            <Col xs={12} sm={6} md={4} lg={3}>
              <InputGroup size="sm">
                <InputGroup.Text className="bg-white">
                  <i className="ti ti-search text-muted"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search student, admission or grade..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle text-nowrap mb-0">
            <thead className="table-light">
              <tr>
                <th className="text-center" style={{ width: '70px' }}>Rank</th>
                <th className="text-center">Admission No.</th>
                <th className="text-center">Roll No.</th>
                <th style={{ minWidth: '210px' }}>Student</th>
                <th>Exam</th>
                <th className="text-center">Class / Section</th>
                <th className="text-center">Marks</th>
                <th className="text-center">Percentage</th>
                <th className="text-center">Grade</th>
                <th className="text-center">Result</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading exam results...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-4">
                    <NoData
                      title="No Exam Results Found"
                      message="No exam results match the selected filters."
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const badgeMeta = getResultBadgeMeta(rec.result_status);
                  return (
                    <tr key={`exam-res-${rec.id}`}>
                      <td className="text-center fw-bold text-dark">#{rec.rank}</td>
                      <td className="text-center fw-medium text-dark">
                        {rec.admission_number || '—'}
                      </td>
                      <td className="text-center text-dark">{rec.roll_number || '—'}</td>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <Avatar
                            src={rec.student_picture}
                            name={rec.student_name}
                            size={32}
                            rounded
                          />
                          <Link
                            to={`/admin/students/${encodeParam(rec.student_id)}`}
                            className="fw-semibold text-dark text-decoration-none"
                          >
                            {rec.student_name}
                          </Link>
                        </div>
                      </td>
                      <td className="text-dark">{rec.exam_name}</td>
                      <td className="text-center text-dark">
                        {rec.class_name
                          ? `${rec.class_name}${rec.section_name ? ` - ${rec.section_name}` : ''}`
                          : '—'}
                      </td>
                      <td className="text-center fw-semibold text-dark">
                        {rec.total_marks} / {rec.max_marks}
                      </td>
                      <td className="text-center fw-bold text-primary">
                        {rec.percentage.toFixed(2)}%
                      </td>
                      <td className="text-center">
                        <Badge bg="light" text="dark" className="border">
                          {rec.grade_name || '—'}
                        </Badge>
                      </td>
                      <td className="text-center">
                        <Badge
                          bg={badgeMeta.bg}
                          text={badgeMeta.text}
                          className="d-inline-flex align-items-center gap-1"
                        >
                          <i
                            className="ti ti-circle-filled"
                            style={{ fontSize: '0.45rem' }}
                          ></i>
                          {badgeMeta.label}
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
          onPageChange={setCurrentPage}
          onLimitChange={(sz) => {
            setPageSize(Number(sz));
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 25, 50, 100]}
          itemLabel="results"
          loading={loading}
        />
      </Card>
    </div>
  );
};

export default ExamReport;
