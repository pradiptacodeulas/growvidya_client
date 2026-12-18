import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import {
  fetchAttendanceMetaApi,
  fetchStudentAttendanceListApi,
} from '../../../api/adminAttendance.api';
import {
  fetchTeacherAttendanceMetaApi,
  fetchTeacherStudentAttendanceListApi,
} from '../../../api/teacherAttendance.api';
import Avatar from '../../../components/common/Avatar';
import AppSelect from '../../../components/common/AppSelect';
import DataTable from '../../../components/common/DataTable';
import ManualCheckOutModal from '../../../components/attendance/ManualCheckOutModal';
import { encodeParam } from '../../../utils/idHelper';
import {
  formatAttendanceTime,
  formatWorkingDuration,
} from '../../../utils/attendanceTime.util';

const getSourceBadge = (source) => {
  const s = String(source || '').toLowerCase();
  if (s === 'qr') {
    return (
      <Badge
        bg="primary-subtle"
        text="primary"
        className="border border-primary-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-qrcode"></i>QR
      </Badge>
    );
  }
  if (s === 'machine') {
    return (
      <Badge
        bg="info-subtle"
        className="text-info-emphasis border border-info-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-fingerprint"></i>Machine
      </Badge>
    );
  }
  if (s === 'app') {
    return (
      <Badge
        bg="success-subtle"
        text="success"
        className="border border-success-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-device-mobile"></i>App
      </Badge>
    );
  }
  if (s === 'teacher') {
    return (
      <Badge
        bg="warning-subtle"
        className="text-warning-emphasis border border-warning-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-school"></i>Teacher
      </Badge>
    );
  }
  if (s === 'admin') {
    return (
      <Badge
        bg="secondary-subtle"
        className="text-secondary-emphasis border border-secondary-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-user-shield"></i>Admin
      </Badge>
    );
  }
  return <span className="text-muted">—</span>;
};

const getAttendanceBadge = (status) => {
  const s = String(status !== null && status !== undefined ? status : '').toLowerCase().trim();
  if (s === 'absent' || s === '0') {
    return (
      <Badge
        bg="danger-subtle"
        text="danger"
        className="border border-danger-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-circle-x"></i>Absent
      </Badge>
    );
  }
  if (
    s === 'present' ||
    s === '1' ||
    s === 'late' ||
    s === '2' ||
    s === 'halfday' ||
    s === 'half_day' ||
    s === '3'
  ) {
    return (
      <Badge
        bg="success-subtle"
        text="success"
        className="border border-success-subtle d-inline-flex align-items-center gap-1 fw-medium"
      >
        <i className="ti ti-circle-check"></i>Present
      </Badge>
    );
  }
  return (
    <Badge
      bg="secondary-subtle"
      className="text-secondary-emphasis border border-secondary-subtle d-inline-flex align-items-center gap-1 fw-medium"
    >
      <i className="ti ti-minus"></i>Not Marked
    </Badge>
  );
};

