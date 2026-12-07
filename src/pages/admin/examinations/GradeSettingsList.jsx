import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { Badge, Button, Col, Modal, Row, Spinner, Stack } from 'react-bootstrap';
import adminExaminationApi from '../../../api/adminExamination.api';
import DataTable from '../../../components/common/DataTable';
import TableActionMenu from '../../../components/common/TableActionMenu';
import { encodeParam } from '../../../utils/idHelper';

const GradeSettingsList = () => {
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);

  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingGrade, setDeletingGrade] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    fetchGrades();
    const handleBranchChange = () => fetchGrades();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, []);

  const fetchGrades = async () => {
    try {
      setLoading(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const params = {};
      if (activeBranchId && activeBranchId !== 'all') {
        params.branch_id = activeBranchId;
      }
      const res = await adminExaminationApi.getAllGrades(params);
      if (res?.data?.grades) {
        setGrades(res.data.grades);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load grade settings');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClick = (grade) => {
    setDeletingGrade(grade);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingGrade) return;
    try {
      setIsDeleting(true);
      await adminExaminationApi.deleteGrade(deletingGrade.id);
      toast.success('Grade deleted successfully');
      setShowDeleteModal(false);
      setDeletingGrade(null);
      fetchGrades();
    } catch (err) {
      toast.error(err.message || 'Failed to delete grade');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSelectAll = () => {
    if (selectedIds.length === grades.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(grades.map((g) => g.id));
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };


  const handleExportCSV = () => {
    if (grades.length === 0) return toast.info('No grades to export');
    let csv = 'Sl No.,Grade,Min Percentage,Max Percentage,Status\n';
    grades.forEach((g, idx) => {
      csv += `"${idx + 1}","${g.grade_name || ''}","${g.min_percentage}%","${g.max_percentage}%","${g.status === 1 ? 'Active' : 'Inactive'}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Grade_Settings_${new Date().toISOString().split('T')[0]}.csv`;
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
        accessorKey: 'grade_name',
        header: 'Grade',
        sortable: true,
        cell: ({ value, row }) => (
          <Link
            to={`/admin/examinations/grades/edit/${encodeParam(row.id)}`}
            className="fw-bold text-primary text-decoration-none"
          >
            {value}
          </Link>
        ),
      },
      {
        accessorKey: 'percentage',
        header: 'Percentage Range',
        sortable: true,
        align: 'center',
        cell: ({ row }) => (
          <Badge bg="light" text="dark" className="border fw-medium">
            {row.min_percentage}% - {row.max_percentage}%
          </Badge>
        ),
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
                to: `/admin/examinations/grades/edit/${encodeParam(row.id)}`,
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
    []
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Grade Settings</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examinations</li>
              <li className="breadcrumb-item active" aria-current="page">
                Grade Settings
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={fetchGrades}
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
              to="/admin/examinations/grades/add"
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Grade
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Main DataTable */}
      <DataTable
        title="All Grade Scales"
        subtitle="Manage performance evaluation scales and percentage boundaries."
        columns={columns}
        data={grades}
        loading={loading}
        selectable={true}
        selectedIds={selectedIds}
        onSelectRow={handleSelectRow}
        onSelectAll={handleSelectAll}
        searchPlaceholder="Search grade name..."
        emptyMessage="No grade configurations registered in the system."
      />

      {/* Delete Modal */}
      <Modal
        show={showDeleteModal}
        onHide={() => !isDeleting && setShowDeleteModal(false)}
        centered
      >
        <Modal.Header closeButton={!isDeleting}>
          <Modal.Title as="h5">Delete Grade Setting</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete Grade <strong>{deletingGrade?.grade_name}</strong>? This
          action cannot be undone.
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

export default GradeSettingsList;
