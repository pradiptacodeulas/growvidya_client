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
  fetchLibraryCategoryByIdApi,
  updateLibraryCategoryApi,
  deleteLibraryCategoryApi,
  fetchLibraryBooksApi,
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
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const CategoryDetails = () => {
  const { id: rawId } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();

  const canEdit = can('library/catalog', 'edit');
  const canDelete = can('library/catalog', 'delete');
  const canViewBooks = can('library/catalog', 'view') || can('library/copies', 'view');

  const decodedId = Number(decodeParam(rawId));
  const isValidId = Number.isInteger(decodedId) && decodedId > 0;

  // Core category state
  const [category, setCategory] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState('');

  // Inline Edit & Inline Delete confirmation (no modals)
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    category_code: '',
    category_name: '',
    ddc_prefix: '',
    status: '1',
  });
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
  const catReqSeq = useRef(0);
  const bookReqSeq = useRef(0);
  const savingRef = useRef(false);
  const deletingRef = useRef(false);
  const bookSearchMountedRef = useRef(false);
  const skipNextBookFetchRef = useRef(false);

  // Reset state cleanly when route :id changes
  const [prevRouteKey, setPrevRouteKey] = useState(rawId ?? '');
  if (prevRouteKey !== (rawId ?? '')) {
    setPrevRouteKey(rawId ?? '');
    setCategory(null);
    setLoadError('');
    setLoading(isValidId);
    setIsEditing(false);
    setConfirmingDelete(false);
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

  const populateEditForm = useCallback((cat) => {
    if (!cat) return;
    setEditForm({
      category_code: cat.category_code || '',
      category_name: cat.category_name || '',
      ddc_prefix: cat.ddc_prefix || cat.ddc_code || '',
      status: String(Number(cat.status) === 2 ? 2 : 1),
    });
  }, []);

  const loadCategory = useCallback(async () => {
    if (!isValidId) {
      setCategory(null);
      setLoadError('Invalid category identifier.');
      setLoading(false);
      return;
    }
    const seq = ++catReqSeq.current;
    try {
      setLoading(true);
      setLoadError('');
      const res = await fetchLibraryCategoryByIdApi(decodedId);
      if (seq !== catReqSeq.current) return;
      const found = res?.data || null;
      setCategory(found);
      if (found) populateEditForm(found);
    } catch (err) {
      if (seq !== catReqSeq.current) return;
      setCategory(null);
      setLoadError(err?.message || 'Book category not found.');
    } finally {
      if (seq === catReqSeq.current) setLoading(false);
    }
  }, [decodedId, isValidId, populateEditForm]);

  const loadBooks = useCallback(async () => {
    if (!isValidId || !canViewBooks) return;
    const seq = ++bookReqSeq.current;
    try {
      setBookLoading(true);
      const res = await fetchLibraryBooksApi({
        category_id: decodedId,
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
      toast.error(err?.message || 'Failed to load linked catalog books.');
    } finally {
      if (seq === bookReqSeq.current) setBookLoading(false);
    }
  }, [decodedId, isValidId, canViewBooks, bookPage, bookLimit, bookSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadCategory();
    }, 0);
    return () => clearTimeout(t);
  }, [loadCategory, branchVersion]);

  const isCategoryReady = Boolean(category?.id && Number(category.id) === decodedId);

  useEffect(() => {
    if (!isCategoryReady) return undefined;
    if (skipNextBookFetchRef.current) {
      skipNextBookFetchRef.current = false;
      return undefined;
    }
    const t = setTimeout(() => {
      loadBooks();
    }, 0);
    return () => clearTimeout(t);
  }, [isCategoryReady, loadBooks]);

  // Reload on header branch switch
  useEffect(() => {
    const onBranchChange = () => {
      setIsEditing(false);
      setConfirmingDelete(false);
      setCategory(null);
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
    navigate('/admin/library/categories');
  };

  const handleRefresh = () => {
    loadCategory();
    if (canViewBooks && isCategoryReady) loadBooks();
  };

  const handleToggleEdit = () => {
    if (!isEditing && category) {
      populateEditForm(category);
      setConfirmingDelete(false);
    }
    setIsEditing((prev) => !prev);
  };

  const handleToggleDeleteConfirm = () => {
    setIsEditing(false);
    setConfirmingDelete((prev) => !prev);
  };

  const handleUpdateCategory = async (e) => {
    e.preventDefault();
    if (saving || savingRef.current || !category) return;

    const categoryCode = editForm.category_code.trim().toUpperCase();
    const categoryName = editForm.category_name.trim();
    if (!categoryCode || !categoryName) {
      toast.warning('Category code and category name are required.');
      return;
    }

    try {
      savingRef.current = true;
      setSaving(true);
      await updateLibraryCategoryApi(category.id, {
        category_code: categoryCode,
        category_name: categoryName,
        ddc_prefix: editForm.ddc_prefix.trim() || null,
        status: Number(editForm.status) === 2 ? 2 : 1,
      });
      toast.success('Book category updated successfully.');
      setIsEditing(false);
      await loadCategory();
    } catch (err) {
      toast.error(err?.message || 'Failed to update book category.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!category || deleting || deletingRef.current) return;
    try {
      deletingRef.current = true;
      setDeleting(true);
      await deleteLibraryCategoryApi(category.id);
      toast.success('Book category deleted.');
      navigate('/admin/library/categories', { replace: true });
    } catch (err) {
      toast.error(err?.message || 'Failed to delete book category.');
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
            aria-label="Rows per page for linked catalog books"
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

  if (loading && !category) {
    return (
      <div className="content">
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading book category details...</div>
          </Card.Body>
        </Card>
      </div>
    );
  }

  if (!category) {
    return (
      <div className="content">
        <Alert variant="warning" className="d-flex align-items-center justify-content-between">
          <div>
            <i className="ti ti-alert-triangle me-2"></i>
            <strong>Category Not Found:</strong>{' '}
            {loadError || 'This book category does not exist or is outside your branch scope.'}
          </div>
          <Button variant="outline-secondary" onClick={handleBack}>
            Back to Categories
          </Button>
        </Alert>
      </div>
    );
  }

  const isActive = Number(category.status) === 1;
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
                <span>{category.category_name}</span>
                <Badge bg="secondary">{category.category_code}</Badge>
                <Badge bg={isActive ? 'success' : 'secondary'}>
                  {isActive ? 'Active' : 'Inactive'}
                </Badge>
              </h3>
              <div className="text-muted">Book Category &amp; DDC Classification Details</div>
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
                {isEditing ? 'Cancel Edit' : 'Edit Category'}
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
                Confirm Delete Category
              </h6>
              <p className="mb-0">
                Are you sure you want to delete{' '}
                <strong>
                  {category.category_name} ({category.category_code})
                </strong>
                ? Categories with linked catalog books cannot be deleted until those books are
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
              Edit Book Category
            </Card.Title>
          </Card.Header>
          <Card.Body>
            <Form onSubmit={handleUpdateCategory}>
              <Row className="g-3">
                <Col md={3}>
                  <Form.Group controlId="editCategoryCode">
                    <Form.Label className="fw-semibold">
                      Category Code <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={50}
                      required
                      disabled={saving}
                      value={editForm.category_code}
                      onChange={(e) =>
                        setEditForm({ ...editForm, category_code: e.target.value.toUpperCase() })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="editCategoryName">
                    <Form.Label className="fw-semibold">
                      Category Name <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={150}
                      required
                      disabled={saving}
                      value={editForm.category_name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, category_name: e.target.value })
                      }
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="editCategoryDdc">
                    <Form.Label className="fw-semibold">DDC Classification Prefix</Form.Label>
                    <Form.Control
                      type="text"
                      maxLength={30}
                      placeholder="e.g. 500"
                      disabled={saving}
                      value={editForm.ddc_prefix}
                      onChange={(e) => setEditForm({ ...editForm, ddc_prefix: e.target.value })}
                    />
                  </Form.Group>
                </Col>

                <Col md={2}>
                  <Form.Group controlId="editCategoryStatus">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <LibrarySelect
                      id="details-category-status"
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
            Category Overview
          </Card.Title>
        </Card.Header>
        <Card.Body>
          <Row className="g-3">
            <Col sm={6} md={3}>
              <div className="text-muted small">Category Code</div>
              <div className="fw-bold">{category.category_code || '-'}</div>
            </Col>

            <Col sm={6} md={3}>
              <div className="text-muted small">Category Name</div>
              <div className="fw-semibold">{category.category_name || '-'}</div>
            </Col>

            <Col sm={6} md={2}>
              <div className="text-muted small">DDC Prefix</div>
              <div className="fw-semibold">{category.ddc_prefix || category.ddc_code || '-'}</div>
            </Col>

            <Col sm={6} md={2}>
              <div className="text-muted small">Campus Branch</div>
              <div className="fw-semibold">{category.branch_name || '-'}</div>
            </Col>

            <Col sm={6} md={2}>
              <div className="text-muted small">Created On</div>
              <div className="fw-semibold">{formatDate(category.created_at)}</div>
            </Col>

            <Col xs={12}>
              <div className="text-muted small mb-1">Catalog &amp; Inventory Summary</div>
              <Stack direction="horizontal" gap={2} className="flex-wrap">
                <Badge bg="primary">{category.total_books ?? 0} Book Titles</Badge>
                <Badge bg="info" text="dark">
                  {category.total_copies ?? 0} Total Copies
                </Badge>
                <Badge bg="success">{category.available_copies ?? 0} Available Copies</Badge>
                <Badge bg="warning" text="dark">
                  {category.issued_copies ?? 0} Issued Copies
                </Badge>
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
                  Linked Catalog Books
                </Card.Title>
              </Col>
              <Col md={5} lg={4}>
                <InputGroup>
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder="Search title, ISBN, author, publisher..."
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
                  <th>Author(s)</th>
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
                        : 'No catalog books are currently linked to this category.'}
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
                          {bk.ddc_call_number && (
                            <small className="text-muted d-block">
                              DDC: {bk.ddc_call_number}
                            </small>
                          )}
                        </td>
                        <td>{bk.authors_list || '-'}</td>
                        <td>{bk.publisher_name || '-'}</td>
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

export default CategoryDetails;
