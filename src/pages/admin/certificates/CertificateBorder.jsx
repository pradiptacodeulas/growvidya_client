import { getBorderUrl } from '../../../utils/url.util';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { toast } from '../../../utils/toast';
import {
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
import { AlertCircle, CheckCircle2, Trash2, UploadCloud } from 'lucide-react';
import {
  fetchCertificateBordersApi,
  uploadCertificateBorderApi,
  updateCertificateBorderApi,
  deleteCertificateBorderApi,
} from '../../../api/adminCertificate.api';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import InfiniteScrollFooter from '../../../components/common/InfiniteScrollFooter';
import useServerInfiniteScroll from '../../../hooks/useServerInfiniteScroll';
import NoData from '../../../components/common/NoData';

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const formatFileSize = (bytes) => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const CertificateBorder = () => {
  const [tableBorders, setTableBorders] = useState([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [tableTotalPages, setTableTotalPages] = useState(1);
  const [tableLoading, setTableLoading] = useState(false);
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
    originalFileName: '',
    previewUrl: null,
    dimensions: null,
    status: '1',
    uploading: false,
    converting: false,
    error: '',
    isDragging: false,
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

  // Server-level infinite scroll for Card Grid View
  const {
    items: gridBorders,
    total: gridTotal,
    hasMore: gridHasMore,
    loading: gridLoading,
    loadingMore: gridLoadingMore,
    loadMoreError: gridLoadMoreError,
    sentinelRef: gridSentinelRef,
    loadMore: loadMoreBorders,
    reload: reloadGrid,
    retryLoadMore: retryLoadMoreBorders,
  } = useServerInfiniteScroll({
    enabled: viewMode === 'grid',
    pageSize: 12,
    debounceMs: 300,
    deps: [search, statusFilter],
    fetchPage: async ({ page, limit }) => {
      const params = { page, limit };
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== '') params.status = statusFilter;

      const res = await fetchCertificateBordersApi(params);
      const payload = res?.data || res || {};
      const list = Array.isArray(payload?.borders)
        ? payload.borders
        : Array.isArray(payload)
          ? payload
          : [];
      const total = payload?.total !== undefined ? Number(payload.total) : list.length;
      return {
        items: list,
        total,
        totalPages: payload?.totalPages,
        hasMore: payload?.hasMore,
      };
    },
    onError: (err) => {
      console.error('Error loading certificate borders:', err);
      toast.error('Failed to load certificate borders.');
    },
  });

  // Server-level paginated fetch for Table View
  const loadTableData = useCallback(async () => {
    try {
      setTableLoading(true);
      const params = { page: currentPage, limit: pageSize };
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== '') params.status = statusFilter;

      const res = await fetchCertificateBordersApi(params).catch(() => null);
      const payload = res?.data || res || {};
      if (Array.isArray(payload?.borders)) {
        setTableBorders(payload.borders);
        setTableTotal(Number(payload.total || payload.borders.length));
        setTableTotalPages(Number(payload.totalPages || 1));
      } else if (Array.isArray(payload)) {
        setTableBorders(payload);
        setTableTotal(payload.length);
        setTableTotalPages(1);
      } else {
        setTableBorders([]);
        setTableTotal(0);
        setTableTotalPages(1);
      }
    } catch (err) {
      console.error('Error loading certificate borders:', err);
      toast.error('Failed to load certificate borders.');
    } finally {
      setTableLoading(false);
    }
  }, [currentPage, pageSize, search, statusFilter]);

  useEffect(() => {
    if (viewMode !== 'table') return undefined;
    const timer = setTimeout(() => {
      loadTableData();
    }, 250);
    return () => clearTimeout(timer);
  }, [viewMode, loadTableData]);

  const loadData = useCallback(() => {
    if (viewMode === 'grid') {
      reloadGrid();
    } else {
      loadTableData();
    }
  }, [viewMode, reloadGrid, loadTableData]);

  const loading = viewMode === 'grid' ? gridLoading : tableLoading;
  const currentRecords = tableBorders;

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
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUploadModal({
      show: true,
      file: null,
      originalFileName: '',
      previewUrl: null,
      dimensions: null,
      status: '1',
      uploading: false,
      converting: false,
      error: '',
      isDragging: false,
    });
  };

  const clearSelectedFile = () => {
    if (uploadModal.previewUrl) {
      URL.revokeObjectURL(uploadModal.previewUrl);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUploadModal((prev) => ({
      ...prev,
      file: null,
      originalFileName: '',
      previewUrl: null,
      dimensions: null,
      error: '',
      isDragging: false,
    }));
  };

  const processSelectedFile = async (file) => {
    if (!file) return;

    setUploadModal((prev) => ({ ...prev, error: '', isDragging: false }));

    // Validate JPG/JPEG extension and mime type
    const isJpgExt = /\.(jpe?g)$/i.test(file.name);
    const isJpgMime = file.type === 'image/jpeg' || file.type === 'image/jpg';
    if (!isJpgExt && !isJpgMime) {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setUploadModal((prev) => ({
        ...prev,
        error: `"${file.name}" is not supported. Please upload a .JPG or .JPEG file.`,
      }));
      return;
    }

    setUploadModal((prev) => ({ ...prev, converting: true, error: '' }));

    const rawUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      const origWidth = img.naturalWidth || img.width;
      const origHeight = img.naturalHeight || img.height;

      // Auto-convert any JPG dimensions to standard A4 Portrait
      const result = await convertToA4Portrait(img, file.name);
      URL.revokeObjectURL(rawUrl);

      if (!result) {
        setUploadModal((prev) => ({
          ...prev,
          converting: false,
          error: 'Failed to format image to A4 Portrait. Please try another JPG file.',
        }));
        return;
      }

      setUploadModal((prev) => {
        if (prev.previewUrl) {
          URL.revokeObjectURL(prev.previewUrl);
        }
        return {
          ...prev,
          file: result.a4File,
          originalFileName: file.name,
          previewUrl: result.a4PreviewUrl,
          dimensions: {
            originalWidth: origWidth,
            originalHeight: origHeight,
            width: TARGET_A4_WIDTH,
            height: TARGET_A4_HEIGHT,
            isValidA4: true,
          },
          converting: false,
          error: '',
        };
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(rawUrl);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setUploadModal((prev) => ({
        ...prev,
        converting: false,
        error: 'Failed to load image. Please select a valid .JPG or .JPEG file.',
      }));
    };

    img.src = rawUrl;
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    processSelectedFile(file);
  };

  const handleDragEnterOrOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploadModal.isDragging) {
      setUploadModal((prev) => ({ ...prev, isDragging: true }));
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setUploadModal((prev) => ({ ...prev, isDragging: false }));
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setUploadModal((prev) => ({ ...prev, isDragging: false }));
    const file = e.dataTransfer?.files?.[0];
    processSelectedFile(file);
  };

  const handleSaveUpload = async (e) => {
    e.preventDefault();
    if (!uploadModal.file) {
      setUploadModal((prev) => ({
        ...prev,
        error: 'Please upload a .JPG or .JPEG border image.',
      }));
      return;
    }

    if (!uploadModal.dimensions?.isValidA4) {
      setUploadModal((prev) => ({
        ...prev,
        error: 'Image could not be formatted to A4 Portrait dimensions.',
      }));
      return;
    }

    try {
      setUploadModal((prev) => ({ ...prev, uploading: true, error: '' }));
      const formData = new FormData();
      formData.append('border_image', uploadModal.file);
      formData.append('status', uploadModal.status);

      await uploadCertificateBorderApi(formData);
      toast.success('Certificate border uploaded successfully!');
      if (uploadModal.previewUrl) {
        URL.revokeObjectURL(uploadModal.previewUrl);
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setUploadModal({
        show: false,
        file: null,
        originalFileName: '',
        previewUrl: null,
        dimensions: null,
        status: '1',
        uploading: false,
        converting: false,
        error: '',
        isDragging: false,
      });
      loadData();
    } catch (err) {
      console.error('Error uploading border:', err);
      const errMsg = err?.response?.data?.message || 'Failed to upload border template.';
      toast.error(errMsg);
      setUploadModal((prev) => ({ ...prev, uploading: false, error: errMsg }));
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

  // Export handlers (fetch full matching set from server)
  const handleExportExcel = async () => {
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== '') params.status = statusFilter;
      const res = await fetchCertificateBordersApi(params);
      const list = Array.isArray(res?.data?.borders)
        ? res.data.borders
        : Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res)
            ? res
            : [];

      const headers = ['Sl No.', 'Border ID', 'Status', 'Created On'];
      const rows = list.map((b, idx) => [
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
    } catch (err) {
      console.error('Error exporting borders:', err);
      toast.error('Failed to export certificate borders.');
    }
  };



  const closeUploadModal = () => {
    if (uploadModal.uploading) return;
    if (uploadModal.previewUrl) {
      URL.revokeObjectURL(uploadModal.previewUrl);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUploadModal({
      show: false,
      file: null,
      originalFileName: '',
      previewUrl: null,
      dimensions: null,
      status: '1',
      uploading: false,
      converting: false,
      error: '',
      isDragging: false,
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

                <InputGroup className="datatable-search-input">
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

          {/* View Mode: Card Grid View (Server-Level Infinite Scroll) */}
          {viewMode === 'grid' && (
            <>
              {gridLoading ? (
                <div className="text-center py-5 text-muted">
                  <Spinner animation="border" variant="primary" className="me-2" />
                  Loading borders...
                </div>
              ) : gridBorders.length === 0 ? (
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
                <>
                  <Row className="g-3">
                    {gridBorders.map((border, idx) => {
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
                        borderColor: 'var(--bs-primary, #0a2540)',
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

                  <InfiniteScrollFooter
                    sentinelRef={gridSentinelRef}
                    loading={gridLoading}
                    loadingMore={gridLoadingMore}
                    hasMore={gridHasMore}
                    total={gridTotal}
                    loadedCount={gridBorders.length}
                    itemLabel="borders"
                    loadMoreError={gridLoadMoreError}
                    onRetry={retryLoadMoreBorders}
                    onLoadMore={loadMoreBorders}
                    className="mt-4 mb-2"
                  />
                </>
              )}
            </>
          )}
        </Card.Body>

        {viewMode === 'table' && (
          <TablePaginationFooter
            page={currentPage}
            limit={pageSize}
            total={tableTotal}
            totalPages={tableTotalPages}
            onPageChange={setCurrentPage}
            onLimitChange={(newLimit) => {
              setPageSize(newLimit);
              setCurrentPage(1);
            }}
            pageSizeOptions={[10, 25, 50, 100]}
            itemLabel="borders"
            loading={tableLoading}
          />
        )}
      </Card>

      {/* Upload Border Modal */}
      <Modal
        show={uploadModal.show}
        onHide={closeUploadModal}
        centered
        contentClassName="border rounded-4 shadow-lg overflow-hidden"
        style={{ '--bs-modal-width': '480px' }}
      >
        <Modal.Header
          closeButton={!uploadModal.uploading}
          className="px-4 py-3 border-bottom"
          style={{ borderColor: '#f1f5f9' }}
        >
          <Modal.Title
            as="h5"
            className="mb-0 fw-semibold"
            style={{ fontSize: '1.0625rem', letterSpacing: '-0.01em', color: '#0f172a' }}
          >
            Upload Certificate Border
          </Modal.Title>
        </Modal.Header>

        <Form onSubmit={handleSaveUpload} noValidate>
          <Modal.Body className="p-4">
            {/* Border Image Field */}
            <Form.Group className="mb-4">
              <Form.Label
                htmlFor="borderImageFileInput"
                className="fw-medium mb-2 d-block"
                style={{ fontSize: '0.875rem', color: '#1e293b' }}
              >
                Border Image <span className="text-danger">*</span>
              </Form.Label>

              <input
                id="borderImageFileInput"
                type="file"
                ref={fileInputRef}
                className="d-none"
                accept=".jpg,.jpeg,image/jpeg"
                onChange={handleFileChange}
              />

              {!uploadModal.previewUrl ? (
                <div
                  tabIndex={0}
                  role="button"
                  aria-label="Upload JPG border image. Click or drag and drop."
                  onClick={() => !uploadModal.converting && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !uploadModal.converting) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragEnter={handleDragEnterOrOver}
                  onDragOver={handleDragEnterOrOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className="d-flex flex-column align-items-center justify-content-center text-center px-4 py-4 rounded-3"
                  style={{
                    border: `1.5px dashed ${uploadModal.isDragging ? '#2563eb' : '#cbd5e1'}`,
                    backgroundColor: uploadModal.isDragging
                      ? 'rgba(239, 246, 255, 0.7)'
                      : 'rgba(248, 250, 252, 0.7)',
                    cursor: uploadModal.converting ? 'wait' : 'pointer',
                    transition: 'border-color 150ms ease, background-color 150ms ease',
                    minHeight: '148px',
                  }}
                >
                  <div
                    className="rounded-circle bg-white border d-flex align-items-center justify-content-center mb-3 shadow-sm"
                    style={{
                      width: '44px',
                      height: '44px',
                      borderColor: uploadModal.isDragging ? '#bfdbfe' : '#e2e8f0',
                      color: uploadModal.isDragging ? '#2563eb' : '#475569',
                    }}
                  >
                    {uploadModal.converting ? (
                      <Spinner animation="border" size="sm" variant="primary" />
                    ) : (
                      <UploadCloud size={20} />
                    )}
                  </div>

                  {uploadModal.converting ? (
                    <p className="mb-0 fw-medium text-muted" style={{ fontSize: '0.875rem' }}>
                      Formatting to A4 Portrait...
                    </p>
                  ) : (
                    <p className="mb-0 fw-medium" style={{ fontSize: '0.875rem', color: '#334155' }}>
                      <span className="text-primary">Click to upload</span> or drag and drop
                    </p>
                  )}
                </div>
              ) : (
                <div
                  className="rounded-3 p-3"
                  style={{
                    border: '1px solid #e2e8f0',
                    backgroundColor: 'rgba(248, 250, 252, 0.85)',
                  }}
                >
                  <div className="d-flex align-items-center gap-3">
                    {/* A4 Aspect Ratio Thumbnail */}
                    <div
                      className="rounded-2 border bg-white overflow-hidden flex-shrink-0 shadow-sm d-flex align-items-center justify-content-center"
                      style={{ width: '48px', height: '64px', borderColor: '#e2e8f0' }}
                    >
                      <img
                        src={uploadModal.previewUrl}
                        alt="Selected border preview"
                        className="w-100 h-100"
                        style={{ objectFit: 'cover' }}
                      />
                    </div>

                    {/* File Metadata */}
                    <div className="flex-grow-1" style={{ minWidth: 0 }}>
                      <p
                        className="mb-0 fw-medium text-truncate"
                        style={{ fontSize: '0.875rem', color: '#0f172a' }}
                        title={uploadModal.originalFileName || uploadModal.file?.name}
                      >
                        {uploadModal.originalFileName || uploadModal.file?.name}
                      </p>
                      <div className="d-flex flex-wrap align-items-center gap-2 mt-1">
                        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          {formatFileSize(uploadModal.file?.size)}
                        </span>
                        <span style={{ color: '#cbd5e1' }}>&bull;</span>
                        <span
                          className="d-inline-flex align-items-center gap-1 fw-medium px-2 py-1 rounded-2"
                          style={{
                            fontSize: '0.6875rem',
                            color: '#047857',
                            backgroundColor: '#ecfdf5',
                            border: '1px solid rgba(167, 243, 208, 0.9)',
                            lineHeight: 1.2,
                          }}
                        >
                          <CheckCircle2 size={12} />
                          A4 Portrait Ready
                        </span>
                      </div>
                    </div>

                    {/* Remove Action */}
                    <Button
                      type="button"
                      variant="link"
                      aria-label="Remove selected file"
                      title="Remove file"
                      disabled={uploadModal.uploading}
                      onClick={clearSelectedFile}
                      className="p-2 rounded-2 text-secondary border-0 text-decoration-none flex-shrink-0"
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </div>
              )}

              {/* Inline Validation Error */}
              {uploadModal.error && (
                <div
                  role="alert"
                  className="d-flex align-items-center gap-2 mt-2 fw-medium text-danger"
                  style={{ fontSize: '0.75rem' }}
                >
                  <AlertCircle size={15} className="flex-shrink-0" />
                  <span>{uploadModal.error}</span>
                </div>
              )}
            </Form.Group>

            {/* Active Status Toggle Switch Row */}
            <div className="d-flex align-items-center justify-content-between gap-3 pt-1">
              <div>
                <label
                  htmlFor="borderStatusToggle"
                  className="fw-medium d-block mb-0"
                  style={{
                    fontSize: '0.875rem',
                    color: '#1e293b',
                    cursor: uploadModal.uploading ? 'not-allowed' : 'pointer',
                    userSelect: 'none',
                  }}
                >
                  Active Status
                </label>
                <p className="mb-0 mt-1" style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  Make immediately available for certificate generation
                </p>
              </div>

              <button
                id="borderStatusToggle"
                type="button"
                role="switch"
                aria-checked={uploadModal.status === '1'}
                disabled={uploadModal.uploading}
                onClick={() =>
                  setUploadModal((prev) => ({
                    ...prev,
                    status: prev.status === '1' ? '2' : '1',
                  }))
                }
                className="position-relative d-inline-flex flex-shrink-0 rounded-pill border-0 p-0"
                style={{
                  width: '44px',
                  height: '24px',
                  backgroundColor: uploadModal.status === '1' ? '#2563eb' : '#cbd5e1',
                  transition: 'background-color 200ms ease-in-out',
                  cursor: uploadModal.uploading ? 'not-allowed' : 'pointer',
                }}
              >
                <span
                  className="d-inline-block rounded-circle bg-white shadow-sm"
                  style={{
                    width: '20px',
                    height: '20px',
                    marginTop: '2px',
                    transform: uploadModal.status === '1' ? 'translateX(22px)' : 'translateX(2px)',
                    transition: 'transform 200ms ease-in-out',
                  }}
                />
              </button>
            </div>
          </Modal.Body>

          <Modal.Footer
            className="px-4 py-3 border-top bg-white gap-2"
            style={{ borderColor: '#f1f5f9' }}
          >
            <Button
              type="button"
              variant="outline-secondary"
              onClick={closeUploadModal}
              disabled={uploadModal.uploading}
              className="px-3 fw-medium"
              style={{ fontSize: '0.875rem' }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={
                uploadModal.file && uploadModal.dimensions?.isValidA4 && !uploadModal.converting
                  ? 'primary'
                  : 'light'
              }
              className="d-inline-flex align-items-center justify-content-center gap-2 px-3 fw-medium"
              style={{
                minWidth: '132px',
                fontSize: '0.875rem',
                ...(!uploadModal.file ||
                !uploadModal.dimensions?.isValidA4 ||
                uploadModal.converting
                  ? { color: '#94a3b8', backgroundColor: '#f1f5f9', borderColor: '#f1f5f9' }
                  : {}),
              }}
              disabled={
                uploadModal.uploading ||
                uploadModal.converting ||
                !uploadModal.file ||
                !uploadModal.dimensions?.isValidA4
              }
            >
              {uploadModal.uploading ? (
                <>
                  <Spinner animation="border" size="sm" />
                  <span>Uploading...</span>
                </>
              ) : (
                <span>Upload Border</span>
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