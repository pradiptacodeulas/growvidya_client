import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import { Badge, Button, Card, Col, Form, Modal, Row, Spinner, Stack } from 'react-bootstrap';
import adminExaminationApi from '../../../api/adminExamination.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import AppSelect from '../../../components/common/AppSelect';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';
import { sortAcademicYearsDesc } from '../../../utils/dropdownSort.util';

const ExamList = () => {
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);

  // Academic Year Filter State (defaults to current academic year)
  const [academicYears, setAcademicYears] = useState([]);
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState('');
  const [yearsLoading, setYearsLoading] = useState(true);

  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingExam, setDeletingExam] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchExams = useCallback(async (yearId) => {
    try {
      setLoading(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const params = {};
      if (activeBranchId && activeBranchId !== 'all') {
        params.branch_id = activeBranchId;
      }
      if (yearId) {
        params.academic_year_id = yearId;
      }
      const res = await adminExaminationApi.getAllExams(params);
      setExams(Array.isArray(res?.data?.exams) ? res.data.exams : []);
      setSelectedIds([]);
    } catch (err) {
      toast.error(err.message || 'Failed to load exams list');
    } finally {
      setLoading(false);
    }
  }, []);

  const initializeAndFetch = useCallback(
    async ({ skipInitialState = false } = {}) => {
      try {
        if (!skipInitialState) {
          setYearsLoading(true);
          setLoading(true);
        }
        const activeBranchId = localStorage.getItem('active_branch_id');
        const branchParam =
          activeBranchId && activeBranchId !== 'all' ? { branch_id: activeBranchId } : {};

        const ayRes = await adminAcademicApi.getAllAcademicYears(branchParam).catch(() => ({ data: [] }));
        const ayList = Array.isArray(ayRes?.data)
          ? ayRes.data
          : Array.isArray(ayRes?.data?.academic_years)
          ? ayRes.data.academic_years
          : Array.isArray(ayRes?.data?.academicYears)
          ? ayRes.data.academicYears
          : Array.isArray(ayRes)
          ? ayRes
          : [];

        const sortedYears = sortAcademicYearsDesc(ayList);
        setAcademicYears(sortedYears);

        const currentYear =
          sortedYears.find(
            (ay) => Number(ay.is_current) === 1 || String(ay.is_current) === '1' || ay.isCurrent
          ) || sortedYears[0];
        const defaultYearId = currentYear ? String(currentYear.id) : '';
        setSelectedAcademicYearId(defaultYearId);

        await fetchExams(defaultYearId);
      } catch (err) {
        toast.error(err.message || 'Failed to load exams list');
        setLoading(false);
      } finally {
        setYearsLoading(false);
      }
    },
    [fetchExams]
  );

  useEffect(() => {
    const runInitialLoad = async () => {
      await initializeAndFetch({ skipInitialState: true });
    };
    runInitialLoad();
    const handleBranchChange = () => {
      initializeAndFetch();
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [initializeAndFetch]);

  const handleAcademicYearChange = (val) => {
    setSelectedAcademicYearId(val);
    fetchExams(val);
  };

  const handleDeleteClick = (exam) => {
    setDeletingExam(exam);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingExam) return;
    try {
      setIsDeleting(true);
      await adminExaminationApi.deleteExam(deletingExam.id);
      toast.success('Exam deleted successfully');
      setShowDeleteModal(false);
      setDeletingExam(null);
      fetchExams(selectedAcademicYearId);
    } catch (err) {
      toast.error(err.message || 'Failed to delete exam');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === exams.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(exams.map((e) => e.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.academic_year || ay.academic_year_name || ay.name || ay.year || `Year ${ay.id}`,
      })),
    [academicYears]
  );

  const academicYearLabelMap = useMemo(() => {
    const map = new Map();
    academicYears.forEach((ay) => {
      map.set(
        String(ay.id),
        ay.raw_academic_year || ay.academic_year || ay.academic_year_name || ay.name || `Year ${ay.id}`
      );
    });
    return map;
  }, [academicYears]);

  const handleExportCSV = () => {
    if (exams.length === 0) return toast.info('No exams to export');
    let csv = 'Sl No.,Exam Name,Academic Year,Status\n';
    exams.forEach((e, idx) => {
      const yearLabel =
        e.academic_year_name ||
        (e.academic_year ? academicYearLabelMap.get(String(e.academic_year)) : '') ||
        '';
      csv += `"${idx + 1}","${e.exam_name || ''}","${yearLabel}","${e.status === 1 ? 'Active' : 'Inactive'}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Exams_List_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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
        header: 'Exam Name',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`/admin/examinations/exams/edit/${encodeParam(row.id)}`}
            className="fw-semibold text-primary text-decoration-none"
          >
            {value}
          </Link>
        ),
      },
      {
        accessorKey: 'academic_year_name',
        header: 'Academic Year',
        width: '180px',
        sortable: true,
        cell: ({ value, row }) => {
          const label =
            value ||
            (row.academic_year ? academicYearLabelMap.get(String(row.academic_year)) : '') ||
            '-';
          return <span className="text-dark fw-medium">{label}</span>;
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        width: '120px',
        align: 'center',
        sortable: true,
        cell: ({ value }) => {
          const isActive = Number(value) === 1;
          return (
            <Badge
              bg={isActive ? 'success-subtle' : 'danger-subtle'}
              text={isActive ? 'success' : 'danger'}
              className={`border ${isActive ? 'border-success-subtle' : 'border-danger-subtle'}`}
            >
              <i className={`ti ${isActive ? 'ti-circle-check' : 'ti-circle-x'} me-1`}></i>
              {isActive ? 'Active' : 'Inactive'}
            </Badge>
          );
        },
      },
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
                to: `/admin/examinations/exams/edit/${encodeParam(row.id)}`,
              },
              {
                label: 'Delete',
                icon: 'ti ti-trash-x',
                variant: 'danger',
                onClick: () => handleDeleteClick(row),
              },
            ]}
          />
        ),
      },
    ],
    [academicYearLabelMap]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Exam List</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examinations</li>
              <li className="breadcrumb-item active" aria-current="page">
                Exam List
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={() => fetchExams(selectedAcademicYearId)}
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
                  onClick: handleExportCSV,
                },
              ]}
            />

            <Button
              as={Link}
              to="/admin/examinations/exams/add"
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
          <Row className="g-3">
            <Col md={4} lg={3}>
              <Form.Group controlId="examListAcademicYearFilter">
                <Form.Label className="fw-semibold mb-1">Academic Year</Form.Label>
                <AppSelect
                  id="exam-list-academic-year"
                  isClearable
                  isLoading={yearsLoading}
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
          </Row>
        </Card.Body>
      </Card>

      {/* Main DataTable */}
      <DataTable
        title="All Examinations"
        columns={columns}
        data={exams}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search exams..."
        emptyMessage="No examinations configured for the selected academic year."
      />

      {/* Delete Modal */}
      <Modal
        show={showDeleteModal}
        onHide={() => !isDeleting && setShowDeleteModal(false)}
        centered
      >
        <Modal.Header closeButton={!isDeleting}>
          <Modal.Title as="h5">Delete Exam</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete <strong>{deletingExam?.exam_name}</strong>? This action
          cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setShowDeleteModal(false)}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={isDeleting}>
            {isDeleting && <Spinner animation="border" size="sm" className="me-2" />}
            {isDeleting ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ExamList;
