import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { toast } from 'react-toastify';
import { Alert, Button, Col, Form, Modal, Row, Spinner } from 'react-bootstrap';
import { AsyncTypeahead, Typeahead } from 'react-bootstrap-typeahead';
import {
  fetchLibraryCategoriesApi,
  fetchLibraryAuthorsApi,
  fetchLibraryPublishersApi,
  createLibraryBookApi,
} from '../../../api/adminLibrary.api';
import { fetchClassesApi, fetchSubjectsApi } from '../../../api/adminAcademic.api';

const EMPTY_BOOK_FORM = {
  title: '',
  subtitle: '',
  selected_category: null,
  selected_authors: [],
  selected_publisher: null,
  selected_class: null,
  selected_subject: null,
  isbn_13: '',
  ddc_call_number: '',
  edition: '',
  publication_year: '',
  language: '',
  pages: '',
  price: '',
};

const extractArray = (res) => {
  const d = res?.data;
  if (Array.isArray(d)) return d;
  if (d && Array.isArray(d.items)) return d.items;
  return [];
};

const formatCategoryOption = (c) => ({
  id: String(c.id),
  name: c.category_name || `Category #${c.id}`,
  label: c.category_code
    ? `${c.category_name} (${c.category_code})`
    : c.category_name || `Category #${c.id}`,
});

const formatAuthorOption = (a) => ({
  id: String(a.id),
  label: a.nationality_name
    ? `${a.author_name} (${a.nationality_name})`
    : a.author_name || `Author #${a.id}`,
});

const formatPublisherOption = (p) => ({
  id: String(p.id),
  label: p.city_name
    ? `${p.publisher_name} (${p.city_name})`
    : p.publisher_name || `Publisher #${p.id}`,
});

const filterTypeaheadOptions = (option, props) => {
  const text = String(props.text || '').trim().toLowerCase();
  const selectedLabel = String(props.selected?.[0]?.label || '').trim().toLowerCase();
  if (!text || text === selectedLabel) return true;
  return String(option.label || '').toLowerCase().includes(text);
};

