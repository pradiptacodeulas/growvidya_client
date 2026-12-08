import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Col, Dropdown, Form, InputGroup, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
  getSalaryDatesApi,
  createSalaryDateApi,
  updateSalaryDateApi,
  deleteSalaryDateApi,
} from '../../../api/adminMiscSetting.api';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';

const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

const SalaryDate = () => {
  const [salaryDates, setSalaryDates] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // Add / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [formData, setFormData] = useState({ salary_date: '', status: 1 });
  const [submitting, setSubmitting] = useState(false);

  // Delete Modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [activeSalaryDate, setActiveSalaryDate] = useState(null);

  // Fetch Salary Dates
  const fetchSalaryDates = async () => {
    try {
      setLoading(true);
      const res = await getSalaryDatesApi({
        page,
        limit,
        search,
      });
      if (res && res.data) {
        setSalaryDates(res.data.salaryDates || []);
        setActiveSalaryDate(res.data.activeSalaryDate || null);
        setTotal(res.data.pagination?.total || 0);
      }
    } catch (err) {
      console.error('Error fetching salary dates:', err);
      toast.error('Failed to load salary dates.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSalaryDates();
    const handleBranchChange = () => fetchSalaryDates();
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [page, limit, search]);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditItem(null);
    // Default to today's date in YYYY-MM-DD format
    const today = new Date().toISOString().split('T')[0];
    setFormData({ salary_date: today, status: 1 });
    setShowModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (item) => {
    setEditItem(item);
    setFormData({
      salary_date: item.salary_date || '',
      status: Number(item.status) === 1 ? 1 : 2,
    });
    setShowModal(true);
  };

  // Save Salary Date
  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.salary_date) {
      toast.error('Please select salary date.');
      return;
    }

    try {
      setSubmitting(true);
      if (editItem) {
        await updateSalaryDateApi(editItem.id, formData);
        toast.success('Salary date updated successfully.');
      } else {
        await createSalaryDateApi(formData);
        toast.success('Salary date added successfully.');
      }
      setShowModal(false);
      await fetchSalaryDates();
      window.dispatchEvent(new Event('salary_date_updated'));
    } catch (err) {
      console.error('Error saving salary date:', err);
      toast.error(err.response?.data?.message || 'Failed to save salary date.');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Action
  const confirmDelete = (item) => {
    setDeleteTarget(item);
    setShowDeleteModal(true);
  };

  const handleExecuteDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await deleteSalaryDateApi(deleteTarget.id);
      toast.success('Salary date deleted successfully.');
      setShowDeleteModal(false);
      await fetchSalaryDates();
      window.dispatchEvent(new Event('salary_date_updated'));
    } catch (err) {
      console.error('Error deleting salary date:', err);
      toast.error(err.response?.data?.message || 'Failed to delete salary date.');
    } finally {
      setDeleting(false);
    }
  };

  // Export to Excel / CSV
  const handleExportExcel = () => {
    if (salaryDates.length === 0) {
      toast.warning('No data to export.');
      return;
    }
    const headers = ['Sl No.', 'Salary Date', 'Status'];
    const rows = salaryDates.map((item, idx) => [
      idx + 1,
      item.salary_date,
      Number(item.status) === 1 ? 'Active' : 'Inactive',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `salary_date_settings_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Salary Date Settings</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Salary Date Settings</li>
              <li className="breadcrumb-item active" aria-current="page">
                Salary Date Settings
              </li>
            </ol>
          </nav>
        </Col>

        {/* Top Right Actions */}
        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            title="Refresh"
            onClick={fetchSalaryDates}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>

          <Dropdown align="end">
            <Dropdown.Toggle variant="light" className="border fw-medium d-inline-flex align-items-center" id="salary-date-export-dropdown">
              <i className="ti ti-file-export me-2"></i>Export
            </Dropdown.Toggle>
            <Dropdown.Menu className="p-2 shadow-sm">
              <Dropdown.Item className="rounded-1 d-flex align-items-center py-2" onClick={handleExportExcel}>
                <i className="ti ti-file-type-xls me-2 text-success fs-5"></i>Export as Excel
              </Dropdown.Item>
            </Dropdown.Menu>
          </Dropdown>

          <Button
            type="button"
            variant="primary"
            className="d-flex align-items-center"
            onClick={handleOpenAdd}
          >
            <i className="ti ti-plus me-1"></i>Add
          </Button>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Salary Date Card */}
      <Card className="shadow-sm border-0">
        <Card.Header className="bg-white py-3">
          <Row className="align-items-center justify-content-between g-2">
            <Col md={7}>
              <Card.Title as="h5" className="mb-1 fw-bold">
                Salary Date Configuration
              </Card.Title>
              <small className="text-muted">
                The active salary payment date configured here is automatically used by the system when managing salary payments.
              </small>
            </Col>
            <Col md={5} className="d-flex flex-wrap align-items-center justify-content-md-end gap-2">
              {activeSalaryDate && (
                <>
                  <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle px-3 py-2">
                    <i className="ti ti-calendar-check me-1"></i>
                    Active Payment Date: <strong>{activeSalaryDate.configured_salary_date}</strong> (Day {activeSalaryDate.salary_day} of month)
                  </Badge>
                  <Button as={Link} to="/admin/payroll/salary" size="sm" variant="outline-primary">
                    <i className="ti ti-receipt-rupee me-1"></i>Manage Salary Payments
                  </Button>
                </>
              )}
            </Col>
          </Row>
          <Row className="mt-3 justify-content-end">
            <Col sm={6} md={4}>
              <InputGroup size="sm">
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search salary dates..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th className="text-center" style={{ width: '15%' }}>
                  Sl No.
                </th>
                <th className="text-center" style={{ width: '45%' }}>
                  Date
                </th>
                <th className="text-center" style={{ width: '20%' }}>
                  Status
                </th>
                <th className="text-center" style={{ width: '20%' }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="4" className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" className="me-2" />
                    Loading salary dates...
                  </td>
                </tr>
              ) : salaryDates.length === 0 ? (
                <tr>
                  <td colSpan="4" className="text-center py-4">
                    <NoData
                      title="No Salary Dates Found"
                      message="No salary date records found."
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                salaryDates.map((item, idx) => {
                  const isActive = Number(item.status) === 1 || item.status === '1' || item.status === true;

                  return (
                    <tr key={item.id}>
                      <td className="text-center">{(page - 1) * limit + idx + 1}</td>
                      <td className="text-center fw-medium text-dark">{item.salary_date}</td>
                      <td className="text-center">
                        <Badge
                          bg={isActive ? 'success-subtle' : 'danger-subtle'}
                          text={isActive ? 'success-emphasis' : 'danger-emphasis'}
                          className={`border ${isActive ? 'border-success-subtle' : 'border-danger-subtle'}`}
                        >
                          <i className={`ti ${isActive ? 'ti-circle-check' : 'ti-circle-x'} me-1`}></i>
                          {isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="text-center">
                        <TableActionMenu
                          items={[
                            {
                              label: 'Edit',
                              icon: 'ti ti-edit-circle text-primary',
                              onClick: () => handleOpenEdit(item),
                            },
                            {
                              label: 'Delete',
                              icon: 'ti ti-trash-x',
                              variant: 'danger',
                              onClick: () => confirmDelete(item),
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

        <TablePaginationFooter
          page={page}
          limit={limit}
          total={total}
          totalPages={totalPages}
          onPageChange={(nextPage) => setPage(nextPage)}
          onLimitChange={(nextLimit) => {
            setLimit(nextLimit);
            setPage(1);
          }}
          itemLabel="entries"
          loading={loading}
        />
      </Card>
      {/* /Salary Date Card */}

      {/* ==================== ADD / EDIT MODAL ==================== */}
      <Modal show={showModal} onHide={() => setShowModal(false)} centered>
        <Form onSubmit={handleSave}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold text-dark">
              {editItem ? 'Edit Salary Date' : 'Add Salary Date'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="salaryDateInput">
              <Form.Label className="text-dark fw-medium small">
                Salary Date <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="date"
                value={formData.salary_date}
                onChange={(e) => setFormData({ ...formData, salary_date: e.target.value })}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="salaryDateStatus">
              <Form.Label className="text-dark fw-medium small">Status</Form.Label>
              <AppSelect
                inputId="salaryDateStatus"
                options={STATUS_OPTIONS}
                value={
                  STATUS_OPTIONS.find((o) => Number(o.value) === Number(formData.status)) ||
                  STATUS_OPTIONS[0]
                }
                onChange={(opt) =>
                  setFormData({ ...formData, status: opt ? Number(opt.value) : 1 })
                }
                isClearable={false}
                isSearchable={false}
                isDisabled={submitting}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button type="button" variant="outline-secondary" size="sm" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? 'Saving...' : editItem ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ==================== DELETE CONFIRMATION MODAL ==================== */}
      <Modal show={showDeleteModal} onHide={() => setShowDeleteModal(false)} centered size="sm">
        <Modal.Body className="text-center py-4">
          <i className="ti ti-alert-triangle text-danger fs-1 d-block mb-3"></i>
          <h5 className="text-dark fw-bold mb-2">Delete Confirmation</h5>
          <p className="text-muted small mb-4">
            Are you sure you want to delete salary date{' '}
            <strong className="text-dark">{deleteTarget?.salary_date}</strong>? This action cannot be undone.
          </p>
          <div className="d-flex justify-content-center gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              size="sm"
              className="px-3"
              onClick={() => setShowDeleteModal(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              className="px-3"
              onClick={handleExecuteDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </Button>
          </div>
        </Modal.Body>
      </Modal>
    </div>
  );
};

export default SalaryDate;