const StudentAttendanceList = () => {
  const { teacher, isAuthenticated: isTeacherAuth } = useSelector((state) => state.teacherAuth);
  const isTeacher = Boolean(
    (typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher')) ||
    (isTeacherAuth && teacher)
  );
  const basePath = isTeacher ? '/teacher' : '/admin';

  const [classes, setClasses] = useState([]);
  const [allSections, setAllSections] = useState([]);
  const [filteredSections, setFilteredSections] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  const todayStr = new Date().toISOString().split('T')[0];

  const [filter, setFilter] = useState({
    class_id: '',
    section_id: '',
    academic_year: '',
    date: todayStr,
  });

  const [studentList, setStudentList] = useState([]);
  const [loading, setLoading] = useState(false);

  // Server-level Pagination & Search states
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [search, setSearch] = useState('');
  const [checkOutTarget, setCheckOutTarget] = useState(null);
  const [selectedCheckOutIds, setSelectedCheckOutIds] = useState([]);
  const [bulkCheckOutRecords, setBulkCheckOutRecords] = useState(null);

  const canCheckOutOnDate = !isTeacher || filter.date === todayStr;

  // Load Meta Options
  useEffect(() => {
    const loadMeta = async () => {
      try {
        const fetchMeta = isTeacher ? fetchTeacherAttendanceMetaApi : fetchAttendanceMetaApi;
        const res = await fetchMeta();
        if (res?.data) {
          const cls = res.data.classes || [];
          const secs = res.data.sections || [];
          const acYears = res.data.academicYears || [];
          setClasses(cls);
          setAllSections(secs);
          setAcademicYears(acYears);

          const defaultYear =
            acYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
            acYears.find((y) => Number(y.status) === 1) ||
            acYears[0];

          setFilteredSections([]);

          setFilter((prev) => ({
            ...prev,
            class_id: '',
            section_id: '',
            academic_year: defaultYear?.id || '',
          }));

          loadAttendance(
            '',
            '',
            defaultYear?.id || '',
            todayStr,
            1,
            10,
            ''
          );
        }
      } catch (err) {
        toast.error('Failed to load academic meta options.');
      }
    };
    loadMeta();

    const handleBranchChange = () => {
      loadMeta();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [isTeacher]);

  const loadAttendance = useCallback(
    async (
      classId = filter.class_id,
      sectionId = filter.section_id,
      acYear = filter.academic_year,
      date = filter.date,
      page = currentPage,
      limit = pageSize,
      searchTerm = search
    ) => {
      try {
        setLoading(true);
        const fetchList = isTeacher
          ? fetchTeacherStudentAttendanceListApi
          : fetchStudentAttendanceListApi;
        const res = await fetchList({
          class_id: classId,
          section_id: sectionId,
          academic_year: acYear,
          date,
          page,
          limit,
          search: searchTerm,
        });

        const list = res?.data?.students || [];
        setStudentList(list);
        setSelectedCheckOutIds([]);

        if (res?.data?.pagination) {
          setTotalRecords(res.data.pagination.total || 0);
          setTotalPages(res.data.pagination.totalPages || 1);
          setCurrentPage(res.data.pagination.page || 1);
        } else {
          setTotalRecords(list.length);
          setTotalPages(1);
        }
      } catch (err) {
        toast.error('Failed to load student attendance.');
      } finally {
        setLoading(false);
      }
    },
    [filter, currentPage, pageSize, search, isTeacher]
  );

  const handleClassChange = (classId) => {
    const classSecs = classId ? allSections.filter((s) => String(s.class_id) === String(classId)) : [];
    setFilteredSections(classSecs);
    setFilter((prev) => ({
      ...prev,
      class_id: classId,
      section_id: '',
    }));
    setCurrentPage(1);
    loadAttendance(classId, '', filter.academic_year, filter.date, 1, pageSize, search);
  };

  const handleSectionChange = (sectionId) => {
    setFilter((prev) => ({
      ...prev,
      section_id: sectionId,
    }));
    setCurrentPage(1);
    loadAttendance(filter.class_id, sectionId, filter.academic_year, filter.date, 1, pageSize, search);
  };

  const handleAcademicYearChange = (acYear) => {
    setFilter((prev) => ({
      ...prev,
      academic_year: acYear,
    }));
    setCurrentPage(1);
    loadAttendance(filter.class_id, filter.section_id, acYear, filter.date, 1, pageSize, search);
  };

  const handleDateChange = (dateVal) => {
    setFilter((prev) => ({
      ...prev,
      date: dateVal,
    }));
    setCurrentPage(1);
    if (dateVal) {
      loadAttendance(filter.class_id, filter.section_id, filter.academic_year, dateVal, 1, pageSize, search);
    }
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    loadAttendance(filter.class_id, filter.section_id, filter.academic_year, filter.date, 1, pageSize, search);
  };

  const handleSearchChange = (val) => {
    setSearch(val);
    setCurrentPage(1);
    loadAttendance(filter.class_id, filter.section_id, filter.academic_year, filter.date, 1, pageSize, val);
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
    loadAttendance(filter.class_id, filter.section_id, filter.academic_year, filter.date, page, pageSize, search);
  };

  const handlePageSizeChange = (size) => {
    setPageSize(size);
    setCurrentPage(1);
    loadAttendance(filter.class_id, filter.section_id, filter.academic_year, filter.date, 1, size, search);
  };

  const isRowEligibleForCheckOut = useCallback(
    (r) => [1, 2, 3].includes(Number(r.attendance)) && !r.check_out_time,
    []
  );

  const eligibleCheckOutRows = useMemo(
    () => studentList.filter(isRowEligibleForCheckOut),
    [studentList, isRowEligibleForCheckOut]
  );

  const selectedEligibleRecords = useMemo(() => {
    const idSet = new Set(selectedCheckOutIds.map(String));
    return eligibleCheckOutRows.filter((r) => idSet.has(String(r.student_id ?? r.id)));
  }, [eligibleCheckOutRows, selectedCheckOutIds]);

  const handleToggleSelectRow = useCallback(
    (rowId) => {
      const target = eligibleCheckOutRows.find(
        (r) => String(r.student_id ?? r.id) === String(rowId)
      );
      if (!target) return;
      setSelectedCheckOutIds((prev) =>
        prev.some((id) => String(id) === String(rowId))
          ? prev.filter((id) => String(id) !== String(rowId))
          : [...prev, rowId]
      );
    },
    [eligibleCheckOutRows]
  );

  const handleToggleSelectAll = useCallback(() => {
    const eligibleIds = eligibleCheckOutRows.map((r) => r.student_id ?? r.id);
    setSelectedCheckOutIds((prev) => {
      const prevSet = new Set(prev.map(String));
      const allSelected =
        eligibleIds.length > 0 && eligibleIds.every((id) => prevSet.has(String(id)));
      return allSelected ? [] : eligibleIds;
    });
  }, [eligibleCheckOutRows]);

  const columns = useMemo(
    () => [
      {
        accessorKey: 'admission_number',
        header: 'Admission No',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`${basePath}/students/${encodeParam(row.student_id)}`}
            className="fw-semibold text-primary text-decoration-none"
          >
            {value || 'N/A'}
          </Link>
        ),
      },
      {
        accessorKey: 'roll_number',
        header: 'Roll No',
        sortable: true,
        width: '90px',
        align: 'center',
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border fw-medium">
            {value || '—'}
          </Badge>
        ),
      },
      {
        accessorKey: 'full_name',
        header: 'Name',
        sortable: true,
        cell: ({ value, row }) => (
          <div className="d-flex align-items-center">
            <Avatar
              src={row.picture}
              name={value}
              size={32}
              rounded={true}
              className="me-2 flex-shrink-0"
            />
            <span className="fw-medium text-dark">{value}</span>
          </div>
        ),
      },
      {
        accessorKey: 'class_name',
        header: 'Class',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'section_name',
        header: 'Section',
        sortable: true,
        cell: ({ value }) => <span className="text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'attendance',
        header: 'Attendance',
        width: '130px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => getAttendanceBadge(value),
      },
      {
        accessorKey: 'source',
        header: 'Source',
        width: '100px',
        align: 'center',
        cell: ({ value }) => getSourceBadge(value),
      },
      {
        accessorKey: 'check_in_time',
        header: 'Check-in',
        width: '110px',
        align: 'center',
        cell: ({ value }) => (
          <span className="text-dark small">{formatAttendanceTime(value) || '—'}</span>
        ),
      },
      {
        accessorKey: 'check_out_time',
        header: 'Check-out',
        width: '140px',
        align: 'center',
        cell: ({ value, row }) => {
          const isPresentLike = [1, 2, 3].includes(Number(row.attendance));
          if (!value) {
            return canCheckOutOnDate && isPresentLike ? (
              <Button
                variant="outline-warning"
                size="sm"
                className="py-0 px-2"
                onClick={() => setCheckOutTarget(row)}
                title="Record manual check-out"
              >
                <i className="ti ti-logout me-1"></i>Check Out
              </Button>
            ) : (
              <span className="text-muted small">—</span>
            );
          }
          return (
            <span className="d-inline-flex align-items-center gap-1">
              <span
                className="text-dark small"
                title={row.check_out_source ? `Check-out via ${row.check_out_source}` : undefined}
              >
                {formatAttendanceTime(value)}
              </span>
              {!isTeacher && (
                <Button
                  variant="link"
                  size="sm"
                  className="p-0 text-muted"
                  onClick={() => setCheckOutTarget(row)}
                  title="Edit check-out time"
                  aria-label="Edit check-out time"
                >
                  <i className="ti ti-edit" style={{ fontSize: '0.85rem' }}></i>
                </Button>
              )}
            </span>
          );
        },
      },
      {
        accessorKey: 'working_minutes',
        header: 'Duration',
        width: '95px',
        align: 'center',
        cell: ({ value, row }) => {
          const formatted = formatWorkingDuration(row.check_in_time, row.check_out_time, value);
          return <span className="text-dark small fw-medium">{formatted || '—'}</span>;
        },
      },
      {
        accessorKey: 'notes',
        header: 'Notes',
        cell: ({ value }) => <span className="text-muted small">{value || '—'}</span>,
      },
    ],
    [basePath, isTeacher, canCheckOutOnDate]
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
      filteredSections.map((s) => ({
        value: String(s.id),
        label: s.section_name,
      })),
    [filteredSections]
  );

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((y) => ({
        value: String(y.id),
        label: y.academic_year || y.title,
      })),
    [academicYears]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((opt) => String(opt.value) === String(filter.class_id)) || null,
    [classOptions, filter.class_id]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((opt) => String(opt.value) === String(filter.section_id)) || null,
    [sectionOptions, filter.section_id]
  );

  const selectedAcademicYearOption = useMemo(
    () =>
      academicYearOptions.find((opt) => String(opt.value) === String(filter.academic_year)) || null,
    [academicYearOptions, filter.academic_year]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Student Attendance</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: `${basePath}/dashboard` }}>
              Dashboard
            </Breadcrumb.Item>
            <li className="breadcrumb-item">Attendance</li>
            <Breadcrumb.Item active>Student Attendance</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              onClick={() => loadAttendance()}
              disabled={loading}
              title="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>

            <Button
              as={Link}
              to={`${basePath}/attendance/student/add`}
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-plus me-1"></i>Add
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Filter Bar */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form onSubmit={handleFilterSubmit}>
            <Row className="g-3 align-items-end">
              <Col md={3} sm={6}>
                <Form.Group controlId="studentFilterClass">
                  <Form.Label className="fw-semibold small mb-1">Class</Form.Label>
                  <AppSelect
                    inputId="studentFilterClass"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    placeholder="All Classes"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={3} sm={6}>
                <Form.Group controlId="studentFilterSection">
                  <Form.Label className="fw-semibold small mb-1">Section</Form.Label>
                  <AppSelect
                    inputId="studentFilterSection"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={(opt) => handleSectionChange(opt ? opt.value : '')}
                    placeholder={filter.class_id ? 'All Sections' : 'Select class first'}
                    isDisabled={!filter.class_id}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={2} sm={6}>
                <Form.Group controlId="studentFilterAcademicYear">
                  <Form.Label className="fw-semibold small mb-1">Academic Year</Form.Label>
                  <AppSelect
                    inputId="studentFilterAcademicYear"
                    options={academicYearOptions}
                    value={selectedAcademicYearOption}
                    onChange={(opt) => handleAcademicYearChange(opt ? opt.value : '')}
                    placeholder="All Academic Years"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={2} sm={6}>
                <Form.Group controlId="studentFilterDate">
                  <Form.Label className="fw-semibold small mb-1">Date</Form.Label>
                  <Form.Control
                    type="date"
                    value={filter.date}
                    onChange={(e) => handleDateChange(e.target.value)}
                    required
                  />
                </Form.Group>
              </Col>

              <Col md={2} sm={12}>
                <Button variant="outline-primary" className="w-100" type="submit" disabled={loading}>
                  <i className="ti ti-search me-1"></i> Filter
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Main DataTable */}
      <DataTable
        title="Student Attendance Records"
        columns={columns}
        data={studentList}
        loading={loading}
        selectable={canCheckOutOnDate && eligibleCheckOutRows.length > 0}
        selectedIds={selectedCheckOutIds}
        onSelectRow={handleToggleSelectRow}
        onSelectAll={handleToggleSelectAll}
        isRowSelectable={isRowEligibleForCheckOut}
        idKey="student_id"
        headerActions={
          canCheckOutOnDate && selectedEligibleRecords.length > 0 ? (
            <Button
              variant="warning"
              size="sm"
              className="d-inline-flex align-items-center fw-semibold"
              onClick={() => setBulkCheckOutRecords(selectedEligibleRecords)}
            >
              <i className="ti ti-logout me-1"></i>
              Check Out Selected ({selectedEligibleRecords.length})
            </Button>
          ) : null
        }
        pagination={{
          page: currentPage,
          limit: pageSize,
          total: totalRecords,
          totalPages: totalPages,
          onPageChange: handlePageChange,
          onLimitChange: handlePageSizeChange,
        }}
        searchValue={search}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Search student by name or admission no..."
        emptyMessage="No student attendance records found for the selected criteria."
      />

      <ManualCheckOutModal
        show={Boolean(checkOutTarget || (bulkCheckOutRecords && bulkCheckOutRecords.length > 0))}
        onHide={() => {
          setCheckOutTarget(null);
          setBulkCheckOutRecords(null);
        }}
        entityType="student"
        record={checkOutTarget}
        bulkRecords={bulkCheckOutRecords}
        date={filter.date}
        isTeacher={isTeacher}
        onSuccess={() => {
          setSelectedCheckOutIds([]);
          loadAttendance(
            filter.class_id,
            filter.section_id,
            filter.academic_year,
            filter.date,
            currentPage,
            pageSize,
            search
          );
        }}
      />
    </div>
  );
};

export default StudentAttendanceList;