const AddCatalogBookModal = ({
  show,
  onHide,
  onBookCreated,
  isAllBranchesView = false,
  branchVersion = 0,
}) => {
  const [bookForm, setBookForm] = useState(EMPTY_BOOK_FORM);
  const [savingBook, setSavingBook] = useState(false);

  const [categoryOptions, setCategoryOptions] = useState([]);
  const [categorySearching, setCategorySearching] = useState(false);
  const [authorOptions, setAuthorOptions] = useState([]);
  const [authorSearching, setAuthorSearching] = useState(false);
  const [publisherOptions, setPublisherOptions] = useState([]);
  const [publisherSearching, setPublisherSearching] = useState(false);

  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const catReqSeq = useRef(0);
  const autReqSeq = useRef(0);
  const pubReqSeq = useRef(0);
  const lookupReqSeq = useRef(0);
  const savingBookRef = useRef(false);

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        id: String(cls.id),
        label: `${cls.class_name || `Class #${cls.id}`}${
          cls.branch_name ? ` — ${cls.branch_name}` : ''
        }`,
      })),
    [classes]
  );

  const filteredSubjectOptions = useMemo(() => {
    if (!bookForm.selected_class?.id) return [];
    const selectedClassId = String(bookForm.selected_class.id);
    return subjects
      .filter((sub) => String(sub.class_id || '') === selectedClassId)
      .map((sub) => ({
        id: String(sub.id),
        label: `${sub.subject_name || `Subject #${sub.id}`}${
          sub.branch_name ? ` — ${sub.branch_name}` : ''
        }`,
      }));
  }, [subjects, bookForm.selected_class]);

  const loadAcademicLookups = useCallback(async () => {
    const seq = ++lookupReqSeq.current;
    try {
      const [clsRes, subRes] = await Promise.allSettled([
        fetchClassesApi({ activeOnly: true }),
        fetchSubjectsApi({ activeOnly: true }),
      ]);
      if (seq !== lookupReqSeq.current) return;
      setClasses(clsRes.status === 'fulfilled' ? extractArray(clsRes.value) : []);
      setSubjects(subRes.status === 'fulfilled' ? extractArray(subRes.value) : []);
    } catch {
      if (seq !== lookupReqSeq.current) return;
      setClasses([]);
      setSubjects([]);
    }
  }, []);

  const searchCategories = useCallback(async (query = '') => {
    const seq = ++catReqSeq.current;
    try {
      setCategorySearching(true);
      const res = await fetchLibraryCategoriesApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== catReqSeq.current) return;
      setCategoryOptions(extractArray(res).map(formatCategoryOption));
    } catch {
      if (seq === catReqSeq.current) setCategoryOptions([]);
    } finally {
      if (seq === catReqSeq.current) setCategorySearching(false);
    }
  }, []);

  const searchAuthors = useCallback(async (query = '') => {
    const seq = ++autReqSeq.current;
    try {
      setAuthorSearching(true);
      const res = await fetchLibraryAuthorsApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== autReqSeq.current) return;
      setAuthorOptions(extractArray(res).map(formatAuthorOption));
    } catch {
      if (seq === autReqSeq.current) setAuthorOptions([]);
    } finally {
      if (seq === autReqSeq.current) setAuthorSearching(false);
    }
  }, []);

  const searchPublishers = useCallback(async (query = '') => {
    const seq = ++pubReqSeq.current;
    try {
      setPublisherSearching(true);
      const res = await fetchLibraryPublishersApi({
        search: String(query || '').trim() || undefined,
        page: 1,
        limit: 25,
      });
      if (seq !== pubReqSeq.current) return;
      setPublisherOptions(extractArray(res).map(formatPublisherOption));
    } catch {
      if (seq === pubReqSeq.current) setPublisherOptions([]);
    } finally {
      if (seq === pubReqSeq.current) setPublisherSearching(false);
    }
  }, []);

  // Load classes/subjects when modal opens and reset form/lookups on open or branch change
  useEffect(() => {
    if (!show) return undefined;
    const t = setTimeout(() => {
      setBookForm(EMPTY_BOOK_FORM);
      setCategoryOptions([]);
      setAuthorOptions([]);
      setPublisherOptions([]);
      loadAcademicLookups();
    }, 0);
    return () => clearTimeout(t);
  }, [show, branchVersion, loadAcademicLookups]);

  const handleClose = () => {
    if (savingBook) return;
    setBookForm(EMPTY_BOOK_FORM);
    onHide();
  };

  const handleSaveBook = async (e) => {
    e.preventDefault();
    if (savingBookRef.current) return;

    if (isAllBranchesView) {
      toast.warning('Please select a specific campus branch before adding a book.');
      return;
    }

    const title = bookForm.title.trim();
    if (!title) {
      toast.warning('Book title is required.');
      return;
    }
    if (!bookForm.selected_category?.id) {
      toast.warning('Please select a Book Category.');
      return;
    }

    let parsedPrice = 0;
    if (bookForm.price !== '') {
      parsedPrice = Number(bookForm.price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        toast.warning('Cost / Price must be a non-negative number.');
        return;
      }
    }

    let parsedYear = null;
    if (bookForm.publication_year !== '') {
      parsedYear = Number(bookForm.publication_year);
      if (!Number.isInteger(parsedYear) || parsedYear < 1400 || parsedYear > 2100) {
        toast.warning('Publication year must be between 1400 and 2100.');
        return;
      }
    }

    let parsedPages = null;
    if (bookForm.pages !== '') {
      parsedPages = Number(bookForm.pages);
      if (!Number.isInteger(parsedPages) || parsedPages < 1 || parsedPages > 50000) {
        toast.warning('Pages must be a positive whole number.');
        return;
      }
    }

    const cleanIsbn = bookForm.isbn_13.trim();
    const payload = {
      title,
      subtitle: bookForm.subtitle.trim() || null,
      category_id: Number(bookForm.selected_category.id),
      author_ids: bookForm.selected_authors.map((a) => Number(a.id)),
      publisher_id: bookForm.selected_publisher ? Number(bookForm.selected_publisher.id) : null,
      class_id: bookForm.selected_class ? Number(bookForm.selected_class.id) : null,
      subject_id: bookForm.selected_subject ? Number(bookForm.selected_subject.id) : null,
      isbn_13: cleanIsbn || null,
      ddc_call_number: bookForm.ddc_call_number.trim() || null,
      edition: bookForm.edition.trim() || null,
      publication_year: parsedYear,
      language: bookForm.language.trim() || null,
      pages: parsedPages,
      replacement_price: parsedPrice,
      // Do not create physical copies here; the Acquisition batch auto-accessions copies on save.
      quantity: 0,
    };

    try {
      savingBookRef.current = true;
      setSavingBook(true);

      const res = await createLibraryBookApi(payload);
      const createdId = res?.data?.id;
      const categoryName = bookForm.selected_category?.name || '';
      const newBookOption = createdId
        ? {
            id: String(createdId),
            label: `${title}${categoryName ? ` (${categoryName})` : ''}${
              cleanIsbn ? ` — ${cleanIsbn}` : ''
            }`,
            defaultPrice: parsedPrice,
          }
        : null;

      toast.success(res?.message || 'Book title created.');
      setBookForm(EMPTY_BOOK_FORM);
      onHide();
      if (onBookCreated) {
        await onBookCreated(newBookOption);
      }
    } catch (err) {
      toast.error(err?.message || 'Failed to save book.');
    } finally {
      savingBookRef.current = false;
      setSavingBook(false);
    }
  };

  return (
    <Modal show={show} onHide={handleClose} size="lg" centered backdrop="static">
      <Form onSubmit={handleSaveBook}>
        <Modal.Header closeButton={!savingBook}>
          <Modal.Title>Add Book</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Alert variant="info" className="py-2 small mb-3">
            <i className="ti ti-info-circle me-2"></i>
            This adds the book title to the catalog. Physical copies and accession numbers will be
            generated automatically when you save the acquisition batch.
          </Alert>

          <h6 className="fw-bold text-muted mb-3">Book Details</h6>
          <Row className="g-3">
            <Col md={8}>
              <Form.Group controlId="acqModalBookTitle">
                <Form.Label>
                  Book Title <span className="text-danger">*</span>
                </Form.Label>
                <Form.Control
                  type="text"
                  maxLength={255}
                  placeholder="e.g. Modern World History"
                  value={bookForm.title}
                  onChange={(e) => setBookForm((prev) => ({ ...prev, title: e.target.value }))}
                  required
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>

            <Col md={4}>
              <Form.Group controlId="acqModalBookCategory">
                <Form.Label>
                  Category <span className="text-danger">*</span>
                </Form.Label>
                <AsyncTypeahead
                  id="acq-modal-book-category"
                  clearButton
                  useCache={false}
                  minLength={0}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  isLoading={categorySearching}
                  options={categoryOptions}
                  selected={bookForm.selected_category ? [bookForm.selected_category] : []}
                  onSearch={searchCategories}
                  onInputChange={(text) => {
                    if (!text.trim()) searchCategories('');
                  }}
                  onFocus={() => {
                    if (categoryOptions.length === 0) searchCategories('');
                  }}
                  placeholder="Search category..."
                  disabled={savingBook}
                  onChange={(selected) =>
                    setBookForm((prev) => ({
                      ...prev,
                      selected_category: selected[0] || null,
                    }))
                  }
                />
              </Form.Group>
            </Col>

            <Col md={6}>
              <Form.Group controlId="acqModalBookSubtitle">
                <Form.Label>Subtitle (Optional)</Form.Label>
                <Form.Control
                  type="text"
                  maxLength={255}
                  placeholder="Subtitle or volume info"
                  value={bookForm.subtitle}
                  onChange={(e) => setBookForm((prev) => ({ ...prev, subtitle: e.target.value }))}
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>

            <Col md={6}>
              <Form.Group controlId="acqModalBookAuthors">
                <Form.Label>Authors (Optional)</Form.Label>
                <AsyncTypeahead
                  id="acq-modal-book-authors"
                  multiple
                  clearButton
                  useCache={false}
                  minLength={0}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={(opt, props) =>
                    !props.selected.some((s) => String(s.id) === String(opt.id))
                  }
                  isLoading={authorSearching}
                  options={authorOptions}
                  selected={bookForm.selected_authors}
                  onSearch={searchAuthors}
                  onInputChange={(text) => {
                    if (!text.trim()) searchAuthors('');
                  }}
                  onFocus={() => {
                    if (authorOptions.length === 0) searchAuthors('');
                  }}
                  placeholder="Search & select author(s)..."
                  disabled={savingBook}
                  onChange={(selected) =>
                    setBookForm((prev) => ({ ...prev, selected_authors: selected }))
                  }
                />
              </Form.Group>
            </Col>

            <Col md={4}>
              <Form.Group controlId="acqModalBookPublisher">
                <Form.Label>Publisher (Optional)</Form.Label>
                <AsyncTypeahead
                  id="acq-modal-book-publisher"
                  clearButton
                  useCache={false}
                  minLength={0}
                  delay={300}
                  positionFixed
                  flip
                  filterBy={() => true}
                  isLoading={publisherSearching}
                  options={publisherOptions}
                  selected={bookForm.selected_publisher ? [bookForm.selected_publisher] : []}
                  onSearch={searchPublishers}
                  onInputChange={(text) => {
                    if (!text.trim()) searchPublishers('');
                  }}
                  onFocus={() => {
                    if (publisherOptions.length === 0) searchPublishers('');
                  }}
                  placeholder="Search publisher..."
                  disabled={savingBook}
                  onChange={(selected) =>
                    setBookForm((prev) => ({
                      ...prev,
                      selected_publisher: selected[0] || null,
                    }))
                  }
                />
              </Form.Group>
            </Col>

            <Col md={4}>
              <Form.Group controlId="acqModalBookClass">
                <Form.Label>Class (Optional)</Form.Label>
                <Typeahead
                  id="acq-modal-book-class"
                  clearButton
                  minLength={0}
                  positionFixed
                  flip
                  filterBy={filterTypeaheadOptions}
                  options={classOptions}
                  selected={bookForm.selected_class ? [bookForm.selected_class] : []}
                  placeholder="All Classes"
                  disabled={savingBook}
                  onChange={(selected) =>
                    setBookForm((prev) => ({
                      ...prev,
                      selected_class: selected[0] || null,
                      selected_subject: null,
                    }))
                  }
                />
              </Form.Group>
            </Col>

            <Col md={4}>
              <Form.Group controlId="acqModalBookSubject">
                <Form.Label>Subject (Optional)</Form.Label>
                <Typeahead
                  id="acq-modal-book-subject"
                  clearButton
                  minLength={0}
                  positionFixed
                  flip
                  filterBy={filterTypeaheadOptions}
                  options={filteredSubjectOptions}
                  selected={bookForm.selected_subject ? [bookForm.selected_subject] : []}
                  placeholder={
                    bookForm.selected_class
                      ? 'Select subject...'
                      : bookForm.selected_subject
                        ? 'Clear subject or select a class first'
                        : 'Select class first'
                  }
                  disabled={savingBook || (!bookForm.selected_class && !bookForm.selected_subject)}
                  onChange={(selected) =>
                    setBookForm((prev) => ({
                      ...prev,
                      selected_subject: selected[0] || null,
                    }))
                  }
                />
              </Form.Group>
            </Col>

            <Col md={4}>
              <Form.Group controlId="acqModalBookIsbn13">
                <Form.Label>ISBN-13</Form.Label>
                <Form.Control
                  type="text"
                  maxLength={30}
                  placeholder="e.g. 978-0-13-110362-7"
                  value={bookForm.isbn_13}
                  onChange={(e) => setBookForm((prev) => ({ ...prev, isbn_13: e.target.value }))}
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>

            <Col md={4}>
              <Form.Group controlId="acqModalBookDdc">
                <Form.Label>DDC / Call No.</Form.Label>
                <Form.Control
                  type="text"
                  maxLength={60}
                  placeholder="e.g. 909.82"
                  value={bookForm.ddc_call_number}
                  onChange={(e) =>
                    setBookForm((prev) => ({ ...prev, ddc_call_number: e.target.value }))
                  }
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>

            <Col md={4}>
              <Form.Group controlId="acqModalBookPrice">
                <Form.Label>Cost / Price (₹)</Form.Label>
                <Form.Control
                  type="number"
                  step="0.01"
                  min={0}
                  placeholder="0.00"
                  value={bookForm.price}
                  onChange={(e) => setBookForm((prev) => ({ ...prev, price: e.target.value }))}
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="acqModalBookEdition">
                <Form.Label>Edition</Form.Label>
                <Form.Control
                  type="text"
                  maxLength={60}
                  placeholder="e.g. 3rd"
                  value={bookForm.edition}
                  onChange={(e) => setBookForm((prev) => ({ ...prev, edition: e.target.value }))}
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="acqModalBookYear">
                <Form.Label>Publication Year</Form.Label>
                <Form.Control
                  type="number"
                  min={1400}
                  max={2100}
                  placeholder="e.g. 2024"
                  value={bookForm.publication_year}
                  onChange={(e) =>
                    setBookForm((prev) => ({ ...prev, publication_year: e.target.value }))
                  }
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="acqModalBookLanguage">
                <Form.Label>Language</Form.Label>
                <Form.Control
                  type="text"
                  maxLength={50}
                  placeholder="e.g. English"
                  value={bookForm.language}
                  onChange={(e) => setBookForm((prev) => ({ ...prev, language: e.target.value }))}
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>

            <Col md={3}>
              <Form.Group controlId="acqModalBookPages">
                <Form.Label>Pages</Form.Label>
                <Form.Control
                  type="number"
                  min={1}
                  max={50000}
                  placeholder="e.g. 320"
                  value={bookForm.pages}
                  onChange={(e) => setBookForm((prev) => ({ ...prev, pages: e.target.value }))}
                  disabled={savingBook}
                />
              </Form.Group>
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={handleClose} disabled={savingBook}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={savingBook}>
            {savingBook && <Spinner animation="border" size="sm" className="me-2" />}
            Add Book
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default AddCatalogBookModal;
