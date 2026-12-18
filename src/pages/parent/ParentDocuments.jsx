import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Card, Col, Row, Spinner } from 'react-bootstrap';
import { fetchChildDocumentsApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';
import InfiniteScrollFooter from '../../components/common/InfiniteScrollFooter';
import useServerInfiniteScroll from '../../hooks/useServerInfiniteScroll';
import NoData from '../../components/common/NoData';

const ParentDocuments = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const {
    items: documents,
    total: totalDocuments,
    hasMore,
    loading,
    loadingMore,
    loadMoreError,
    sentinelRef,
    loadMore,
    retryLoadMore,
  } = useServerInfiniteScroll({
    enabled: Boolean(activeChild?.id),
    pageSize: 12,
    deps: [activeChild?.id],
    fetchPage: async ({ page, limit }) => {
      const res = await fetchChildDocumentsApi(activeChild.id, { page, limit });
      const payload = res?.data?.data ?? res?.data ?? {};
      if (Array.isArray(payload)) {
        return { items: payload, total: payload.length, hasMore: false };
      }
      const list = Array.isArray(payload?.items) ? payload.items : [];
      const pag = payload?.pagination || {};
      return {
        items: list,
        total: pag.total !== undefined ? Number(pag.total) : list.length,
        totalPages: pag.totalPages,
        hasMore: pag.hasMore,
      };
    },
    onError: (err) => {
      console.error('Failed to load child documents:', err);
    },
  });

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || '-';
  const className = activeChild?.class_name || '-';
  const sectionName = activeChild?.section_name || '-';
  const rollNumber = activeChild?.roll_number || '-';

  const formatDate = (dateVal) => {
    if (!dateVal) return '-';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return dateVal;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateVal;
    }
  };

  const getFileIcon = (fileName = '') => {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.pdf')) {
      return { icon: 'ti ti-file-type-pdf', color: 'text-danger-emphasis', bg: 'bg-danger-subtle' };
    }
    if (
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.webp')
    ) {
      return { icon: 'ti ti-photo', color: 'text-success-emphasis', bg: 'bg-success-subtle' };
    }
    if (lower.endsWith('.doc') || lower.endsWith('.docx')) {
      return { icon: 'ti ti-file-text', color: 'text-primary-emphasis', bg: 'bg-primary-subtle' };
    }
    return { icon: 'ti ti-file', color: 'text-info-emphasis', bg: 'bg-info-subtle' };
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
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 small text-muted">
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-school me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName !== '-' ? `(${sectionName})` : ''}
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

      {/* Uploaded Documents Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="fw-bold text-dark mb-0">
            Student Documents &amp; Certificates ({totalDocuments} Files)
          </Card.Title>
        </Card.Header>

        <Card.Body className="p-4">
          {loading ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span className="fw-semibold">Loading student documents...</span>
            </div>
          ) : documents.length === 0 ? (
            <NoData
              title="No Documents Uploaded Yet"
              message="Official documents or certificates have not been uploaded to this student profile."
              imageHeight={120}
              py={4}
            />
          ) : (
            <>
              <Row className="g-3">
                {documents.map((doc) => {
                const fileStyle = getFileIcon(doc.file_name || doc.attachments);
                const fileUrl = resolveImageUrl(doc.file_url || doc.attachments);
                const docTypeName = doc.document_type_name || 'Official Document';

                return (
                  <Col key={doc.id} md={6} xl={4}>
                    <Card
                      className="shadow-sm h-100"
                      style={{ borderLeft: '4px solid var(--bs-primary, #0a2540)' }}
                    >
                      <Card.Body className="p-3 d-flex flex-column">
                        <div className="d-flex align-items-start justify-content-between mb-3">
                          <div className="d-flex align-items-center overflow-hidden">
                            <div
                              className={`rounded-3 ${fileStyle.bg} ${fileStyle.color} me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center`}
                              style={{ width: '44px', height: '44px' }}
                            >
                              <i className={`${fileStyle.icon} fs-5`}></i>
                            </div>
                            <div className="overflow-hidden">
                              <Badge bg="light" text="dark" className="border mb-1 fw-normal">
                                {docTypeName}
                              </Badge>
                              <h6
                                className="fw-bold text-dark mb-0 text-truncate"
                                title={doc.file_name || 'Document'}
                              >
                                {doc.file_name || 'Document Attachment'}
                              </h6>
                            </div>
                          </div>
                        </div>

                        <div className="mt-auto pt-3 border-top d-flex align-items-center justify-content-between gap-2">
                          <small className="text-muted">
                            <i className="ti ti-calendar me-1 text-primary"></i>
                            {formatDate(doc.created_at)}
                          </small>

                          {fileUrl ? (
                            <div className="d-flex gap-1">
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-sm btn-outline-primary rounded-pill d-inline-flex align-items-center"
                              >
                                <i className="ti ti-eye me-1"></i> View
                              </a>
                              <a
                                href={fileUrl}
                                download
                                className="btn btn-sm btn-outline-secondary rounded-pill d-inline-flex align-items-center"
                                title="Download Document"
                              >
                                <i className="ti ti-download"></i>
                              </a>
                            </div>
                          ) : (
                            <Badge bg="light" text="muted" className="border fw-normal">
                              No Link
                            </Badge>
                          )}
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
                total={totalDocuments}
                loadedCount={documents.length}
                itemLabel="documents"
                loadMoreError={loadMoreError}
                onRetry={retryLoadMore}
                onLoadMore={loadMore}
                className="mt-4 mb-1"
              />
            </>
          )}
        </Card.Body>
      </Card>
    </div>
  );
};

export default ParentDocuments;
