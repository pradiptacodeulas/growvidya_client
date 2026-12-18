import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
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
import apiClient from '../../../api/axios.config';
import adminExaminationApi from '../../../api/adminExamination.api';
import AppSelect from '../../../components/common/AppSelect';
import Avatar from '../../../components/common/Avatar';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';

// Helper to format academic year with month duration
const formatYearDuration = (yearObj) => {
  if (!yearObj) return '';
  if (yearObj.name && (yearObj.name.includes('-') || isNaN(Number(yearObj.name)))) {
    return yearObj.name;
  }
  const sDate = yearObj.start_date || yearObj.starting_date;
  const eDate = yearObj.end_date || yearObj.ending_date;
  if (sDate && eDate) {
    const parseMonthYear = (dateStr) => {
      if (!dateStr) return '';
      const match = String(dateStr).match(/^(\d{4})-(\d{1,2})/);
      if (match) {
        const y = match[1];
        const m = parseInt(match[2], 10) - 1;
        const monthNames = [
          'January', 'February', 'March', 'April', 'May', 'June',
          'July', 'August', 'September', 'October', 'November', 'December',
        ];
        if (m >= 0 && m < 12) return `${monthNames[m]} ${y}`;
      }
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        return `${d.toLocaleString('en-US', { month: 'long' })} ${d.getFullYear()}`;
      }
      return dateStr;
    };
    const startFormatted = parseMonthYear(sDate);
    const endFormatted = parseMonthYear(eDate);
    if (startFormatted && endFormatted) {
      return `${startFormatted} - ${endFormatted}`;
    }
  }

  return yearObj.academic_year || yearObj.name || yearObj.year || (yearObj.id ? `Academic Year ${yearObj.id}` : '');
};

const extractArray = (res, keys = []) => {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.data?.data)) return res.data.data;
  for (const k of keys) {
    if (Array.isArray(res[k])) return res[k];
    if (Array.isArray(res.data?.[k])) return res.data[k];
    if (Array.isArray(res.data?.data?.[k])) return res.data.data[k];
  }
  return [];
};

