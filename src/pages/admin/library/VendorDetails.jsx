import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Pagination,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import Table from 'react-bootstrap/Table';
import LibrarySelect from '../../../components/library/LibrarySelect';
import { RECORD_STATUS_OPTIONS, findOptionById } from '../../../constants/libraryEnums';
import {
  fetchLibraryVendorByIdApi,
  updateLibraryVendorApi,
  deleteLibraryVendorApi,
  fetchLibraryAcquisitionsApi,
} from '../../../api/adminLibrary.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const parsePaginatedResponse = (res, fallbackPage, fallbackLimit) => {
  const data = res?.data;
  if (data && Array.isArray(data.items)) {
    const pg = data.pagination || {};
    const total = Number(pg.total ?? data.items.length);
    const limit = Number(pg.limit ?? fallbackLimit);
    const page = Number(pg.page ?? fallbackPage);
    const totalPages = Number(pg.totalPages ?? Math.max(1, Math.ceil(total / limit)));
    return { items: data.items, pagination: { total, page, limit, totalPages } };
  }
  const items = Array.isArray(data) ? data : [];
  return {
    items,
    pagination: {
      total: items.length,
      page: 1,
      limit: fallbackLimit,
      totalPages: Math.max(1, Math.ceil(items.length / fallbackLimit)),
    },
  };
};

const formatDate = (val) => {
  if (!val) return '-';
  const str = String(val).trim();
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(val);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatCurrency = (val) => `₹${Number(val || 0).toFixed(2)}`;

const formatLabel = (code) =>
  String(code || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());

const getAcqStatusVariant = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'RECEIVED') return 'success';
  if (s === 'PARTIALLY_RECEIVED' || s === 'ORDERED') return 'info';
  if (s === 'APPROVED') return 'primary';
  if (s === 'CANCELLED') return 'danger';
  return 'warning';
};

const VendorDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEdit = can('library/acquisitions', 'edit');
  const canDelete = can('library/acquisitions', 'delete');
  const canViewAcquisitions = can('library/acquisitions', 'view');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');

  // Inline Edit & Delete (no modals)
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    vendor_code: '',
    vendor_name: '',
    contact_person: '',
    phone: '',
    email: '',
    gst_no: '',
    address: '',
    status: '1',
  });
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Linked acquisition batches (server-paginated)
  const [acquisitions, setAcquisitions] = useState([]);
  const [acqPagination, setAcqPagination] = useState(EMPTY_PAGINATION);
  const [acqLoading, setAcqLoading] = useState(false);
  const [acqSearchInput, setAcqSearchInput] = useState('');
  const [acqSearch, setAcqSearch] = useState('');
  const [acqPage, setAcqPage] = useState(1);
  const [acqLimit, setAcqLimit] = useState(10);

  const [branchVersion, setBranchVersion] = useState(0);

  const venReqSeq = useRef(0);
  const acqReqSeq = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const acqSearchMountedRef = useRef(false);

  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setVendor(null);
    setLoadError('');
    setLoading(isValidId);
    setIsEditing(false);
    setConfirmingDelete(false);
    setAcquisitions([]);
    setAcqPagination(EMPTY_PAGINATION);
    setAcqSearchInput('');
    setAcqSearch('');
    setAcqPage(1);
  }

  useEffect(() => {
    if (!acqSearchMountedRef.current) {
      acqSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = acqSearchInput.trim();
    const t = setTimeout(() => {
      setAcqSearch((prev) => {
        if (prev !== trimmed) {
          setAcqPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [acqSearchInput]);

  const populateEditForm = useCallback((v) => {
    if (!v) return;
    setEditForm({
      vendor_code: v.vendor_code || '',
      vendor_name: v.vendor_name || '',
      contact_person: v.contact_person || '',
      phone: v.phone || '',
      email: v.email || '',
      gst_no: v.gst_no || v.gst_tax_no || '',
      address: v.address || '',
      status: String(Number(v.status) === 2 ? 2 : 1),
    });
  }, []);

  const loadVendor = useCallback(async () => {
    if (!isValidId) {
      setVendor(null);
      setLoadError('Invalid vendor identifier.');
      setLoading(false);
      return;
    }
    const seq = ++venReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryVendorByIdApi(decodedId);
      if (seq !== venReqSeq.current) return;
      const found = res?.data || null;
      setVendor(found);
      if (found) populateEditForm(found);
    } catch (err) {
      if (seq !== venReqSeq.current) return;
      setVendor(null);
      setLoadError(err?.message || 'Vendor not found.');
    } finally {
      if (seq === venReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId, populateEditForm]);

  const loadAcquisitions = useCallback(async () => {
    if (!isValidId || !canViewAcquisitions) return;
    const seq = ++acqReqSeq.current;
    try {
      setAcqLoading(true);
      const res = await fetchLibraryAcquisitionsApi({
        vendor_id: decodedId,
        page: acqPage,
        limit: acqLimit,
        search: acqSearch || undefined,
      });
      if (seq !== acqReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, acqPage, acqLimit);
      setAcquisitions(items);
      setAcqPagination(pagination);
      if (pagination.page && pagination.page !== acqPage) {
        setAcqPage(pagination.page);
      }
    } catch (err) {
      if (seq !== acqReqSeq.current) return;
      toast.error(err?.message || 'Failed to load vendor acquisitions.');
    } finally {
      if (seq === acqReqSeq.current) setAcqLoading(false);
    }
  }, [decodedId, isValidId, canViewAcquisitions, acqPage, acqLimit, acqSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadVendor();
    }, 0);
    return () => clearTimeout(t);
  }, [loadVendor, branchVersion]);

  const isVendorReady = Boolean(vendor?.id && Number(vendor.id) === decodedId);

  useEffect(() => {
    if (!isVendorReady) return undefined;
    const t = setTimeout(() => {
      loadAcquisitions();
    }, 0);
    return () => clearTimeout(t);
  }, [isVendorReady, loadAcquisitions]);

  useEffect(() => {
    const onBranchChange = () => {
      setIsEditing(false);
      setConfirmingDelete(false);
      setVendor(null);
      setAcquisitions([]);
      setAcqPagination(EMPTY_PAGINATION);
      setAcqSearchInput('');
      setAcqSearch('');
      setAcqPage(1);
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const handleBack = () => navigate('/admin/library/acquisitions');

  const handleRefresh = () => {
    loadVendor();
    if (canViewAcquisitions && isVendorReady) loadAcquisitions();
  };

  const handleUpdateVendor = async (e) => {
    e.preventDefault();
    if (saving || savingRef.current || !vendor) return;
    const vendorCode = editForm.vendor_code.trim().toUpperCase();
    const vendorName = editForm.vendor_name.trim();
    if (!vendorCode || !vendorName) {
      toast.warning('Vendor code and vendor name are required.');
      return;
    }

    try {
      savingRef.current = true;
      setSaving(true);
      await updateLibraryVendorApi(vendor.id, {
        vendor_code: vendorCode,
        vendor_name: vendorName,
        contact_person: editForm.contact_person.trim() || null,
        phone: editForm.phone.trim() || null,
        email: editForm.email.trim() || null,
        gst_no: editForm.gst_no.trim() || null,
        address: editForm.address.trim() || null,
        status: Number(editForm.status) === 2 ? 2 : 1,
      });
      toast.success('Vendor updated successfully.');
      setIsEditing(false);
      await loadVendor();
    } catch (err) {
      toast.error(err?.message || 'Failed to update vendor.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!vendor || deleting || deletingRef.current) return;
    try {
      deletingRef.current = true;
      setDeleting(true);
      await deleteLibraryVendorApi(vendor.id);
      toast.success('Vendor deleted.');
      navigate('/admin/library/acquisitions', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete vendor.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  if (loading && !vendor) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading vendor details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Vendor Not Found:</strong>{' '}
            {loadError || 'This vendor does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Acquisitions
          </Button>
        </Alert>
      </div>
    );
  }

  const isActive = Number(vendor.status) === 1;
  const isRefreshing = loading || acqLoading;
  const { total, page, limit, totalPages } = acqPagination;
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);
  const pages = getPaginationRange(page, totalPages);

  return (
    <div className="content">
      {/* Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <Stack direction="horizontal" gap={2} className="flex-wrap align-items-center">
            <Button variant="outline-secondary" onClick={handleBack}>
              Back
            </Button>
            <div>
              <h3 className="mb-0 fw-bold d-inline-flex align-items-center gap-2 flex-wrap">
                <span>{vendor.vendor_name}</span>
                <Badge bg="secondary">{vendor.vendor_code}</Badge>
                <Badge bg={isActive ? 'success' : 'secondary'}>
                  {isActive ? 'Active' : 'Inactive'}
                </Badge>
              </h3>
              <div className="text-muted">Vendor / Donor Profile &amp; Procurement History</div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            {canEdit && (
              <Button
                variant={isEditing ? 'secondary' : 'outline-primary'}
                disabled={saving || deleting}
                onClick={() => {
                  if (!isEditing) populateEditForm(vendor);
                  setConfirmingDelete(false);
                  setIsEditing((prev) => !prev);
                }}
              >
                {isEditing ? 'Cancel Edit' : 'Edit Vendor'}
              </Button>
            )}
            {canDelete && (
              <Button
                variant={confirmingDelete ? 'secondary' : 'outline-danger'}
                disabled={saving || deleting}
                onClick={() => {
                  setIsEditing(false);
                  setConfirmingDelete((prev) => !prev);
                }}
              >
                {confirmingDelete ? 'Cancel Delete' : 'Delete'}
              </Button>
            )}
            <Button variant="outline-secondary" onClick={handleRefresh} disabled={isRefreshing}>
              {isRefreshing ? (
                <Spinner animation="border" size="sm" className="me-2" />
              ) : (
                <i className="ti ti-refresh me-2"></i>
              )}
              Refresh
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Inline Delete Confirmation Alert (No Modal) */}
      {confirmingDelete && canDelete && (
        <Alert variant="danger" className="shadow-sm mb-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div>
              <h6 className="alert-heading fw-bold mb-1">
                <i className="ti ti-alert-triangle me-2"></i>
                Confirm Delete Vendor
              </h6>
              <p className="mb-0">
                Are you sure you want to delete{' '}
                <strong>
                  {vendor.vendor_name} ({vendor.vendor_code})
                </strong>
                ? Vendors with existing acquisition batches cannot be deleted (you can mark them
                Inactive instead).
              </p>
            </div>
            <Stack direction="horizontal" gap={2}>
              <Button
                variant="outline-secondary"
                disabled={deleting}
                onClick={() => setConfirmingDelete(false)}
              >
                Cancel
              </Button>
              <Button variant="danger" disabled={deleting} onClick={handleConfirmDelete}>
                {deleting && <Spinner animation="border" size="sm" className="me-2" />}
                Confirm Delete
              </Button>
            </Stack>
          </div>
        </Alert>
      )}

      {/* Inline Edit Vendor Card (No Modal) */}
      {isEditing && canEdit && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Edit Vendor / Donor Profile
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleUpdateVendor}>
              <Row className="g-3">
                <Col md={3}>
                  <Form.Group controlId="editVendorCode">
                    <Form.Label className="fw-semibold">
                      Vendor Code <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={50}
                      required
                      disabled={saving}
                      value={editForm.vendor_code}
                      onChange={(e) =>
                        setEditForm({ ...editForm, vendor_code: e.target.value.toUpperCase() })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={5}>
                  <Form.Group controlId="editVendorName">
                    <Form.Label className="fw-semibold">
                      Vendor / Donor Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={200}
                      required
                      disabled={saving}
                      value={editForm.vendor_name}
                      onChange={(e) => setEditForm({ ...editForm, vendor_name: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editVendorGst">
                    <Form.Label className="fw-semibold">GST / Tax No.</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={50}
                      disabled={saving}
                      value={editForm.gst_no}
                      onChange={(e) => setEditForm({ ...editForm, gst_no: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editVendorStatus">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <LibrarySelect
                      id="details-vendor-status"
                      clearButton={false}
                      disabled={saving}
                      options={RECORD_STATUS_OPTIONS}
                      selected={findOptionById(RECORD_STATUS_OPTIONS, editForm.status)}
                      placeholder="Select status..."
                      onChange={(sel) =>
                        setEditForm((prev) => ({ ...prev, status: sel[0]?.id || '1' }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editVendorContact">
                    <Form.Label className="fw-semibold">Contact Person</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={150}
                      disabled={saving}
                      value={editForm.contact_person}
                      onChange={(e) =>
                        setEditForm({ ...editForm, contact_person: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editVendorPhone">
                    <Form.Label className="fw-semibold">Phone</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={50}
                      disabled={saving}
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editVendorEmail">
                    <Form.Label className="fw-semibold">Email</Form.Label>
                    <Form.Control
                      type="email"
                      maxLength={150}
                      disabled={saving}
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={8}>
                  <Form.Group controlId="editVendorAddress">
                    <Form.Label className="fw-semibold">Address</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={500}
                      disabled={saving}
                      value={editForm.address}
                      onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={4} className="d-flex justify-content-end align-items-end gap-2">
                  <Button
                    variant="outline-secondary"
                    type="button"
                    disabled={saving}
                    onClick={() => setIsEditing(false)}
                  >
                    Cancel
                  </Button>
                  <Button variant="primary" type="submit" disabled={saving}>
                    {saving && <Spinner animation="border" size="sm" className="me-2" />}
                    Save Changes
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        </Card>
      )}

      {/* Overview Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Vendor Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={3}>
              <div className="text-muted small">Vendor Code</div>
              <div className="fw-bold">{vendor.vendor_code || '-'}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Vendor Name</div>
              <div className="fw-semibold">{vendor.vendor_name || '-'}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Contact Person</div>
              <div className="fw-semibold">{vendor.contact_person || '-'}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">GST / Tax No.</div>
              <div className="fw-semibold">{vendor.gst_no || vendor.gst_tax_no || '-'}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Phone</div>
              <div className="fw-semibold">{vendor.phone || '-'}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Email</div>
              <div className="fw-semibold">
                {vendor.email ? <a href={`mailto:${vendor.email}`}>{vendor.email}</a> : '-'}
              </div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Campus Branch</div>
              <div className="fw-semibold">{vendor.branch_name || '-'}</div>
            </Col>
            <Col sm={6} md={3}>
              <div className="text-muted small">Created On</div>
              <div className="fw-semibold">{formatDate(vendor.created_at)}</div>
            </Col>
            {vendor.address && (
              <Col xs={12}>
                <div className="text-muted small">Address</div>
                <div className="fw-semibold">{vendor.address}</div>
              </Col>
            )}
            <Col xs={12}>
              <div className="text-muted small mb-1">Procurement Summary</div>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <Badge bg="primary">{vendor.acquisitions_count ?? 0} Acquisition Batches</Badge>
                <Badge bg="success">
                  Total Spend: {formatCurrency(vendor.total_purchase_value)}
                </Badge>
              </Stack>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Vendor Acquisition History Table */}
      {canViewAcquisitions && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <Row className="align-items-center justify-content-between g-2">
              <Col xs="auto">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Acquisition Batches from This Vendor
                </Card.Title>
              </Col>
              <Col md={5} lg={4}>
                <InputGroup>
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search batch no., invoice, library..."
                    value={acqSearchInput}
                    onChange={(e) => setAcqSearchInput(e.target.value)}
                  />
                  {acqSearchInput && (
                    <Button
                      variant="outline-secondary"
                      title="Clear search"
                      onClick={() => setAcqSearchInput('')}
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
              </Col>
            </Row>
          </Card.Header>
          <Card.Body className="p-0">
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Batch No.</th>
                  <th>Library</th>
                  <th>Order Date</th>
                  <th>Invoice No.</th>
                  <th className="text-center">Copies</th>
                  <th className="text-end">Total Amount</th>
                  <th className="text-center">Status</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {acqLoading && acquisitions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4 text-muted">
                      <Spinner animation="border" size="sm" className="me-2" />
                      Loading acquisitions...
                    </td>
                  </tr>
                ) : acquisitions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-4 text-muted">
                      No acquisition batches found for this vendor.
                    </td>
                  </tr>
                ) : (
                  acquisitions.map((a, idx) => {
                    const rowNum = (page - 1) * limit + idx + 1;
                    return (
                      <tr key={a.id}>
                        <td>{rowNum}</td>
                        <td>
                          <Link
                            to={`/admin/library/details/acquisition/${encodeParam(a.id)}`}
                            className="fw-semibold text-decoration-none"
                          >
                            {a.acq_number || a.accession_batch_no}
                          </Link>
                        </td>
                        <td>{a.library_name || '-'}</td>
                        <td>{formatDate(a.order_date)}</td>
                        <td>{a.invoice_no || '-'}</td>
                        <td className="text-center">
                          <Badge bg="success">{a.generated_copies_count ?? 0}</Badge>
                        </td>
                        <td className="text-end fw-semibold">{formatCurrency(a.total_amount)}</td>
                        <td className="text-center">
                          <Badge bg={getAcqStatusVariant(a.acq_status)}>
                            {formatLabel(a.acq_status)}
                          </Badge>
                        </td>
                        <td className="text-end">
                          <Button
                            variant="outline-primary"
                            title="View Acquisition Batch"
                            onClick={() =>
                              navigate(`/admin/library/details/acquisition/${encodeParam(a.id)}`)
                            }
                          >
                            <i className="ti ti-eye"></i>
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </Table>
          </Card.Body>
          <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
            <Stack direction="horizontal" gap={2} className="text-muted flex-wrap">
              <span>
                Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
                <strong>{total}</strong> batches
              </span>
              <span className="text-muted">|</span>
              <span>Rows:</span>
              <Form.Select
                className="w-auto"
                value={limit}
                disabled={acqLoading}
                aria-label="Rows per page"
                onChange={(e) => {
                  setAcqLimit(Number(e.target.value));
                  setAcqPage(1);
                }}
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Form.Select>
            </Stack>
            <Pagination className="mb-0">
              <Pagination.Prev
                disabled={acqLoading || page <= 1}
                onClick={() => setAcqPage(Math.max(1, page - 1))}
              />
              {pages.map((p, idx) =>
                p === '...' ? (
                  <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
                ) : (
                  <Pagination.Item
                    key={p}
                    active={p === page}
                    disabled={acqLoading}
                    onClick={() => setAcqPage(p)}
                  >
                    {p}
                  </Pagination.Item>
                )
              )}
              <Pagination.Next
                disabled={acqLoading || page >= totalPages}
                onClick={() => setAcqPage(Math.min(totalPages, page + 1))}
              />
            </Pagination>
          </Card.Footer>
        </Card>
      )}
    </div>
  );
};

export default VendorDetails;
