import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner } from 'react-bootstrap';
import { fetchParentNoticesApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';
import InfiniteScrollFooter from '../../components/common/InfiniteScrollFooter';
import useServerInfiniteScroll from '../../hooks/useServerInfiniteScroll';
import NoData from '../../components/common/NoData';
import RichTextViewer from '../../components/common/RichTextViewer';

const ParentNotices = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedNotice, setSelectedNotice] = useState(null);

  const {
    items: notices,
    total: totalNotices,
    hasMore,
    loading,
    loadingMore,
    loadMoreError,
    sentinelRef,
    loadMore,
    reload: reloadNotices,
    retryLoadMore,
  } = useServerInfiniteScroll({
    pageSize: 12,
    debounceMs: 300,
    deps: [activeChild?.id, searchTerm],
    fetchPage: async ({ page, limit }) => {
      const res = await fetchParentNoticesApi(activeChild?.id, {
        page,
        limit,
        search: searchTerm.trim(),
      });
      const payload = res?.data?.data ?? res?.data ?? {};
      if (Array.isArray(payload)) {
        return { items: payload, total: payload.length, hasMore: false };
      }
      const list = Array.isArray(payload?.items)
        ? payload.items
        : Array.isArray(payload?.notices)
          ? payload.notices
          : [];
      const pag = payload?.pagination || {};
      return {
        items: list,
        total: pag.total !== undefined ? Number(pag.total) : list.length,
        totalPages: pag.totalPages,
        hasMore: pag.hasMore,
      };
    },
    onError: (err) => {
      console.error('Failed to load parent notices:', err);
    },
  });

  useEffect(() => {
    const handleRealtimeNotice = () => {
      reloadNotices();
    };
    window.addEventListener('growvidya:new_notice', handleRealtimeNotice);
    return () => {
      window.removeEventListener('growvidya:new_notice', handleRealtimeNotice);
    };
  }, [reloadNotices]);

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || activeChild?.admission_no || '-';
  const className = activeChild?.class_name || activeChild?.class || '-';
  const sectionName = activeChild?.section_name || activeChild?.section || '';
  const rollNumber = activeChild?.roll_number || activeChild?.roll_no || '-';
  const isChildActive = Number(activeChild?.student_status ?? activeChild?.status) === 1;

  const stripHtml = (html) => {
    if (!html) return '';
    return String(html)
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      return d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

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
                  {activeChild && (
                    <Badge
                      bg={isChildActive ? 'success-subtle' : 'danger-subtle'}
                      text={isChildActive ? 'success-emphasis' : 'danger-emphasis'}
                      className={`border d-inline-flex align-items-center ${
                        isChildActive ? 'border-success-subtle' : 'border-danger-subtle'
                      }`}
                    >
                      <span
                        className={`rounded-circle me-1 ${isChildActive ? 'bg-success' : 'bg-danger'}`}
                        style={{ width: '6px', height: '6px' }}
                      ></span>
                      {isChildActive ? 'Active' : 'Inactive'}
                    </Badge>
                  )}
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 small text-muted">
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-school me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName ? `(${sectionName})` : ''}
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

      {/* Main Notice Section */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <Card.Title as="h5" className="mb-0 fw-bold">
            Notice Board
          </Card.Title>

          <div style={{ minWidth: '240px' }}>
            <InputGroup>
              <InputGroup.Text className="bg-white">
                <i className="ti ti-search text-muted"></i>
              </InputGroup.Text>
              <Form.Control
                type="text"
                placeholder="Search notices..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </InputGroup>
          </div>
        </Card.Header>

        <Card.Body className="p-4">
          {loading ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span className="small">Loading announcements...</span>
            </div>
          ) : notices.length === 0 ? (
            <NoData
              title="No Notices Available"
              message={
                searchTerm
                  ? 'No notices match your search criteria.'
                  : 'There are currently no active notices or announcements.'
              }
            />
          ) : (
            <>
              <Row className="g-3">
                {notices.map((notice, idx) => {
                const dateDisplay = formatDate(
                  notice.publish_on || notice.notice_date || notice.created_at
                );
                const rawExcerpt = stripHtml(notice.message);
                const excerpt =
                  rawExcerpt.length > 140
                    ? rawExcerpt.substring(0, 137) + '...'
                    : rawExcerpt || 'Click to view full notice details.';

                return (
                  <Col key={notice.id || idx} xs={12} md={6} lg={4}>
                    <Card
                      className="h-100 shadow-sm overflow-hidden mb-0"
                      style={{ borderLeft: '4px solid var(--bs-primary, #0a2540)' }}
                    >
                      <Card.Body className="p-3 d-flex flex-column" style={{ minWidth: 0 }}>
                        {dateDisplay && (
                          <div className="d-flex align-items-center justify-content-between mb-2">
                            <small className="text-muted d-inline-flex align-items-center">
                              <i className="ti ti-calendar me-1 text-primary"></i>
                              {dateDisplay}
                            </small>
                          </div>
                        )}

                        <h6
                          className="fw-bold text-dark mb-2 text-truncate"
                          title={notice.title}
                          style={{ lineHeight: '1.5' }}
                        >
                          {notice.title}
                        </h6>

                        <p
                          className="text-secondary small mb-3 flex-grow-1"
                          style={{
                            lineHeight: '1.6',
                            wordBreak: 'break-word',
                            overflowWrap: 'break-word',
                          }}
                        >
                          {excerpt}
                        </p>

                        <div className="pt-2 border-top mt-auto d-flex align-items-center justify-content-end">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-primary"
                            className="rounded-pill px-3 fw-semibold"
                            onClick={() => setSelectedNotice(notice)}
                          >
                            Read Notice <i className="ti ti-arrow-right ms-1"></i>
                          </Button>
                        </div>
                      </Card.Body>
                    </Card>
                  </Col>
                );
              })}
              </Row>

              <InfiniteScrollFooter
                sentinelRef={sentinelRef}
                loading={loading}
                loadingMore={loadingMore}
                hasMore={hasMore}
                total={totalNotices}
                loadedCount={notices.length}
                itemLabel="notices"
                loadMoreError={loadMoreError}
                onRetry={retryLoadMore}
                onLoadMore={loadMore}
                className="mt-4 mb-1"
              />
            </>
          )}
        </Card.Body>
      </Card>

      {/* Notice View Modal */}
      <Modal
        show={Boolean(selectedNotice)}
        onHide={() => setSelectedNotice(null)}
        centered
        size="lg"
      >
        <Modal.Header closeButton className="bg-light">
          <div className="overflow-hidden flex-grow-1 me-2" style={{ minWidth: 0 }}>
            <Modal.Title as="h5" className="fw-bold text-dark text-truncate mb-0">
              {selectedNotice?.title}
            </Modal.Title>
            <small className="text-muted d-block">
              <i className="ti ti-calendar-event me-1"></i>
              {formatDate(
                selectedNotice?.publish_on ||
                  selectedNotice?.notice_date ||
                  selectedNotice?.created_at
              )}
            </small>
          </div>
        </Modal.Header>

        <Modal.Body className="p-4" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          <RichTextViewer
            html={selectedNotice?.message}
            emptyText="No details provided."
            className="notice-html-content p-3 bg-light rounded-3 border text-dark"
            style={{
              minHeight: '100px',
              lineHeight: '1.65',
            }}
          />
        </Modal.Body>

        <Modal.Footer className="bg-light">
          <Button
            type="button"
            variant="outline-secondary"
            size="sm"
            className="px-4"
            onClick={() => setSelectedNotice(null)}
          >
            Close
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default ParentNotices;