const MarkSheet = () => {
  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);

  const [selectedYear, setSelectedYear] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Pagination state
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [dropdownsLoading, setDropdownsLoading] = useState(false);
  const [sectionsLoading, setSectionsLoading] = useState(false);

  const loadSections = async (classId) => {
    if (!classId) {
      setSections([]);
      setSelectedSection('');
      return;
    }
    try {
      setSectionsLoading(true);
      const res = await apiClient
        .get('/admin/academics/sections', {
          params: { classId, class_id: classId },
        })
        .catch(() => null);
      let secList = extractArray(res, ['sections', 'sectionList']);
      if (secList.length === 0) {
        const res2 = await apiClient.get(`/admin/academics/sections/${classId}`).catch(() => null);
        secList = extractArray(res2, ['sections', 'sectionList']);
      }
      setSections(secList);
      if (secList.length > 0) {
        setSelectedSection(secList[0]?.id || '');
      } else {
        setSelectedSection('');
      }
    } catch (e) {
      console.error('Error loading sections:', e);
      setSections([]);
      setSelectedSection('');
    } finally {
      setSectionsLoading(false);
    }
  };

  useEffect(() => {
    const fetchInitialDropdowns = async () => {
      try {
        setDropdownsLoading(true);
        const [yearRes, classRes] = await Promise.all([
          apiClient.get('/admin/academics/years').catch(() => null),
          apiClient.get('/admin/academics/classes').catch(() => null),
        ]);

        let yearsList = extractArray(yearRes, ['academicYears', 'years']);
        let classesList = extractArray(classRes, ['classes', 'classList']);

        setAcademicYears(yearsList || []);
        setClasses(classesList || []);

        const defaultYear =
          yearsList.find(
            (y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent
          )?.id ||
          (yearsList[0]?.id || '');
        const defaultClass = classesList[0]?.id || '';

        setSelectedYear(defaultYear);
        setSelectedClass(defaultClass);

        if (defaultClass) {
          loadSections(defaultClass);
        }
      } catch (err) {
        console.error('Failed to load initial dropdowns:', err);
      } finally {
        setDropdownsLoading(false);
      }
    };
    fetchInitialDropdowns();
  }, []);

  const handleClassChange = (classId) => {
    setSelectedClass(classId);
    loadSections(classId);
  };

  const fetchStudents = async (pageToFetch = page, limitToFetch = limit, searchToFetch = searchQuery) => {
    if (!selectedClass) {
      toast.warning('Please select a Class.');
      return;
    }

    try {
      setLoading(true);
      setSelectedStudentIds([]);

      const res = await adminExaminationApi.getMarksheetStudents({
        academicYearId: selectedYear || undefined,
        classId: selectedClass || undefined,
        sectionId: selectedSection || undefined,
        page: pageToFetch,
        limit: limitToFetch,
        search: searchToFetch || undefined,
      });

      const studentList = res?.data?.students || res?.students || [];
      const pagination = res?.data?.pagination || res?.pagination || {};

      setStudents(studentList);
      setTotalCount(pagination.total || studentList.length);
      setTotalPages(pagination.totalPages || 1);
      setPage(pagination.page || pageToFetch);
      setHasSearched(true);
    } catch (err) {
      console.error('Failed to fetch marksheet students:', err);
      toast.error('Failed to fetch student marksheet list.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    if (e) e.preventDefault();
    setPage(1);
    fetchStudents(1, limit, searchQuery);
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages || newPage === page) return;
    setPage(newPage);
    fetchStudents(newPage, limit, searchQuery);
  };

  const handleLimitChange = (newLimit) => {
    setLimit(newLimit);
    setPage(1);
    fetchStudents(1, newLimit, searchQuery);
  };

  // Selection Handlers — only students with numeric result_status === 1 (Pass) AND is_marksheet_generated === 1
  const availableStudents = students.filter(
    (s) =>
      Number(s.has_marksheet) === 1 &&
      Number(s.result_status) === 1 &&
      Number(s.is_marksheet_generated) === 1
  );

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedStudentIds(availableStudents.map((s) => s.id));
    } else {
      setSelectedStudentIds([]);
    }
  };

  const handleSelectStudent = (id) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const isAllSelected = availableStudents.length > 0 && selectedStudentIds.length === availableStudents.length;

  // Helpers
  const getSelectedClassName = () => {
    const found = classes.find((c) => String(c.id) === String(selectedClass));
    return found ? found.class_name : 'Class';
  };

  const getSelectedSectionName = () => {
    const found = sections.find((s) => String(s.id) === String(selectedSection));
    return found ? found.section_name : 'Section';
  };

  // Open single student mark sheet PDF in browser default PDF viewer
  const handleOpenSingleMarksheet = async (student) => {
    if (!student || !student.id) return;
    const studentName = `${student.first_name || ''} ${student.last_name || ''}`.trim() || 'Student';

    const viewerTab = window.open('about:blank', '_blank');
    if (viewerTab) {
      viewerTab.document.title = `Marksheet - ${studentName}`;
      viewerTab.document.body.innerHTML = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; background: #f8fafc; margin: 0;">
          <div style="text-align: center; padding: 24px 32px; border-radius: 8px; background: #ffffff; box-shadow: 0 4px 16px rgba(0,0,0,0.08);">
            <div style="font-size: 16px; font-weight: 600; color: #0c2340; margin-bottom: 6px;">Opening Marksheet PDF...</div>
            <div style="font-size: 13px; color: #64748b;">Loading into browser PDF viewer. Please wait...</div>
          </div>
        </div>
      `;
    }

    try {
      const blob = await adminExaminationApi.downloadStudentMarksheetPdf(student.id, {
        academicYearId: selectedYear || undefined,
        classId: selectedClass || student.class_id || undefined,
        sectionId: selectedSection || student.section_id || undefined,
      });

      const pdfBlob = new Blob([blob], { type: 'application/pdf' });
      const fileUrl = window.URL.createObjectURL(pdfBlob);

      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }
    } catch (err) {
      console.error('Failed to open marksheet PDF:', err);
      let errorMsg = 'Failed to generate marksheet PDF.';
      if (err.response && err.response.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          if (json.message) errorMsg = json.message;
        } catch {
          // ignore JSON parse error
        }
      } else if (err.response?.data?.message) {
        errorMsg = err.response.data.message;
      }
      toast.error(errorMsg);
      if (viewerTab && !viewerTab.closed) {
        viewerTab.close();
      }
    }
  };

  // Open Preview for selected student(s) in browser default PDF viewer
  const handleViewSelectedMarksheet = async () => {
    if (selectedStudentIds.length === 0) {
      toast.warning('Please select at least one student to view mark sheet.');
      return;
    }
    if (selectedStudentIds.length === 1) {
      const selectedStudent = students.find((s) => s.id === selectedStudentIds[0]);
      if (selectedStudent) {
        handleOpenSingleMarksheet(selectedStudent);
      } else {
        handleOpenSingleMarksheet({ id: selectedStudentIds[0] });
      }
      return;
    }

    // Multiple students: open multi-page batch PDF in browser viewer
    const viewerTab = window.open('about:blank', '_blank');
    if (viewerTab) {
      viewerTab.document.title = 'Batch Marksheets';
      viewerTab.document.body.innerHTML = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; background: #f8fafc; margin: 0;">
          <div style="text-align: center; padding: 24px 32px; border-radius: 8px; background: #ffffff; box-shadow: 0 4px 16px rgba(0,0,0,0.08);">
            <div style="font-size: 16px; font-weight: 600; color: #0c2340; margin-bottom: 6px;">Generating Batch Marksheets...</div>
            <div style="font-size: 13px; color: #64748b;">Please wait while marksheets are prepared.</div>
          </div>
        </div>
      `;
    }

    try {
      const blob = await adminExaminationApi.downloadMarksheetPdf({
        studentIds: selectedStudentIds,
        academicYearId: selectedYear || undefined,
        classId: selectedClass || undefined,
        sectionId: selectedSection || undefined,
      });

      const pdfBlob = new Blob([blob], { type: 'application/pdf' });
      const fileUrl = window.URL.createObjectURL(pdfBlob);

      if (viewerTab && !viewerTab.closed) {
        viewerTab.location.href = fileUrl;
      } else {
        window.open(fileUrl, '_blank');
      }
    } catch (err) {
      console.error('Failed to open batch marksheets:', err);
      let errorMsg = 'Failed to generate batch marksheets.';
      if (err.response && err.response.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          if (json.message) errorMsg = json.message;
        } catch {
          // ignore JSON parse error
        }
      } else if (err.response?.data?.message) {
        errorMsg = err.response.data.message;
      }
      toast.error(errorMsg);
      if (viewerTab && !viewerTab.closed) {
        viewerTab.close();
      }
    }
  };

  const yearOptions = useMemo(
    () => academicYears.map((ay) => ({ value: String(ay.id), label: formatYearDuration(ay) })),
    [academicYears]
  );

  const classOptions = useMemo(
    () => classes.map((cls) => ({ value: String(cls.id), label: cls.class_name })),
    [classes]
  );

  const sectionOptions = useMemo(
    () => sections.map((sec) => ({ value: String(sec.id), label: sec.section_name })),
    [sections]
  );

  const selectedYearOption = useMemo(
    () => yearOptions.find((o) => o.value === String(selectedYear)) || null,
    [yearOptions, selectedYear]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((o) => o.value === String(selectedClass)) || null,
    [classOptions, selectedClass]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((o) => o.value === String(selectedSection)) || null,
    [sectionOptions, selectedSection]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Mark Sheet</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Records &amp; Documents</li>
              <li className="breadcrumb-item active" aria-current="page">
                Mark Sheet
              </li>
            </ol>
          </nav>
        </Col>
      </Row>

      {/* Filter Form */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleSearch}>
            <Row className="g-3 align-items-end">
              <Col md={3}>
                <Form.Group controlId="marksheetAcademicYear">
                  <Form.Label className="fw-semibold">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="marksheetAcademicYear"
                    options={yearOptions}
                    value={selectedYearOption}
                    onChange={(opt) => setSelectedYear(opt ? opt.value : '')}
                    placeholder="Select Academic Year"
                    isLoading={dropdownsLoading}
                    isDisabled={dropdownsLoading}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="marksheetClass">
                  <Form.Label className="fw-semibold">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="marksheetClass"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    placeholder="Select Class"
                    isLoading={dropdownsLoading}
                    isDisabled={dropdownsLoading}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="marksheetSection">
                  <Form.Label className="fw-semibold">Section</Form.Label>
                  <AppSelect
                    inputId="marksheetSection"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={(opt) => setSelectedSection(opt ? opt.value : '')}
                    placeholder="All Sections"
                    isLoading={sectionsLoading}
                    isDisabled={!selectedClass || sectionsLoading}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3}>
                <Button type="submit" variant="primary" className="w-100" disabled={loading}>
                  {loading ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <i className="ti ti-search me-1"></i> Show
                    </>
                  )}
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Table Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto" className="d-flex align-items-center gap-2 flex-wrap">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Student Marksheets
              </Card.Title>
              {selectedStudentIds.length > 0 && (
                <Badge bg="primary-subtle" text="primary">
                  {selectedStudentIds.length} Selected
                </Badge>
              )}
            </Col>

            <Col xs={12} md="auto">
              <Stack direction="horizontal" gap={2} className="flex-wrap justify-content-md-end">
                <InputGroup className="datatable-search-input">
                  <Form.Control
                    type="text"
                    placeholder="Search student or roll..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSearch();
                    }}
                  />
                  <Button
                    variant="outline-secondary"
                    type="button"
                    onClick={handleSearch}
                    title="Search"
                  >
                    <i className="ti ti-search"></i>
                  </Button>
                </InputGroup>

                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  className="d-inline-flex align-items-center gap-1"
                  disabled={selectedStudentIds.length === 0}
                  onClick={handleViewSelectedMarksheet}
                >
                  <i className="ti ti-eye"></i>
                  View Mark Sheet ({selectedStudentIds.length})
                </Button>
              </Stack>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle text-nowrap mb-0">
            <thead className="table-light">
              <tr>
                <th className="text-center" style={{ width: '48px' }}>
                  <Form.Check
                    type="checkbox"
                    id="select-all"
                    aria-label="Select all available marksheets"
                    className="d-flex justify-content-center m-0"
                    checked={isAllSelected}
                    onChange={handleSelectAll}
                  />
                </th>
                <th>Sl No.</th>
                <th>Admission No.</th>
                <th>Student Name</th>
                <th>Father Name</th>
                <th>Contact</th>
                <th>Gender</th>
                <th>Class</th>
                <th>Section</th>
                <th className="text-center">Result</th>
                <th className="text-center">View Marksheet</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    <span>Loading marksheets...</span>
                  </td>
                </tr>
              ) : !hasSearched ? (
                <tr>
                  <td colSpan={11} className="text-center py-5 text-muted">
                    <i
                      className="ti ti-file-certificate mb-2 d-block opacity-50"
                      style={{ fontSize: '2.25rem' }}
                    ></i>
                    Select Academic Year and Class above, then click <strong>Show</strong>.
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-4">
                    <NoData
                      title="No Students Found"
                      message="No student records found matching the selected criteria."
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                students.map((student, idx) => {
                  const isSelected = selectedStudentIds.includes(student.id);
                  const slNo = (page - 1) * limit + idx + 1;
                  const hasMarks = Number(student.has_marksheet) === 1;
                  const resStatus = Number(student.result_status) || 0;
                  const isPassed = hasMarks && resStatus === 1;
                  const isFailed = hasMarks && resStatus === 2;
                  const isGenerated = isPassed && Number(student.is_marksheet_generated) === 1;
                  const fullName =
                    `${student.first_name || ''} ${student.last_name || ''}`.trim();

                  return (
                    <tr key={student.id || idx} className={isSelected ? 'table-primary' : ''}>
                      <td className="text-center">
                        <Form.Check
                          type="checkbox"
                          aria-label={`Select ${fullName || 'student'}`}
                          className="d-flex justify-content-center m-0"
                          checked={isSelected}
                          disabled={!isGenerated}
                          onChange={() => handleSelectStudent(student.id)}
                        />
                      </td>
                      <td>{slNo}</td>
                      <td>
                        <Badge bg="light" text="dark" className="border">
                          {student.admission_number || '-'}
                        </Badge>
                      </td>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <Avatar
                            src={
                              student.picture ||
                              student.profile_image ||
                              student.photo ||
                              student.image
                            }
                            name={fullName}
                            size={36}
                            rounded={true}
                          />
                          <div>
                            <div className="text-dark fw-semibold">{fullName || '-'}</div>
                            <small className="text-muted">
                              Roll No: {student.roll_number || '-'}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>{student.father_name || '-'}</td>
                      <td>{student.primary_contact_number || '-'}</td>
                      <td>
                        {student.gender_name ||
                          (student.gender === 2 ||
                          student.gender === '2' ||
                          student.gender === 'Female'
                            ? 'Female'
                            : student.gender === 1 ||
                              student.gender === '1' ||
                              student.gender === 'Male'
                            ? 'Male'
                            : '-')}
                      </td>
                      <td>{student.class_name || getSelectedClassName()}</td>
                      <td>{student.section_name || getSelectedSectionName()}</td>
                      <td className="text-center">
                        {!hasMarks ? (
                          <span className="text-muted">—</span>
                        ) : isPassed ? (
                          <Badge
                            bg="success-subtle"
                            text="success"
                            className="border border-success-subtle px-2 py-1 fw-semibold"
                          >
                            Pass
                          </Badge>
                        ) : isFailed ? (
                          <Badge
                            bg="danger-subtle"
                            text="danger"
                            className="border border-danger-subtle px-2 py-1 fw-semibold"
                          >
                            Fail
                          </Badge>
                        ) : (
                          <Badge
                            bg="warning-subtle"
                            text="warning"
                            className="border border-warning-subtle px-2 py-1 fw-semibold"
                          >
                            Pending
                          </Badge>
                        )}
                      </td>
                      <td className="text-center">
                        {isGenerated ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-primary"
                            onClick={() => handleOpenSingleMarksheet(student)}
                            title="View Official A4 Marksheet"
                          >
                            <i className="ti ti-eye"></i>
                          </Button>
                        ) : (
                          <Badge bg="light" text="danger" className="border fw-medium">
                            Not Available
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>

        {hasSearched && students.length > 0 && (
          <TablePaginationFooter
            page={page}
            limit={limit}
            total={totalCount}
            totalPages={totalPages}
            onPageChange={handlePageChange}
            onLimitChange={handleLimitChange}
            pageSizeOptions={[10, 25, 50]}
            itemLabel="students"
            loading={loading}
          />
        )}
      </Card>
    </div>
  );
};

export default MarkSheet;
