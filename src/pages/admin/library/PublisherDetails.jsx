import { useEffect, useState, useCallback, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../utils/toast';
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
import AppSelect from '../../../components/common/AppSelect';
import { RECORD_STATUS_OPTIONS, findOptionById } from '../../../constants/libraryEnums';
import {
  fetchLibraryPublisherByIdApi,
  updateLibraryPublisherApi,
  deleteLibraryPublisherApi,
  fetchLibraryBooksApi,
  fetchLibraryLookupApi,
} from '../../../api/adminLibrary.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const formatCountryOption = (country) => ({
  id: String(country.id),
  label: country.name || country.country_name || `Country #${country.id}`,
});

const formatStateOption = (state) => ({
  id: String(state.id),
  label: state.name || state.state_name || `State #${state.id}`,
});

const formatCityOption = (city) => ({
  id: String(city.id),
  label: city.name || city.city_name || `City #${city.id}`,
});

const getSafeExternalUrl = (raw) => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(candidate);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.href;
    }
    return null;
  } catch {
    return null;
  }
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

const formatDate = (val) => {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const PublisherDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEdit = can('library/catalog', 'edit');
  const canDelete = can('library/catalog', 'delete');
  const canViewBooks = can('library/catalog', 'view') || can('library/copies', 'view');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  // Core publisher state
  const [publisher, setPublisher] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');

  // Inline Edit & Inline Delete confirmation (no modals)
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    publisher_name: '',
    selected_country: null,
    selected_state: null,
    selected_city: null,
    contact_email: '',
    website: '',
    status: '1',
  });
  const [countryOptions, setCountryOptions] = useState([]);
  const [countryLoading, setCountryLoading] = useState(false);
  const [stateOptions, setStateOptions] = useState([]);
  const [stateLoading, setStateLoading] = useState(false);
  const [cityOptions, setCityOptions] = useState([]);
  const [cityLoading, setCityLoading] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Linked catalog books (server-paginated)
  const [books, setBooks] = useState([]);
  const [bookPagination, setBookPagination] = useState(EMPTY_PAGINATION);
  const [bookLoading, setBookLoading] = useState(false);
  const [bookSearchInput, setBookSearchInput] = useState('');
  const [bookSearch, setBookSearch] = useState('');
  const [bookPage, setBookPage] = useState(1);
  const [bookLimit, setBookLimit] = useState(10);

  const [branchVersion, setBranchVersion] = useState(0);

  // Sequence & double-submit guards
  const pubReqSeq = useRef(0);
  const bookReqSeq = useRef(0);
  const countryReqSeq = useRef(0);
  const stateReqSeq = useRef(0);
  const cityReqSeq = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const bookSearchMountedRef = useRef(false);
  const skipNextBookFetchRef = useRef(false);

  // Reset state cleanly when route :id changes
  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setPublisher(null);
    setLoadError('');
    setLoading(isValidId);
    setIsEditing(false);
    setConfirmingDelete(false);
    setCountryOptions([]);
    setStateOptions([]);
    setCityOptions([]);
    setBooks([]);
    setBookPagination(EMPTY_PAGINATION);
    setBookSearchInput('');
    setBookSearch('');
    setBookPage(1);
  }

  useEffect(() => {
    skipNextBookFetchRef.current = false;
  }, [rawId]);

  // Debounce linked books search
  useEffect(() => {
    if (!bookSearchMountedRef.current) {
      bookSearchMountedRef.current = true;
      return undefined;
    }
    const trimmed = bookSearchInput.trim();
    const t = setTimeout(() => {
      setBookSearch((prev) => {
        if (prev !== trimmed) {
          setBookPage(1);
          return trimmed;
        }
        return prev;
      });
    }, 350);
    return () => clearTimeout(t);
  }, [bookSearchInput]);

  const populateEditForm = useCallback((pub) => {
    if (!pub) return;
    const rawCityId = pub.city_id ?? pub.city;
    const cityLabel = pub.city_name
      ? `${pub.city_name}${pub.country_name ? `, ${pub.country_name}` : ''}`
      : rawCityId
      ? String(rawCityId)
      : '';
    const selectedCity =
      rawCityId !== undefined && rawCityId !== null && String(rawCityId).trim() !== ''
        ? { id: String(rawCityId), label: cityLabel }
        : null;

    setEditForm({
      publisher_name: pub.publisher_name || '',
      selected_country: null,
      selected_state: null,
      selected_city: selectedCity,
      contact_email: pub.contact_email || '',
      website: pub.website || '',
      status: String(Number(pub.status) === 2 ? 2 : 1),
    });
  }, []);

  const loadCountries = useCallback(async () => {
    const seq = ++countryReqSeq.current;
    try {
      setCountryLoading(true);
      const res = await fetchLibraryLookupApi('countries');
      if (seq !== countryReqSeq.current) return;
      const rows = Array.isArray(res?.data) ? res.data : [];
      setCountryOptions(rows.map(formatCountryOption));
    } catch (err) {
      if (seq === countryReqSeq.current) {
        setCountryOptions([]);
        toast.error(err?.message || 'Failed to load countries.');
      }
    } finally {
      if (seq === countryReqSeq.current) setCountryLoading(false);
    }
  }, []);

  const loadStatesForCountry = useCallback(async (countryId) => {
    const seq = ++stateReqSeq.current;
    if (!countryId) {
      setStateOptions([]);
      setStateLoading(false);
      return;
    }
    try {
      setStateLoading(true);
      const res = await fetchLibraryLookupApi('states', { country_id: countryId });
      if (seq !== stateReqSeq.current) return;
      const rows = Array.isArray(res?.data) ? res.data : [];
      setStateOptions(rows.map(formatStateOption));
    } catch (err) {
      if (seq === stateReqSeq.current) {
        setStateOptions([]);
        toast.error(err?.message || 'Failed to load states.');
      }
    } finally {
      if (seq === stateReqSeq.current) setStateLoading(false);
    }
  }, []);

  const loadCitiesForState = useCallback(async (stateId) => {
    const seq = ++cityReqSeq.current;
    if (!stateId) {
      setCityOptions([]);
      setCityLoading(false);
      return;
    }
    try {
      setCityLoading(true);
      const res = await fetchLibraryLookupApi('cities', { state_id: stateId });
      if (seq !== cityReqSeq.current) return;
      const rows = Array.isArray(res?.data) ? res.data : [];
      setCityOptions(rows.map(formatCityOption));
    } catch (err) {
      if (seq === cityReqSeq.current) {
        setCityOptions([]);
        toast.error(err?.message || 'Failed to load cities.');
      }
    } finally {
      if (seq === cityReqSeq.current) setCityLoading(false);
    }
  }, []);

  const loadPublisher = useCallback(async () => {
    if (!isValidId) {
      setPublisher(null);
      setLoadError('Invalid publisher identifier.');
      setLoading(false);
      return;
    }
    const seq = ++pubReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryPublisherByIdApi(decodedId);
      if (seq !== pubReqSeq.current) return;
      const found = res?.data || null;
      setPublisher(found);
      if (found) populateEditForm(found);
    } catch (err) {
      if (seq !== pubReqSeq.current) return;
      setPublisher(null);
      setLoadError(err?.message || 'Publisher not found.');
    } finally {
      if (seq === pubReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId, populateEditForm]);

  const loadBooks = useCallback(async () => {
    if (!isValidId || !canViewBooks) return;
    const seq = ++bookReqSeq.current;
    try {
      setBookLoading(true);
      const res = await fetchLibraryBooksApi({
        publisher_id: decodedId,
        page: bookPage,
        limit: bookLimit,
        search: bookSearch || undefined,
      });
      if (seq !== bookReqSeq.current) return;
      const { items, pagination } = parsePaginatedResponse(res, bookPage, bookLimit);
      setBooks(items);
      setBookPagination(pagination);
      if (pagination.page !== bookPage) {
        skipNextBookFetchRef.current = true;
        setBookPage(pagination.page);
      }
    } catch (err) {
      if (seq !== bookReqSeq.current) return;
      toast.error(err?.message || 'Failed to load books by this publisher.');
    } finally {
      if (seq === bookReqSeq.current) setBookLoading(false);
    }
  }, [decodedId, isValidId, canViewBooks, bookPage, bookLimit, bookSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadPublisher();
    }, 0);
    return () => clearTimeout(t);
  }, [loadPublisher, branchVersion]);

  const isPublisherReady = Boolean(publisher?.id && Number(publisher.id) === decodedId);

  useEffect(() => {
    if (!isPublisherReady) return undefined;
    if (skipNextBookFetchRef.current) {
      skipNextBookFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadBooks();
    }, 0);
    return () => clearTimeout(t);
  }, [isPublisherReady, loadBooks]);

  // Reload on header branch switch
  useEffect(() => {
    const onBranchChange = () => {
      setIsEditing(false);
      setConfirmingDelete(false);
      setPublisher(null);
      setCountryOptions([]);
      setStateOptions([]);
      setCityOptions([]);
      setBooks([]);
      setBookPagination(EMPTY_PAGINATION);
      setBookSearchInput('');
      setBookSearch('');
      setBookPage(1);
      skipNextBookFetchRef.current = false;
      setBranchVersion((v) => v + 1);
    };
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, []);

  const handleBack = () => {
    navigate('/admin/library/publishers');
  };

  const handleRefresh = () => {
    loadPublisher();
    if (canViewBooks && isPublisherReady) loadBooks();
  };

  const handleToggleEdit = () => {
    if (!isEditing && publisher) {
      populateEditForm(publisher);
      setConfirmingDelete(false);
      setStateOptions([]);
      setCityOptions([]);
      loadCountries();
    }
    setIsEditing((prev) => !prev);
  };

  const handleToggleDeleteConfirm = () => {
    setIsEditing(false);
    setConfirmingDelete((prev) => !prev);
  };

  const handleUpdatePublisher = async (e) => {
    e.preventDefault();
    if (saving || savingRef.current || !publisher) return;

    const publisherName = editForm.publisher_name.trim();
    if (!publisherName) {
      toast.warning('Publisher name is required.');
      return;
    }

    const selCity = editForm.selected_city;
    const cityId = selCity
      ? selCity.customOption
        ? String(selCity.label || '').trim() || null
        : selCity.id || null
      : null;

    try {
      savingRef.current = true;
      setSaving(true);
      await updateLibraryPublisherApi(publisher.id, {
        publisher_name: publisherName,
        city_id: cityId,
        city: cityId,
        contact_email: editForm.contact_email.trim() || null,
        website: editForm.website.trim() || null,
        status: Number(editForm.status) === 2 ? 2 : 1,
      });
      toast.success('Publisher updated successfully.');
      setIsEditing(false);
      await loadPublisher();
    } catch (err) {
      toast.error(err?.message || 'Failed to update publisher.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!publisher || deleting || deletingRef.current) return;
    try {
      deletingRef.current = true;
      setDeleting(true);
      await deleteLibraryPublisherApi(publisher.id);
      toast.success('Publisher deleted.');
      navigate('/admin/library/publishers', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete publisher.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const renderPaginationFooter = () => {
    const { total, page, limit, totalPages } = bookPagination;
    const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
    const endItem = Math.min(page * limit, total);
    const pages = getPaginationRange(page, totalPages);

    return (
      <Card.Footer className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-3 py-3">
        <Stack direction="horizontal" gap={2} className="text-muted flex-wrap">
          <span>
            Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
            <strong>{total}</strong> catalog books
          </span>
          <span className="text-muted">|</span>
          <span>Rows:</span>
          <Form.Select
            className="w-auto"
            value={limit}
            disabled={bookLoading}
            aria-label="Rows per page for publisher books"
            onChange={(e) => {
              setBookLimit(Number(e.target.value));
              setBookPage(1);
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
            disabled={bookLoading || page <= 1}
            onClick={() => setBookPage(Math.max(1, page - 1))}
          />
          {pages.map((p, idx) =>
            p === '...' ? (
              <Pagination.Ellipsis key={`ellipsis-${idx}`} disabled />
            ) : (
              <Pagination.Item
                key={p}
                active={p === page}
                disabled={bookLoading}
                onClick={() => setBookPage(p)}
              >
                {p}
              </Pagination.Item>
            )
          )}
          <Pagination.Next
            disabled={bookLoading || page >= totalPages}
            onClick={() => setBookPage(Math.min(totalPages, page + 1))}
          />
        </Pagination>
      </Card.Footer>
    );
  };

  if (loading && !publisher) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading publisher details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!publisher) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Publisher Not Found:</strong>{' '}
            {loadError || 'This publisher profile does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Publishers
          </Button>
        </Alert>
      </div>
    );
  }

  const isActive = Number(publisher.status) === 1;
  const safeWebsiteUrl = getSafeExternalUrl(publisher.website);
  const cityLocation = publisher.city_name
    ? `${publisher.city_name}${publisher.country_name ? `, ${publisher.country_name}` : ''}`
    : publisher.city || '-';
  const isRefreshing = loading || bookLoading;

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
                <span>{publisher.publisher_name}</span>
                <Badge bg={isActive ? 'success' : 'danger'}>
                  {isActive ? 'Active' : 'Inactive'}
                </Badge>
              </h3>
              <div className="text-muted">Publisher Profile &amp; Published Catalog</div>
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
                {isEditing ? 'Cancel Edit' : 'Edit Publisher'}
              </Button>
            )}
            {canDelete && (
              <Button
                variant={confirmingDelete ? 'secondary' : 'outline-danger'}
                onClick={handleToggleDeleteConfirm}
                disabled={saving || deleting}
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

      {/* Inline Delete Confirmation Panel (No Modal) */}
      {confirmingDelete && canDelete && (
        <Alert variant="danger" className="shadow-sm mb-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div>
              <h6 className="alert-heading fw-bold mb-1">
                <i className="ti ti-alert-triangle me-2"></i>
                Confirm Delete Publisher
              </h6>
              <p className="mb-0">
                Are you sure you want to delete <strong>{publisher.publisher_name}</strong>?
                Publishers linked to existing catalog books cannot be deleted until those books are
                reassigned.
              </p>
            </div>
            <Stack direction="horizontal" gap={2}>
              <Button
                variant="outline-secondary"
                onClick={() => setConfirmingDelete(false)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button variant="danger" onClick={handleConfirmDelete} disabled={deleting}>
                {deleting && <Spinner animation="border" size="sm" className="me-2" />}
                Confirm Delete
              </Button>
            </Stack>
          </div>
        </Alert>
      )}

      {/* Inline Edit Form Card (No Modal) */}
      {isEditing && canEdit && (
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white">
            <Card.Title as="h5" className="mb-0 fw-bold">
              Edit Publisher Profile
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleUpdatePublisher}>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="editPublisherName">
                    <Form.Label className="fw-semibold">
                      Publisher Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={180}
                      required
                      disabled={saving}
                      value={editForm.publisher_name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, publisher_name: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editPublisherStatus">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <AppSelect
                      id="details-publisher-status"
                      isClearable={false}
                      isDisabled={saving}
                      options={RECORD_STATUS_OPTIONS}
                      value={findOptionById(RECORD_STATUS_OPTIONS, editForm.status)}
                      placeholder="Select status..."
                      onChange={(opt) =>
                        setEditForm((prev) => ({ ...prev, status: opt?.id || '1' }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editPublisherCountry">
                    <Form.Label className="fw-semibold">Country (Optional)</Form.Label>
                    <AppSelect
                      id="details-publisher-country"
                      isDisabled={saving}
                      isLoading={countryLoading}
                      options={countryOptions}
                      value={editForm.selected_country || null}
                      placeholder="Select country..."
                      onChange={(opt) => {
                        const nextCountry = opt || null;
                        setEditForm((prev) => ({
                          ...prev,
                          selected_country: nextCountry,
                          selected_state: null,
                          selected_city: nextCountry ? null : prev.selected_city,
                        }));
                        setCityOptions([]);
                        loadStatesForCountry(nextCountry?.id);
                      }}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editPublisherState">
                    <Form.Label className="fw-semibold">State (Optional)</Form.Label>
                    <AppSelect
                      id="details-publisher-state"
                      isDisabled={saving || !editForm.selected_country}
                      isLoading={stateLoading}
                      options={stateOptions}
                      value={editForm.selected_state || null}
                      placeholder={
                        editForm.selected_country ? 'Select state...' : 'Select country first'
                      }
                      onChange={(opt) => {
                        const nextState = opt || null;
                        setEditForm((prev) => ({
                          ...prev,
                          selected_state: nextState,
                          selected_city: null,
                        }));
                        loadCitiesForState(nextState?.id);
                      }}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editPublisherCity">
                    <Form.Label className="fw-semibold">City / Location</Form.Label>
                    <AppSelect
                      id="details-publisher-city"
                      isCreatable
                      formatCreateLabel={(inputVal) => `Use city: ${inputVal}`}
                      isDisabled={saving}
                      isLoading={cityLoading}
                      options={cityOptions}
                      value={editForm.selected_city || null}
                      placeholder={
                        editForm.selected_state
                          ? 'Select or type city...'
                          : 'Pick Country & State or type city...'
                      }
                      onChange={(opt) =>
                        setEditForm((prev) => ({
                          ...prev,
                          selected_city: opt
                            ? opt.__isNew__
                              ? { id: opt.value, label: opt.label, customOption: true }
                              : opt
                            : null,
                        }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="editPublisherEmail">
                    <Form.Label className="fw-semibold">Contact Email</Form.Label>
                    <Form.Control
                      type="email"
                      maxLength={150}
                      placeholder="e.g. contact@publisher.com"
                      disabled={saving}
                      value={editForm.contact_email}
                      onChange={(e) =>
                        setEditForm({ ...editForm, contact_email: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="editPublisherWebsite">
                    <Form.Label className="fw-semibold">Website</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={200}
                      placeholder="e.g. https://www.publisher.com"
                      disabled={saving}
                      value={editForm.website}
                      onChange={(e) => setEditForm({ ...editForm, website: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col xs={12} className="d-flex justify-content-end gap-2">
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
            Publisher Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={4}>
              <div className="text-muted small">Publisher Name</div>
              <div className="fw-bold">{publisher.publisher_name || '-'}</div>
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">City / Location</div>
              <div className="fw-semibold">{cityLocation}</div>
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Campus Branch</div>
              <div className="fw-semibold">{publisher.branch_name || '-'}</div>
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Contact Email</div>
              <div className="fw-semibold">
                {publisher.contact_email ? (
                  <a href={`mailto:${publisher.contact_email}`}>{publisher.contact_email}</a>
                ) : (
                  '-'
                )}
              </div>
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Website</div>
              <div className="fw-semibold">
                {safeWebsiteUrl ? (
                  <a href={safeWebsiteUrl} target="_blank" rel="noopener noreferrer">
                    {publisher.website}
                  </a>
                ) : (
                  publisher.website || '-'
                )}
              </div>
            </Col>

            <Col sm={6} md={4}>
              <div className="text-muted small">Created On</div>
              <div className="fw-semibold">{formatDate(publisher.created_at)}</div>
            </Col>

            <Col xs={12}>
              <div className="text-muted small mb-1">Catalog Summary</div>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <Badge bg="primary">{publisher.books_count ?? 0} Book Titles</Badge>
                <Badge bg="info" text="dark">
                  {publisher.total_copies ?? 0} Total Copies
                </Badge>
                <Badge bg="success">{publisher.available_copies ?? 0} Available Copies</Badge>
              </Stack>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Linked Catalog Books Card */}
      {canViewBooks && (
        <Card className="shadow-sm">
          <Card.Header className="bg-white">
            <Row className="align-items-center justify-content-between g-2">
              <Col xs="auto">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Books by This Publisher
                </Card.Title>
              </Col>
              <Col md={5} lg={4}>
                <InputGroup>
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search title, ISBN, author, category..."
                    value={bookSearchInput}
                    onChange={(e) => setBookSearchInput(e.target.value)}
                  />
                </InputGroup>
              </Col>
            </Row>
          </Card.Header>

          <Card.Body className="p-0">
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Book Title</th>
                  <th>Category</th>
                  <th>Author(s)</th>
                  <th>ISBN-13</th>
                  <th className="text-center">Copies (Avail / Total)</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {bookLoading && books.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-muted">
                      <Spinner animation="border" size="sm" className="me-2" />
                      Loading catalog books...
                    </td>
                  </tr>
                ) : books.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-muted">
                      {bookSearch
                        ? 'No catalog books match your search.'
                        : 'No catalog books are currently linked to this publisher.'}
                    </td>
                  </tr>
                ) : (
                  books.map((bk, idx) => {
                    const rowNum = (bookPagination.page - 1) * bookPagination.limit + idx + 1;
                    return (
                      <tr key={bk.id}>
                        <td>{rowNum}</td>
                        <td>
                          <Link
                            to={`/admin/library/details/book/${encodeParam(bk.id)}`}
                            className="fw-semibold text-decoration-none"
                          >
                            {bk.title}
                          </Link>
                          {bk.edition && (
                            <small className="text-muted d-block">Edition: {bk.edition}</small>
                          )}
                        </td>
                        <td>
                          {bk.category_id ? (
                            <Link
                              to={`/admin/library/details/category/${encodeParam(bk.category_id)}`}
                              className="text-decoration-none"
                            >
                              <Badge bg="light" text="dark" className="border">
                                {bk.category_name}
                              </Badge>
                            </Link>
                          ) : (
                            bk.category_name || '-'
                          )}
                        </td>
                        <td>{bk.authors_list || '-'}</td>
                        <td>{bk.isbn_13 || '-'}</td>
                        <td className="text-center">
                          <Badge bg="success" className="me-1">
                            {bk.available_copies ?? 0} Avail
                          </Badge>
                          <Badge bg="light" text="dark" className="border">
                            {bk.total_copies ?? 0} Total
                          </Badge>
                        </td>
                        <td className="text-end">
                          <Button
                            variant="outline-primary"
                            title="View Book Details"
                            onClick={() =>
                              navigate(`/admin/library/details/book/${encodeParam(bk.id)}`)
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
    </div>
  );
};

export default PublisherDetails;
