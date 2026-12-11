import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
  Table,
} from 'react-bootstrap';
import {
  getPromotionReportOptionsApi,
  getPromotionReportApi,
} from '../../../api/adminReport.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';

const PROMOTION_STATUS_OPTIONS = [
  { value: 'all', label: 'All (Promoted & Graduated)' },
  { value: '3', label: 'Promoted' },
  { value: '5', label: 'Graduated' },
];

const formatDate = (dateStr) => {
  if (!dateStr || String(dateStr).startsWith('0000')) return '—';
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(dateStr);
  }
};

const escapeCsvCell = (value) => {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const PromotionReport = () => {
  const { user } = useSelector((state) => state.auth || {});

  const isSuperAdmin = Boolean(
    user?.isSuperAdmin ||
      Number(user?.admin_type) === 1 ||
      Number(user?.adminType) === 1 ||
      user?.roleName === 'Super Admin' ||
      user?.role_name === 'Super Admin'
  );

  // Filter options from backend
  const [options, setOptions] = useState({
    academicYears: [],
    classes: [],
    sections: [],
  });

  // Selected filter values
  const [filters, setFilters] = useState({
    academicYear: '',
    classId: '',
    sectionId: '',
    promotionStatus: 'all',
  });

  // Default current academic year id (for Reset)
  const [defaultAcademicYearId, setDefaultAcademicYearId] = useState('');

  // Active submitted query params
  const [activeParams, setActiveParams] = useState(null);

  // Report data state
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Pagination & Search
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');

  const latestRequestRef = useRef(0);
  const searchTimeoutRef = useRef(null);

  // Resolve branch context strictly aligned with logged-in user
  const resolveBranchContext = useCallback(() => {
    const resolvedSchoolId = Number(user?.schoolId || user?.school_id) || null;
    if (!isSuperAdmin) {
      const assignedBranch = Number(user?.branchId || user?.branch_id) || null;
      return { resolvedSchoolId, resolvedBranchId: assignedBranch };
    }
    const activeBranchId =
      typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
    const resolvedBranchId =
      activeBranchId && activeBranchId !== 'all'
        ? Number(activeBranchId) || null
        : Number(user?.branchId || user?.branch_id) || null;
    return { resolvedSchoolId, resolvedBranchId };
  }, [isSuperAdmin, user?.schoolId, user?.school_id, user?.branchId, user?.branch_id]);

  // Fetch report data
  const fetchReport = useCallback(
    async (params, page = 1, limit = 10, search = '') => {
      if (!params) return;
      const reqId = ++latestRequestRef.current;
      try {
        setLoading(true);
        const { resolvedBranchId } = resolveBranchContext();
        const queryParams = {
          ...(params.academicYearId ? { academicYearId: params.academicYearId } : {}),
          ...(params.classId ? { classId: params.classId } : {}),
          ...(params.sectionId ? { sectionId: params.sectionId } : {}),
          promotionStatus: params.promotionStatus || 'all',
          ...(resolvedBranchId ? { branch_id: resolvedBranchId } : {}),
          page,
          limit,
          ...(search && search.trim() ? { search: search.trim() } : {}),
        };

        const res = await getPromotionReportApi(queryParams);
        if (reqId !== latestRequestRef.current) return;

        if (res && res.data) {
          setStudents(res.data.students || []);
          setSummary(res.data.summary || null);
          setTotalRecords(res.data.pagination?.total || 0);
          setTotalPages(res.data.pagination?.totalPages || 1);
          setCurrentPage(res.data.pagination?.page || page);
        }
      } catch (err) {
        if (reqId !== latestRequestRef.current) return;
        console.error('Error fetching promotion report:', err);
        toast.error(err?.userFriendlyMessage || 'Failed to load promotion report data.');
      } finally {
        if (reqId === latestRequestRef.current) {
          setLoading(false);
        }
      }
    },
    [resolveBranchContext]
  );

  // Load filter options & initial report on mount and on branch switch
  const fetchOptionsAndInitialReport = useCallback(async () => {
    try {
      setOptionsLoading(true);
      const { resolvedSchoolId, resolvedBranchId } = resolveBranchContext();

      const branchParams = {
        ...(resolvedBranchId ? { branch_id: resolvedBranchId } : {}),
      };

      const res = await getPromotionReportOptionsApi(branchParams);
      if (res && res.data) {
        const filteredAcademicYears = (res.data.academicYears || []).filter((y) => {
          if (resolvedSchoolId && y.school_id != null && Number(y.school_id) !== resolvedSchoolId) {
            return false;
          }
          if (resolvedBranchId && y.branch_id != null && Number(y.branch_id) !== resolvedBranchId) {
            return false;
          }
          return true;
        });

        const filteredClasses = (res.data.classes || []).filter((c) => {
          if (resolvedSchoolId && c.school_id != null && Number(c.school_id) !== resolvedSchoolId) {
            return false;
          }
          if (resolvedBranchId && c.branch_id != null && Number(c.branch_id) !== resolvedBranchId) {
            return false;
          }
          return true;
        });

        const filteredSections = (res.data.sections || []).filter((sec) => {
          if (resolvedSchoolId && sec.school_id != null && Number(sec.school_id) !== resolvedSchoolId) {
            return false;
          }
          if (resolvedBranchId && sec.branch_id != null && Number(sec.branch_id) !== resolvedBranchId) {
            return false;
          }
          return true;
        });

        setOptions({
          academicYears: filteredAcademicYears,
          classes: filteredClasses,
          sections: filteredSections,
        });

        const currentYear = filteredAcademicYears.find(
          (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
        );
        const initialYearId = currentYear
          ? String(currentYear.id)
          : filteredAcademicYears.length > 0
          ? String(filteredAcademicYears[0].id)
          : '';

        setDefaultAcademicYearId(initialYearId);
        setSearchTerm('');
        setCurrentPage(1);

        const initialFilters = {
          academicYear: initialYearId,
          classId: '',
          sectionId: '',
          promotionStatus: 'all',
        };
        setFilters(initialFilters);

        const initialParams = {
          academicYearId: initialYearId,
          classId: '',
          sectionId: '',
          promotionStatus: 'all',
        };
        setActiveParams(initialParams);
        fetchReport(initialParams, 1, pageSize, '');
      }
    } catch (err) {
      console.error('Error fetching promotion report options:', err);
      toast.error('Failed to load filter options.');
    } finally {
      setOptionsLoading(false);
    }
  }, [resolveBranchContext, fetchReport, pageSize]);

  useEffect(() => {
    fetchOptionsAndInitialReport();

    const handleBranchChange = () => {
      fetchOptionsAndInitialReport();
    };

    window.addEventListener('branch_changed', handleBranchChange);
    return () => {
      window.removeEventListener('branch_changed', handleBranchChange);
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [fetchOptionsAndInitialReport]);

  // Sections dynamically filtered by selected Class
  const availableSections = useMemo(() => {
    if (!filters.classId) return [];
    return options.sections.filter((sec) => String(sec.class_id) === String(filters.classId));
  }, [options.sections, filters.classId]);

  const handleClassChange = (classVal) => {
    setFilters((prev) => ({
      ...prev,
      classId: classVal,
      sectionId: '',
    }));
  };

  // Submit filters
  const handleShowReport = (e) => {
    if (e) e.preventDefault();
    setCurrentPage(1);
    const params = {
      academicYearId: filters.academicYear,
      classId: filters.classId,
      sectionId: filters.sectionId,
      promotionStatus: filters.promotionStatus || 'all',
    };
    setActiveParams(params);
    fetchReport(params, 1, pageSize, searchTerm);
  };

  // Reset filters back to defaults
  const handleResetFilters = () => {
    const resetFilters = {
      academicYear: defaultAcademicYearId,
      classId: '',
      sectionId: '',
      promotionStatus: 'all',
    };
    setFilters(resetFilters);
    setSearchTerm('');
    setCurrentPage(1);
    const params = {
      academicYearId: defaultAcademicYearId,
      classId: '',
      sectionId: '',
      promotionStatus: 'all',
    };
    setActiveParams(params);
    fetchReport(params, 1, pageSize, '');
  };

  // Pagination & Search handlers
  const handlePageSizeChange = (newSizeVal) => {
    const newSize = Number(newSizeVal);
    setPageSize(newSize);
    setCurrentPage(1);
    if (activeParams) {
      fetchReport(activeParams, 1, newSize, searchTerm);
    }
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
    if (activeParams) {
      fetchReport(activeParams, page, pageSize, searchTerm);
    }
  };

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchTerm(val);
    setCurrentPage(1);
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      if (activeParams) {
        fetchReport(activeParams, 1, pageSize, val);
      }
    }, 300);
  };

  // Export filtered records to CSV
  const handleExportCsv = async () => {
    if (!activeParams) return;
    try {
      setExporting(true);
      const { resolvedBranchId } = resolveBranchContext();
      const res = await getPromotionReportApi({
        ...(activeParams.academicYearId ? { academicYearId: activeParams.academicYearId } : {}),
        ...(activeParams.classId ? { classId: activeParams.classId } : {}),
        ...(activeParams.sectionId ? { sectionId: activeParams.sectionId } : {}),
        promotionStatus: activeParams.promotionStatus || 'all',
        ...(resolvedBranchId ? { branch_id: resolvedBranchId } : {}),
        ...(searchTerm && searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        page: 1,
        limit: 500,
      });

      const exportRows = res?.data?.students || [];
      if (exportRows.length === 0) {
        toast.info('No student records to export.');
        return;
      }

      const headers = [
        'Sl No.',
        'Admission No.',
        'Roll No.',
        'Student Name',
        'Academic Year',
        'Class',
        'Section',
        'Gender',
        'Parent Name',
        'Parent Phone',
        'Student Phone',
        'Email',
        'Promotion Status',
        'Promoted To',
        'Action Date',
      ];

      const lines = [headers.map(escapeCsvCell).join(',')];
      exportRows.forEach((st, idx) => {
        const isGraduated = Number(st.status) === 5;
        let transitionText = '—';
        if (isGraduated) {
          transitionText = st.promoted_to_academic_year
            ? `Graduated (${st.promoted_to_academic_year})`
            : 'Graduated (Alumni)';
        } else if (st.promoted_to_class_name) {
          const secPart = st.promoted_to_section_name ? ` - ${st.promoted_to_section_name}` : '';
          const yrPart = st.promoted_to_academic_year ? ` (${st.promoted_to_academic_year})` : '';
          const actionNote = Number(st.promotion_action) === 2 ? ' [Detained]' : '';
          transitionText = `Class ${st.promoted_to_class_name}${secPart}${yrPart}${actionNote}`;
        }

        lines.push(
          [
            idx + 1,
            st.admission_number || '',
            st.roll_number || '',
            st.full_name || '',
            st.academic_year_name || '',
            st.class_name || '',
            st.section_name || '',
            st.gender || '',
            st.parent_name || '',
            st.parent_phone || '',
            st.phone || '',
            st.email || '',
            isGraduated ? 'Graduated' : 'Promoted',
            transitionText,
            formatDate(st.promoted_at),
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });

      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Promotion_Graduation_Report_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error exporting promotion report:', err);
      toast.error('Failed to export report.');
    } finally {
      setExporting(false);
    }
  };

  // AppSelect options
  const academicYearOptions = useMemo(
    () => options.academicYears.map((y) => ({ value: String(y.id), label: y.label })),
    [options.academicYears]
  );

  const classOptions = useMemo(
    () => options.classes.map((c) => ({ value: String(c.id), label: c.class_name })),
    [options.classes]
  );

  const sectionOptions = useMemo(
    () => availableSections.map((sec) => ({ value: String(sec.id), label: sec.section_name })),
    [availableSections]
  );

  const selectedAcademicYearOption = useMemo(
    () => academicYearOptions.find((o) => o.value === String(filters.academicYear)) || null,
    [academicYearOptions, filters.academicYear]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => o.value === String(filters.classId)) || null,
    [classOptions, filters.classId]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((o) => o.value === String(filters.sectionId)) || null,
    [sectionOptions, filters.sectionId]
  );

  const selectedPromotionStatusOption = useMemo(
    () =>
      PROMOTION_STATUS_OPTIONS.find((o) => o.value === String(filters.promotionStatus)) ||
      PROMOTION_STATUS_OPTIONS[0],
    [filters.promotionStatus]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Promotion &amp; Graduation Report</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Report</li>
              <li className="breadcrumb-item active" aria-current="page">
                Promotion Report
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Button
            variant="outline-success"
            size="sm"
            onClick={handleExportCsv}
            disabled={exporting || loading || totalRecords === 0}
          >
            {exporting ? (
              <>
                <Spinner animation="border" size="sm" className="me-1" /> Exporting...
              </>
            ) : (
              <>
                <i className="ti ti-file-export me-1"></i> Export CSV
              </>
            )}
          </Button>
        </Col>
      </Row>

      {/* Filter Section */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleShowReport}>
            <Row className="g-3 align-items-end">
              {/* Academic Year */}
              <Col xs={12} sm={6} md={4} lg={3}>
                <Form.Group controlId="promo_academic_year">
                  <Form.Label className="fw-semibold mb-1">Academic Year</Form.Label>
                  <AppSelect
                    inputId="promo_academic_year"
                    options={academicYearOptions}
                    value={selectedAcademicYearOption}
                    onChange={(opt) =>
                      setFilters((prev) => ({
                        ...prev,
                        academicYear: opt ? opt.value : '',
                      }))
                    }
                    placeholder="All Academic Years"
                    isLoading={optionsLoading}
                    isDisabled={optionsLoading}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Class */}
              <Col xs={12} sm={6} md={4} lg={2}>
                <Form.Group controlId="promo_class">
                  <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                  <AppSelect
                    inputId="promo_class"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    placeholder="All Classes"
                    isLoading={optionsLoading}
                    isDisabled={optionsLoading || classOptions.length === 0}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Section */}
              <Col xs={12} sm={6} md={4} lg={2}>
                <Form.Group controlId="promo_section">
                  <Form.Label className="fw-semibold mb-1">Section</Form.Label>
                  <AppSelect
                    inputId="promo_section"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={(opt) =>
                      setFilters((prev) => ({
                        ...prev,
                        sectionId: opt ? opt.value : '',
                      }))
                    }
                    placeholder={filters.classId ? 'All Sections' : 'Select Class first'}
                    isLoading={optionsLoading}
                    isDisabled={optionsLoading || !filters.classId || availableSections.length === 0}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Promotion Status */}
              <Col xs={12} sm={6} md={4} lg={3}>
                <Form.Group controlId="promo_status">
                  <Form.Label className="fw-semibold mb-1">Promotion Status</Form.Label>
                  <AppSelect
                    inputId="promo_status"
                    options={PROMOTION_STATUS_OPTIONS}
                    value={selectedPromotionStatusOption}
                    onChange={(opt) =>
                      setFilters((prev) => ({
                        ...prev,
                        promotionStatus: opt ? opt.value : 'all',
                      }))
                    }
                    placeholder="All (Promoted & Graduated)"
                    isDisabled={optionsLoading}
                    isClearable={false}
                  />
                </Form.Group>
              </Col>

              {/* Submit & Reset Buttons */}
              <Col xs={12} sm={6} md={4} lg={2}>
                <div className="d-flex gap-2">
                  <Button
                    variant="primary"
                    type="submit"
                    className="flex-grow-1"
                    disabled={loading || optionsLoading}
                  >
                    {loading ? (
                      <>
                        <Spinner animation="border" size="sm" className="me-1" /> Loading...
                      </>
                    ) : (
                      'Show Report'
                    )}
                  </Button>
                  <Button
                    variant="outline-secondary"
                    type="button"
                    title="Reset Filters"
                    aria-label="Reset Filters"
                    onClick={handleResetFilters}
                    disabled={loading || optionsLoading}
                  >
                    <i className="ti ti-refresh"></i>
                  </Button>
                </div>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Report Content */}
      {optionsLoading ? (
        <Card className="shadow-sm mb-4">
          <Card.Body className="p-5 text-center">
            <Spinner animation="border" variant="primary" className="mb-3" />
            <p className="text-muted mb-0">Loading promotion report...</p>
          </Card.Body>
        </Card>
      ) : (
        <Row>
          <Col xs={12}>
            {/* Summary Card */}
            {summary && (
              <Card className="shadow-sm mb-4">
                <Card.Body>
                  <dl className="row mb-0 g-2">
                    <dt className="col-6 col-sm-4 col-md-2 fw-medium text-dark mb-2">
                      Academic Year
                    </dt>
                    <dd className="col-6 col-sm-8 col-md-4 text-dark mb-2">
                      {summary.academicYear || 'All Academic Years'}
                    </dd>
                    <dt className="col-6 col-sm-4 col-md-2 fw-medium text-dark mb-2">
                      Promotion Status
                    </dt>
                    <dd className="col-6 col-sm-8 col-md-4 text-dark mb-2">
                      {summary.promotionStatus || 'All (Promoted & Graduated)'}
                    </dd>
                    <dt className="col-6 col-sm-4 col-md-2 fw-medium text-dark mb-2">Class</dt>
                    <dd className="col-6 col-sm-8 col-md-4 text-dark mb-2">
                      {summary.className || 'All Classes'}
                    </dd>
                    <dt className="col-6 col-sm-4 col-md-2 fw-medium text-dark mb-2">Section</dt>
                    <dd className="col-6 col-sm-8 col-md-4 text-dark mb-2">
                      {summary.sectionName || 'All Sections'}
                    </dd>
                    {summary.branchName && (
                      <>
                        <dt className="col-6 col-sm-4 col-md-2 fw-medium text-dark mb-2">
                          Branch
                        </dt>
                        <dd className="col-6 col-sm-8 col-md-4 text-dark mb-2">
                          {summary.branchName}
                        </dd>
                      </>
                    )}
                    <dt className="col-6 col-sm-4 col-md-2 fw-medium text-dark mb-0">
                      Total Students
                    </dt>
                    <dd className="col-6 col-sm-8 col-md-4 mb-0">
                      <div className="d-flex align-items-center flex-wrap gap-2">
                        <span className="fw-bold text-dark">{summary.totalStudents ?? 0}</span>
                        <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
                          Promoted: {summary.promotedCount ?? 0}
                        </Badge>
                        <Badge bg="info-subtle" text="info" className="border border-info-subtle">
                          Graduated: {summary.graduatedCount ?? 0}
                        </Badge>
                      </div>
                    </dd>
                  </dl>
                </Card.Body>
              </Card>
            )}

            {/* Students Table Card */}
            <Card className="shadow-sm mb-4">
              <Card.Header className="bg-white">
                <Row className="align-items-center justify-content-between g-2">
                  <Col xs="auto">
                    <Card.Title as="h5" className="mb-0 fw-bold">
                      Promoted &amp; Graduated Students
                    </Card.Title>
                  </Col>
                  <Col xs={12} sm={6} md={4} lg={3}>
                    <InputGroup>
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
                      <th className="text-center" style={{ width: '70px' }}>
                        Sl No.
                      </th>
                      <th className="text-center" style={{ width: '140px' }}>
                        Admission No.
                      </th>
                      <th className="text-center" style={{ width: '90px' }}>
                        Roll No.
                      </th>
                      <th style={{ minWidth: '210px' }}>Student Name</th>
                      <th className="text-center" style={{ width: '130px' }}>
                        Academic Year
                      </th>
                      <th className="text-center" style={{ width: '90px' }}>
                        Class
                      </th>
                      <th className="text-center" style={{ width: '90px' }}>
                        Section
                      </th>
                      <th className="text-center" style={{ width: '90px' }}>
                        Gender
                      </th>
                      <th style={{ minWidth: '170px' }}>Parent</th>
                      <th style={{ minWidth: '170px' }}>Contact</th>
                      <th className="text-center" style={{ width: '125px' }}>
                        Promotion Status
                      </th>
                      <th style={{ minWidth: '200px' }}>Promoted To / Details</th>
                      <th className="text-center" style={{ width: '125px' }}>
                        Action Date
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={13} className="text-center py-5 text-muted">
                          <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                          Loading promotion report data...
                        </td>
                      </tr>
                    ) : students.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="text-center py-4">
                          <NoData
                            title="No Records Found"
                            message="No promoted or graduated student records match the selected filters."
                            imageHeight={100}
                            py={2}
                          />
                        </td>
                      </tr>
                    ) : (
                      students.map((student, idx) => {
                        const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                        const statusCode = Number(student.status);
                        const isGraduated = statusCode === 5;
                        const isDetained = Number(student.promotion_action) === 2;

                        return (
                          <tr key={`promotion-report-student-${student.student_id || idx}`}>
                            <td className="text-center text-dark">{globalIdx}</td>
                            <td className="text-center text-dark fw-medium">
                              {student.admission_number || '—'}
                            </td>
                            <td className="text-center text-dark">{student.roll_number || '—'}</td>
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
                              {student.academic_year_name || '—'}
                            </td>
                            <td className="text-center text-dark">{student.class_name || '—'}</td>
                            <td className="text-center text-dark">{student.section_name || '—'}</td>
                            <td className="text-center text-dark">{student.gender || '—'}</td>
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
                            <td>
                              <div>
                                <div className="text-dark">{student.phone || '—'}</div>
                                {student.email && (
                                  <small className="text-muted">{student.email}</small>
                                )}
                              </div>
                            </td>
                            <td className="text-center">
                              <Badge
                                bg={isGraduated ? 'info-subtle' : 'primary-subtle'}
                                text={isGraduated ? 'info' : 'primary'}
                                className={`d-inline-flex align-items-center gap-1 border ${
                                  isGraduated ? 'border-info-subtle' : 'border-primary-subtle'
                                }`}
                              >
                                <i
                                  className="ti ti-circle-filled"
                                  style={{ fontSize: '0.45rem' }}
                                ></i>
                                {isGraduated ? 'Graduated' : 'Promoted'}
                              </Badge>
                            </td>
                            <td>
                              {isGraduated ? (
                                <div className="small text-info fw-medium">
                                  <i className="ti ti-school me-1"></i>
                                  Graduated (Alumni)
                                  {student.promoted_to_academic_year && (
                                    <div className="text-muted fw-normal">
                                      Session: {student.promoted_to_academic_year}
                                    </div>
                                  )}
                                </div>
                              ) : student.promoted_to_class_name ||
                                student.promoted_to_academic_year ? (
                                <div className="small">
                                  <div className="text-dark fw-medium">
                                    {student.promoted_to_class_name
                                      ? `Class ${student.promoted_to_class_name}${
                                          student.promoted_to_section_name
                                            ? ` - ${student.promoted_to_section_name}`
                                            : ''
                                        }`
                                      : 'Moved to newer session'}
                                    {student.promoted_to_academic_year
                                      ? ` (${student.promoted_to_academic_year})`
                                      : ''}
                                  </div>
                                  <div className="d-flex align-items-center gap-2">
                                    {isDetained && (
                                      <span className="text-warning fw-medium">
                                        Repeated / Detained
                                      </span>
                                    )}
                                    {student.promoted_to_student_id && (
                                      <Link
                                        to={`/admin/students/${encodeParam(
                                          student.promoted_to_student_id
                                        )}`}
                                        className="link-primary fw-semibold text-decoration-none"
                                      >
                                        Active Profile{' '}
                                        <i className="ti ti-arrow-up-right"></i>
                                      </Link>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-muted small">Promoted to newer session</span>
                              )}
                            </td>
                            <td className="text-center text-dark">
                              {formatDate(student.promoted_at)}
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

export default PromotionReport;
