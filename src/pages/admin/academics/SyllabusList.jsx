import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchSyllabusListApi,
  fetchAcademicYearsApi,
  fetchClassesApi,
  deleteSyllabusApi,
} from '../../../api/adminAcademic.api';
import {
  fetchTeacherSyllabusApi,
  fetchTeacherAcademicYearsApi,
  fetchTeacherClassesApi,
  deleteTeacherSyllabusApi,
} from '../../../api/teacherAcademic.api';
import { encodeParam } from '../../../utils/idHelper';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import AppSelect from '../../../components/common/AppSelect';
import RichTextViewer from '../../../components/common/RichTextViewer';
import { getRichTextPlainText } from '../../../utils/richText.util';

const SYLLABUS_STATUS_OPTIONS = [
  { value: '1', label: 'Pending' },
  { value: '2', label: 'Progress' },
  { value: '3', label: 'Complete' },
];

const formatAcademicYear = (ay) => {
  if (!ay) return '';
  if (ay.start_date && ay.end_date) {
    const sDate = new Date(ay.start_date);
    const eDate = new Date(ay.end_date);
    const sMonth = sDate.toLocaleString('default', { month: 'long', year: 'numeric' });
    const eMonth = eDate.toLocaleString('default', { month: 'long', year: 'numeric' });
    return `${sMonth} - ${eMonth}`;
  }
  return ay.academic_year || `Year ${ay.id}`;
};

const getStatusBadge = (status) => {
  const s = Number(status);
  if (s === 3) {
    return (
      <Badge
        bg="success-subtle"
        text="success-emphasis"
        className="border border-success-subtle d-inline-flex align-items-center"
      >
        <i className="ti ti-circle-check me-1"></i>Complete
      </Badge>
    );
  }
  if (s === 2) {
    return (
      <Badge
        bg="info-subtle"
        text="info-emphasis"
        className="border border-info-subtle d-inline-flex align-items-center"
      >
        <i className="ti ti-clock me-1"></i>Progress
      </Badge>
    );
  }
  return (
    <Badge
      bg="danger-subtle"
      text="danger-emphasis"
      className="border border-danger-subtle d-inline-flex align-items-center"
    >
      <i className="ti ti-alert-circle me-1"></i>Pending
    </Badge>
  );
};

