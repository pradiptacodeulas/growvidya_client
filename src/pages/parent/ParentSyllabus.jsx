import { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Form, InputGroup, Modal, Spinner, Table } from 'react-bootstrap';
import { fetchChildSyllabusApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';
import NoData from '../../components/common/NoData';
import AppSelect from '../../components/common/AppSelect';
import TablePaginationFooter from '../../components/common/TablePaginationFooter';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: '1', label: 'Pending' },
  { value: '2', label: 'Progress' },
  { value: '3', label: 'Complete' },
];

const getStatusBadge = (status) => {
  const s = Number(status);
  if (s === 3) {
    return (
      <Badge
        bg="success-subtle"
        text="success-emphasis"
        className="border border-success-subtle d-inline-flex align-items-center"
      >
        <span className="rounded-circle bg-success me-1" style={{ width: '6px', height: '6px' }}></span>
        Complete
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
        <span className="rounded-circle bg-info me-1" style={{ width: '6px', height: '6px' }}></span>
        Progress
      </Badge>
    );
  }
  return (
    <Badge
      bg="danger-subtle"
      text="danger-emphasis"
      className="border border-danger-subtle d-inline-flex align-items-center"
    >
      <span className="rounded-circle bg-danger me-1" style={{ width: '6px', height: '6px' }}></span>
      Pending
    </Badge>
  );
};

