import { getBorderUrl } from '../../../utils/url.util';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  ButtonGroup,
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
  fetchCertificateBordersApi,
  uploadCertificateBorderApi,
  updateCertificateBorderApi,
  deleteCertificateBorderApi,
} from '../../../api/adminCertificate.api';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const CertificateBorder = () => {
  const [borders, setBorders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('table'); // 'table' or 'grid'
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);

  // Upload Modal State
  const [uploadModal, setUploadModal] = useState({
    show: false,
    file: null,
    previewUrl: null,
    dimensions: null, // { width, height, ratio, isA4Landscape, isA4Portrait }
    status: '1',
    uploading: false,
  });
  const fileInputRef = useRef(null);

  // Delete Modal State
  const [deleteModal, setDeleteModal] = useState({
    show: false,
    id: null,
    name: '',
  });

  // Image Preview Modal State
  const [previewModal, setPreviewModal] = useState({
    show: false,
    border: null,
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchCertificateBordersApi().catch(() => null);
      if (res?.data && Array.isArray(res.data)) {
        setBorders(res.data);
      } else if (Array.isArray(res)) {
        setBorders(res);
      } else {
        setBorders([]);
      }
    } catch (err) {
      console.error('Error loading certificate borders:', err);
      toast.error('Failed to load certificate borders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Filter and Pagination
  const filteredBorders = useMemo(() => {
    return borders.filter((b) => {
      // Search filter
      if (search.trim()) {
        const term = search.toLowerCase();
        const titleStr = (b.title || `Border #${b.id}`).toLowerCase();
        const idStr = String(b.id || '');
        if (!titleStr.includes(term) && !idStr.includes(term)) {
          return false;
        }
      }
      // Status filter
      if (statusFilter !== '') {
        if (String(b.status) !== String(statusFilter)) {
          return false;
        }
      }
      return true;
    });
  }, [borders, search, statusFilter]);

  const totalPages = Math.ceil(filteredBorders.length / pageSize) || 1;

  const currentRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredBorders.slice(start, start + pageSize);
  }, [filteredBorders, currentPage, pageSize]);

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

  // Standard A4 Portrait Print Dimensions (300 DPI)
  const TARGET_A4_WIDTH = 2480;
  const TARGET_A4_HEIGHT = 3508;

  const convertToA4Portrait = (img, originalFileName) => {
    return new Promise((resolve) => {
      const canvas = document.createElement('canvas');
      canvas.width = TARGET_A4_WIDTH;
      canvas.height = TARGET_A4_HEIGHT;
      const ctx = canvas.getContext('2d');

      // 1. Fill clean white canvas background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, TARGET_A4_WIDTH, TARGET_A4_HEIGHT);

      // 2. Scale and draw image edge-to-edge onto A4 Portrait canvas
      ctx.drawImage(img, 0, 0, TARGET_A4_WIDTH, TARGET_A4_HEIGHT);

      // 3. Export high-quality JPEG Blob
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          const safeName = originalFileName
            ? originalFileName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_')
            : 'border';
          const a4File = new File([blob], `${safeName}-a4.jpg`, { type: 'image/jpeg' });
          const a4PreviewUrl = URL.createObjectURL(blob);
          resolve({ a4File, a4PreviewUrl });
        },
        'image/jpeg',
        0.95
      );
    });
  };

  // Upload Modal Handlers
  const handleOpenUpload = () => {
    setUploadModal({
      show: true,
      file: null,
      previewUrl: null,
      dimensions: null,
      status: '1',
      uploading: false,
      converting: false,
    });
  };

  const processSelectedFile = async (file) => {
    if (!file) return;

    // Validate JPG/JPEG extension and mime type
    const isJpgExt = /\.(jpe?g)$/i.test(file.name);
    const isJpgMime = file.type === 'image/jpeg' || file.type === 'image/jpg' || file.type === '';
    if (!isJpgExt && !isJpgMime) {
      toast.error('Please select a JPG/JPEG image (.jpg, .jpeg).');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      toast.error('Image file size must be less than 25MB.');
      return;
    }

    setUploadModal((prev) => ({ ...prev, converting: true }));

    const rawUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      const origWidth = img.naturalWidth || img.width;
      const origHeight = img.naturalHeight || img.height;

      // Auto-convert any JPG dimensions to standard A4 Portrait
      const result = await convertToA4Portrait(img, file.name);
      if (!result) {
        toast.error('Failed to convert image to A4 Portrait.');
        setUploadModal((prev) => ({ ...prev, converting: false }));
        return;
      }

      setUploadModal((prev) => ({
        ...prev,
        file: result.a4File,
        previewUrl: result.a4PreviewUrl,
        dimensions: {
          originalWidth: origWidth,
          originalHeight: origHeight,
          width: TARGET_A4_WIDTH,
          height: TARGET_A4_HEIGHT,
          isValidA4: true,
        },
        converting: false,
      }));

      toast.success(`Image converted to standard A4 Portrait (${TARGET_A4_WIDTH} × ${TARGET_A4_HEIGHT} px)!`);
    };

    img.onerror = () => {
      toast.error('Failed to load image. Please select a valid JPG file.');
      setUploadModal((prev) => ({ ...prev, converting: false }));
    };

    img.src = rawUrl;
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    processSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    processSelectedFile(file);
  };

  const handleSaveUpload = async (e) => {
    e.preventDefault();
    if (!uploadModal.file) {
      toast.error('Please select a valid A4 Portrait JPG border image to upload.');
      return;
    }

    if (!uploadModal.dimensions?.isValidA4) {
      toast.error('Cannot upload: Image dimensions do not meet strict A4 Portrait requirements.');
      return;
    }

    try {
      setUploadModal((prev) => ({ ...prev, uploading: true }));
      const formData = new FormData();
      formData.append('border_image', uploadModal.file);
      formData.append('status', uploadModal.status);

      await uploadCertificateBorderApi(formData);
      toast.success('A4 Portrait Certificate border template uploaded successfully!');
      setUploadModal({
        show: false,
        file: null,
        previewUrl: null,
        dimensions: null,
        status: '1',
        uploading: false,
      });
      loadData();
    } catch (err) {
      console.error('Error uploading border:', err);
      toast.error(err?.response?.data?.message || 'Failed to upload border template.');
      setUploadModal((prev) => ({ ...prev, uploading: false }));
    }
  };

  // Status Toggle Handler
  const handleToggleStatus = async (border) => {
    const newStatus = border.status === 1 || String(border.status) === '1' ? 2 : 1;
    try {
      await updateCertificateBorderApi(border.id, { status: newStatus });
      toast.success(`Border status updated to ${newStatus === 1 ? 'Active' : 'Inactive'}.`);
      loadData();
    } catch (err) {
      console.error('Error updating status:', err);
      toast.error('Failed to update border status.');
    }
  };

  // Delete Handlers
  const handleOpenDelete = (border) => {
    const fileName = border.image ? border.image.split('/').pop() : `Border #${border.id}`;
    setDeleteModal({
      show: true,
      id: border.id,
      name: fileName,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal.id) return;
    try {
      await deleteCertificateBorderApi(deleteModal.id);
      toast.success('Certificate border template deleted successfully.');
      setDeleteModal({ show: false, id: null, name: '' });
      setSelectedIds((prev) => prev.filter((id) => id !== deleteModal.id));
      loadData();
    } catch (err) {
      console.error('Error deleting border:', err);
      toast.error('Failed to delete border template.');
    }
  };

  // Export handlers
  const handleExportExcel = () => {
    const headers = ['Sl No.', 'Border ID', 'Status', 'Created On'];
    const rows = filteredBorders.map((b, idx) => [
      idx + 1,
      b.id,
      b.status === 1 || String(b.status) === '1' ? 'Active' : 'Inactive',
      `"${b.created_on || ''}"`,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `certificate_borders_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };



  const closeUploadModal = () => {
    if (uploadModal.uploading) return;
    setUploadModal({
      show: false,
      file: null,
      previewUrl: null,
      dimensions: null,
      status: '1',
      uploading: false,
    });
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Certificate Border List</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Manage Certificate</li>
              <li className="breadcrumb-item active" aria-current="page">
                Certificate Border
              </li>
            </ol>
          </nav>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            {/* View Mode Toggle */}
            <ButtonGroup size="sm" aria-label="View mode">
              <Button
                variant={viewMode === 'table' ? 'primary' : 'outline-secondary'}
                onClick={() => setViewMode('table')}
                title="Table View"
                aria-label="Table View"
              >
                <i className="ti ti-list"></i>
              </Button>
              <Button
                variant={viewMode === 'grid' ? 'primary' : 'outline-secondary'}
                onClick={() => setViewMode('grid')}
                title="Grid View"
                aria-label="Grid View"
              >
                <i className="ti ti-layout-grid"></i>
              </Button>
            </ButtonGroup>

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
                id="export-borders-dropdown"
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
              variant="primary"
              className="d-inline-flex align-items-center"
              onClick={handleOpenUpload}
            >
              <i className="ti ti-plus me-1"></i>Add
            </Button>
          </Stack>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Main Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                All Certificate Borders
              </Card.Title>
            </Col>
            <Col xs={12} md="auto">
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                {/* Status Filter */}
                <AppSelect
                  size="sm"
                  aria-label="Filter by status"
                  options={STATUS_FILTER_OPTIONS}
                  value={
                    STATUS_FILTER_OPTIONS.find((o) => o.value === statusFilter) ||
                    STATUS_FILTER_OPTIONS[0]
                  }
                  onChange={(opt) => {
                    setStatusFilter(opt ? opt.value : '');
                    setCurrentPage(1);
                  }}
                  isClearable={false}
                  isSearchable={false}
                  styles={{ container: (base) => ({ ...base, minWidth: 145 }) }}
                />

                <InputGroup size="sm" style={{ minWidth: '210px', width: 'auto' }}>
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search border..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setCurrentPage(1);
                    }}
                  />
                </InputGroup>
              </Stack>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className={viewMode === 'table' ? 'p-0' : 'p-3'}>
          {/* View Mode: Table View */}
          {viewMode === 'table' && (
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
                      aria-label="Select all borders"
                    />
                  </th>
                  <th className="text-center" style={{ width: '80px' }}>
                    Sl No.
                  </th>
                  <th className="text-center" style={{ width: '180px' }}>
                    Border Preview
                  </th>
                  <th className="text-center" style={{ width: '130px' }}>
                    Status
                  </th>
                  <th className="text-center" style={{ width: '160px' }}>
                    Upload Date
                  </th>
                  <th className="text-center" style={{ width: '100px' }}>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4 text-muted">
                      <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                      Loading certificate borders...
                    </td>
                  </tr>
                ) : currentRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-4">
                      <NoData
                        title="No Certificate Borders Found"
                        message="Upload your custom certificate border frames to design templates."
                        imageHeight={80}
                        py={2}
                        action={
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            className="mt-2"
                            onClick={handleOpenUpload}
                          >
                            <i className="ti ti-upload me-1"></i> Upload Border
                          </Button>
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  currentRecords.map((border, idx) => {
                    const slNo = (currentPage - 1) * pageSize + idx + 1;
                    const borderUrl = getBorderUrl(border.image_url || border.image);
                    const isActive = border.status === 1 || String(border.status) === '1';
                    const formattedDate = border.created_on
                      ? new Date(border.created_on).toLocaleDateString('en-GB', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '—';

                    return (
                      <tr key={border.id || idx}>
                        <td className="text-center">
                          <Form.Check
                            type="checkbox"
                            className="d-inline-block mb-0"
                            checked={selectedIds.includes(border.id)}
                            onChange={() => handleSelectRow(border.id)}
                            aria-label={`Select border #${border.id}`}
                          />
                        </td>
                        <td className="text-center">{slNo}</td>
                        <td className="text-center">
                          <div
                            className="d-inline-block border rounded p-1 position-relative shadow-sm"
                            style={{
                              width: '80px',
                              height: '55px',
                              background: '#fafafa',
                              cursor: 'pointer',
                            }}
                            onClick={() => setPreviewModal({ show: true, border })}
                            title="Click to view full preview"
                          >
                            <img
                              src={borderUrl}
                              alt={`Border ${border.id}`}
                              style={{
                                width: '100%',
                                height: '100%',
                                objectFit: 'contain',
                              }}
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = 'https://placehold.co/120x80?text=Border';
                              }}
                            />
                          </div>
                        </td>
                        <td className="text-center">
                          <Badge
                            bg={isActive ? 'success-subtle' : 'danger-subtle'}
                            text={isActive ? 'success' : 'danger'}
                            className="px-2 py-1 fw-semibold"
                          >
                            {isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="text-center text-muted">{formattedDate}</td>
                        <td className="text-center">
                          <TableActionMenu
                            items={[
                              {
                                label: 'Preview',
                                icon: 'ti ti-eye text-primary',
                                onClick: () => setPreviewModal({ show: true, border }),
                              },
                              {
                                label: isActive ? 'Mark Inactive' : 'Mark Active',
                                icon: 'ti ti-toggle-right text-warning',
                                onClick: () => handleToggleStatus(border),
                              },
                              {
                                label: 'Delete',
                                icon: 'ti ti-trash-x',
                                variant: 'danger',
                                onClick: () => handleOpenDelete(border),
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
          )}

          {/* View Mode: Card Grid View */}
          {viewMode === 'grid' && (
            <>
              {loading ? (
                <div className="text-center py-5 text-muted">
                  <Spinner animation="border" variant="primary" className="me-2" />
                  Loading borders...
                </div>
              ) : currentRecords.length === 0 ? (
                <div className="py-4">
                  <NoData
                    title="No Certificate Borders Found"
                    message="Upload your custom certificate border frames to design templates."
                    action={
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        className="mt-2"
                        onClick={handleOpenUpload}
                      >
                        <i className="ti ti-upload me-1"></i> Upload Border
                      </Button>
                    }
                  />
                </div>
              ) : (
                <Row className="g-3">
                  {currentRecords.map((border, idx) => {
                    const borderUrl = getBorderUrl(border.image_url || border.image);
                    const fileName = border.title || `Border #${border.id}`;
                    const isActive = border.status === 1 || String(border.status) === '1';
                    return (
                      <Col key={border.id || idx} xs={12} sm={6} md={4} xl={3}>
                        <Card className="border shadow-sm h-100 mb-0 position-relative overflow-hidden">
                          {/* Status Badge */}
                          <div className="position-absolute top-0 start-0 m-2" style={{ zIndex: 5 }}>
                            <Badge
                              bg={isActive ? 'success-subtle' : 'danger-subtle'}
                              text={isActive ? 'success' : 'danger'}
                              className="shadow-sm"
                            >
                              {isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </div>

                          {/* Action Buttons Top Right */}
                          <div
                            className="position-absolute top-0 end-0 m-2 d-flex gap-1"
                            style={{ zIndex: 5 }}
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant="light"
                              className="rounded-circle shadow-sm d-inline-flex align-items-center justify-content-center p-0"
                              style={{ width: '30px', height: '30px' }}
                              title="Full Preview"
                              aria-label="Full Preview"
                              onClick={() => setPreviewModal({ show: true, border })}
                            >
                              <i className="ti ti-eye"></i>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              className="rounded-circle shadow-sm d-inline-flex align-items-center justify-content-center p-0"
                              style={{ width: '30px', height: '30px' }}
                              title="Delete Border"
                              aria-label="Delete Border"
                              onClick={() => handleOpenDelete(border)}
                            >
                              <i className="ti ti-trash"></i>
                            </Button>
                          </div>

                          {/* Image Thumbnail */}
                          <div
                            className="bg-light p-3 text-center d-flex align-items-center justify-content-center"
                            style={{ height: '220px', cursor: 'pointer' }}
                            onClick={() => setPreviewModal({ show: true, border })}
                          >
                            <img
                              src={borderUrl}
                              alt={fileName}
                              className="img-fluid rounded"
                              style={{
                                maxHeight: '200px',
                                maxWidth: '100%',
                                objectFit: 'contain',
                                aspectRatio: '210 / 297',
                              }}
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = 'https://placehold.co/210x297?text=A4+Portrait';
                              }}
                            />
                          </div>

                          <Card.Body className="p-3">
                            <div className="d-flex align-items-center justify-content-between">
                              <span className="text-muted small">ID: #{border.id}</span>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline-secondary"
                                onClick={() => handleToggleStatus(border)}
                              >
                                {isActive ? 'Deactivate' : 'Activate'}
                              </Button>
                            </div>
                          </Card.Body>
                        </Card>
                      </Col>
                    );
                  })}

                  {/* Upload Card in Grid */}
                  <Col xs={12} sm={6} md={4} xl={3}>
                    <Card
                      className="border border-2 h-100 mb-0 d-flex flex-column align-items-center justify-content-center p-4 text-center bg-light"
                      style={{
                        minHeight: '230px',
                        borderColor: '#3D5EE1',
                        borderStyle: 'dashed',
                        cursor: 'pointer',
                      }}
                      onClick={handleOpenUpload}
                    >
                      <div
                        className="bg-primary-subtle text-primary rounded-circle mb-2 d-flex align-items-center justify-content-center"
                        style={{ width: '44px', height: '44px' }}
                      >
                        <i className="ti ti-plus fs-5"></i>
                      </div>
                      <h6 className="fw-semibold text-primary mb-1">Add New Border</h6>
                      <p className="text-muted small mb-0">Upload JPG, PNG or WebP</p>
                    </Card>
                  </Col>
                </Row>
              )}
            </>
          )}
        </Card.Body>

        <TablePaginationFooter
          page={currentPage}
          limit={pageSize}
          total={filteredBorders.length}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onLimitChange={(newLimit) => {
            setPageSize(newLimit);
            setCurrentPage(1);
          }}
          pageSizeOptions={[10, 25, 50, 100]}
          itemLabel="borders"
          loading={loading}
        />
      </Card>

      {/* Upload Border Modal */}
      <Modal show={uploadModal.show} onHide={closeUploadModal} centered>
        <Modal.Header closeButton={!uploadModal.uploading}>
          <Modal.Title as="h5" className="fw-bold">
            <i className="ti ti-upload me-2 text-primary"></i>Upload Certificate Border
          </Modal.Title>
        </Modal.Header>

        <Form onSubmit={handleSaveUpload}>
          <Modal.Body className="p-4">
            {/* File Dropzone */}
            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold text-dark d-flex align-items-center justify-content-between">
                <span>
                  Border Image <strong className="text-danger">* (Any JPG)</strong>
                </span>
                <Badge bg="primary-subtle" text="primary" className="fw-semibold">
                  Auto-Converts to A4 Portrait
                </Badge>
              </Form.Label>

              {!uploadModal.previewUrl ? (
                <div
                  className="border border-2 rounded p-4 text-center bg-light"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  style={{ borderColor: '#3D5EE1', borderStyle: 'dashed', cursor: 'pointer' }}
                >
                  <div
                    className="bg-primary-subtle text-primary rounded-circle mx-auto mb-2 d-flex align-items-center justify-content-center"
                    style={{ width: '56px', height: '56px' }}
                  >
                    <i className="ti ti-cloud-upload fs-4"></i>
                  </div>
                  <h6 className="fw-semibold text-dark mb-1">Choose Any JPG Border Image</h6>
                  <p className="text-muted small mb-2">
                    Select any <strong>.JPG / .JPEG</strong> file • System automatically formats it
                    to exact <strong>A4 Portrait (2480 × 3508 px)</strong>
                  </p>
                  <Button type="button" size="sm" variant="primary">
                    <i className="ti ti-folder-open me-1"></i> Browse JPG Image
                  </Button>
                </div>
              ) : (
                <div className="border rounded p-3 text-center bg-light position-relative">
                  <div className="d-inline-block border p-1 bg-white rounded shadow-sm mb-2">
                    <img
                      src={uploadModal.previewUrl}
                      alt="Selected preview"
                      className="img-fluid rounded"
                      style={{ maxHeight: '220px', objectFit: 'contain' }}
                    />
                  </div>

                  {/* Auto-Conversion Verification Badge */}
                  {uploadModal.dimensions && (
                    <div className="mb-2">
                      <Badge
                        bg="success-subtle"
                        text="success"
                        className="px-3 py-2 d-inline-block fw-semibold"
                      >
                        <i className="ti ti-check me-1"></i>
                        Standard A4 Portrait ({uploadModal.dimensions.width} ×{' '}
                        {uploadModal.dimensions.height} px)
                      </Badge>
                      {uploadModal.dimensions.originalWidth && (
                        <div className="text-muted small mt-1">
                          Original: {uploadModal.dimensions.originalWidth} ×{' '}
                          {uploadModal.dimensions.originalHeight} px ➔ Converted to A4 Portrait
                        </div>
                      )}
                    </div>
                  )}

                  <div className="d-flex justify-content-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline-secondary"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <i className="ti ti-refresh me-1"></i> Change Image
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline-danger"
                      onClick={() =>
                        setUploadModal((prev) => ({
                          ...prev,
                          file: null,
                          previewUrl: null,
                          dimensions: null,
                        }))
                      }
                    >
                      <i className="ti ti-trash me-1"></i> Remove
                    </Button>
                  </div>
                </div>
              )}

              <input
                type="file"
                ref={fileInputRef}
                className="d-none"
                accept=".jpg, .jpeg, image/jpeg"
                onChange={handleFileChange}
              />
            </Form.Group>

            {/* Dimension Guidance Note */}
            <Alert variant="light" className="border py-2 px-3 mb-3 small text-muted">
              <div className="d-flex align-items-start">
                <i className="ti ti-sparkles fs-6 text-primary me-2 mt-1"></i>
                <div>
                  <strong className="text-dark">Automatic A4 Portrait Conversion:</strong>
                  <div className="mt-1">
                    You can upload any JPG certificate border image. The system will automatically
                    convert and optimize it into exact{' '}
                    <strong>A4 Portrait dimensions (2480 × 3508 px, 300 DPI)</strong> for
                    high-resolution certificate generation and printing.
                  </div>
                </div>
              </div>
            </Alert>

            {/* Status */}
            <Form.Group controlId="borderUploadStatus" className="mb-0">
              <Form.Label className="fw-semibold text-dark">Status</Form.Label>
              <AppSelect
                inputId="borderUploadStatus"
                options={STATUS_OPTIONS}
                value={
                  STATUS_OPTIONS.find((o) => String(o.value) === String(uploadModal.status)) ||
                  STATUS_OPTIONS[0]
                }
                onChange={(opt) =>
                  setUploadModal((prev) => ({ ...prev, status: opt ? opt.value : '1' }))
                }
                isClearable={false}
                isSearchable={false}
                isDisabled={uploadModal.uploading}
              />
            </Form.Group>
          </Modal.Body>

          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeUploadModal}
              disabled={uploadModal.uploading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="d-inline-flex align-items-center"
              disabled={
                uploadModal.uploading || !uploadModal.file || !uploadModal.dimensions?.isValidA4
              }
            >
              {uploadModal.uploading ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Uploading...
                </>
              ) : (
                'Upload Border'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModal.show}
        onHide={() => setDeleteModal({ show: false, id: null, name: '' })}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Delete Border Template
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
            Are you sure you want to delete border <strong>&quot;{deleteModal.name}&quot;</strong>?
            This action cannot be undone.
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
          <Button type="button" variant="danger" onClick={handleConfirmDelete}>
            Yes, Delete
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Full-size Image Preview Modal */}
      <Modal
        show={Boolean(previewModal.show && previewModal.border)}
        onHide={() => setPreviewModal({ show: false, border: null })}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Border Frame Preview (ID: #{previewModal.border?.id})
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-4 text-center bg-light">
          {previewModal.border && (
            <div className="border rounded p-2 bg-white d-inline-block shadow-sm">
              <img
                src={getBorderUrl(previewModal.border.image_url || previewModal.border.image)}
                alt="Border Preview"
                className="img-fluid"
                style={{ maxHeight: '550px', objectFit: 'contain' }}
              />
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="primary"
            onClick={() => setPreviewModal({ show: false, border: null })}
          >
            Close Preview
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default CertificateBorder;