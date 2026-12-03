import { useEffect, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  ListGroup,
  Modal,
  Row,
  Spinner,
} from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchStudentNoticesApi } from '../../api/studentPortal.api';
import NoData from '../../components/common/NoData';
import StudentPagination from '../../components/student/StudentPagination';

const stripHtml = (html) => {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const str = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.slice(0, 10).split('-').map(Number);
    const localDt = new Date(y, m - 1, d);
    if (!Number.isNaN(localDt.getTime())) {
      return localDt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return str;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const StudentNotices = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const [notices, setNotices] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedNotice, setSelectedNotice] = useState(null);

  // Open notice modal directly when navigated from the navbar notification panel
  useEffect(() => {
    const incomingNotice = location.state?.openNotice;
    if (!incomingNotice) return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        setSelectedNotice(incomingNotice);
        navigate(location.pathname, { replace: true, state: null });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [location.state, location.pathname, navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadNotices = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const res = await fetchStudentNoticesApi({
          page,
          limit,
          search: debouncedSearch,
        });
        const payload = res?.data?.data ?? res?.data ?? {};
        if (Array.isArray(payload)) {
          setNotices(payload);
          setPagination({ total: payload.length, page: 1, limit, totalPages: 1 });
        } else {
          const items = Array.isArray(payload.items) ? payload.items : [];
          setNotices(items);
          setPagination(
            payload.pagination || { total: items.length, page, limit, totalPages: 1 }
          );
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load notices.');
        }
        setNotices([]);
        setPagination({ total: 0, page: 1, limit, totalPages: 1 });
      } finally {
        setLoading(false);
      }
    },
    [page, limit, debouncedSearch]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadNotices({ silent: true });
    });

    const handleRealtimeNotice = () => {
      if (!cancelled) loadNotices({ silent: true });
    };
    window.addEventListener('growvidya:new_notice', handleRealtimeNotice);
    return () => {
      cancelled = true;
      window.removeEventListener('growvidya:new_notice', handleRealtimeNotice);
    };
  }, [loadNotices]);

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">Notice Board</h3>
          <p className="text-muted fs-14 mb-0">
            Stay updated with official school announcements and class circulars.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0">
          <Badge bg="primary" className="fs-13 px-3 py-2">
            {pagination.total} Notice{pagination.total === 1 ? '' : 's'}
          </Badge>
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadNotices()}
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

      {/* Single Clean Text-Only List Card with Separators & Server Pagination */}
      <Card className="border-0 shadow-sm">
        <Card.Header className="bg-white border-bottom py-3">
          <Row className="g-2 align-items-center justify-content-between">
            <Col md={6}>
              <h5 className="card-title mb-0 fw-bold">School &amp; Class Announcements</h5>
            </Col>
            <Col md={4}>
              <Form.Control
                size="sm"
                type="search"
                placeholder="Search notices..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-5 text-muted fs-14">
              <Spinner animation="border" size="sm" className="me-2 text-primary" />
              Loading announcements...
            </div>
          ) : notices.length === 0 ? (
            <NoData
              title="No Notices Available"
              message={
                debouncedSearch
                  ? 'No notices match your search criteria.'
                  : 'There are currently no active notices or announcements for you.'
              }
              imageHeight={100}
              py={4}
            />
          ) : (
            <ListGroup variant="flush">
              {notices.map((notice, idx) => {
                const dateDisplay = formatDate(
                  notice.publish_on || notice.notice_date || notice.created_at
                );
                const rawExcerpt = stripHtml(notice.message);
                const excerpt =
                  rawExcerpt.length > 180
                    ? `${rawExcerpt.substring(0, 177)}...`
                    : rawExcerpt || 'Click to view full notice details.';

                return (
                  <ListGroup.Item
                    key={notice.id || idx}
                    action
                    onClick={() => setSelectedNotice(notice)}
                    className="py-3 px-3 px-md-4 d-flex align-items-start align-items-md-center justify-content-between gap-3"
                  >
                    <div className="min-w-0 flex-grow-1">
                      <div
                        className="fw-semibold text-dark fs-15 mb-1 text-truncate"
                        title={notice.title}
                      >
                        {notice.title || 'Announcement'}
                      </div>
                      <p className="text-muted fs-13 mb-0 text-truncate">{excerpt}</p>
                    </div>

                    <Badge bg="light" text="dark" className="fs-12 px-3 py-2 flex-shrink-0">
                      {dateDisplay}
                    </Badge>
                  </ListGroup.Item>
                );
              })}
            </ListGroup>
          )}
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

      {/* Notice View Modal */}
      <Modal
        show={Boolean(selectedNotice)}
        onHide={() => setSelectedNotice(null)}
        centered
        size="lg"
      >
        <Modal.Header closeButton>
          <div>
            <Modal.Title className="fw-bold h5 mb-1">{selectedNotice?.title}</Modal.Title>
            <div className="text-muted fs-13">
              {formatDate(
                selectedNotice?.publish_on ||
                  selectedNotice?.notice_date ||
                  selectedNotice?.created_at
              )}
            </div>
          </div>
        </Modal.Header>
        <Modal.Body>
          <div
            className="p-3 bg-light rounded border fs-14 text-dark"
            dangerouslySetInnerHTML={{
              __html:
                selectedNotice?.message || '<p class="text-muted mb-0">No details provided.</p>',
            }}
          />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" size="sm" onClick={() => setSelectedNotice(null)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default StudentNotices;
