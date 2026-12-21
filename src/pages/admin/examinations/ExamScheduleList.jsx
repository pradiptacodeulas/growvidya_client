import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Stack } from 'react-bootstrap';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import {
  fetchTeacherClassesApi,
  fetchTeacherAcademicYearsApi,
} from '../../../api/teacherAcademic.api';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import { openExamSchedulePdfInTab } from '../../../pdf/academicAndNoticePdf';
import AppSelect from '../../../components/common/AppSelect';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import {
  sortAcademicYearsDesc,
  sortExamsDesc,
  sortClassesDesc,
} from '../../../utils/dropdownSort.util';

const ExamScheduleList = () => {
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
    } catch (e) {}
    return val;
  };

  const [searchParams, setSearchParams] = useSearchParams();
  const queryExamId = decodeParamId(searchParams.get('exam_id'));
  const queryClassId = decodeParamId(searchParams.get('class_id'));
  const queryYearId = decodeParamId(searchParams.get('academic_year_id'));

  const [academicYears, setAcademicYears] = useState([]);
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState(queryYearId);

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState(queryExamId);
  const [selectedClassId, setSelectedClassId] = useState(queryClassId);

  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [examsLoading, setExamsLoading] = useState(false);

  // Deletion Modal state
  const [deleteId, setDeleteId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchInitialExamsAndClasses();
    if (isTeacher) return undefined;
    const handleBranchChange = () => fetchInitialExamsAndClasses();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [isTeacher, teacherBranchId]);

  const fetchInitialExamsAndClasses = async () => {
    try {
      setInitialLoading(true);
      const branchParam = getEffectiveBranchParam();
      const fetchYears = isTeacher ? fetchTeacherAcademicYearsApi : adminAcademicApi.getAllAcademicYears;
      const fetchClasses = isTeacher ? fetchTeacherClassesApi : adminAcademicApi.getAllClasses;
      const [ayRes, clsRes] = await Promise.all([
        fetchYears().catch(() => ({ data: [] })),
        fetchClasses({ status: 1, ...branchParam }).catch(() => ({ data: [] })),
      ]);

      const ayList = Array.isArray(ayRes?.data)
        ? ayRes.data
        : Array.isArray(ayRes?.data?.academic_years)
        ? ayRes.data.academic_years
        : Array.isArray(ayRes)
        ? ayRes
        : [];

      const classesList = Array.isArray(clsRes?.data)
        ? clsRes.data
        : Array.isArray(clsRes?.data?.classes)
        ? clsRes.data.classes
        : Array.isArray(clsRes)
        ? clsRes
        : [];

      const sortedYears = sortAcademicYearsDesc(ayList);
      const sortedClasses = sortClassesDesc(classesList);

      setAcademicYears(sortedYears);
      setClasses(sortedClasses);

      let defaultYearId = selectedAcademicYearId;
      if (!defaultYearId && sortedYears.length > 0) {
        const currentYear = sortedYears.find(
          (ay) => Number(ay.is_current) === 1 || String(ay.is_current) === '1'
        );
        defaultYearId = currentYear ? currentYear.id : sortedYears[0].id;
        setSelectedAcademicYearId(defaultYearId);
      }

      await fetchExamsForYear(defaultYearId);
      await fetchSchedule(queryExamId, queryClassId, defaultYearId);
    } catch (err) {
      toast.error('Failed to load filters');
    } finally {
      setInitialLoading(false);
    }
  };

  const fetchExamsForYear = async (academicYearId) => {
    try {
      setExamsLoading(true);
      const branchParam = getEffectiveBranchParam();
      const params = { status: 1, ...branchParam };
      if (academicYearId) params.academic_year_id = academicYearId;
      const exRes = await adminExaminationApi.getAllExams(params).catch(() => ({ data: [] }));

      const examsList = Array.isArray(exRes?.data?.exams)
        ? exRes.data.exams
        : Array.isArray(exRes?.data)
        ? exRes.data
        : [];

      setExams(sortExamsDesc(examsList));
    } catch (err) {
      toast.error('Failed to load exams');
    } finally {
      setExamsLoading(false);
    }
  };

  const fetchSchedule = async (examId = selectedExamId, classId = selectedClassId, yearId = selectedAcademicYearId) => {
    try {
      setLoading(true);
      const branchParam = getEffectiveBranchParam();
      const params = { ...branchParam };
      if (examId) params.exam_id = examId;
      if (classId) params.class_id = classId;
      if (yearId) params.academic_year_id = yearId;

      const res = await adminExaminationApi.getExamSchedules(params);
      const list = Array.isArray(res?.data?.schedules)
        ? res.data.schedules
        : Array.isArray(res?.schedules)
        ? res.schedules
        : Array.isArray(res?.data)
        ? res.data
        : [];
      setSchedules(list);
    } catch (err) {
      toast.error(err.message || 'Failed to load exam schedules');
      setSchedules([]);
    } finally {
      setLoading(false);
    }
  };

  const handleAcademicYearChange = (val) => {
    setSelectedAcademicYearId(val);
    setSelectedExamId('');
    fetchExamsForYear(val);
    fetchSchedule('', selectedClassId, val);
  };

  const handleExamChange = (val) => {
    setSelectedExamId(val);
    fetchSchedule(val, selectedClassId, selectedAcademicYearId);
  };

  const handleClassChange = (val) => {
    setSelectedClassId(val);
    fetchSchedule(selectedExamId, val, selectedAcademicYearId);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteId) return;
    try {
      setDeleting(true);
      await adminExaminationApi.deleteExamSchedule(deleteId);
      toast.success('Exam schedule item deleted successfully.');
      setDeleteId(null);
      fetchSchedule(selectedExamId, selectedClassId, selectedAcademicYearId);
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Failed to delete schedule item.');
    } finally {
      setDeleting(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: 'index',
        header: 'Sl No.',
        width: '70px',
        align: 'center',
        cell: ({ index }) => <span className="text-muted fw-medium">{index + 1}</span>,
      },
      {
        accessorKey: 'exam_name',
        header: 'Exam',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="primary-subtle" text="primary" className="border border-primary-subtle">
            {value || '—'}
          </Badge>
        ),
      },
      {
        accessorKey: 'class_name',
        header: 'Class',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border">
            {value ? `Class ${value}` : '—'}
          </Badge>
        ),
      },
      {
        accessorKey: 'subject_name',
        header: 'Subject',
        sortable: true,
        cell: ({ value }) => <span className="fw-semibold text-dark">{value || '—'}</span>,
      },
      {
        accessorKey: 'date',
        header: 'Date',
        sortable: true,
        cell: ({ value }) => (
          <Badge bg="light" text="dark" className="border">
            <i className="ti ti-calendar me-1 text-primary"></i>
            {value ? String(value).split('T')[0] : '-'}
          </Badge>
        ),
      },
      {
        accessorKey: 'start_time',
        header: 'Start Time',
        sortable: true,
        cell: ({ value }) => (
          <span className="text-dark">
            <i className="ti ti-clock me-1 text-muted"></i>
            {value ? String(value).substring(0, 5) : '-'}
          </span>
        ),
      },
      {
        accessorKey: 'end_time',
        header: 'End Time',
        sortable: true,
        cell: ({ value }) => (
          <span className="text-dark">
            <i className="ti ti-clock me-1 text-muted"></i>
            {value ? String(value).substring(0, 5) : '-'}
          </span>
        ),
      },
      ...(!isTeacher
        ? [
            {
              key: 'actions',
              header: 'Action',
              width: '90px',
              align: 'center',
              sortable: false,
              cell: ({ row }) => (
                <TableActionMenu
                  items={[
                    {
                      label: 'Edit',
                      icon: 'ti ti-edit-circle text-primary',
                      to: `${basePath}/examinations/schedules/add?exam_id=${row.exam_id || selectedExamId}&class_id=${row.class_id || selectedClassId}`,
                    },
                    {
                      label: 'Delete',
                      icon: 'ti ti-trash-x',
                      variant: 'danger',
                      onClick: () => setDeleteId(row.id),
                    },
                  ]}
                />
              ),
            },
          ]
        : []),
    ],
    [isTeacher, basePath, selectedExamId, selectedClassId]
  );

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.academic_year || ay.academic_year_name || ay.name || ay.year || `Year ${ay.id}`,
      })),
    [academicYears]
  );

  const examOptions = useMemo(
    () =>
      exams.map((ex) => ({
        value: String(ex.id),
        label: ex.exam_name,
      })),
    [exams]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name,
      })),
    [classes]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Exam Schedule</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examinations</li>
              <li className="breadcrumb-item active" aria-current="page">
                Exam Schedule
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-primary"
              className="d-inline-flex align-items-center"
              disabled={loading || schedules.length === 0}
              onClick={async () => {
                try {
                  const examObj = exams.find((e) => String(e.id) === String(selectedExamId));
                  const classObj = classes.find((c) => String(c.id) === String(selectedClassId));
                  const yearObj = academicYears.find(
                    (y) => String(y.id) === String(selectedAcademicYearId)
                  );
                  await openExamSchedulePdfInTab({
                    examName: examObj?.exam_name || examObj?.name || 'Examination Date Sheet',
                    className: classObj?.class_name || '',
                    academicYear: yearObj?.academic_year || yearObj?.name || '',
                    schedules,
                  });
                } catch (err) {
                  console.error('Exam schedule PDF error:', err);
                  toast.error('Failed to open exam schedule PDF.');
                }
              }}
            >
              <i className="ti ti-file-type-pdf me-1"></i>Date Sheet PDF
            </Button>
            {!isTeacher && (
              <Button
                as={Link}
                to={`${basePath}/examinations/schedules/add${
                  selectedExamId && selectedClassId
                    ? `?exam_id=${btoa(String(selectedExamId))}&class_id=${btoa(
                        String(selectedClassId)
                      )}`
                    : ''
                }`}
                variant="primary"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-plus me-1"></i>Add
              </Button>
            )}
          </Stack>
        </Col>
      </Row>

      {/* Filter Bar */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3">
            <Col md={3}>
              <Form.Group controlId="examScheduleYearFilter">
                <Form.Label className="fw-semibold mb-1">Academic Year</Form.Label>
                <AppSelect
                  id="exam-schedule-year"
                  isClearable
                  isLoading={initialLoading}
                  options={academicYearOptions}
                  value={
                    academicYearOptions.find(
                      (o) => String(o.value) === String(selectedAcademicYearId)
                    ) || null
                  }
                  placeholder="All Academic Years"
                  onChange={(opt) => handleAcademicYearChange(opt ? opt.value : '')}
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="examScheduleExamFilter">
                <Form.Label className="fw-semibold mb-1">Exam</Form.Label>
                <AppSelect
                  id="exam-schedule-exam"
                  isClearable
                  isLoading={initialLoading || examsLoading}
                  options={examOptions}
                  value={
                    examOptions.find((o) => String(o.value) === String(selectedExamId)) || null
                  }
                  placeholder="All Exams"
                  onChange={(opt) => handleExamChange(opt ? opt.value : '')}
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="examScheduleClassFilter">
                <Form.Label className="fw-semibold mb-1">Class</Form.Label>
                <AppSelect
                  id="exam-schedule-class"
                  isClearable
                  isLoading={initialLoading}
                  options={classOptions}
                  value={
                    classOptions.find((o) => String(o.value) === String(selectedClassId)) || null
                  }
                  placeholder="All Classes"
                  onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                />
              </Form.Group>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Main DataTable */}
      <DataTable
        title="Timetable Schedule"
        columns={columns}
        data={schedules}
        loading={initialLoading || loading}
        searchPlaceholder="Search subject or date..."
        emptyMessage="No exam schedule entries found for the selected filters."
      />

      {/* Delete Confirmation Modal */}
      <Modal show={Boolean(deleteId)} onHide={() => !deleting && setDeleteId(null)} centered>
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Schedule Item</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete this schedule entry? This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteId(null)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeleteConfirm} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ExamScheduleList;