const SyllabusList = () => {
  const isTeacher = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';

  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [syllabusList, setSyllabusList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [selectedAcademicYear, setSelectedAcademicYear] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Server Pagination & Search State
  const [search, setSearch] = useState('');
  const [perPage, setPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalEntries, setTotalEntries] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedIds, setSelectedIds] = useState([]);

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [syllabusToDelete, setSyllabusToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // View Lesson modal state
  const [viewLessonModal, setViewLessonModal] = useState(null);

  const searchTimerRef = useRef(null);

  const fetchSyllabusFromServer = useCallback(
    async ({
      ay = selectedAcademicYear,
      cls = selectedClass,
      statusVal = selectedStatus,
      page = currentPage,
      limit = perPage,
      query = search,
    } = {}) => {
      try {
        setLoading(true);
        const params = {
          page,
          limit,
          search: query.trim(),
        };
        if (ay) {
          params.academic_year_id = ay;
          params.academic_year = ay;
        }
        if (cls) {
          params.class_id = cls;
        }
        if (statusVal !== undefined && statusVal !== null && statusVal !== '' && statusVal !== 'all') {
          params.status = statusVal;
        }

        const fetchSyllabus = isTeacher ? fetchTeacherSyllabusApi : fetchSyllabusListApi;
        const res = await fetchSyllabus(params);

        const responseData = res?.data || res || {};
        const list = Array.isArray(responseData?.syllabus)
          ? responseData.syllabus
          : Array.isArray(responseData)
          ? responseData
          : [];
        const total = typeof responseData.total === 'number' ? responseData.total : list.length;
        const pages =
          typeof responseData.totalPages === 'number'
            ? responseData.totalPages
            : Math.ceil(total / limit) || 1;

        setSyllabusList(list);
        setTotalEntries(total);
        setTotalPages(pages);
        setSelectedIds([]);
      } catch (err) {
        console.error('Failed to load syllabus records:', err);
        toast.error('Failed to load syllabus records from server.');
      } finally {
        setLoading(false);
      }
    },
    [isTeacher, selectedAcademicYear, selectedClass, selectedStatus, currentPage, perPage, search]
  );

  useEffect(() => {
    let isCancelled = false;

    const loadFilters = async () => {
      try {
        const fetchAcademicYears = isTeacher ? fetchTeacherAcademicYearsApi : fetchAcademicYearsApi;
        const fetchClasses = isTeacher ? fetchTeacherClassesApi : fetchClassesApi;

        const [ayRes, clsRes] = await Promise.all([
          fetchAcademicYears().catch(() => ({ data: [] })),
          fetchClasses().catch(() => ({ data: [] })),
        ]);

        if (isCancelled) return;

        const ayList = Array.isArray(ayRes?.data) ? ayRes.data : Array.isArray(ayRes) ? ayRes : [];
        const clsList = Array.isArray(clsRes?.data) ? clsRes.data : Array.isArray(clsRes) ? clsRes : [];

        setAcademicYears(ayList);
        setClasses(clsList);

        const currentAy = ayList.find((y) => y.is_current === 1) || ayList[0];
        const defaultCls = clsList[0];

        const initialAy = currentAy?.id ? String(currentAy.id) : '';
        const initialCls = defaultCls?.id ? String(defaultCls.id) : '';

        setSelectedAcademicYear(initialAy);
        setSelectedClass(initialCls);

        const params = {
          page: 1,
          limit: perPage,
          search: '',
        };
        if (initialAy) {
          params.academic_year_id = initialAy;
          params.academic_year = initialAy;
        }
        if (initialCls) {
          params.class_id = initialCls;
        }

        const fetchSyllabus = isTeacher ? fetchTeacherSyllabusApi : fetchSyllabusListApi;
        const res = await fetchSyllabus(params);

        if (isCancelled) return;

        const responseData = res?.data || res || {};
        const list = Array.isArray(responseData?.syllabus)
          ? responseData.syllabus
          : Array.isArray(responseData)
          ? responseData
          : [];
        const total = typeof responseData.total === 'number' ? responseData.total : list.length;
        const pages =
          typeof responseData.totalPages === 'number'
            ? responseData.totalPages
            : Math.ceil(total / perPage) || 1;

        setSyllabusList(list);
        setTotalEntries(total);
        setTotalPages(pages);
        setSelectedIds([]);
      } catch (err) {
        if (!isCancelled) {
          console.error('Failed to load filter options:', err);
          toast.error('Failed to load filter options.');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    loadFilters();

    return () => {
      isCancelled = true;
    };
  }, [isTeacher, perPage]);

  const handleAcademicYearChange = (e) => {
    const val = e.target.value;
    setSelectedAcademicYear(val);
    setCurrentPage(1);
    fetchSyllabusFromServer({
      ay: val,
      cls: selectedClass,
      statusVal: selectedStatus,
      page: 1,
      limit: perPage,
      query: search,
    });
  };

  const handleClassChange = (e) => {
    const val = e.target.value;
    setSelectedClass(val);
    setCurrentPage(1);
    fetchSyllabusFromServer({
      ay: selectedAcademicYear,
      cls: val,
      statusVal: selectedStatus,
      page: 1,
      limit: perPage,
      query: search,
    });
  };

  const handleStatusFilterChange = (e) => {
    const val = e.target.value;
    setSelectedStatus(val);
    setCurrentPage(1);
    fetchSyllabusFromServer({
      ay: selectedAcademicYear,
      cls: selectedClass,
      statusVal: val,
      page: 1,
      limit: perPage,
      query: search,
    });
  };

  const handleSearchChange = (val) => {
    setSearch(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setCurrentPage(1);
      fetchSyllabusFromServer({
        ay: selectedAcademicYear,
        cls: selectedClass,
        statusVal: selectedStatus,
        page: 1,
        limit: perPage,
        query: val,
      });
    }, 350);
  };

  const handlePerPageChange = (e) => {
    const newLimit = Number(e.target.value);
    setPerPage(newLimit);
    setCurrentPage(1);
    fetchSyllabusFromServer({
      ay: selectedAcademicYear,
      cls: selectedClass,
      statusVal: selectedStatus,
      page: 1,
      limit: newLimit,
      query: search,
    });
  };

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages) return;
    setCurrentPage(newPage);
    fetchSyllabusFromServer({
      ay: selectedAcademicYear,
      cls: selectedClass,
      statusVal: selectedStatus,
      page: newPage,
      limit: perPage,
      query: search,
    });
  };

  const confirmDelete = (item) => {
    setSyllabusToDelete(item);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!syllabusToDelete) return;
    try {
      setDeleting(true);
      if (isTeacher) {
        await deleteTeacherSyllabusApi(syllabusToDelete.id);
      } else {
        await deleteSyllabusApi(syllabusToDelete.id);
      }
      toast.success('Syllabus item deleted successfully.');
      setDeleteModalOpen(false);
      setSyllabusToDelete(null);
      fetchSyllabusFromServer();
    } catch (err) {
      toast.error(err.message || 'Failed to delete syllabus item.');
    } finally {
      setDeleting(false);
    }
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(syllabusList.map((s) => s.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectRow = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };



  const startIndex = (currentPage - 1) * perPage;

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: formatAcademicYear(ay),
      })),
    [academicYears]
  );

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || `Class ${cls.id}`,
      })),
    [classes]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Syllabus List</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Class</li>
              <li className="breadcrumb-item active" aria-current="page">
                All Syllabus
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button
            variant="outline-primary"
            onClick={() => fetchSyllabusFromServer()}
            disabled={loading}
            title="Refresh"
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
          <Link
            to={`${basePath}/academics/syllabus/add`}
            className="btn btn-primary d-flex align-items-center"
          >
            <i className="ti ti-plus me-1"></i>Add
          </Link>
        </div>
      </div>
      {/* /Page Header */}

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Form
            id="syllabusForm"
            onSubmit={(e) => {
              e.preventDefault();
              fetchSyllabusFromServer({ page: 1 });
            }}
          >
            <Row className="g-3">
              <Col md={4} sm={6}>
                <Form.Group controlId="academic_year">
                  <Form.Label className="fw-semibold">Academic Year</Form.Label>
                  <AppSelect
                    id="academic_year"
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find(
                        (opt) => String(opt.value) === String(selectedAcademicYear)
                      ) || null
                    }
                    onChange={(opt) =>
                      handleAcademicYearChange({ target: { value: opt?.value ?? '' } })
                    }
                    placeholder="All Academic Years"
                    isClearable
                  />
                </Form.Group>
              </Col>
              <Col md={4} sm={6}>
                <Form.Group controlId="class_id">
                  <Form.Label className="fw-semibold">Class</Form.Label>
                  <AppSelect
                    id="class_id"
                    options={classOptions}
                    value={
                      classOptions.find(
                        (opt) => String(opt.value) === String(selectedClass)
                      ) || null
                    }
                    onChange={(opt) =>
                      handleClassChange({ target: { value: opt?.value ?? '' } })
                    }
                    placeholder="All Classes"
                    isClearable
                  />
                </Form.Group>
              </Col>
              <Col md={4} sm={6}>
                <Form.Group controlId="status">
                  <Form.Label className="fw-semibold">Status</Form.Label>
                  <AppSelect
                    id="status"
                    name="status"
                    options={SYLLABUS_STATUS_OPTIONS}
                    value={
                      SYLLABUS_STATUS_OPTIONS.find(
                        (opt) => String(opt.value) === String(selectedStatus)
                      ) || null
                    }
                    onChange={(opt) =>
                      handleStatusFilterChange({ target: { value: opt?.value ?? '' } })
                    }
                    placeholder="All Status"
                    isSearchable={false}
                    isClearable
                  />
                </Form.Group>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>
      {/* /Filter Card */}

      {/* Syllabus List Card */}
      <Card className="shadow-sm" id="syllabusDiv">
        <Card.Header className="bg-white py-3">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                All Syllabus
              </Card.Title>
            </Col>
            <Col sm={5} md={4}>
              <InputGroup>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search Subject or Lesson..."
                  value={search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                />
                {search && (
                  <Button
                    variant="outline-secondary"
                    onClick={() => handleSearchChange('')}
                    title="Clear search"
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
            <thead className="table-light">
              <tr>
                <th style={{ width: '50px' }} className="text-center">
                  <Form.Check
                    type="checkbox"
                    id="select-all"
                    aria-label="Select All"
                    className="mb-0 d-inline-block"
                    checked={
                      syllabusList.length > 0 &&
                      selectedIds.length === syllabusList.length
                    }
                    onChange={handleSelectAll}
                  />
                </th>
                <th style={{ width: '80px' }}>Sl No.</th>
                <th style={{ width: '160px' }}>Subject</th>
                <th>Lession</th>
                <th style={{ width: '150px' }}>Status</th>
                <th style={{ width: '110px' }} className="text-center">
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading syllabus records...
                  </td>
                </tr>
              ) : syllabusList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-5 text-muted">
                    <i className="ti ti-notebook-off fs-3 mb-2 d-block text-muted"></i>
                    No syllabus records found for this academic year and class.
                  </td>
                </tr>
              ) : (
                syllabusList.map((item, idx) => {
                  const slNo = startIndex + idx + 1;
                  const encodedId = encodeParam(item.id);

                  return (
                    <tr key={item.id}>
                      <td className="text-center">
                        <Form.Check
                          type="checkbox"
                          aria-label={`Select row ${slNo}`}
                          className="mb-0 d-inline-block"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => handleSelectRow(item.id)}
                        />
                      </td>
                      <td className="fw-semibold text-dark">{slNo}</td>
                      <td className="fw-medium text-dark">{item.subject_name || '—'}</td>
                      <td style={{ maxWidth: '350px' }}>
                        {(() => {
                          const plainLesson = getRichTextPlainText(item.lession);
                          return (
                            <span
                              className="d-inline-block text-truncate align-middle"
                              style={{ maxWidth: '350px', cursor: plainLesson ? 'pointer' : 'default' }}
                              title={plainLesson}
                              onClick={() => plainLesson && setViewLessonModal(item)}
                            >
                              {plainLesson || '—'}
                            </span>
                          );
                        })()}
                      </td>
                      <td>{getStatusBadge(item.status)}</td>
                      <td className="text-center">
                        <TableActionMenu
                          placement={idx >= Math.max(0, syllabusList.length - 2) ? 'top-end' : 'bottom-end'}
                          items={[
                            {
                              label: 'View',
                              icon: 'ti ti-eye',
                              onClick: () => setViewLessonModal(item),
                            },
                            {
                              label: 'Edit',
                              icon: 'ti ti-edit-circle',
                              to: `${basePath}/academics/syllabus/edit/${encodedId}`,
                            },
                            {
                              label: 'Delete',
                              icon: 'ti ti-trash-x',
                              variant: 'danger',
                              onClick: () => confirmDelete(item),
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
          limit={perPage}
          total={totalEntries}
          totalPages={totalPages}
          onPageChange={handlePageChange}
          onLimitChange={(newLimit) => handlePerPageChange({ target: { value: newLimit } })}
          itemLabel="entries"
          loading={loading}
        />
      </Card>
      {/* /Syllabus List Card */}

      {/* Delete Confirmation Modal */}
      <Modal
        show={deleteModalOpen}
        onHide={() => !deleting && setDeleteModalOpen(false)}
        centered
      >
        <Modal.Header closeButton={!deleting}>
          <Modal.Title as="h5">Delete Syllabus</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete this syllabus entry? This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => setDeleteModalOpen(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete} disabled={deleting}>
            {deleting && <Spinner animation="border" size="sm" className="me-2" />}
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* View Lesson Modal */}
      <Modal
        show={Boolean(viewLessonModal)}
        onHide={() => setViewLessonModal(null)}
        size="lg"
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5" className="fw-bold">
            Lesson Details
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {viewLessonModal && (
            <>
              <Row className="mb-3 g-3">
                <Col md={4}>
                  <span className="text-muted d-block small">Subject</span>
                  <strong className="text-dark">{viewLessonModal.subject_name || '—'}</strong>
                </Col>
                <Col md={4}>
                  <span className="text-muted d-block small">Class</span>
                  <strong className="text-dark">
                    {viewLessonModal.class_name ? `Class ${viewLessonModal.class_name}` : '—'}
                  </strong>
                </Col>
                <Col md={4}>
                  <span className="text-muted d-block small">Status</span>
                  <div className="mt-1">{getStatusBadge(viewLessonModal.status)}</div>
                </Col>
              </Row>
              <div>
                <span className="text-muted d-block small mb-1 fw-semibold">Lesson Content</span>
                <RichTextViewer
                  html={viewLessonModal.lession}
                  emptyText="No lesson content provided."
                  className="p-3 bg-light rounded text-dark border"
                  style={{ maxHeight: '400px', overflowY: 'auto' }}
                />
              </div>
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setViewLessonModal(null)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default SyllabusList;
