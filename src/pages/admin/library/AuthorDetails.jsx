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
import { AsyncTypeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryAuthorByIdApi,
  updateLibraryAuthorApi,
  deleteLibraryAuthorApi,
  fetchLibraryBooksApi,
  searchLibraryCountriesApi,
} from '../../../api/adminLibrary.api';
import usePermission from '../../../hooks/usePermission';
import { decodeParam, encodeParam } from '../../../utils/idHelper';
import { getPaginationRange } from '../../../utils/pagination.util';

const PAGE_SIZE_OPTIONS = [5, 10, 25, 50];
const EMPTY_PAGINATION = { total: 0, page: 1, limit: 10, totalPages: 1 };

const formatCountryOption = (country) => ({
  id: String(country.id),
  label: country.name || country.country_name || `Country #${country.id}`,
  code: country.country_code || country.shortname || '',
});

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

const AuthorDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEdit = can('library/catalog', 'edit');
  const canDelete = can('library/catalog', 'delete');
  const canViewBooks = can('library/catalog', 'view') || can('library/copies', 'view');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  // Core author state
  const [author, setAuthor] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');

  // Inline Edit & Inline Delete confirmation (no modals)
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    author_name: '',
    selected_country: null,
    status: '1',
  });
  const [countryOptions, setCountryOptions] = useState([]);
  const [countrySearching, setCountrySearching] = useState(false);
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
  const authReqSeq = useRef(0);
  const bookReqSeq = useRef(0);
  const countryReqSeq = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const bookSearchMountedRef = useRef(false);
  const skipNextBookFetchRef = useRef(false);

  // Reset state cleanly when route :id changes
  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setAuthor(null);
    setLoadError('');
    setLoading(isValidId);
    setIsEditing(false);
    setConfirmingDelete(false);
    setCountryOptions([]);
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

  const populateEditForm = useCallback((a) => {
    if (!a) return;
    const rawCountryId = a.country_id ?? a.nationality;
    const label = a.country_name || (rawCountryId ? String(rawCountryId) : '');
    const selectedCountry =
      rawCountryId !== undefined && rawCountryId !== null && String(rawCountryId).trim() !== ''
        ? { id: String(rawCountryId), label }
        : null;

    setEditForm({
      author_name: a.author_name || '',
      selected_country: selectedCountry,
      status: String(Number(a.status) === 2 ? 2 : 1),
    });
  }, []);

  const searchCountries = useCallback(async (query = '') => {
    const seq = ++countryReqSeq.current;
    try {
      setCountrySearching(true);
      const res = await searchLibraryCountriesApi({
        search: String(query || '').trim() || undefined,
        limit: 25,
      });
      if (seq !== countryReqSeq.current) return;
      const rows = Array.isArray(res?.data) ? res.data : [];
      setCountryOptions(rows.map(formatCountryOption));
    } catch (err) {
      if (seq === countryReqSeq.current) {
        setCountryOptions([]);
        toast.error(err?.message || 'Failed to load countries.');
      }
    } finally {
      if (seq === countryReqSeq.current) setCountrySearching(false);
    }
  }, []);

  const loadAuthor = useCallback(async () => {
    if (!isValidId) {
      setAuthor(null);
      setLoadError('Invalid author identifier.');
      setLoading(false);
      return;
    }
    const seq = ++authReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryAuthorByIdApi(decodedId);
      if (seq !== authReqSeq.current) return;
      const found = res?.data || null;
      setAuthor(found);
      if (found) populateEditForm(found);
    } catch (err) {
      if (seq !== authReqSeq.current) return;
      setAuthor(null);
      setLoadError(err?.message || 'Author not found.');
    } finally {
      if (seq === authReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId, populateEditForm]);

  const loadBooks = useCallback(async () => {
    if (!isValidId || !canViewBooks) return;
    const seq = ++bookReqSeq.current;
    try {
      setBookLoading(true);
      const res = await fetchLibraryBooksApi({
        author_id: decodedId,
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
      toast.error(err?.message || 'Failed to load books by this author.');
    } finally {
      if (seq === bookReqSeq.current) setBookLoading(false);
    }
  }, [decodedId, isValidId, canViewBooks, bookPage, bookLimit, bookSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadAuthor();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAuthor, branchVersion]);

  const isAuthorReady = Boolean(author?.id && Number(author.id) === decodedId);

  useEffect(() => {
    if (!isAuthorReady) return undefined;
    if (skipNextBookFetchRef.current) {
      skipNextBookFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadBooks();
    }, 0);
    return () => clearTimeout(t);
  }, [isAuthorReady, loadBooks]);

  // Reload on header branch switch
  useEffect(() => {
    const onBranchChange = () => {
      setIsEditing(false);
      setConfirmingDelete(false);
      setAuthor(null);
      setCountryOptions([]);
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
    navigate('/admin/library/authors');
  };

  const handleRefresh = () => {
    loadAuthor();
    if (canViewBooks && isAuthorReady) loadBooks();
  };

  const handleToggleEdit = () => {
    if (!isEditing && author) {
      populateEditForm(author);
      setConfirmingDelete(false);
      searchCountries('');
    }
    setIsEditing((prev) => !prev);
  };

  const handleToggleDeleteConfirm = () => {
    setIsEditing(false);
    setConfirmingDelete((prev) => !prev);
  };

  const handleUpdateAuthor = async (e) => {
    e.preventDefault();
    if (saving || savingRef.current || !author) return;

    const authorName = editForm.author_name.trim();
    if (!authorName) {
      toast.warning('Author name is required.');
      return;
    }

    const countryId = editForm.selected_country?.id || null;

    try {
      savingRef.current = true;
      setSaving(true);
      await updateLibraryAuthorApi(author.id, {
        author_name: authorName,
        country_id: countryId,
        nationality: countryId,
        status: Number(editForm.status) === 2 ? 2 : 1,
      });
      toast.success('Author updated successfully.');
      setIsEditing(false);
      await loadAuthor();
    } catch (err) {
      toast.error(err?.message || 'Failed to update author.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!author || deleting || deletingRef.current) return;
    try {
      deletingRef.current = true;
      setDeleting(true);
      await deleteLibraryAuthorApi(author.id);
      toast.success('Author deleted.');
      navigate('/admin/library/authors', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete author.');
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
            aria-label="Rows per page for author books"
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

  if (loading && !author) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading author details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!author) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Author Not Found:</strong>{' '}
            {loadError || 'This author profile does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Authors
          </Button>
        </Alert>
      </div>
    );
  }

  const isActive = Number(author.status) === 1;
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
                <span>{author.author_name}</span>
                <Badge bg={isActive ? 'success' : 'secondary'}>
                  {isActive ? 'Active' : 'Inactive'}
                </Badge>
              </h3>
              <div className="text-muted">Author Profile &amp; Catalog Works</div>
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
                {isEditing ? 'Cancel Edit' : 'Edit Author'}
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
                Confirm Delete Author
              </h6>
              <p className="mb-0">
                Are you sure you want to delete <strong>{author.author_name}</strong>? Authors
                linked to existing catalog books cannot be deleted until those books are unlinked.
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
              Edit Author Profile
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleUpdateAuthor}>
              <Row className="g-3">
                <Col md={5}>
                  <Form.Group controlId="editAuthorName">
                    <Form.Label className="fw-semibold">
                      Author Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={180}
                      required
                      disabled={saving}
                      value={editForm.author_name}
                      onChange={(e) => setEditForm({ ...editForm, author_name: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editAuthorCountry">
                    <Form.Label className="fw-semibold">Country / Nationality</Form.Label>
                    <AsyncTypeahead
                      id="details-author-country"
                      clearButton
                      positionFixed
                      flip
                      useCache={false}
                      minLength={0}
                      delay={300}
                      disabled={saving}
                      filterBy={() => true}
                      isLoading={countrySearching}
                      options={countryOptions}
                      selected={editForm.selected_country ? [editForm.selected_country] : []}
                      onSearch={(q) => searchCountries(q)}
                      onInputChange={(text) => {
                        if (!text.trim()) searchCountries('');
                      }}
                      onFocus={() => {
                        if (countryOptions.length === 0) searchCountries('');
                      }}
                      placeholder="Search & select country..."
                      onChange={(selected) =>
                        setEditForm((prev) => ({
                          ...prev,
                          selected_country: selected[0] || null,
                        }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="editAuthorStatus">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <Form.Select
                      disabled={saving}
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    >
                      <option value="1">Active</option>
                      <option value="2">Inactive</option>
                    </Form.Select>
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
            Author Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={4}>
              <div className="text-muted small">Author Name</div>
              <div className="fw-bold">{author.author_name || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Country / Nationality</div>
              <div className="fw-semibold">{author.country_name || author.nationality || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Campus Branch</div>
              <div className="fw-semibold">{author.branch_name || '-'}</div>
            </Col>

            <Col sm={6} md={2}>
              <div className="text-muted small">Created On</div>
              <div className="fw-semibold">{formatDate(author.created_at)}</div>
            </Col>

            <Col xs={12}>
              <div className="text-muted small mb-1">Published Works Summary</div>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <Badge bg="primary">{author.books_count ?? 0} Book Titles</Badge>
                <Badge bg="info" text="dark">
                  {author.total_copies ?? 0} Total Copies
                </Badge>
                <Badge bg="success">{author.available_copies ?? 0} Available Copies</Badge>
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
                  Books by This Author
                </Card.Title>
              </Col>
              <Col md={5} lg={4}>
                <InputGroup>
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search title, ISBN, category, publisher..."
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
                  <th>Publisher</th>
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
                        : 'No catalog books are currently linked to this author.'}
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
                          {bk.publication_year && (
                            <small className="text-muted d-block">
                              Year: {bk.publication_year}
                            </small>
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
                        <td>
                          {bk.publisher_id ? (
                            <Link
                              to={`/admin/library/details/publisher/${encodeParam(bk.publisher_id)}`}
                              className="text-decoration-none"
                            >
                              {bk.publisher_name}
                            </Link>
                          ) : (
                            bk.publisher_name || '-'
                          )}
                        </td>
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

export default AuthorDetails;
