import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  Card,
  Col,
  Dropdown,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import {
  fetchCertificateTemplatesApi,
  deleteCertificateTemplateApi,
} from '../../../api/adminCertificate.api';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import { encodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';

const CertificateTemplate = () => {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteModal, setDeleteModal] = useState({ show: false, id: null, name: '' });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchCertificateTemplatesApi().catch(() => null);
      if (res?.data && Array.isArray(res.data)) {
        setTemplates(res.data);
      } else if (Array.isArray(res)) {
        setTemplates(res);
      } else {
        setTemplates([]);
      }
    } catch (err) {
      console.error('Error loading certificate templates:', err);
      toast.error('Failed to load certificate templates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpenDelete = (tpl) => {
    setDeleteModal({ show: true, id: tpl.id, name: tpl.template_name });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.id) return;
    try {
      await deleteCertificateTemplateApi(deleteModal.id);
      toast.success('Certificate template deleted successfully.');
      setDeleteModal({ show: false, id: null, name: '' });
      loadData();
    } catch (err) {
      console.error('Error deleting template:', err);
      toast.error('Failed to delete certificate template.');
    }
  };

  // Filter and pagination
  const filteredTemplates = useMemo(() => {
    return templates.filter((tpl) => {
      if (!search) return true;
      const term = search.toLowerCase();
      return (
        (tpl.template_name || '').toLowerCase().includes(term) ||
        (tpl.certificate_heading || '').toLowerCase().includes(term) ||
        (tpl.category_name || '').toLowerCase().includes(term)
      );
    });
  }, [templates, search]);

  const totalPages = Math.ceil(filteredTemplates.length / itemsPerPage) || 1;

  const currentRecords = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredTemplates.slice(start, start + itemsPerPage);
  }, [filteredTemplates, currentPage, itemsPerPage]);

  // Checkbox handlers
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(currentRecords.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Export handlers
  const handleExportExcel = () => {
    const headers = ['Sl No.', 'Template Name', 'Status'];
    const rows = filteredTemplates.map((t, idx) => [
      idx + 1,
      `"${t.template_name || ''}"`,
      t.status === 1 || String(t.status) === '1' ? 'Active' : 'Inactive',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `certificate_templates_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };



  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Certificate Template List</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Class</li>
              <li className="breadcrumb-item active" aria-current="page">
                All Category
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              variant="outline-secondary"
              onClick={loadData}
              disabled={loading}
              title="Refresh"
              aria-label="Refresh"
            >
              {loading ? (
                <Spinner animation="border" size="sm" />
              ) : (
                <i className="ti ti-refresh"></i>
              )}
            </Button>

            <Dropdown align="end">
              <Dropdown.Toggle
                variant="outline-secondary"
                id="export-templates-dropdown"
                className="d-inline-flex align-items-center"
              >
                <i className="ti ti-file-export me-2"></i>Export
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item onClick={handleExportExcel}>
                  <i className="ti ti-file-type-xls text-success me-2"></i>Export as Excel
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>

            <Button
              as={Link}
              to="/admin/certificates/template/add"
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-square-rounded-plus me-2"></i>Add Template
            </Button>
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Templates List Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                All Template
              </Card.Title>
            </Col>
            <Col sm={5} md={4}>
              <InputGroup size="sm">
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search templates..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCurrentPage(1);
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
                <th className="text-center" style={{ width: '60px' }}>
                  <Form.Check
                    type="checkbox"
                    id="select-all"
                    className="d-inline-block mb-0"
                    checked={
                      currentRecords.length > 0 &&
                      currentRecords.every((r) => selectedIds.includes(r.id))
                    }
                    onChange={handleSelectAll}
                    aria-label="Select all templates"
                  />
                </th>
                <th className="text-center" style={{ width: '100px' }}>
                  Sl No.
                </th>
                <th className="text-center" style={{ minWidth: '220px' }}>
                  Template Name
                </th>
                <th className="text-center" style={{ width: '140px' }}>
                  Status
                </th>
                <th className="text-center" style={{ width: '120px' }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-4 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading certificate templates...
                  </td>
                </tr>
              ) : currentRecords.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-4">
                    <NoData
                      title="No Templates Found"
                      message="No certificate templates found."
                      imageHeight={80}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                currentRecords.map((tpl, idx) => {
                  const slNo = (currentPage - 1) * itemsPerPage + idx + 1;
                  const isActive = tpl.status === 1 || String(tpl.status) === '1';
                  return (
                    <tr key={tpl.id || idx}>
                      <td className="text-center">
                        <Form.Check
                          type="checkbox"
                          className="d-inline-block mb-0"
                          checked={selectedIds.includes(tpl.id)}
                          onChange={() => handleSelectRow(tpl.id)}
                          aria-label={`Select ${tpl.template_name || `template ${slNo}`}`}
                        />
                      </td>
                      <td className="text-center">{slNo}</td>
                      <td className="text-center">{tpl.template_name}</td>
                      <td className="text-center">
                        <Badge
                          bg={isActive ? 'success-subtle' : 'danger-subtle'}
                          text={isActive ? 'success' : 'danger'}
                          className="fw-semibold px-2 py-1"
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="text-center">
                        <TableActionMenu
                          items={[
                            {
                              label: 'Edit',
                              icon: 'ti ti-edit-circle text-primary',
                              to: `/admin/certificates/template/edit/${encodeParam(tpl.id)}`,
                            },
                            {
                              label: 'Delete',
                              icon: 'ti ti-trash-x',
                              variant: 'danger',
                              onClick: () => handleOpenDelete(tpl),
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
          page={currentPage}
          limit={itemsPerPage}
          total={filteredTemplates.length}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onLimitChange={(newLimit) => {
            setItemsPerPage(newLimit);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 25, 50, 100]}
          itemLabel="templates"
          loading={loading}
        />
      </Card>
      {/* /Templates List Card */}

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() => setDeleteModal({ show: false, id: null, name: '' })}
        centered
        size="sm"
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Delete Template
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center py-4">
          <i className="ti ti-trash-x text-danger display-5 mb-3 d-inline-block"></i>
          <p className="text-muted mb-0">
            Are you sure you want to delete <strong>&quot;{deleteModal.name}&quot;</strong>?
          </p>
        </Modal.Body>
        <Modal.Footer className="justify-content-center">
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, name: '' })}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete}>
            Yes, Delete
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default CertificateTemplate;
