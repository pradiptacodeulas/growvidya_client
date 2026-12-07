import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import adminExaminationApi from '../../../api/adminExamination.api';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';

const ExamTypeList = () => {
  const [examTypes, setExamTypes] = useState([]);
  const [loading, setLoading] = useState(true);

  // Search & Pagination States
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Sorting State
  const [sortField, setSortField] = useState('exam_id'); // default grouping by exam
  const [sortAsc, setSortAsc] = useState(true);

  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingItem, setDeletingItem] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    fetchExamTypes();
    const handleBranchChange = () => fetchExamTypes();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, []);

  const fetchExamTypes = async () => {
    try {
      setLoading(true);
      const activeBranchId = localStorage.getItem('active_branch_id');
      const params = {};
      if (activeBranchId && activeBranchId !== 'all') {
        params.branch_id = activeBranchId;
      }
      const res = await adminExaminationApi.getAllExamTypes(params);
      const list = Array.isArray(res?.data?.examTypes)
        ? res.data.examTypes
        : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : [];
      setExamTypes(list);
    } catch (err) {
      toast.error(err.message || 'Failed to load exam types list');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteClick = (item) => {
    setDeletingItem(item);
    setShowDeleteModal(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    try {
      setIsDeleting(true);
      await adminExaminationApi.deleteExamType(deletingItem.id);
      toast.success('Exam type deleted successfully');
      setShowDeleteModal(false);
      setDeletingItem(null);
      fetchExamTypes();
    } catch (err) {
      toast.error(err.message || 'Failed to delete exam type');
    } finally {
      setIsDeleting(false);
    }
  };


  const handleExportCSV = () => {
    if (examTypes.length === 0) return toast.info('No exam types to export');
    let csv = 'Sl No.,Exam,Exam Type Name,Sort Order,Status\n';
    orderedData.forEach((t, idx) => {
      csv += `"${idx + 1}","${t.exam_name || ''}","${t.exam_type || t.type_name || ''}","${t.sort_order ?? ''}","${Number(t.status) === 1 ? 'Active' : 'Inactive'}"\n`;
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Exam_Types_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 1. Filter by search term
  const filteredData = useMemo(() => {
    if (!searchTerm.trim()) return examTypes;
    const term = searchTerm.toLowerCase().trim();
    return examTypes.filter((t) => {
      const exam = String(t.exam_name || '').toLowerCase();
      const typeName = String(t.exam_type || t.type_name || '').toLowerCase();
      const status = Number(t.status) === 1 ? 'active' : 'inactive';
      return exam.includes(term) || typeName.includes(term) || status.includes(term);
    });
  }, [examTypes, searchTerm]);

  // 2. Sort by Exam grouping first, then by sort_order / field
  const orderedData = useMemo(() => {
    const list = [...filteredData];

    return list.sort((a, b) => {
      // Default / Primary: Group by exam_id or exam_name
      if (sortField === 'exam_id' || sortField === 'exam') {
        const examA = Number(a.exam_id) || 0;
        const examB = Number(b.exam_id) || 0;
        if (examA !== examB) {
          return sortAsc ? examA - examB : examB - examA;
        }
        // Within the same exam, sort by sort_order
        const orderA = Number(a.sort_order) || 0;
        const orderB = Number(b.sort_order) || 0;
        return orderA - orderB;
      }

      // Sort by Exam Type Name
      if (sortField === 'exam_type') {
        const valA = String(a.exam_type || a.type_name || '');
        const valB = String(b.exam_type || b.type_name || '');
        const cmp = valA.localeCompare(valB, undefined, { numeric: true });
        return sortAsc ? cmp : -cmp;
      }

      // Sort by Sort Order
      if (sortField === 'sort_order') {
        const orderA = Number(a.sort_order) || 0;
        const orderB = Number(b.sort_order) || 0;
        return sortAsc ? orderA - orderB : orderB - orderA;
      }

      // Sort by Status
      if (sortField === 'status') {
        const statA = Number(a.status) || 0;
        const statB = Number(b.status) || 0;
        return sortAsc ? statA - statB : statB - statA;
      }

      return 0;
    });
  }, [filteredData, sortField, sortAsc]);

  // 3. Paginate
  const totalRecords = orderedData.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const validPage = Math.min(currentPage, totalPages);

  const paginatedData = useMemo(() => {
    const start = (validPage - 1) * pageSize;
    return orderedData.slice(start, start + pageSize);
  }, [orderedData, validPage, pageSize]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Exam Type List</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Examinations</li>
              <li className="breadcrumb-item active" aria-current="page">
                Exam Types
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={fetchExamTypes}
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
              to="/admin/examinations/exam-types/add"
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Exam Type
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Main Card Container */}
      <Card className="shadow-sm">
        {/* Header Toolbar */}
        <Card.Header className="bg-white py-3">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                All Exam Types
              </Card.Title>
              <div className="text-muted small mt-1">
                Exam types grouped by examination with sort order and active status.
              </div>
            </Col>

            <Col xs={12} md="auto" className="ms-md-auto">
              <InputGroup size="sm" style={{ minWidth: '220px', maxWidth: '300px' }}>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  placeholder="Search exam or type..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
                {searchTerm && (
                  <Button
                    variant="outline-secondary"
                    onClick={() => {
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                    title="Clear search"
                  >
                    <i className="ti ti-x"></i>
                  </Button>
                )}
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        {/* Responsive Table */}
        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th
                  style={{ width: '70px', cursor: 'pointer', userSelect: 'none' }}
                  className="text-center text-nowrap"
                  onClick={() => handleSort('exam_id')}
                >
                  Sl No.{' '}
                  {sortField === 'exam_id' && (
                    <i
                      className={`ti ti-arrow-${sortAsc ? 'up' : 'down'} small ms-1 text-primary`}
                    ></i>
                  )}
                </th>
                <th
                  style={{ minWidth: '150px', cursor: 'pointer', userSelect: 'none' }}
                  className="text-nowrap"
                  onClick={() => handleSort('exam')}
                >
                  Exam{' '}
                  {sortField === 'exam' && (
                    <i
                      className={`ti ti-arrow-${sortAsc ? 'up' : 'down'} small ms-1 text-primary`}
                    ></i>
                  )}
                </th>
                <th
                  style={{ minWidth: '200px', cursor: 'pointer', userSelect: 'none' }}
                  className="text-nowrap"
                  onClick={() => handleSort('exam_type')}
                >
                  Exam Type Name{' '}
                  {sortField === 'exam_type' && (
                    <i
                      className={`ti ti-arrow-${sortAsc ? 'up' : 'down'} small ms-1 text-primary`}
                    ></i>
                  )}
                </th>
                <th
                  style={{ width: '130px', cursor: 'pointer', userSelect: 'none' }}
                  className="text-center text-nowrap"
                  onClick={() => handleSort('sort_order')}
                >
                  Sort Order{' '}
                  {sortField === 'sort_order' && (
                    <i
                      className={`ti ti-arrow-${sortAsc ? 'up' : 'down'} small ms-1 text-primary`}
                    ></i>
                  )}
                </th>
                <th
                  style={{ width: '120px', cursor: 'pointer', userSelect: 'none' }}
                  className="text-center text-nowrap"
                  onClick={() => handleSort('status')}
                >
                  Status{' '}
                  {sortField === 'status' && (
                    <i
                      className={`ti ti-arrow-${sortAsc ? 'up' : 'down'} small ms-1 text-primary`}
                    ></i>
                  )}
                </th>
                <th style={{ width: '90px' }} className="text-center">
                  Action
                </th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading exam types...
                  </td>
                </tr>
              ) : paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-5 text-muted">
                    <i className="ti ti-database-off fs-3 d-block mb-1 opacity-50"></i>
                    No exam types found.
                  </td>
                </tr>
              ) : (
                paginatedData.map((row, idx) => {
                  const globalIndex = (validPage - 1) * pageSize + idx + 1;

                  // Show exam_name only on the first row of that exam group in current page
                  const isFirstOfExam =
                    idx === 0 ||
                    String(row.exam_id) !== String(paginatedData[idx - 1].exam_id);

                  const isActive = Number(row.status) === 1;

                  return (
                    <tr key={`exam-type-${row.id}-${idx}`}>
                      {/* Sl No. */}
                      <td className="text-center">
                        <span className="text-muted fw-medium">{globalIndex}</span>
                      </td>

                      {/* Exam Group Badge */}
                      <td>
                        {isFirstOfExam ? (
                          <Badge
                            bg="primary-subtle"
                            text="primary"
                            className="border border-primary-subtle fw-semibold"
                          >
                            {row.exam_name || '—'}
                          </Badge>
                        ) : null}
                      </td>

                      {/* Exam Type Name */}
                      <td>
                        <Link
                          to={`/admin/examinations/exam-types/edit/${encodeParam(row.id)}`}
                          className="fw-semibold text-primary text-decoration-none"
                        >
                          {row.exam_type || row.type_name || '—'}
                        </Link>
                      </td>

                      {/* Sort Order */}
                      <td className="text-center">
                        <span className="text-muted fw-medium">
                          {row.sort_order !== undefined && row.sort_order !== null
                            ? row.sort_order
                            : '—'}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="text-center">
                        <Badge
                          bg={isActive ? 'success-subtle' : 'danger-subtle'}
                          text={isActive ? 'success' : 'danger'}
                          className={`border ${
                            isActive ? 'border-success-subtle' : 'border-danger-subtle'
                          }`}
                        >
                          <i
                            className={`ti ti-point-filled ${
                              isActive ? 'text-success' : 'text-danger'
                            } me-1`}
                          ></i>
                          {isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>

                      {/* Action Menu */}
                      <td className="text-center">
                        <TableActionMenu
                          placement={
                            idx >= Math.max(0, paginatedData.length - 2) ? 'top-end' : 'bottom-end'
                          }
                          items={[
                            {
                              label: 'Edit',
                              icon: 'ti ti-edit-circle text-primary',
                              to: `/admin/examinations/exam-types/edit/${encodeParam(row.id)}`,
                            },
                            {
                              label: 'Delete',
                              icon: 'ti ti-trash-x',
                              variant: 'danger',
                              onClick: () => handleDeleteClick(row),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>

        {!loading && totalRecords > 0 && (
          <TablePaginationFooter
            page={validPage}
            limit={pageSize}
            total={totalRecords}
            totalPages={totalPages}
            onPageChange={(newPage) => setCurrentPage(newPage)}
            onLimitChange={(newLimit) => {
              setPageSize(newLimit);
              setCurrentPage(1);
            }}
            pageSizeOptions={[10, 25, 50, 100]}
            itemLabel="entries"
            loading={loading}
          />
        )}
      </Card>

      {/* Delete Confirmation Modal */}
      <Modal
        show={showDeleteModal}
        onHide={() => !isDeleting && setShowDeleteModal(false)}
        centered
      >
        <Modal.Header closeButton={!isDeleting}>
          <Modal.Title as="h5">Delete Exam Type</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete{' '}
          <strong>{deletingItem?.exam_type || deletingItem?.type_name}</strong>
          {deletingItem?.exam_name ? (
            <>
              {' '}
              from <strong>{deletingItem.exam_name}</strong>
            </>
          ) : null}
          ? This action cannot be undone.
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

export default ExamTypeList;
