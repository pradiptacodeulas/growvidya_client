import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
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
  Modal,
  Pagination,
  ProgressBar,
  Row,
  Spinner,
  Stack,
} from 'react-bootstrap';
import Table from 'react-bootstrap/Table';
import { AsyncTypeahead, Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchRackShelfByIdApi,
  updateRackShelfApi,
  deleteRackShelfApi,
  fetchLibrariesApi,
  fetchBookCopiesApi,
  fetchLibraryOptionsApi,
} from '../../../api/adminLibrary.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const formatLibraryOption = (lib) => ({
  id: String(lib.id),
  label: `${lib.library_name} (${lib.library_code})${
    lib.branch_name ? ` — ${lib.branch_name}` : ''
  }${Number(lib.is_default_library) === 1 ? ' ★' : ''}`,
});

const isDdcRangeInvalid = (startStr, endStr) => {
  const s = String(startStr || '').trim();
  const e = String(endStr || '').trim();
  if (!s || !e) return false;
  const sNum = Number(s);
  const eNum = Number(e);
  if (Number.isFinite(sNum) && Number.isFinite(eNum)) {
    return sNum > eNum;
  }
  return s.localeCompare(e, undefined, { numeric: true, sensitivity: 'base' }) > 0;
};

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

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
};

const RackDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEdit = can('library/catalog', 'edit');
  const canDelete = can('library/catalog', 'delete');
  const canViewCopies = can('library/copies', 'view') || can('library/catalog', 'view');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  // Core rack state
  const [rack, setRack] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Dynamic options
  const [availabilityStatuses, setAvailabilityStatuses] = useState([]);

  // Edit mode & form
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    selected_library: null,
    rack_code: '',
    shelf_code: '',
    capacity: '100',
    ddc_range_start: '',
    ddc_range_end: '',
  });
  const [libraryPickerOptions, setLibraryPickerOptions] = useState([]);
  const [libraryPickerLoading, setLibraryPickerLoading] = useState(false);

  // Delete modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Associated physical copies (server-paginated)
  const [copies, setCopies] = useState([]);
  const [copyPagination, setCopyPagination] = useState(EMPTY_PAGINATION);
  const [copyLoading, setCopyLoading] = useState(false);
  const [copySearchInput, setCopySearchInput] = useState('');
  const [copySearch, setCopySearch] = useState('');
  const [copyStatus, setCopyStatus] = useState(null);
  const [copyPage, setCopyPage] = useState(1);
  const [copyLimit, setCopyLimit] = useState(10);

  const [branchVersion, setBranchVersion] = useState(0);

  // Sequence guards
  const rackReqSeq = useRef(0);
  const copyReqSeq = useRef(0);
  const libPickerReqSeq = useRef(0);

  // Route-id tracker, debounce mount guard & pagination-clamp guard
  const prevDecodedIdRef = useRef(decodedId);
  const copySearchMountedRef = useRef(false);
  const skipNextCopyFetchRef = useRef(false);

  // Reset all component state whenever route :id changes
  useEffect(() => {
    if (prevDecodedIdRef.current === decodedId) return;
    prevDecodedIdRef.current = decodedId;

    setRack(null);
    setLoadError('');
    setLoading(isValidId);
    setIsEditing(false);
    setShowDeleteModal(false);
    setLibraryPickerOptions([]);

    setCopies([]);
    setCopyPagination(EMPTY_PAGINATION);
    setCopySearchInput('');
    setCopySearch('');
    setCopyStatus(null);
    setCopyPage(1);
    skipNextCopyFetchRef.current = false;
  }, [decodedId, isValidId]);

  // Debounce copy search (skip initial mount; only reset page if trimmed value changed)
  useEffect(() => {
    if (!copySearchMountedRef.current) {
      copySearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = copySearchInput.trim();
    const t = setTimeout(() => {
      setCopySearch((prev) => {
        if (prev !== trimmed) {
          setCopyPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [copySearchInput]);

  const populateEditFormFromRack = useCallback((r) => {
    if (!r) return;
    setEditForm({
      selected_library: r.library_id
        ? {
            id: String(r.library_id),
            label: `${r.library_name || 'Library'}${
              r.library_code ? ` (${r.library_code})` : ''
            }${r.branch_name ? ` — ${r.branch_name}` : ''}${
              Number(r.is_default_library) === 1 ? ' ★' : ''
            }`,
          }
        : null,
      rack_code: r.rack_code || '',
      shelf_code: r.shelf_code || r.shelf_label || '',
      capacity:
        r.capacity_books !== undefined && r.capacity_books !== null
          ? String(r.capacity_books)
          : r.capacity !== undefined && r.capacity !== null
          ? String(r.capacity)
          : '0',
      ddc_range_start: r.ddc_range_start || '',
      ddc_range_end: r.ddc_range_end || '',
    });
  }, []);

  // Load schema options
  const loadSchemaOptions = useCallback(async () => {
    try {
      const optRes = await fetchLibraryOptionsApi();
      const raw = optRes?.data?.availabilityStatuses || [];
      const norm = Array.isArray(raw)
        ? raw.map((x) => (typeof x === 'object' && x !== null ? x.code : x))
        : [];
      setAvailabilityStatuses(norm);
    } catch (err) {
      setAvailabilityStatuses([]);
      toast.error(err?.message || 'Failed to load copy status options.');
    }
  }, []);

  // Load single rack
  const loadRack = useCallback(async () => {
    if (!isValidId) {
      setRack(null);
      setLoadError('Invalid rack/shelf identifier.');
      setLoading(false);
      return;
    }
    const seq = ++rackReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchRackShelfByIdApi(decodedId);
      if (seq !== rackReqSeq.current) return;
      const found = res?.data || null;
      setRack(found);
      if (found) populateEditFormFromRack(found);
    } catch (err) {
      if (seq !== rackReqSeq.current) return;
      setRack(null);
      setLoadError(err?.message || 'Rack/shelf not found.');
    } finally {
      if (seq === rackReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId, populateEditFormFromRack]);

  // Load paginated physical copies in this rack
  const loadCopies = useCallback(async () => {
    if (!isValidId || !canViewCopies) return;
    const seq = ++copyReqSeq.current;
    try {
      setCopyLoading(true);
      const res = await fetchBookCopiesApi({
        rack_shelf_id: decodedId,
        page: copyPage,
        limit: copyLimit,
        search: copySearch || undefined,
        availability_status: copyStatus?.id || undefined,
      });
      if (seq !== copyReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, copyPage, copyLimit);
      setCopies(items);
      setCopyPagination(pagination);
      if (pagination.page !== copyPage) {
        skipNextCopyFetchRef.current = true;
        setCopyPage(pagination.page);
      }
    } catch (err) {
      if (seq !== copyReqSeq.current) return;
      toast.error(err?.message || 'Failed to load physical copies.');
    } finally {
      if (seq === copyReqSeq.current) setCopyLoading(false);
    }
  }, [decodedId, isValidId, canViewCopies, copyPage, copyLimit, copySearch, copyStatus]);

  // AsyncTypeahead search for Campus Library (used in Edit Rack form)
  const searchLibraryOptions = useCallback(async (query = '') => {
    const seq = ++libPickerReqSeq.current;
    try {
      setLibraryPickerLoading(true);
      const res = await fetchLibrariesApi({
        page: 1,
        limit: 25,
        search: String(query || '').trim() || undefined,
      });
      if (seq !== libPickerReqSeq.current) return;
      const { items } = parsePaginatedResponse(res, 1, 25);
      setLibraryPickerOptions(items.map(formatLibraryOption));
    } catch (err) {
      if (seq === libPickerReqSeq.current) {
        setLibraryPickerOptions([]);
        toast.error(err?.message || 'Failed to search campus libraries.');
      }
    } finally {
      if (seq === libPickerReqSeq.current) setLibraryPickerLoading(false);
    }
  }, []);

  // Load schema options once on mount
  useEffect(() => {
    const timer = setTimeout(() => {
      loadSchemaOptions();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSchemaOptions]);

  // Load rack on :id or branch change
  useEffect(() => {
    const timer = setTimeout(() => {
      loadRack();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadRack, branchVersion]);

  const isRackReady = Boolean(rack?.id && Number(rack.id) === decodedId);

  // Load copies whenever rack becomes ready or pagination/search/status changes
  useEffect(() => {
    if (!isRackReady) return undefined;
    if (skipNextCopyFetchRef.current) {
      skipNextCopyFetchRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      loadCopies();
    }, 0);
    return () => clearTimeout(timer);
  }, [isRackReady, loadCopies]);

  // Listen to branch_changed
  useEffect(() => {
    const onBranchChange = () => {
      setIsEditing(false);
      setShowDeleteModal(false);
      setRack(null);
      setCopies([]);
      setCopyPagination(EMPTY_PAGINATION);
      setCopySearchInput('');
      setCopySearch('');
      setCopyStatus(null);
      setCopyPage(1);
      setLibraryPickerOptions([]);
      skipNextCopyFetchRef.current = false;
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/admin/library');
    }
  };

  const handleRefresh = () => {
    loadRack();
    if (canViewCopies && isRackReady) loadCopies();
  };

  const handleToggleEdit = () => {
    if (!isEditing && rack) {
      populateEditFormFromRack(rack);
      searchLibraryOptions('');
    }
    setIsEditing((prev) => !prev);
  };

  const handleUpdateRack = async (e) => {
    e.preventDefault();
    if (saving || !rack) return;

    if (!editForm.selected_library?.id) {
      toast.error('Please select a Campus Library.');
      return;
    }
    const rackCode = editForm.rack_code.trim().toUpperCase();
    const shelfCode = editForm.shelf_code.trim().toUpperCase();
    if (!rackCode || !shelfCode) {
      toast.error('Rack Code and Shelf Code are required.');
      return;
    }

    const ddcStart = editForm.ddc_range_start.trim();
    const ddcEnd = editForm.ddc_range_end.trim();
    if (isDdcRangeInvalid(ddcStart, ddcEnd)) {
      toast.error('DDC Start must be less than or equal to DDC End.');
      return;
    }

    try {
      setSaving(true);
      const parsedCap =
        editForm.capacity !== '' ? Math.max(0, parseInt(editForm.capacity, 10) || 0) : 0;

      await updateRackShelfApi(rack.id, {
        library_id: Number(editForm.selected_library.id),
        rack_code: rackCode,
        shelf_label: shelfCode,
        shelf_code: shelfCode,
        capacity_books: parsedCap,
        capacity: parsedCap,
        ddc_range_start: ddcStart || null,
        ddc_range_end: ddcEnd || null,
      });
      toast.success('Rack & shelf updated successfully.');
      setIsEditing(false);
      await loadRack();
    } catch (err) {
      toast.error(err?.message || 'Failed to update rack & shelf.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!rack || deleting) return;
    try {
      setDeleting(true);
      await deleteRackShelfApi(rack.id);
      toast.success('Rack & shelf deleted.');
      navigate('/admin/library/racks', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete rack & shelf.');
    } finally {
      setDeleting(false);
    }
  };

  const copyStatusOptions = useMemo(
    () =>
      availabilityStatuses.map((s) => ({
        id: s,
        label: String(s).replace(/_/g, ' '),
      })),
    [availabilityStatuses]
  );

  const renderPaginationFooter = () => {
    const { total, page, limit, totalPages } = copyPagination;
    const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
    const endItem = Math.min(page * limit, total);
    const pages = getPaginationRange(page, totalPages);

    return (
      <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
        <Stack direction="horizontal" gap={2} className="text-muted flex-wrap">
          <span>
            Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
            <strong>{total}</strong> physical copies
          </span>
          <span className="text-muted">|</span>
          <span>Rows:</span>
          <Form.Select
            className="w-auto"
            value={limit}
            disabled={copyLoading}
            aria-label="Rows per page for physical copies"
            onChange={(e) => {
              setCopyLimit(Number(e.target.value));
              setCopyPage(1);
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
            disabled={copyLoading || page <= 1}
            onClick={() => setCopyPage(Math.max(1, page - 1))}
          />
          {pages.map((p, idx) =>
            p === '...' ? (
              <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
            ) : (
              <Pagination.Item
                key={p}
                active={p === page}
                disabled={copyLoading}
                onClick={() => setCopyPage(p)}
              >
                {p}
              </Pagination.Item>
            )
          )}
          <Pagination.Next
            disabled={copyLoading || page >= totalPages}
            onClick={() => setCopyPage(Math.min(totalPages, page + 1))}
          />
        </Pagination>
      </Card.Footer>
    );
  };

  if (loading && !rack) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading rack &amp; shelf details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!rack) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Rack / Shelf Not Found:</strong>{' '}
            {loadError || 'This rack/shelf location does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back
          </Button>
        </Alert>
      </div>
    );
  }

  const shelfCode = rack.shelf_code || rack.shelf_label || '-';
  const capacityVal = Number(rack.capacity_books ?? rack.capacity ?? 0);
  const storedCount = Number(rack.copies_stored ?? 0);
  const isUnsetOverCapacity = capacityVal === 0 && storedCount > 0;
  const isOverCapacity = capacityVal > 0 && storedCount > capacityVal;
  const usagePct = isUnsetOverCapacity
    ? 100
    : capacityVal > 0
    ? Math.min(100, Math.round((storedCount / capacityVal) * 100))
    : 0;
  const progressVariant =
    isUnsetOverCapacity || isOverCapacity || usagePct >= 90
      ? 'danger'
      : usagePct >= 70
      ? 'warning'
      : 'success';
  const ddcRange =
    rack.ddc_range_start || rack.ddc_range_end
      ? `${rack.ddc_range_start || '?'} – ${rack.ddc_range_end || '?'}`
      : '-';
  const isRefreshing = loading || copyLoading;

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
              <h3 className="mb-0 fw-bold">
                Rack {rack.rack_code} &bull; Shelf {shelfCode}
              </h3>
              <div className="text-muted">
                {rack.library_name}
                {rack.library_code ? ` (${rack.library_code})` : ''} &mdash; Rack &amp; Shelf Details
              </div>
            </div>
          </Stack>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            {canEdit && (
              <Button
                variant={isEditing ? 'secondary' : 'outline-primary'}
                onClick={handleToggleEdit}
                disabled={saving || deleting}
              >
                {isEditing ? 'Cancel Edit' : 'Edit Rack & Shelf'}
              </Button>
            )}
            {canDelete && (
              <Button
                variant="outline-danger"
                onClick={() => setShowDeleteModal(true)}
                disabled={saving || deleting}
              >
                Delete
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

      {/* Inline Edit Form */}
      {isEditing && canEdit && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Edit Rack &amp; Shelf
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleUpdateRack}>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="editRackLibrary">
                    <Form.Label className="fw-semibold">
                      Campus Library <span className="text-danger">*</span>
                    </Form.Label>
                    <AsyncTypeahead
                      id="details-rack-library"
                      clearButton
                      useCache={false}
                      minLength={0}
                      delay={300}
                      positionFixed
                      flip
                      disabled={saving}
                      filterBy={() => true}
                      isLoading={libraryPickerLoading}
                      options={libraryPickerOptions}
                      selected={editForm.selected_library ? [editForm.selected_library] : []}
                      onSearch={(q) => searchLibraryOptions(q)}
                      onInputChange={(text) => {
                        if (!text.trim()) searchLibraryOptions('');
                      }}
                      onFocus={() => {
                        if (libraryPickerOptions.length === 0) searchLibraryOptions('');
                      }}
                      placeholder="Search & select campus library..."
                      onChange={(selected) =>
                        setEditForm((prev) => ({
                          ...prev,
                          selected_library: selected[0] || null,
                        }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editRackCode">
                    <Form.Label className="fw-semibold">
                      Rack Code <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={50}
                      required
                      disabled={saving}
                      value={editForm.rack_code}
                      onChange={(e) =>
                        setEditForm({ ...editForm, rack_code: e.target.value.toUpperCase() })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editShelfCode">
                    <Form.Label className="fw-semibold">
                      Shelf Code <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={50}
                      required
                      disabled={saving}
                      value={editForm.shelf_code}
                      onChange={(e) =>
                        setEditForm({ ...editForm, shelf_code: e.target.value.toUpperCase() })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editRackCapacity">
                    <Form.Label className="fw-semibold">Shelf Capacity</Form.Label>
                    <InputGroup>
                      <Form.Control
                        type="number"
                        min={0}
                        step={1}
                        disabled={saving}
                        value={editForm.capacity}
                        onChange={(e) => setEditForm({ ...editForm, capacity: e.target.value })}
                      />
                      <InputGroup.Text>Books</InputGroup.Text>
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editDdcStart">
                    <Form.Label className="fw-semibold">DDC Start</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="500"
                      maxLength={30}
                      disabled={saving}
                      value={editForm.ddc_range_start}
                      onChange={(e) =>
                        setEditForm({ ...editForm, ddc_range_start: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editDdcEnd">
                    <Form.Label className="fw-semibold">DDC End</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="599"
                      maxLength={30}
                      disabled={saving}
                      value={editForm.ddc_range_end}
                      onChange={(e) =>
                        setEditForm({ ...editForm, ddc_range_end: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={8} className="d-flex justify-content-end align-items-end gap-2">
                  <Button
                    variant="outline-secondary"
                    type="button"
                    onClick={() => setIsEditing(false)}
                    disabled={saving}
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

      {/* Overview Summary Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Rack &amp; Shelf Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={3}>
              <div className="text-muted small">Campus Library</div>
              <div className="fw-semibold">
                {rack.library_id ? (
                  <Link to={`/admin/library/details/library/${encodeParam(rack.library_id)}`}>
                    {rack.library_name}
                    {rack.library_code ? ` (${rack.library_code})` : ''}
                  </Link>
                ) : (
                  rack.library_name || '-'
                )}
              </div>
              {rack.library_location && (
                <small className="text-muted d-block">{rack.library_location}</small>
              )}
            </Col>

            <Col sm={6} md={2}>
              <div className="text-muted small">Rack Code</div>
              <div className="fw-bold">{rack.rack_code || '-'}</div>
            </Col>

            <Col sm={6} md={2}>
              <div className="text-muted small">Shelf Code</div>
              <div className="fw-bold">{shelfCode}</div>
            </Col>

            <Col sm={6} md={2}>
              <div className="text-muted small">DDC Range</div>
              <div className="fw-semibold">{ddcRange}</div>
            </Col>

            <Col sm={12} md={3}>
              <div className="d-flex justify-content-between align-items-center mb-1">
                <span className="text-muted small">Shelf Occupancy</span>
                <span
                  className={`small fw-semibold ${
                    isUnsetOverCapacity || isOverCapacity ? 'text-danger' : ''
                  }`}
                >
                  {isUnsetOverCapacity
                    ? `${storedCount} stored (Capacity unset)`
                    : `${storedCount} / ${capacityVal} Books`}
                </span>
              </div>
              <ProgressBar now={usagePct} variant={progressVariant} className="mb-2" />
              <Stack direction="horizontal" gap={1} className="flex-wrap">
                {isUnsetOverCapacity && <Badge bg="danger">Capacity Unset</Badge>}
                {isOverCapacity && <Badge bg="danger">Over Capacity</Badge>}
                <Badge bg="success">{rack.available_copies ?? 0} Available</Badge>
                <Badge bg="warning" text="dark">
                  {rack.issued_copies ?? 0} Issued
                </Badge>
              </Stack>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Associated Physical Copies Card */}
      {canViewCopies && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <Row className="align-items-center justify-content-between g-2">
              <Col xs="auto">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Physical Copies on This Shelf
                </Card.Title>
              </Col>
              <Col md={7} lg={6}>
                <Row className="g-2 justify-content-end">
                  <Col sm={5}>
                    <Typeahead
                      id="rack-details-copy-status"
                      clearButton
                      positionFixed
                      flip
                      filterBy={filterTypeaheadOptions}
                      options={copyStatusOptions}
                      selected={copyStatus ? [copyStatus] : []}
                      placeholder="Filter by status..."
                      onChange={(sel) => {
                        setCopyStatus(sel[0] || null);
                        setCopyPage(1);
                      }}
                    />
                  </Col>
                  <Col sm={7}>
                    <InputGroup>
                      <InputGroup.Text>
                        <i className="ti ti-search"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        placeholder="Search accession, barcode, book..."
                        value={copySearchInput}
                        onChange={(e) => setCopySearchInput(e.target.value)}
                      />
                    </InputGroup>
                  </Col>
                </Row>
              </Col>
            </Row>
          </Card.Header>

          <Card.Body className="p-0">
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Accession / Barcode</th>
                  <th>Book Title</th>
                  <th>Category</th>
                  <th className="text-center">Condition</th>
                  <th className="text-center">Status</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {copyLoading && copies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-muted">
                      <Spinner animation="border" size="sm" className="me-2" />
                      Loading physical copies...
                    </td>
                  </tr>
                ) : copies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-muted">
                      {copySearch || copyStatus
                        ? 'No physical copies match your filters.'
                        : 'No physical copies are currently stored on this rack/shelf.'}
                    </td>
                  </tr>
                ) : (
                  copies.map((cp, idx) => {
                    const rowNum =
                      (copyPagination.page - 1) * copyPagination.limit + idx + 1;
                    return (
                      <tr key={cp.id}>
                        <td>{rowNum}</td>
                        <td>
                          <div className="fw-bold">{cp.accession_no}</div>
                          {cp.barcode_code && (
                            <small className="text-muted">BC: {cp.barcode_code}</small>
                          )}
                        </td>
                        <td className="fw-semibold">{cp.book_title || '-'}</td>
                        <td>{cp.category_name || '-'}</td>
                        <td className="text-center">
                          <Badge bg="light" text="dark" className="border">
                            {String(cp.copy_condition || '-').replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="text-center">
                          <Badge
                            bg={
                              cp.availability_status === 'AVAILABLE'
                                ? 'success'
                                : cp.availability_status === 'LOST'
                                ? 'danger'
                                : 'warning'
                            }
                            text={
                              cp.availability_status === 'AVAILABLE' ||
                              cp.availability_status === 'LOST'
                                ? undefined
                                : 'dark'
                            }
                          >
                            {String(cp.availability_status || '-').replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="text-end">
                          <Button
                            variant="outline-primary"
                            title="View Copy Details"
                            onClick={() =>
                              navigate(`/admin/library/details/copy/${encodeParam(cp.id)}`)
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

          {renderPaginationFooter()}
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        show={showDeleteModal}
        onHide={() => !deleting && setShowDeleteModal(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Confirm Delete Rack &amp; Shelf</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete{' '}
          <strong>
            Rack {rack.rack_code} &bull; Shelf {shelfCode} ({rack.library_name})
          </strong>
          ? This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setShowDeleteModal(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            Delete
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default RackDetails;
