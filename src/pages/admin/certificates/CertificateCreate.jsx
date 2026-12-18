import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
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
import {
  fetchIssuedCertificatesApi,
  deleteIssuedCertificateApi,
  downloadIssuedCertificatePdfApi,
  downloadBulkIssuedCertificatesPdfApi,
} from '../../../api/adminCertificate.api';

import Avatar from '../../../components/common/Avatar';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';
import { openPdfLoadingTab, openPdfBlobInTab } from '../../../pdf/pdfEngine';

const CertificateCreate = () => {
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);

  // Delete confirmation modal
  const [deleteModal, setDeleteModal] = useState({ show: false, id: null, name: '' });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchIssuedCertificatesApi().catch(() => null);

      if (res?.data && Array.isArray(res.data)) {
        setCertificates(res.data);
      } else if (Array.isArray(res)) {
        setCertificates(res);
      } else {
        setCertificates([]);
      }
    } catch (err) {
      console.error('Error loading issued certificates:', err);
      toast.error('Failed to load student certificates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filter & Pagination
  const filteredCertificates = useMemo(() => {
    if (!search.trim()) return certificates;
    const term = search.toLowerCase();
    return certificates.filter((cert) => {
      const studentName = `${cert.first_name || ''} ${cert.last_name || ''}`.toLowerCase();
      return (
        studentName.includes(term) ||
        (cert.admission_number || '').toLowerCase().includes(term) ||
        (cert.primary_contact_number || '').toLowerCase().includes(term) ||
        (cert.email_address || '').toLowerCase().includes(term) ||
        (cert.class_name || '').toLowerCase().includes(term) ||
        (cert.section_name || '').toLowerCase().includes(term) ||
        (cert.template_name || '').toLowerCase().includes(term) ||
        (cert.category_name || '').toLowerCase().includes(term)
      );
    });
  }, [certificates, search]);

  const totalPages = Math.ceil(filteredCertificates.length / pageSize) || 1;

  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredCertificates.slice(start, start + pageSize);
  }, [filteredCertificates, currentPage, pageSize]);

  // Checkbox handlers
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(paginatedRecords.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Delete Action
  const handleDeleteConfirm = async () => {
    if (!deleteModal.id) return;
    try {
      await deleteIssuedCertificateApi(deleteModal.id);
      toast.success('Certificate deleted successfully.');
      setDeleteModal({ show: false, id: null, name: '' });
      setSelectedIds((prev) => prev.filter((id) => id !== deleteModal.id));
      loadData();
    } catch (err) {
      console.error('Error deleting certificate:', err);
      toast.error('Failed to delete certificate.');
    }
  };

  // Open certificate directly in browser native PDF viewer (View/Save)
  const handleOpenPdfViewer = async (cert) => {
    const studentName = `${cert.first_name || cert.student_name || ''} ${cert.last_name || ''}`.trim();
    const viewerTab = openPdfLoadingTab(
      studentName ? `Certificate - ${studentName}` : 'Opening Certificate PDF...',
      'Loading certificate into browser PDF viewer. Please wait...'
    );
    try {
      const blob = await downloadIssuedCertificatePdfApi(cert.id);
      const safeName = (studentName || `certificate_${cert.id}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      openPdfBlobInTab(blob, {
        viewerTab,
        fallbackFileName: `Certificate_${safeName}.pdf`,
      });
    } catch (err) {
      if (viewerTab && !viewerTab.closed) {
        viewerTab.close();
      }
      console.error('Error opening certificate PDF in viewer:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to open certificate PDF.');
    }
  };

  // Export bulk or filtered certificates directly in browser PDF viewer
  const handleExportPdf = async () => {
    const certsToExport =
      selectedIds.length > 0
        ? certificates.filter((c) => selectedIds.includes(c.id))
        : filteredCertificates;

    if (certsToExport.length === 0) {
      toast.warning('No certificates available to export.');
      return;
    }

    const viewerTab = openPdfLoadingTab(
      'Student Certificates',
      'Loading certificates into browser PDF viewer. Please wait...'
    );
    try {
      const certIds = certsToExport.map((c) => c.id).filter(Boolean);
      const blob =
        certIds.length === 1
          ? await downloadIssuedCertificatePdfApi(certIds[0])
          : await downloadBulkIssuedCertificatesPdfApi({ ids: certIds });

      openPdfBlobInTab(blob, {
        viewerTab,
        fallbackFileName: 'Student_Certificates.pdf',
      });
    } catch (err) {
      if (viewerTab && !viewerTab.closed) {
        viewerTab.close();
      }
      console.error('PDF export error:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to open certificates PDF.');
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Student Certificate List</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Manage Certificate</li>
              <li className="breadcrumb-item active" aria-current="page">
                All Student Certificate
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-secondary"
              className="d-inline-flex align-items-center"
              onClick={handleExportPdf}
            >
              <i className="ti ti-file-type-pdf me-2"></i>Export PDF
            </Button>
            <Button
              as={Link}
              to="/admin/certificates/create/add"
              variant="primary"
              className="d-inline-flex align-items-center"
            >
              <i className="ti ti-plus me-1"></i>Add
            </Button>
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Main Table Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                All Student Certificate
              </Card.Title>
            </Col>
            <Col sm={5} md={4}>
              <InputGroup>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search..."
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
                <th className="text-center" style={{ width: '50px', whiteSpace: 'nowrap' }}>
                  <Form.Check
                    type="checkbox"
                    id="select-all"
                    className="d-inline-block mb-0"
                    checked={
                      paginatedRecords.length > 0 &&
                      paginatedRecords.every((r) => selectedIds.includes(r.id))
                    }
                    onChange={handleSelectAll}
                    aria-label="Select all certificates"
                  />
                </th>
                <th className="text-center" style={{ width: '70px', whiteSpace: 'nowrap' }}>
                  Sl No.
                </th>
                <th className="text-center" style={{ width: '150px', whiteSpace: 'nowrap' }}>
                  Admission No.
                </th>
                <th className="text-center" style={{ width: '240px', whiteSpace: 'nowrap' }}>
                  Name
                </th>
                <th className="text-center" style={{ width: '140px', whiteSpace: 'nowrap' }}>
                  Phone
                </th>
                <th className="text-center" style={{ width: '220px', whiteSpace: 'nowrap' }}>
                  Email
                </th>
                <th className="text-center" style={{ width: '90px', whiteSpace: 'nowrap' }}>
                  Gender
                </th>
                <th className="text-center" style={{ width: '75px', whiteSpace: 'nowrap' }}>
                  Class
                </th>
                <th className="text-center" style={{ width: '75px', whiteSpace: 'nowrap' }}>
                  Section
                </th>
                <th className="text-center" style={{ width: '80px', whiteSpace: 'nowrap' }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading student certificates...
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-4">
                    <NoData
                      title="No Certificates Found"
                      message="No student certificates found."
                      imageHeight={80}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((cert, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx;
                  const isSelected = selectedIds.includes(cert.id);
                  const fullName =
                    `${cert.first_name || ''} ${cert.last_name || ''}`.trim() || '-';
                  const admissionNo = cert.admission_number || cert.admission_no || '-';
                  const phone = cert.primary_contact_number || cert.phone || '-';
                  const email = cert.email_address || cert.email || '-';
                  const gender =
                    cert.gender === '1' ||
                    cert.gender === 1 ||
                    String(cert.gender).toLowerCase() === 'male'
                      ? 'Male'
                      : cert.gender === '2' ||
                        cert.gender === 2 ||
                        String(cert.gender).toLowerCase() === 'female'
                      ? 'Female'
                      : cert.gender || '-';
                  const rollNo =
                    cert.roll_number !== undefined && cert.roll_number !== null
                      ? String(cert.roll_number)
                      : '-';
                  const clsName = cert.class_name || '-';
                  const secName = cert.section_name || '-';

                  return (
                    <tr key={cert.id || idx}>
                      <td className="text-center">
                        <Form.Check
                          type="checkbox"
                          className="d-inline-block mb-0"
                          data-id={cert.student_id || cert.id}
                          checked={isSelected}
                          onChange={() => handleSelectRow(cert.id)}
                          aria-label={`Select ${fullName}`}
                        />
                      </td>
                      <td className="text-center text-dark" style={{ whiteSpace: 'nowrap' }}>
                        {globalIdx + 1}
                      </td>
                      <td
                        className="text-center text-dark fw-medium"
                        style={{ whiteSpace: 'nowrap' }}
                      >
                        {admissionNo}
                      </td>
                      <td className="text-center" style={{ whiteSpace: 'nowrap' }}>
                        <div className="d-flex align-items-center justify-content-center">
                          <Avatar
                            src={cert.picture}
                            name={fullName}
                            size={36}
                            className="me-2"
                          />
                          <div className="text-start">
                            <p className="text-dark fw-semibold mb-0">{fullName}</p>
                            <span className="text-muted small">Roll No : {rollNo}</span>
                          </div>
                        </div>
                      </td>
                      <td className="text-center text-dark" style={{ whiteSpace: 'nowrap' }}>
                        {phone}
                      </td>
                      <td className="text-center text-dark" style={{ whiteSpace: 'nowrap' }}>
                        {email}
                      </td>
                      <td className="text-center text-dark" style={{ whiteSpace: 'nowrap' }}>
                        {gender}
                      </td>
                      <td className="text-center text-dark" style={{ whiteSpace: 'nowrap' }}>
                        {clsName}
                      </td>
                      <td className="text-center text-dark" style={{ whiteSpace: 'nowrap' }}>
                        {secName}
                      </td>
                      <td className="text-center" style={{ whiteSpace: 'nowrap' }}>
                        <TableActionMenu
                          items={[
                            {
                              label: 'View/Save',
                              icon: 'ti ti-file-text text-primary',
                              onClick: () => handleOpenPdfViewer(cert),
                            },
                            {
                              label: 'Delete',
                              icon: 'ti ti-trash-x',
                              variant: 'danger',
                              onClick: () =>
                                setDeleteModal({
                                  show: true,
                                  id: cert.id,
                                  name: fullName,
                                }),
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
          limit={pageSize}
          total={filteredCertificates.length}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onLimitChange={(newLimit) => {
            setPageSize(newLimit);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 25, 50, 100]}
          itemLabel="certificates"
          loading={loading}
        />
      </Card>

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() => setDeleteModal({ show: false, id: null, name: '' })}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Delete Certificate
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="text-center p-4">
          <span
            className="d-inline-flex align-items-center justify-content-center bg-danger-subtle text-danger rounded-circle mb-3"
            style={{ width: '60px', height: '60px', fontSize: '28px' }}
          >
            <i className="ti ti-trash-x"></i>
          </span>
          <p className="text-muted mb-0">
            Are you sure you want to delete certificate for{' '}
            <strong>&quot;{deleteModal.name}&quot;</strong>? This action cannot be undone.
          </p>
        </Modal.Body>
        <Modal.Footer className="justify-content-center">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => setDeleteModal({ show: false, id: null, name: '' })}
          >
            Cancel
          </Button>
          <Button type="button" variant="danger" onClick={handleDeleteConfirm}>
            Yes, Delete
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default CertificateCreate;
