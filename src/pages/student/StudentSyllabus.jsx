import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from '../../utils/toast';
import { fetchStudentSyllabusApi } from '../../api/studentPortal.api';
import AppSelect from '../../components/common/AppSelect';
import NoData from '../../components/common/NoData';
import StudentPagination from '../../components/student/StudentPagination';
import { encodeParam } from '../../utils/idHelper';
import { getRichTextPlainText } from '../../utils/richText.util';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: '1', label: 'Pending' },
  { value: '2', label: 'In Progress' },
  { value: '3', label: 'Complete' },
];

const getStatusBadge = (status) => {
  const s = Number(status);
  if (s === 3) {
    return (
      <Badge bg="success" className="px-3 py-2">
        Complete
      </Badge>
    );
  }
  if (s === 2) {
    return (
      <Badge bg="info" className="px-3 py-2">
        In Progress
      </Badge>
    );
  }
  return (
    <Badge bg="warning" text="dark" className="px-3 py-2">
      Pending
    </Badge>
  );
};

const StudentSyllabus = () => {
  const navigate = useNavigate();
  const { student } = useSelector((state) => state.studentAuth);

  const [loading, setLoading] = useState(true);
  const [syllabusList, setSyllabusList] = useState([]);
  const [subjectList, setSubjectList] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadSyllabus = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const res = await fetchStudentSyllabusApi({
          page,
          limit,
          search: debouncedSearch,
          subject_id: selectedSubject,
          status: selectedStatus,
        });
        const payload = res?.data?.data ?? res?.data ?? {};
        if (Array.isArray(payload)) {
          setSyllabusList(payload);
          setPagination({ total: payload.length, page: 1, limit, totalPages: 1 });
        } else {
          const items = Array.isArray(payload.items) ? payload.items : [];
          setSyllabusList(items);
          if (Array.isArray(payload.subjects)) {
            setSubjectList(payload.subjects);
          }
          setPagination(
            payload.pagination || { total: items.length, page, limit, totalPages: 1 }
          );
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load syllabus.');
        }
        setSyllabusList([]);
        setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      } finally {
        setLoading(false);
      }
    },
    [page, limit, debouncedSearch, selectedSubject, selectedStatus]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadSyllabus({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadSyllabus]);

  const subjectSelectOptions = useMemo(
    () =>
      subjectList.map((s) => ({
        value: String(s.id),
        label: s.name,
      })),
    [subjectList]
  );

  const className = student?.class_name || student?.class || student?.className || '-';
  const hasFilters = Boolean(selectedSubject || selectedStatus || searchInput.trim());

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="mb-1 fw-bold">My Syllabus</h3>
          <p className="text-muted mb-0">
            Track subject-wise syllabus topics and completion status for your class.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
          <Badge bg="primary" className="px-3 py-2">
            {pagination.total} Topic{pagination.total === 1 ? '' : 's'}
          </Badge>
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadSyllabus()}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* Single Clean Syllabus Card (No Progress Bar) with Server Pagination */}
      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-white border-bottom py-3">
          <Row className="g-2 align-items-center">
            <Col lg={4}>
              <Form.Control
                type="search"
                placeholder="Search subject, lesson..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </Col>
            <Col sm={6} lg={3}>
              <AppSelect
                aria-label="Filter by subject"
                placeholder="All Subjects"
                options={subjectSelectOptions}
                value={subjectSelectOptions.find((o) => o.value === String(selectedSubject)) || null}
                onChange={(opt) => {
                  setSelectedSubject(opt ? opt.value : '');
                  setPage(1);
                }}
              />
            </Col>
            <Col sm={6} lg={3}>
              <AppSelect
                id="student-syllabus-status-filter"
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
            </Col>
            <Col lg={2} className="d-flex justify-content-lg-end">
              {hasFilters && (
                <Button
                  variant="outline-secondary"
                  size="sm"
                  onClick={() => {
                    setSelectedSubject('');
                    setSelectedStatus('');
                    setSearchInput('');
                    setDebouncedSearch('');
                    setPage(1);
                  }}
                >
                  Clear
                </Button>
              )}
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <div className="table-responsive">
            <Table hover className="align-middle mb-0">
              <thead className="table-light">
                <tr className="small text-muted text-uppercase">
                  <th>#</th>
                  <th>Academic Year</th>
                  <th>Class</th>
                  <th>Subject</th>
                  <th>Lesson / Syllabus Topics</th>
                  <th className="text-center">Status</th>
                  <th className="text-end">Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-5 text-muted">
                      <Spinner animation="border" size="sm" className="me-2 text-primary" />
                      Loading syllabus...
                    </td>
                  </tr>
                ) : syllabusList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4">
                      <NoData
                        title="No Syllabus Found"
                        message="No syllabus records are available for the selected filters."
                        imageHeight={100}
                        py={2}
                      />
                    </td>
                  </tr>
                ) : (
                  syllabusList.map((item, idx) => {
                    const rowNumber = (pagination.page - 1) * pagination.limit + idx + 1;
                    const cellClass = idx === syllabusList.length - 1 ? 'border-bottom-0' : '';
                    return (
                      <tr key={item.id || idx}>
                        <td className={`text-muted ${cellClass}`}>{rowNumber}</td>
                        <td className={`text-dark ${cellClass}`}>
                          {item.academic_year_name || item.academic_year_code || '-'}
                        </td>
                        <td className={cellClass}>
                          <Badge bg="light" text="dark" className="px-2 py-1">
                            {item.class_name || className}
                          </Badge>
                        </td>
                        <td className={`fw-semibold text-dark ${cellClass}`}>
                          {item.subject_name || '-'}
                        </td>
                        <td className={`text-muted ${cellClass}`} style={{ maxWidth: 320 }}>
                          {(() => {
                            const plainLesson = getRichTextPlainText(item.lession || item.lesson);
                            return (
                              <div className="text-truncate" title={plainLesson}>
                                {plainLesson || '-'}
                              </div>
                            );
                          })()}
                        </td>
                        <td className={`text-center ${cellClass}`}>
                          {getStatusBadge(item.status)}
                        </td>
                        <td className={`text-end ${cellClass}`}>
                          <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={() =>
                              navigate(`/student/syllabus/view/${encodeParam(item.id)}`, {
                                state: { syllabus: item },
                              })
                            }
                          >
                            View
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </Table>
          </div>
        </Card.Body>

        {pagination.total > 0 && (
          <Card.Footer className="bg-white border-top py-3">
            <StudentPagination
              pagination={pagination}
              onPageChange={(nextPage) => setPage(nextPage)}
              onLimitChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              disabled={loading}
            />
          </Card.Footer>
        )}
      </Card>
    </div>
  );
};

export default StudentSyllabus;