const ParentSyllabus = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [syllabusList, setSyllabusList] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewLessonModal, setViewLessonModal] = useState(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  useEffect(() => {
    const loadSyllabus = async () => {
      if (!activeChild?.id) return;
      try {
        setLoading(true);
        const res = await fetchChildSyllabusApi(activeChild.id);
        const data = Array.isArray(res?.data?.data)
          ? res.data.data
          : Array.isArray(res?.data)
          ? res.data
          : [];
        setSyllabusList(data);
        setPage(1);
      } catch (err) {
        console.error('Failed to load child syllabus:', err);
      } finally {
        setLoading(false);
      }
    };

    loadSyllabus();
  }, [activeChild?.id]);

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || activeChild?.admission_no || '-';
  const className = activeChild?.class_name || activeChild?.class || '-';
  const sectionName = activeChild?.section_name || activeChild?.section || '';
  const rollNumber = activeChild?.roll_number || activeChild?.roll_no || '-';

  const subjectList = useMemo(() => {
    const map = new Map();
    syllabusList.forEach((item) => {
      if (item.subject_name) {
        map.set(String(item.subject_id || item.subject_name), item.subject_name);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [syllabusList]);

  const subjectSelectOptions = useMemo(
    () => subjectList.map((s) => ({ value: String(s.id), label: s.name })),
    [subjectList]
  );

  const filteredSyllabus = useMemo(() => {
    return syllabusList.filter((item) => {
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        const subject = (item.subject_name || '').toLowerCase();
        const lesson = (item.lession || '').toLowerCase();
        const year = (item.academic_year_name || item.academic_year_code || '').toLowerCase();
        if (!subject.includes(q) && !lesson.includes(q) && !year.includes(q)) {
          return false;
        }
      }

      if (selectedSubject) {
        const matchId = String(item.subject_id) === String(selectedSubject);
        const matchName =
          String(item.subject_name || '').toLowerCase() === String(selectedSubject).toLowerCase();
        if (!matchId && !matchName) {
          return false;
        }
      }

      if (selectedStatus) {
        if (String(item.status) !== String(selectedStatus)) {
          return false;
        }
      }

      return true;
    });
  }, [syllabusList, searchQuery, selectedSubject, selectedStatus]);

  const totalItems = filteredSyllabus.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const safePage = Math.min(page, totalPages);
  const paginatedSyllabus = useMemo(
    () => filteredSyllabus.slice((safePage - 1) * limit, safePage * limit),
    [filteredSyllabus, safePage, limit]
  );

  return (
    <div className="content">
      {/* Student Profile Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3 p-md-4">
          <div className="d-md-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center mb-3 mb-md-0">
              <Avatar
                src={photo}
                name={fullName}
                size={60}
                rounded={true}
                className="rounded-circle border border-2 border-primary border-opacity-25 flex-shrink-0 me-3"
              />
              <div>
                <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                  <h5 className="fw-bold text-dark mb-0">{fullName}</h5>
                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                    <i className="ti ti-id-badge me-1"></i>Adm: {admNo}
                  </Badge>
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 small text-muted">
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-school me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName !== '-' && sectionName ? `(${sectionName})` : ''}
                    </strong>
                  </span>
                  <span className="text-muted opacity-50">&bull;</span>
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-list-numbers me-1 text-info"></i>
                    Roll No: <strong className="text-dark ms-1">{rollNumber}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="d-flex gap-2">
              <Link
                to="/parent/dashboard"
                className="btn btn-outline-secondary btn-sm fw-semibold d-inline-flex align-items-center"
              >
                <i className="ti ti-arrow-left me-1"></i> Back to Dashboard
              </Link>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Filters & Syllabus Table Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white py-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div className="d-flex align-items-center">
            <i className="ti ti-book-2 fs-4 text-primary me-3"></i>
            <div>
              <Card.Title as="h5" className="fw-bold text-dark mb-0">
                Class Syllabus
              </Card.Title>
              <small className="text-muted">
                View subject-wise syllabus topics and progress for your child&apos;s class
              </small>
            </div>
          </div>

          <div className="d-flex align-items-center flex-wrap gap-2">
            <div style={{ minWidth: '180px' }}>
              <AppSelect
                id="parent-syllabus-subject-filter"
                size="sm"
                options={subjectSelectOptions}
                value={
                  subjectSelectOptions.find((opt) => opt.value === String(selectedSubject)) || null
                }
                onChange={(opt) => {
                  setSelectedSubject(opt ? opt.value : '');
                  setPage(1);
                }}
                placeholder="All Subjects"
                isClearable
              />
            </div>

            <div style={{ minWidth: '150px' }}>
              <AppSelect
                id="parent-syllabus-status-filter"
                size="sm"
                aria-label="Filter by status"
                options={STATUS_OPTIONS}
                value={
                  STATUS_OPTIONS.find((opt) => opt.value === String(selectedStatus)) ||
                  STATUS_OPTIONS[0]
                }
                onChange={(opt) => {
                  setSelectedStatus(opt ? opt.value : '');
                  setPage(1);
                }}
                isSearchable={false}
                isClearable={false}
              />
            </div>

            <div style={{ minWidth: '190px' }}>
              <InputGroup size="sm">
                <InputGroup.Text className="bg-white">
                  <i className="ti ti-search text-muted"></i>
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  placeholder="Search subject, lesson..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                />
              </InputGroup>
            </div>

            {(selectedSubject || selectedStatus || searchQuery) && (
              <Button
                type="button"
                variant="outline-secondary"
                size="sm"
                className="d-inline-flex align-items-center"
                onClick={() => {
                  setSelectedSubject('');
                  setSelectedStatus('');
                  setSearchQuery('');
                  setPage(1);
                }}
              >
                <i className="ti ti-x me-1"></i> Clear
              </Button>
            )}
          </div>
        </Card.Header>

        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              Loading syllabus...
            </div>
          ) : filteredSyllabus.length === 0 ? (
            <NoData
              title="No Syllabus Found"
              message="No syllabus records are available for the selected filters."
              imageHeight={140}
              py={5}
            />
          ) : (
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th className="ps-4" style={{ width: '70px' }}>
                    Sl No.
                  </th>
                  <th>Academic Year</th>
                  <th>Class</th>
                  <th>Subject</th>
                  <th>Lesson / Syllabus Topics</th>
                  <th className="text-center">Status</th>
                  <th className="text-end pe-4">Action</th>
                </tr>
              </thead>
              <tbody>
                {paginatedSyllabus.map((item, idx) => (
                  <tr key={item.id || idx}>
                    <td className="ps-4 text-muted fw-medium">
                      {(safePage - 1) * limit + idx + 1}
                    </td>
                    <td>
                      <span className="text-dark fw-medium">
                        {item.academic_year_name || item.academic_year_code || '-'}
                      </span>
                    </td>
                    <td>
                      <Badge bg="light" text="dark" className="border fw-normal">
                        {item.class_name || className}
                      </Badge>
                    </td>
                    <td>
                      <span className="fw-semibold text-dark">{item.subject_name || '-'}</span>
                    </td>
                    <td style={{ maxWidth: '380px' }}>
                      <div
                        className="text-muted text-truncate"
                        style={{ maxWidth: '360px' }}
                        title={item.lession || ''}
                      >
                        {item.lession || '-'}
                      </div>
                    </td>
                    <td className="text-center">{getStatusBadge(item.status)}</td>
                    <td className="text-end pe-4">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline-primary"
                        onClick={() => setViewLessonModal(item)}
                      >
                        <i className="ti ti-eye me-1"></i>View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card.Body>

        {filteredSyllabus.length > 0 && (
          <TablePaginationFooter
            page={safePage}
            limit={limit}
            total={totalItems}
            totalPages={totalPages}
            onPageChange={setPage}
            onLimitChange={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
            itemLabel="topics"
            loading={loading}
          />
        )}
      </Card>

      {/* View Lesson Modal */}
      <Modal
        show={Boolean(viewLessonModal)}
        onHide={() => setViewLessonModal(null)}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <div>
            <Modal.Title as="h5" className="fw-bold mb-1">
              {viewLessonModal?.subject_name || 'Syllabus Details'}
            </Modal.Title>
            <div className="d-flex align-items-center gap-2 small text-muted">
              <span>
                Class: <strong>{viewLessonModal?.class_name || className}</strong>
              </span>
              <span>&bull;</span>
              <span>
                {viewLessonModal?.academic_year_name || viewLessonModal?.academic_year_code || ''}
              </span>
            </div>
          </div>
        </Modal.Header>
        <Modal.Body className="p-4">
          <div className="d-flex align-items-center justify-content-between mb-3">
            <span className="text-muted fw-semibold small">Lesson / Topics</span>
            {viewLessonModal && getStatusBadge(viewLessonModal.status)}
          </div>
          <div
            className="p-3 bg-light rounded-3 border text-dark"
            style={{ whiteSpace: 'pre-wrap', maxHeight: '400px', overflowY: 'auto' }}
          >
            {viewLessonModal?.lession || 'No lesson details provided.'}
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="outline-secondary"
            size="sm"
            className="px-4"
            onClick={() => setViewLessonModal(null)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ParentSyllabus;
